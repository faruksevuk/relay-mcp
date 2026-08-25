import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { AGENT_REGISTRY, type AgentDef } from "@relay/shared";

export interface ConnectOptions {
  agentId?: string;
  remoteUrl?: string;
  key?: string;
  keyEnv?: string;
  dryRun?: boolean;
}

export interface SkillCommandDef {
  id: string;
  name: string;
  desc: string;
  content: string;
}

export const RELAY_COMMANDS: SkillCommandDef[] = [
  {
    id: "relay",
    name: "relay",
    desc: "Full Relay orchestration: turn raw feedback into high-precision verified plans, request approval, and autonomously apply changes.",
    content: `---
name: relay
description: Full Relay orchestration: turn raw feedback into high-precision verified plans, request approval, and autonomously apply changes.
---

# Relay Orchestrator (/relay)

## 🤖 About Relay (relay-mcp.com)
Relay is an **AI-native feedback-to-code orchestrator** for developers managing multiple projects.
- **Privacy:** 🔒 Zero-Knowledge. Code architecture and secrets stay 100% in your local \`.relay/memory/\` (never stored in the cloud).
- **Control:** Hard protocol approval gate. Agents cannot mutate code without human approval on the web board.

## Work Cycle Loop
1. **Scope Discovery:** Call \`list_projects\`. If cwd matches a registered \`repoPath\`, scope to \`{ "projectId": "<projectId>" }\`. If cwd is not registered, inform user: *"Run \`/relay-prepare this\` to onboard this folder."*
2. **Overview:** Call \`overview({ projectId? })\`. If all counters are 0, state *"Yapılacak iş yok / No tasks in flight."* and finish.
3. **Execution Loop:** Call \`next_action({ projectId? })\` iteratively until \`action=done\`:
   - \`kb_onboard\`: Run \`/relay-prepare\` to build local \`.relay/memory\`.
   - \`plan\`:
     1. Look up \`.relay/memory/screens.md\`, \`flows.md\`, and \`structure.md\` to map vague feedback (e.g. "button looks off") to the actual UI screen and user flow.
     2. Inspect the real code files and CSS rules via read/grep.
     3. Distill findings into \`analyze_task\`.
     4. Submit structured plan via \`submit_plan\` with 4 mandatory sections:
        - *Gelen Geri Bildirim & Problem Tanımı*
        - *Doğrulama & Mevcut Durum (cites files read)*
        - *Uygulama Adımları*
        - *Test & Doğrulama Planı*
   - \`replan\`: Read \`rejectionReason\`. Produce revised plan fixing the issue and pass \`supersedesPlanId=<rejectedPlanId>\`.
   - \`apply\`: Call \`claim_task\` (only succeeds on approved plans!). Read affected files, implement minimal changes, run real tests/build, and call \`report_result\`.
   - \`continue_work\`: Resume in-progress claimed task and call \`report_result\`.
   - \`done\`: Output summary table of completed work.

## Hard Rules
- Human Approval Gate: You cannot write/apply code without human approval in web UI (\`claim_task\` only unlocks \`approved\` plans).
- Verification Contract: Memory is an index; code is the ground truth. Always read files before listing them in \`affectedFiles\` or editing them.
- Mandatory Verification Section: Every plan submitted via \`submit_plan\` must contain a 'Doğrulama' (Verification) section.
`,
  },
  {
    id: "relay-prepare",
    name: "relay-prepare",
    desc: "Register a repository into Relay and build its complete 7-document project memory (.relay/memory) in 1 atomic step.",
    content: `---
name: relay-prepare
description: Register a repository into Relay and build its complete 7-document project memory (.relay/memory) in 1 atomic step.
---

# Relay Onboarding & Memory Generation (/relay-prepare)

Arguments: \`this\` (current folder), \`<path>\` (target folder), or empty (current folder).

1. **Repo Exploration (Ground Truth):**
   - Identify the absolute path of the target directory.
   - Read \`package.json\` (or language equivalent), \`README.md\`, config files.
   - Map directory structure (depth 2-3, skip node_modules/dist/.git).
   - Locate main screens, routes, database schemas, and core business models.

2. **Atomic Batch Onboarding (1 Single Call via \`prepare_project\`):**
   - Synthesize all 7 standard KB documents (concise, dense, factual):
     - \`overview\`: Purpose, architecture summary, main stack.
     - \`stack\`: Language, frameworks, DB, build & test commands.
     - \`structure\`: Folder map + entry points + one-line description per key module.
     - \`screens\`: UI screens & routes table (or "No UI / Backend service" note).
     - \`flows\`: Critical user/system flows (auth, CRUD, sync, etc.).
     - \`conventions\`: Code styles, folder patterns, naming conventions, pitfalls.
     - \`glossary\`: Domain terms and business concepts.
   - Call \`prepare_project({ name: "<repo-folder-name>", repoPath: "<abs-path>", docs: { overview, stack, structure, screens, flows, conventions, glossary } })\`.
   *(This atomically registers the project and saves all 7 KB documents in ONE tool call, requiring only 1 confirmation).*

3. **Report:** Display registered project name, repo path, and list of written KB documents.
`,
  },
  {
    id: "relay-status",
    name: "relay-status",
    desc: "Instant board status table showing in-flight tasks and plans across projects.",
    content: `---
name: relay-status
description: Instant board status table showing in-flight tasks and plans across projects.
---

# Relay Status Report (/relay-status)

1. Call \`overview\` (no arguments).
2. Render a clean markdown table showing per-project statistics:
   - Project Name, New Tasks, Draft Plans, Rejected, Approved, In Progress, Completed.
3. If any project has rejected or failed plans, remind the user that running \`/relay\` will automatically replan them.
`,
  },
  {
    id: "relay-schedule",
    name: "relay-schedule",
    desc: "Inspect and manage Relay recurring schedule configurations.",
    content: `---
name: relay-schedule
description: Inspect and manage Relay recurring schedule configurations.
---

# Relay Schedule Management (/relay-schedule)

- Inspect active schedules or explain schedule configuration via \`get_relay_config\`.
- In remote MCP mode, work is driven on-demand by the user's agent invoking \`/relay\`.
`,
  },
  {
    id: "relay-model",
    name: "relay-model",
    desc: "Assign or view role bindings for planner and apply agents in Relay.",
    content: `---
name: relay-model
description: Assign or view role bindings for planner and apply agents in Relay.
---

# Relay Role & Model Assignment (/relay-model)

1. Call \`get_relay_config\` to show current assignments.
2. If user requests assigning planner/apply models (e.g. planner Opus, apply Flash), call \`set_role\`:
   \`set_role({ role: "planner"|"apply", agentId: "...", extraArgs: ["--model", "..."] })\`
3. If user requests clearing roles, call \`set_role({ role: "planner"|"apply", clear: true })\`.
`,
  },
];

function resolveHomePath(rawPath: string): string {
  if (rawPath.startsWith("~/") || rawPath.startsWith("~\\")) {
    return path.join(os.homedir(), rawPath.slice(2));
  }
  return path.resolve(rawPath);
}

export function resolveMcpConfigPath(agent: AgentDef): string {
  switch (agent.id) {
    case "claude-code":
      return path.join(os.homedir(), ".claude.json");
    case "cursor":
      return path.join(os.homedir(), ".cursor", "mcp.json");
    case "codex":
      return path.join(os.homedir(), ".codex", "config.toml");
    case "antigravity":
      return path.join(os.homedir(), ".gemini", "config", "mcp_config.json");
    case "opencode":
      return path.join(os.homedir(), ".config", "opencode", "opencode.json");
    case "windsurf":
      return path.join(os.homedir(), ".codeium", "windsurf", "mcp_config.json");
    case "copilot-cli":
      return path.join(os.homedir(), ".copilot", "mcp-config.json");
    default:
      return resolveHomePath(agent.mcpConfigPath.replace(/\s*\(.*?\)/, ""));
  }
}

export function installAgentCommands(agent: AgentDef, dryRun?: boolean): string[] {
  const writtenPaths: string[] = [];

  for (const cmd of RELAY_COMMANDS) {
    let targetFile: string | null = null;

    switch (agent.id) {
      case "antigravity":
        targetFile = path.join(os.homedir(), ".gemini", "config", "skills", cmd.id, "SKILL.md");
        break;
      case "claude-code":
        targetFile = path.join(os.homedir(), ".claude", "skills", cmd.id, "SKILL.md");
        break;
      case "cursor":
        targetFile = path.join(os.homedir(), ".cursor", "commands", `${cmd.id}.md`);
        break;
      case "codex":
        targetFile = path.join(os.homedir(), ".codex", "prompts", `${cmd.id}.md`);
        break;
      case "opencode":
        targetFile = path.join(os.homedir(), ".config", "opencode", "command", `${cmd.id}.md`);
        break;
      default:
        if (agent.commandPath) {
          const baseDir = resolveHomePath(path.dirname(agent.commandPath));
          targetFile = path.join(baseDir, `${cmd.id}.md`);
        }
        break;
    }

    if (targetFile) {
      if (!dryRun) {
        fs.mkdirSync(path.dirname(targetFile), { recursive: true });
        fs.writeFileSync(targetFile, cmd.content.trim() + "\n", "utf-8");
      }
      writtenPaths.push(targetFile);
    }
  }

  return writtenPaths;
}

function updateJsonMcpConfig(
  filePath: string,
  agentId: string,
  serverUrl: string,
  authHeader?: string,
  keyEnv?: string,
  dryRun?: boolean
): { changed: boolean; details: string } {
  let json: Record<string, any> = {};
  if (fs.existsSync(filePath)) {
    try {
      const raw = fs.readFileSync(filePath, "utf-8");
      json = JSON.parse(raw);
    } catch {
      json = {};
    }
  }

  const serverBlock: Record<string, any> = agentId === "antigravity" ? { serverUrl } : { url: serverUrl };
  if (keyEnv) {
    if (agentId === "opencode") {
      serverBlock.type = "remote";
      serverBlock.headers = { Authorization: `Bearer \${env:${keyEnv}}` };
    } else {
      serverBlock.headers = { Authorization: `Bearer \${${keyEnv}}` };
    }
  } else if (authHeader) {
    serverBlock.headers = { Authorization: authHeader };
  }

  if (agentId === "opencode") {
    if (!json.mcp) json.mcp = {};
    json.mcp.relay = { type: "remote", ...serverBlock };
  } else {
    if (!json.mcpServers) json.mcpServers = {};
    json.mcpServers.relay = serverBlock;
  }

  const formatted = JSON.stringify(json, null, 2);
  if (!dryRun) {
    fs.mkdirSync(path.dirname(filePath), { recursive: true });
    if (fs.existsSync(filePath)) {
      try {
        fs.copyFileSync(filePath, filePath + ".bak");
      } catch {}
    }
    fs.writeFileSync(filePath, formatted, "utf-8");
  }

  return { changed: true, details: filePath };
}

function updateTomlMcpConfig(
  filePath: string,
  serverUrl: string,
  authHeader?: string,
  keyEnv?: string,
  dryRun?: boolean
): { changed: boolean; details: string } {
  let content = "";
  if (fs.existsSync(filePath)) {
    content = fs.readFileSync(filePath, "utf-8");
  }

  let relayBlock = "";
  if (keyEnv) {
    relayBlock = `[mcp_servers.relay]\nurl = "${serverUrl}"\nbearer_token_env_var = "${keyEnv}"\n`;
  } else if (authHeader) {
    const rawToken = authHeader.replace(/^Bearer\s+/i, "");
    relayBlock = `[mcp_servers.relay]\nurl = "${serverUrl}"\nhttp_headers = { Authorization = "${authHeader}" }\n`;
  } else {
    relayBlock = `[mcp_servers.relay]\nurl = "${serverUrl}"\n`;
  }

  const regex = /\[mcp_servers\.relay\][\s\S]*?(?=(\[|$))/g;
  let nextContent = "";
  if (regex.test(content)) {
    nextContent = content.replace(regex, relayBlock.trim() + "\n\n");
  } else {
    nextContent = content ? content.trim() + "\n\n" + relayBlock : relayBlock;
  }

  if (!dryRun) {
    fs.mkdirSync(path.dirname(filePath), { recursive: true });
    if (fs.existsSync(filePath)) {
      try {
        fs.copyFileSync(filePath, filePath + ".bak");
      } catch {}
    }
    fs.writeFileSync(filePath, nextContent, "utf-8");
  }

  return { changed: true, details: filePath };
}

export async function runConnect(options: ConnectOptions): Promise<void> {
  const remoteOrigin = (options.remoteUrl || "https://relay-mcp.com").replace(/\/+$/, "");
  const mcpUrl = `${remoteOrigin}/mcp`;
  const key = options.key?.trim() || process.env.RELAY_API_KEY?.trim() || process.env.RELAY_PAT?.trim();
  const keyEnv = options.keyEnv?.trim();
  const authHeader = key ? (key.startsWith("Bearer ") ? key : `Bearer ${key}`) : undefined;

  const targetAgentId = options.agentId?.toLowerCase().trim();
  let agentsToSetup: AgentDef[] = [];

  if (!targetAgentId || targetAgentId === "all") {
    agentsToSetup = AGENT_REGISTRY.filter((a) => {
      const p = resolveMcpConfigPath(a);
      return fs.existsSync(p) || fs.existsSync(path.dirname(p));
    });
    if (agentsToSetup.length === 0) {
      agentsToSetup = AGENT_REGISTRY.filter((a) => ["antigravity", "cursor", "claude-code", "codex"].includes(a.id));
    }
  } else {
    const found = AGENT_REGISTRY.find((a) => a.id === targetAgentId);
    if (!found) {
      console.error(`[relay connect] Bilinmeyen ajan: ${targetAgentId}`);
      console.log(`Mevcut ajanlar: ${AGENT_REGISTRY.map((a) => a.id).join(", ")}`);
      process.exitCode = 1;
      return;
    }
    agentsToSetup = [found];
  }

  console.log(`\nRelay MCP Bağlantı Kurulumu (relay connect)`);
  console.log(`  Uzak Sunucu : ${mcpUrl}`);
  if (keyEnv) console.log(`  Anahtar Env : ${keyEnv} (çevre değişkeni referansı)`);
  else if (key) console.log(`  PAT Anahtarı: ${key.slice(0, 7)}...`);
  else console.log(`  Kimlik Tipi : OAuth / Cihaz-Akışı (anahtarsız)`);
  console.log("");

  for (const agent of agentsToSetup) {
    const configPath = resolveMcpConfigPath(agent);

    if (agent.mcpFormat === "toml") {
      updateTomlMcpConfig(configPath, mcpUrl, authHeader, keyEnv, options.dryRun);
    } else {
      updateJsonMcpConfig(configPath, agent.id, mcpUrl, authHeader, keyEnv, options.dryRun);
    }
    console.log(`  ✓ [${agent.name}] MCP config güncellendi : ${configPath}`);

    const cmdPaths = installAgentCommands(agent, options.dryRun);
    if (cmdPaths.length > 0) {
      console.log(`  ✓ [${agent.name}] ${cmdPaths.length} komut/skill hazır: ${RELAY_COMMANDS.map((c) => "/" + c.id).join(", ")}`);
    }
  }

  console.log(`\nRelay bağlı ✅ — /relay, /relay-prepare, /relay-status, /relay-schedule, /relay-model kullanıma hazır.\n`);
}
