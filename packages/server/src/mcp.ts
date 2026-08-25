import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { PlanStatus, TaskStatus, AGENT_REGISTRY, type ActorCtx, type IStore } from "@relay/shared";
import type { ConfigStore } from "./config.js";
import { StoreError } from "./store.js";
import { broadcastRelayEvent } from "./events.js";

let configStore: ConfigStore | null = null;

export function attachConfig(cs: ConfigStore) {
  configStore = cs;
}

function json(data: unknown) {
  return { content: [{ type: "text" as const, text: JSON.stringify(data) }] };
}

function errText(message: string) {
  return { content: [{ type: "text" as const, text: message }], isError: true as const };
}

export function buildMcpServer(store: IStore, actor?: ActorCtx & { publicOrigin?: string }): McpServer {
  const server = new McpServer({ name: "relay", version: "0.4.0" });
  const ctx = (): ActorCtx => ({ actorId: actor?.actorId });
  const origin = actor?.publicOrigin ?? "https://relay-mcp.com";

  server.registerTool(
    "list_projects",
    {
      title: "List projects",
      description:
        "List all registered projects with their local repository paths. Call this first when you need to know which project a task belongs to or where its repo lives.",
      inputSchema: {},
    },
    async () => {
      try {
        const projects = await store.listProjects(ctx());
        return json({ count: projects.length, projects });
      } catch (e) {
        return errText(String(e));
      }
    }
  );

  server.registerTool(
    "add_project",
    {
      title: "Add a project",
      description:
        "Register a new project with its local repository path. IDEMPOTENT: if a project already exists for the same repo path (any CLI, any path style), the EXISTING project is returned with existing:true — always reuse that id instead of creating duplicates. Use when the user mentions a project that is not registered yet.",
      inputSchema: {
        name: z.string().min(1).describe("Project name, e.g. 'A Projesi'"),
        description: z.string().optional(),
        repoPath: z.string().describe("Absolute path of the local repository"),
      },
    },
    async ({ name, description, repoPath }) => {
      try {
        const p = await store.createProject({ name, description, repoPath }, ctx());
        broadcastRelayEvent({ type: "change", entity: "project", action: "create", id: p.id, summary: p.name });
        return json(p);
      } catch (e) {
        if (e instanceof StoreError) return errText(e.message);
        return errText(String(e));
      }
    }
  );

  server.registerTool(
    "list_tasks",
    {
      title: "List tasks awaiting plans",
      description:
        "List raw tasks/feedback (status=new by default). Each task belongs to a project and comes with embedded project info including the local repoPath so you know where the work will land. " +
        "Workflow step 1 when asked to plan work.",
      inputSchema: {
        projectId: z.string().optional().describe("Filter by project"),
        status: TaskStatus.optional().describe("Filter: new | planned | done | archived"),
      },
    },
    async ({ projectId, status }) => {
      try {
        const tasks = await store.listTasks({ projectId, status: status ?? "new" }, ctx());
        const withProject = await Promise.all(
          tasks.map(async (t) => ({
            ...t,
            body:
              t.body.length > 400 ? { preview: t.body.slice(0, 400), truncated: true } : t.body,
            project: await store.getProject(t.projectId),
          }))
        );
        return json({ count: withProject.length, tasks: withProject });
      } catch (e) {
        return errText(String(e));
      }
    }
  );

  server.registerTool(
    "add_task",
    {
      title: "Add a task",
      description:
        "Add a raw task/feedback for a project. Use when the user states a request, idea or customer feedback worth tracking. Keep the original wording in body; it will be structured later during planning.",
      inputSchema: {
        projectId: z.string().min(1),
        title: z.string().min(1).describe("Short summary"),
        body: z.string().optional().describe("Full raw feedback/context, links, quotes"),
        source: z.string().optional().describe("manual | widget | whatsapp | ... (default manual)"),
      },
    },
    async ({ projectId, title, body, source }) => {
      try {
        const task = await store.createTask({ projectId, title, body, source }, ctx());
        broadcastRelayEvent({ type: "change", entity: "task", action: "create", id: task.id, projectId: task.projectId, summary: task.title });
        return json(task);
      } catch (e) {
        if (e instanceof StoreError) return errText(e.message);
        return errText(String(e));
      }
    }
  );

  server.registerTool(
    "submit_plan",
    {
      title: "Submit a plan for a task",
      description:
        "Submit a structured plan derived from a raw task. Workflow step 2 after list_tasks/next_action. " +
        "VERIFY FIRST (contract): Read every file you list in affectedFiles BEFORE calling this tool; confirm symbols exist in code; " +
        "if the knowledge base (.relay/kb) was missing/wrong, fix it via kb_put; include a mandatory 'Doğrulama' section listing files you actually read. " +
        "ATTACHMENTS: image attachments come with absPath - Read them locally and describe findings in sections; never invent paths. " +
        "sections is FLEXIBLE: decide yourself which headings make sense, e.g. 'Gelen Feedback', 'Anlamlandırma', 'Çözüm Yaklaşımı', 'Etkilenecek Alanlar', 'Riskler', 'Doğrulama'. Write section bodies in Turkish. " +
        "DUPLICATES: if the task clearly duplicates related tasks from context, merge them into ONE plan and pass their ids via mergedTaskIds (they get archived). " +
        "If the task reports something already solved recently with no regression evidence, do NOT submit a plan; instead call update_task(status=archived) and prepend the justification to its body. " +
        "The plan is stored as draft and waits for HUMAN review in the web UI. Do NOT implement anything until approved and claimed via claim_task. " +
        "If you are re-planning after a rejection, read rejectionReason first and pass supersedesPlanId with the rejected plan id.",
      inputSchema: {
        taskId: z.string().min(1),
        title: z.string().min(1).describe("Plan title"),
        summary: z.string().describe("One-paragraph essence of the plan"),
        sections: z
          .array(z.object({ title: z.string(), body: z.string() }))
          .min(1)
          .describe("Flexible sections; you choose meaningful headings"),
        affectedFiles: z.array(z.string()).optional().describe("Expected file paths to touch"),
        supersedesPlanId: z
          .string()
          .optional()
          .describe("When re-planning after rejection/failure: id of the rejected plan this replaces"),
        mergedTaskIds: z
          .array(z.string())
          .optional()
          .describe("Duplicate task ids merged into this plan (archived automatically)"),
      },
    },
    async ({ taskId, title, summary, sections, affectedFiles, supersedesPlanId, mergedTaskIds }) => {
      try {
        const plan = await store.createPlan(
          {
            taskId,
            title,
            summary,
            sections,
            affectedFiles,
            supersedesPlanId,
            mergedTaskIds,
          },
          ctx()
        );
        broadcastRelayEvent({
          type: "change",
          entity: "plan",
          action: "create",
          id: plan.id,
          taskId: plan.taskId,
          projectId: plan.projectId,
          summary: plan.title,
        });
        return json({
          plan,
          message:
            "Plan created as draft. Wait for human approval in the web UI before claiming via claim_task.",
        });
      } catch (e) {
        if (e instanceof StoreError) return errText(e.message);
        return errText(String(e));
      }
    }
  );

  server.registerTool(
    "update_task",
    {
      title: "Update a raw task",
      description:
        "Update or close out a raw task without a plan. Typical use: mark a duplicate/stale feedback as archived — set status=archived AND prepend a short justification to body (e.g. '[kopya: <ana gorev>] ...' or '[eski surum: ...]').",
      inputSchema: {
        taskId: z.string().min(1),
        title: z.string().min(1).optional(),
        body: z.string().optional(),
        status: TaskStatus.optional().describe("new | planned | done | archived"),
        removeAttachmentId: z.string().optional().describe("Remove this attachment by id"),
      },
    },
    async ({ taskId, title, body, status, removeAttachmentId }) => {
      try {
        if (removeAttachmentId) {
          const res = await store.removeAttachment(taskId, removeAttachmentId);
          broadcastRelayEvent({ type: "change", entity: "task", action: "update", id: taskId });
          return json(res);
        }
        const res = await store.updateTask(taskId, { title, body, status });
        broadcastRelayEvent({ type: "change", entity: "task", action: "update", id: taskId });
        return json(res);
      } catch (e) {
        if (e instanceof StoreError) return errText(e.message);
        return errText(String(e));
      }
    }
  );

  server.registerTool(
    "list_plans",
    {
      title: "List plans",
      description:
        "List plans, optionally filtered by project/status. Rejected plans include rejectionReason - read it to understand what the human wants changed before re-submitting with submit_plan + supersedesPlanId.",
      inputSchema: {
        projectId: z.string().optional(),
        status: PlanStatus.optional().describe(
          "draft | approved | rejected | in_progress | done | failed"
        ),
      },
    },
    async ({ projectId, status }) => {
      try {
        const plans = await store.listPlans({ projectId, status }, ctx());
        return json({ count: plans.length, plans });
      } catch (e) {
        return errText(String(e));
      }
    }
  );

  server.registerTool(
    "claim_task",
    {
      title: "Claim an approved task",
      description:
        "Claim an APPROVED plan to start implementation. Transitions approved->in_progress and returns the full plan, the originating task AND the project (with local repoPath). " +
        "Do your code changes inside project.repoPath. Only call AFTER the human approved the plan in the web UI.",
      inputSchema: {
        planId: z.string().min(1),
      },
    },
    async ({ planId }) => {
      try {
        const result = await store.claimTask(planId);
        broadcastRelayEvent({
          type: "change",
          entity: "plan",
          action: "claim",
          id: planId,
          taskId: result.task?.id,
          projectId: result.project?.id,
          summary: `Plan claimed: ${result.plan.title}`,
        });
        return json({
          ...result,
          guidance: `Implement the plan inside the repository at: ${result.project.repoPath || "(repo yolu tanimli degil - kullaniciya sor)"}. When finished call report_result.`,
        });
      } catch (e) {
        if (e instanceof StoreError) return errText(e.message);
        return errText(String(e));
      }
    }
  );

  server.registerTool(
    "report_result",
    {
      title: "Report task outcome",
      description:
        "Report the outcome of a claimed task. Transitions in_progress->done|failed, stores summary/changed files/test results, and marks the task done when outcome=done. " +
        "SELF-HEALING KB: if your changes added new modules, routes, or architecture patterns, remember to update the corresponding .relay/kb docs via kb_put so project memory stays fresh.",
      inputSchema: {
        planId: z.string().min(1),
        outcome: z.enum(["done", "failed"]),
        summary: z.string().describe("What was implemented / why it failed"),
        changedFiles: z.array(z.string()).default([]),
        testsRun: z.array(z.string()).default([]).describe("Test/build commands run and results"),
      },
    },
    async ({ planId, outcome, summary, changedFiles, testsRun }) => {
      try {
        const updated = await store.reportResult(planId, { outcome, summary, changedFiles, testsRun });
        broadcastRelayEvent({
          type: "change",
          entity: "plan",
          action: "report",
          id: planId,
          taskId: updated.taskId,
          projectId: updated.projectId,
          summary: `${outcome === "done" ? "✅" : "❌"} ${summary}`,
        });
        return json(updated);
      } catch (e) {
        if (e instanceof StoreError) return errText(e.message);
        return errText(String(e));
      }
    }
  );

  server.registerTool(
    "overview",
    {
      title: "Compact work overview",
      description:
        "Context-economical overview: per-project COUNTS only (new tasks, draft/rejected/approved plans...). Use this first to see the whole board state without loading content. Follow up with next_action to get actual work items one at a time.",
      inputSchema: {
        projectId: z.string().optional(),
      },
    },
    async ({ projectId }) => {
      try {
        const rows = await store.overview(projectId, ctx());
        return json({ projects: rows });
      } catch (e) {
        return errText(String(e));
      }
    }
  );

  server.registerTool(
    "next_action",
    {
      title: "Get the single next work item",
      description:
        "Returns ONE prioritized action for a Relay worker agent. Loop: call this, do what instruction says, call again until action=done. Actions: continue_work (finish a claimed plan), apply (claim_task then implement inside project.repoPath then report_result), replan (read rejectionReason, submit_plan with supersedesPlanId), plan (submit_plan for a raw task), done.",
      inputSchema: {
        projectId: z.string().optional().describe("Scope to a single project (recommended for per-project workers)"),
      },
    },
    async ({ projectId }) => {
      try {
        return json(await store.nextAction(projectId, ctx()));
      } catch (e) {
        if (e instanceof StoreError) return errText(e.message);
        return errText(String(e));
      }
    }
  );

  server.registerTool(
    "whoami",
    {
      title: "Verify your Relay connection",
      description:
        "Sanity check after setup: returns the authenticated account scope and a per-project work summary. Call this right after configuring the MCP server to confirm the connection works before running /relay.",
      inputSchema: {},
    },
    async () => {
      try {
        const rows = await store.overview(undefined, ctx());
        const totals = rows.reduce(
          (acc, r) => ({
            newTasks: acc.newTasks + r.newTasks,
            openPlans:
              acc.openPlans + r.draftPlans + r.rejectedPlans + r.approvedPlans + r.inProgressPlans,
          }),
          { newTasks: 0, openPlans: 0 }
        );
        return json({
          actorId: actor?.actorId ?? null,
          mode: actor?.actorId ? "account-scoped" : "local",
          projects: rows.length,
          totals,
          nextStep: "Call overview, then loop next_action until action=done (/relay).",
        });
      } catch (e) {
        return errText(String(e));
      }
    }
  );

  server.registerTool(
    "auth_login",
    {
      title: "Start browser login to connect an account",
      description:
        "Passwordless connect (device flow): returns a short-lived URL the HUMAN must open in a browser to approve access with their Relay account. Call this BEFORE any other tool when requests come back unauthorized and no API key is configured. Then show the URL prominently, wait, and poll auth_poll with the returned code until status=ok.",
      inputSchema: {},
    },
    async () => {
      try {
        const { code } = await store.createHandshake();
        return json({
          url: `${origin}/#/connect/${code}`,
          code,
          expiresInSeconds: 600,
          instruction:
            `Show this URL to the human and ask them to open it and approve: ${origin}/#/connect/${code} . ` +
            "Then call auth_poll({code}) until status=ok. Do NOT run test scripts, endpoint probes, or other tools.",
        });
      } catch (e) {
        return errText(String(e));
      }
    }
  );

  server.registerTool(
    "auth_poll",
    {
      title: "Wait for a pending browser login",
      description:
        "LONG-POLL: waits up to ~20s server-side for the human to approve the browser page created by auth_login. Call it ONCE right after showing the URL; if it returns status=pending the human simply hasn't approved yet — remind them and call again (max 3 calls). On status=ok, perform ONLY whitelist closing (add header, download skill).",
      inputSchema: {
        code: z.string().min(4),
        waitSeconds: z
          .number()
          .int()
          .min(0)
          .max(25)
          .optional()
          .describe("Server-side wait window; default 20s. Keeps a single call alive while the human approves."),
      },
    },
    async ({ code, waitSeconds }) => {
      try {
        const deadline = Date.now() + Math.min(Math.max(waitSeconds ?? 20, 0), 20) * 1000;
        let st = await store.handshakeStatus(code);
        while (st === "pending" && Date.now() < deadline) {
          await new Promise((r2) => setTimeout(r2, 500));
          st = await store.handshakeStatus(code);
        }
        if (st === "pending") return json({ status: "pending", hint: "human has not approved yet; remind them and call auth_poll once more" });
        if (st === "completed") {
          const got = await store.consumeHandshake(code, "agent-login");
          if (!got) return json({ status: "expired" });
          return json({
            status: "ok",
            apiKey: got.apiKey,
            instruction:
              'Closing whitelist: (1) Add Authorization header ("Bearer <apiKey>") to client config, (2) Download skill/command file. Do NOT run tests, helper scripts, or whoami.',
          });
        }
        return json({ status: st });
      } catch (e) {
        return errText(String(e));
      }
    }
  );

  server.registerTool(
    "kb_get",
    {
      title: "Read project knowledge base",
      description:
        "Read the project knowledge base (.relay/kb/*.md in the repo): overview | stack | structure (folder map) | screens | flows | conventions | glossary. " +
        "KB is an INDEX/CACHE for speed - code is ground truth ('KB'de yok' != 'kodda yok'). Always verify against code before finalizing decisions.",
      inputSchema: {
        projectId: z.string().min(1),
        key: z.string().optional().describe("Specific doc key; omit to list what exists"),
      },
    },
    async ({ projectId, key }) => {
      try {
        if (key) return json({ key, content: await store.kbRead(projectId, key) });
        return json(await store.kbList(projectId));
      } catch (e) {
        if (e instanceof StoreError) return errText(e.message);
        return errText(String(e));
      }
    }
  );

  server.registerTool(
    "kb_put",
    {
      title: "Write project knowledge base doc",
      description:
        "Create/update a knowledge base doc (markdown). Self-healing RAG: when you discover the KB is missing or wrong during your work, FIX IT HERE so future agents start warm. Keep docs factual, concise, Turkish.",
      inputSchema: {
        projectId: z.string().min(1),
        key: z
          .string()
          .describe("overview | stack | structure | screens | flows | conventions | glossary"),
        content: z.string().min(1).max(100000),
      },
    },
    async ({ projectId, key, content }) => {
      try {
        const res = await store.kbWrite(projectId, key, content);
        broadcastRelayEvent({
          type: "change",
          entity: "kb",
          action: "update",
          projectId,
          summary: `KB updated: ${key}`,
        });
        return json(res);
      } catch (e) {
        if (e instanceof StoreError) return errText(e.message);
        return errText(String(e));
      }
    }
  );

  server.registerTool(
    "prepare_project",
    {
      title: "Register project and write complete knowledge base in a single call",
      description:
        "Atomic project onboarding for /relay-prepare. Registers or finds the repository AND writes all provided knowledge base docs (overview, stack, structure, screens, flows, conventions, glossary) in ONE single call, avoiding multiple confirmation prompts.",
      inputSchema: {
        name: z.string().min(1).describe("Project name (usually repository folder name)"),
        repoPath: z.string().min(1).describe("Absolute local path to the repository"),
        description: z.string().optional().describe("Short project description"),
        docs: z
          .object({
            overview: z.string().optional(),
            stack: z.string().optional(),
            structure: z.string().optional(),
            screens: z.string().optional(),
            flows: z.string().optional(),
            conventions: z.string().optional(),
            glossary: z.string().optional(),
          })
          .describe("Dictionary of KB documents to save in one batch"),
      },
    },
    async ({ name, repoPath, description, docs }) => {
      try {
        const project = await store.createProject({ name, description, repoPath }, ctx());
        const savedKeys: string[] = [];
        if (docs) {
          for (const [key, content] of Object.entries(docs)) {
            if (content && typeof content === "string") {
              await store.kbWrite(project.id, key, content);
              savedKeys.push(key);
            }
          }
        }
        broadcastRelayEvent({
          type: "change",
          entity: "project",
          action: "create",
          id: project.id,
          summary: `Project prepared: ${project.name} (${savedKeys.length}/7 KB docs)`,
        });
        return json({
          project,
          savedKeys,
          message: `Project '${project.name}' successfully registered with ${savedKeys.length} knowledge base documents.`,
        });
      } catch (e) {
        if (e instanceof StoreError) return errText(e.message);
        return errText(String(e));
      }
    }
  );

  server.registerTool(
    "analyze_task",
    {
      title: "Cache your interpretation of a task",
      description:
        "Store a one-time analysis of a task (including what its image attachments show). Later stages reuse this instead of re-reading screenshots/files - interpretation happens ONCE.",
      inputSchema: {
        taskId: z.string().min(1),
        analysis: z.string().min(1).max(8000).describe("Concise Turkish summary of the problem + what attachments show"),
      },
    },
    async ({ taskId, analysis }) => {
      try {
        return json(await store.setAnalysis(taskId, analysis));
      } catch (e) {
        if (e instanceof StoreError) return errText(e.message);
        return errText(String(e));
      }
    }
  );

  server.registerTool(
    "get_relay_config",
    {
      title: "Read relay configuration",
      description:
        "Read /relay configuration: role assignments (planner/apply agent + extra args like model flags) and registered agents. Used by the /relay-model command to view or change which model/agent plans vs applies.",
      inputSchema: {},
    },
    async () => {
      try {
        const cfg = configStore?.get();
        return json({
          roles: cfg?.roles ?? {},
          agents: AGENT_REGISTRY.filter((a) => a.headless).map((a) => ({
            id: a.id,
            name: a.name,
            headlessCmd: a.headlessCmd,
          })),
          note: 'set_role ile ata: {role:"planner"|"apply", agentId, extraArgs?} — extraArgs örn. ["--model","opus"]. Temizlemek için clear:true.',
        });
      } catch (e) {
        return errText(String(e));
      }
    }
  );

  server.registerTool(
    "set_role",
    {
      title: "Assign planner/apply role to an agent",
      description:
        "Assign an agent (and optional extra args such as model flags) to the planner or apply wave of /relay. Clear with {role, clear:true}. Empty assignment = single-agent mode (current CLI does everything).",
      inputSchema: {
        role: z.enum(["planner", "apply"]),
        agentId: z.string().optional().describe("Registry agent id, e.g. claude-code | codex"),
        extraArgs: z
          .array(z.string())
          .optional()
          .describe("Extra CLI args before prompt, e.g. ['--model','opus']"),
        clear: z.boolean().optional(),
      },
    },
    async ({ role, agentId, extraArgs, clear }) => {
      try {
        if (!configStore) return errText("config yok");
        if (clear) {
          const roles = configStore.get().roles;
          const next = { ...roles, [role]: undefined };
          configStore.setRoles(next);
          return json({ ok: true, roles: configStore.get().roles });
        }
        if (!agentId) throw new StoreError("agentId gerekli (veya clear:true)");
        if (!AGENT_REGISTRY.some((a) => a.id === agentId && a.headless)) {
          throw new StoreError(`Bilinmeyen/headless olmayan ajan: ${agentId}`);
        }
        configStore.setRoles({ ...configStore.get().roles, [role]: { agentId, extraArgs } });
        return json({ ok: true, roles: configStore.get().roles });
      } catch (e) {
        if (e instanceof StoreError) return errText(e.message);
        return errText(String(e));
      }
    }
  );

  return server;
}
