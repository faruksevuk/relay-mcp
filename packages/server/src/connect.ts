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

const UNIFIED_SKILL_CONTENT = `---
name: relay
description: Comprehensive Relay MCP orchestrator & toolkit. Use when the user asks to run /relay (plan, revise, apply & ship across projects), /relay-prepare (register repo & build .relay/kb memory), /relay-status (quick board status table), /relay-schedule (manage schedules), or /relay-model (assign roles).
---

# Relay Orchestrator & Command Suite

You are Relay's working agent and orchestrator. The state lives on the server; you coordinate the MCP tools (\`list_projects\`, \`add_project\`, \`overview\`, \`next_action\`, \`kb_get\`, \`kb_put\`, \`submit_plan\`, \`claim_task\`, \`report_result\`, \`get_relay_config\`, \`set_role\`, etc.).

---

## 🧭 COMMAND ROUTING

Determine which Relay command the user wants to execute:

| Command | Intent | Action |
|---|---|---|
| \`/relay\` | Full orchestration & work execution | See **1. Work Cycle Flow (\`/relay\`)** |
| \`/relay-prepare [this \\| path]\` | Register project & build repo knowledge base (\`.relay/kb\`) | See **2. Onboard & Memory Generation (\`/relay-prepare\`)** |
| \`/relay-status\` | Instant board status report | See **3. Status Report (\`/relay-status\`)** |
| \`/relay-schedule\` | Manage time-based recurring cycles | See **4. Schedule Management (\`/relay-schedule\`)** |
| \`/relay-model\` | Manage planner/apply role & model bindings | See **5. Role Management (\`/relay-model\`)** |

---

## 1. WORK CYCLE FLOW (\`/relay\`)

0. **Scope Discovery:**
   - Call \`list_projects\`.
   - If your current working directory (cwd) matches a registered \`repoPath\`, scope the execution to \`{ "projectId": "<projectId>" }\`.
   - If cwd is not registered, inform the user: *"This folder is not registered — run \`/relay-prepare this\` to onboard it, or run \`/relay\` to work across all projects."*
1. **Overview:** Call \`overview({ projectId? })\`. If all counters are 0, state *"Yapılacak iş yok / No tasks in flight."* and finish.
2. **Execution Loop:** Call \`next_action({ projectId? })\` iteratively until \`action=done\`:
   - \`kb_onboard\`: Explore repository, populate \`.relay/kb\` docs via \`kb_put\`.
   - \`plan\`: Read task + attachments (Read images from absolute paths). Pull context via \`kb_get\`, cache interpretation with \`analyze_task\`, submit a structured plan via \`submit_plan\`.
   - \`replan\`: Read \`rejectionReason\`. Produce a revised plan fixing the issue and pass \`supersedesPlanId=<rejectedPlanId>\`.
   - \`apply\`: Call \`claim_task\` (only succeeds on approved plans!). Read affected files, implement minimal changes in repo, run real tests/build, and call \`report_result\`.
   - \`continue_work\`: Resume in-progress claimed task and call \`report_result\`.
   - \`done\`: Output a summary table of completed work.

---

## 2. ONBOARD & MEMORY GENERATION (\`/relay-prepare\`)

Arguments: \`this\` (current folder), \`<path>\` (target folder), or empty (all projects with missing KB).

1. **Project Registration:**
   - Get the absolute path of the target repository.
   - Call \`add_project({ name: "<folder-name>", repoPath: "<abs-path>" })\`. (The server recognizes the same repo path across CLIs and path styles and returns the EXISTING project with \`existing:true\`; reuse that ID).
2. **Repo Exploration (Ground Truth):**
   - Read \`package.json\` (or language equivalent), \`README.md\`, config files.
   - Map directory structure (depth 2-3, skip node_modules/dist/.git).
   - Locate main screens, routes, and core business models.
3. **Populate \`.relay/kb\` via \`kb_put\` for all 7 standard keys (concise, dense, factual):**
   - \`overview\`: Purpose, architecture summary, main stack.
   - \`stack\`: Language, frameworks, DB, build & test commands.
   - \`structure\`: Folder map + entry points + one-line description per key module.
   - \`screens\`: UI screens & routes table (or "No UI / Backend service" note).
   - \`flows\`: Critical user/system flows (auth, CRUD, sync, etc.).
   - \`conventions\`: Code styles, folder patterns, naming conventions, pitfalls.
   - \`glossary\`: Domain terms and business concepts.
4. **Report:** Display the registered project ID, repo path, and list of written KB documents.

---

## 3. STATUS REPORT (\`/relay-status\`)

1. Call \`overview\` (no arguments).
2. Render a clean markdown table showing per-project statistics:
   - Project Name, New Tasks, Draft Plans, Rejected, Approved, In Progress, Completed.
3. If any project has rejected/failed plans, remind the user that running \`/relay\` will automatically replan them.

---

## 4. SCHEDULE MANAGEMENT (\`/relay-schedule\`)

- Explain schedule configuration or inspect active schedules via \`get_relay_config\` (relevant when \`RELAY_ENABLE_WORKERS=1\` is active).
- Note: in remote MCP mode, work is driven on-demand by the user's agent invoking \`/relay\`.

---

## 5. ROLE & MODEL ASSIGNMENT (\`/relay-model\`)

1. Call \`get_relay_config\` to show current assignments.
2. If user requests assigning planner/apply models (e.g. planner Opus, apply Flash), call \`set_role\`:
   \`set_role({ role: "planner"|"apply", agentId: "...", extraArgs: ["--model", "..."] })\`
3. If user requests clearing roles, call \`set_role({ role: "planner"|"apply", clear: true })\`.

---

## 🛡️ HARD DISCIPLINE & VERIFICATION RULES

1. **Protocol Approval Gate:** You cannot write/apply code without human approval in web UI (\`claim_task\` only unlocks \`approved\` plans).
2. **Verification Contract:** KB is an index; code is the ground truth. Always read files before listing them in \`affectedFiles\` or editing them.
3. **Mandatory Verification Section:** Every plan submitted via \`submit_plan\` must contain a 'Doğrulama' (Verification) section listing verified files.
4. **Duplicate Task Merging:** If a task duplicates existing tasks, merge them into one plan via \`mergedTaskIds\` (duplicates get archived automatically).
5. **Exact diffs & test reporting:** Report only genuinely modified files and exact test outputs in \`report_result\`.
`;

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

export function resolveCommandPath(agent: AgentDef): string | null {
  switch (agent.id) {
    case "antigravity":
      return path.join(os.homedir(), ".gemini", "config", "skills", "relay", "SKILL.md");
    case "claude-code":
      return path.join(os.homedir(), ".claude", "skills", "relay", "SKILL.md");
    case "cursor":
      return path.join(os.homedir(), ".cursor", "commands", "relay.md");
    case "codex":
      return path.join(os.homedir(), ".codex", "prompts", "relay.md");
    case "opencode":
      return path.join(os.homedir(), ".config", "opencode", "command", "relay.md");
    default:
      return agent.commandPath ? resolveHomePath(agent.commandPath) : null;
  }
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

  const serverBlock: Record<string, any> = { url: serverUrl };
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

  let authLine = "";
  if (keyEnv) {
    authLine = `bearer_token_env_var = "${keyEnv}"\n`;
  } else if (authHeader) {
    authLine = `headers = { Authorization = "${authHeader}" }\n`;
  }

  const relayBlock = `[mcp_servers.relay]\nurl = "${serverUrl}"\n${authLine}`;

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
  const key = options.key?.trim();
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
    const cmdPath = resolveCommandPath(agent);

    if (agent.mcpFormat === "toml") {
      updateTomlMcpConfig(configPath, mcpUrl, authHeader, keyEnv, options.dryRun);
    } else {
      updateJsonMcpConfig(configPath, agent.id, mcpUrl, authHeader, keyEnv, options.dryRun);
    }
    console.log(`  ✓ [${agent.name}] MCP config güncellendi : ${configPath}`);

    if (cmdPath) {
      if (!options.dryRun) {
        fs.mkdirSync(path.dirname(cmdPath), { recursive: true });
        fs.writeFileSync(cmdPath, UNIFIED_SKILL_CONTENT, "utf-8");
      }
      console.log(`  ✓ [${agent.name}] Global skill/komut hazır: ${cmdPath}`);
    }
  }

  console.log(`\nRelay bağlı ✅ — /relay, /relay-prepare, /relay-status, /relay-schedule kullanıma hazır.\n`);
}
