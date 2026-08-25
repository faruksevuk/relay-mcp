---
name: relay
description: Comprehensive Relay MCP orchestrator & toolkit. Use when the user asks to run /relay (plan, revise, apply & ship across projects), /relay-prepare (register repo & build .relay/memory), /relay-status (quick board status table), /relay-schedule (manage schedules), /relay-model (assign roles), or asks what Relay is.
---

# Relay Orchestrator & Command Suite

## 🤖 What is Relay? (relay-mcp.com)
Relay is an **AI-native feedback-to-code orchestrator** built for developers managing multiple projects.
- **Problem it Solves:** Developers constantly receive raw, brief, or unstructured feedback (bug reports, user feature requests, UI tweaks, screenshots) across multiple repos. Translating these into Jira/Linear tickets and manually briefing AI agents is high-friction and slow.
- **How Relay Works:**
  1. **Intake:** Feedback is dropped via Web Board, Customer Portals, or Webhooks.
  2. **🔒 Zero-Knowledge Local Memory (`.relay/memory/`):** Relay never stores your source code architecture or business secrets in the cloud. Each project has a local 7-document index in `.relay/memory/` that lives in Git.
  3. **High-Precision AI Planning:** The agent interprets raw feedback, inspects real code, and submits a sectioned plan.
  4. **Strict Human Approval Gate:** Agents CANNOT touch code without human approval in web UI (`claim_task` strictly enforces `approved` status).
  5. **Autonomous Shipping:** Once approved, the agent claims the task, implements changes in the repo, runs tests, and reports results back to the board.

---

## 🧭 COMMAND ROUTING

Determine which Relay command the user wants to execute:

| Command | Intent | Action |
|---|---|---|
| `/relay` | Full orchestration & work execution | See **1. Work Cycle Flow (`/relay`)** |
| `/relay-prepare [this \| path]` | Register project & build repo memory (`.relay/memory`) | See **2. Onboard & Memory Generation (`/relay-prepare`)** |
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
   - `kb_onboard`: Explore repository, populate `.relay/memory` docs via `prepare_project` or `kb_put`.
   - `plan`: Follow the **High-Precision Feedback Interpretation Rules** below.
   - `replan`: Read `rejectionReason`. Produce a revised plan fixing the issue and pass `supersedesPlanId=<rejectedPlanId>`.
   - `apply`: Call `claim_task` (only succeeds on approved plans!). Read affected files, implement minimal changes in repo, run real tests/build, and call `report_result`.
   - `continue_work`: Resume in-progress claimed task and call `report_result`.
   - `done`: Output a summary table of completed work.

---

## 🎯 HIGH-PRECISION FEEDBACK INTERPRETATION & PLANNING RULES

When interpreting raw human feedback (which is often short or unstructured, e.g. *"şu buton kötü olmuş"*, *"mobilde menü kayıyor"*, *"giriş yapılamıyor"*):

1. **Context Lookup (.relay/memory):**
   - Read `.relay/memory/screens.md`, `flows.md`, and `structure.md` to map the user's plain words to the relevant screen, user flow, or UI component.
2. **Code Verification (Ground Truth):**
   - Search the codebase (grep/file read) to inspect the actual component files, CSS styles, and route handlers.
   - Confirm exact line numbers, props, and CSS rules before writing any plan.
3. **Distillation (`analyze_task`):**
   - Call `analyze_task` with a clear, technical problem summary (e.g. *"Login ekranındaki 'Giriş Yap' butonunun kontrastı WCAG AA standardının altında (3.1:1) ve hover durumu eksik"*).
4. **Mandatory 4-Section Plan Structure (`submit_plan`):**
   Every plan MUST contain these 4 sections:
   - **1. Gelen Geri Bildirim & Problem Tanımı:** Translate human feedback into an exact technical cause.
   - **2. Doğrulama & Mevcut Durum (Verification):** List the exact files read with verified line numbers and current state.
   - **3. Uygulama Adımları:** Ordered, concrete code modifications.
   - **4. Test & Doğrulama Planı:** Exact build and test commands (e.g. `npm run build && npm test`) to ensure zero regressions.
5. **Affected Files Precision:** `affectedFiles` array must contain ONLY real, verified relative paths in the repo.

---

## 2. ONBOARD & MEMORY GENERATION (`/relay-prepare`)

Arguments: `this` (current folder), `<path>` (target folder), or empty (all projects with missing memory).

1. **Repo Exploration (Ground Truth):**
   - Get the absolute path of the target repository (or cwd if `this`).
   - Read `package.json` (or language equivalent), `README.md`, config files.
   - Map directory structure (depth 2-3, skip node_modules/dist/.git).
   - Locate main screens, routes, and core business models.
2. **Atomic Batch Onboarding (1 Single Call via `prepare_project`):**
   - Synthesize all 7 standard memory documents (concise, dense, factual):
     - `overview`: Purpose, architecture summary, main stack.
     - `stack`: Language, frameworks, DB, build & test commands.
     - `structure`: Folder map + entry points + one-line description per key module.
     - `screens`: UI screens & routes table (or "No UI / Backend service" note).
     - `flows`: Critical user/system flows (auth, CRUD, sync, etc.).
     - `conventions`: Code styles, folder patterns, naming conventions, pitfalls.
     - `glossary`: Domain terms and business concepts.
   - Call `prepare_project({ name: "<repo-folder-name>", repoPath: "<abs-path>", docs: { overview, stack, structure, screens, flows, conventions, glossary } })`.
   *(This atomically registers the project and saves all 7 memory documents in ONE tool call, requiring only 1 confirmation).*
3. **Report:** Display registered project name, repo path, and list of written memory documents.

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
2. **Verification Contract:** Memory is an index; code is the ground truth. Always read files before listing them in `affectedFiles` or editing them.
3. **Mandatory Verification Section:** Every plan submitted via `submit_plan` must contain a 'Doğrulama' (Verification) section listing verified files.
4. **Duplicate Task Merging:** If a task duplicates existing tasks, merge them into one plan via `mergedTaskIds` (duplicates get archived automatically).
5. **Exact diffs & test reporting:** Report only genuinely modified files and exact test outputs in `report_result`.


