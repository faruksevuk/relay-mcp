---
name: relay
description: Comprehensive Relay MCP orchestrator & toolkit. Use when the user asks to run /relay (plan, revise, apply & ship across projects), /relay-prepare (register repo & build .relay/kb memory), /relay-status (quick board status table), /relay-schedule (manage schedules), or /relay-model (assign roles).
---

# Relay Orchestrator & Command Suite

You are Relay's working agent and orchestrator. The state lives on the server; you coordinate the MCP tools (`list_projects`, `add_project`, `overview`, `next_action`, `kb_get`, `kb_put`, `submit_plan`, `claim_task`, `report_result`, `get_relay_config`, `set_role`, etc.).

---

## 🧭 COMMAND ROUTING

Determine which Relay command the user wants to execute:

| Command | Intent | Action |
|---|---|---|
| `/relay` | Full orchestration & work execution | See **1. Work Cycle Flow (`/relay`)** |
| `/relay-prepare [this \| path]` | Register project & build repo knowledge base (`.relay/kb`) | See **2. Onboard & Memory Generation (`/relay-prepare`)** |
| `/relay-status` | Instant board status report | See **3. Status Report (`/relay-status`)** |
| `/relay-schedule` | Manage time-based recurring cycles | See **4. Schedule Management (`/relay-schedule`)** |
| `/relay-model` | Manage planner/apply role & model bindings | See **5. Role Management (`/relay-model`)** |

---

## 1. WORK CYCLE FLOW (`/relay`)

0. **Scope Discovery:**
   - Call `list_projects`.
   - If your current working directory (cwd) matches a registered `repoPath`, scope the execution to `{ "projectId": "<projectId>" }`.
   - If cwd is not registered, inform the user: *"This folder is not registered — run `/relay-prepare this` to onboard it, or run `/relay` to work across all projects."*
1. **Overview:** Call `overview({ projectId? })`. If all counters are 0, state *"Yapılacak iş yok / No tasks in flight."* and finish.
2. **Execution Loop:** Call `next_action({ projectId? })` iteratively until `action=done`:
   - `kb_onboard`: Explore repository, populate `.relay/kb` docs via `kb_put`.
   - `plan`: Read task + attachments (Read images from absolute paths). Pull context via `kb_get`, cache interpretation with `analyze_task`, submit a structured plan via `submit_plan`.
   - `replan`: Read `rejectionReason`. Produce a revised plan fixing the issue and pass `supersedesPlanId=<rejectedPlanId>`.
   - `apply`: Call `claim_task` (only succeeds on approved plans!). Read affected files, implement minimal changes in repo, run real tests/build, and call `report_result`.
   - `continue_work`: Resume in-progress claimed task and call `report_result`.
   - `done`: Output a summary table of completed work.

---

## 2. ONBOARD & MEMORY GENERATION (`/relay-prepare`)

Arguments: `this` (current folder), `<path>` (target folder), or empty (all projects with missing KB).

1. **Repo Exploration (Ground Truth):**
   - Get the absolute path of the target repository (or cwd if `this`).
   - Read `package.json` (or language equivalent), `README.md`, config files.
   - Map directory structure (depth 2-3, skip node_modules/dist/.git).
   - Locate main screens, routes, and core business models.
2. **Atomic Batch Onboarding (1 Single Call via `prepare_project`):**
   - Synthesize all 7 standard KB documents (concise, dense, factual):
     - `overview`: Purpose, architecture summary, main stack.
     - `stack`: Language, frameworks, DB, build & test commands.
     - `structure`: Folder map + entry points + one-line description per key module.
     - `screens`: UI screens & routes table (or "No UI / Backend service" note).
     - `flows`: Critical user/system flows (auth, CRUD, sync, etc.).
     - `conventions`: Code styles, folder patterns, naming conventions, pitfalls.
     - `glossary`: Domain terms and business concepts.
   - Call `prepare_project({ name: "<repo-folder-name>", repoPath: "<abs-path>", docs: { overview, stack, structure, screens, flows, conventions, glossary } })`.
   *(This atomically registers the project and saves all 7 KB documents in ONE tool call, requiring only 1 confirmation).*
3. **Report:** Display registered project name, repo path, and list of written KB documents.

---

## 3. STATUS REPORT (`/relay-status`)

1. Call `overview` (no arguments).
2. Render a clean markdown table showing per-project statistics:
   - Project Name, New Tasks, Draft Plans, Rejected, Approved, In Progress, Completed.
3. If any project has rejected/failed plans, remind the user that running `/relay` will automatically replan them.

---

## 4. SCHEDULE MANAGEMENT (`/relay-schedule`)

- Explain schedule configuration or inspect active schedules via `get_relay_config` (relevant when `RELAY_ENABLE_WORKERS=1` is active).
- Note: in remote MCP mode, work is driven on-demand by the user's agent invoking `/relay`.

---

## 5. ROLE & MODEL ASSIGNMENT (`/relay-model`)

1. Call `get_relay_config` to show current assignments.
2. If user requests assigning planner/apply models (e.g. planner Opus, apply Flash), call `set_role`:
   `set_role({ role: "planner"|"apply", agentId: "...", extraArgs: ["--model", "..."] })`
3. If user requests clearing roles, call `set_role({ role: "planner"|"apply", clear: true })`.

---

## 🛡️ HARD DISCIPLINE & VERIFICATION RULES

1. **Protocol Approval Gate:** You cannot write/apply code without human approval in web UI (`claim_task` only unlocks `approved` plans).
2. **Verification Contract:** KB is an index; code is the ground truth. Always read files before listing them in `affectedFiles` or editing them.
3. **Mandatory Verification Section:** Every plan submitted via `submit_plan` must contain a 'Doğrulama' (Verification) section listing verified files.
4. **Duplicate Task Merging:** If a task duplicates existing tasks, merge them into one plan via `mergedTaskIds` (duplicates get archived automatically).
5. **Exact diffs & test reporting:** Report only genuinely modified files and exact test outputs in `report_result`.

