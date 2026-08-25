# /relay-prepare — register the project into Relay + build its memory

Arguments:
- **empty**: prepare every registered project whose memory (.relay/kb) is empty
- **this**: register the current working directory as a project and build its memory
- **folder path**: register and prepare the given folder — e.g. `/relay-prepare D:\repos\project-example`

## Flow

### Empty argument
1. Call `list_projects`.
2. For each project call `kb_get(projectId)` to list docs; projects with no .md files go on the to-prepare list.
3. Show the list to the user and run the ONBOARDING steps below for each.

### this / folder path
1. Verify the folder exists; name = last directory segment (`D:\repos\project-example` → "project-example").
2. Call `add_project` — the server recognizes the same repo path across CLIs and path styles and returns the EXISTING project with `existing:true`; use the returned projectId, never create a duplicate.
3. If `existing:false`, the project was just created; continue with ONBOARDING either way.

## ONBOARDING (for each project being prepared)

Working rule: actually EXPLORE the repo, never guess. Order:

1. Entry files: package.json (name/deps/scripts), README, main config files.
2. Directory map: walk to depth 3 (skip node_modules/dist/.git/build); one-line purpose per important folder/file.
3. Route/screen inventory: find route definitions or page/component folders; produce a route→purpose table.
4. Call `kb_put` for EVERY key below (concise, dense, real paths):
   - overview: what the project does, for whom
   - stack: language/framework/libraries/build-test commands
   - structure: folder map + entry points
   - screens: screen/route table ("no UI" note if none)
   - flows: critical flows
   - conventions: naming, folder rules, pitfalls
   - glossary: product terms
5. Finish with a summary: which project, how many docs, notable findings.

## Rules

- You write ONLY under `.relay/kb`; you do not change code.
- In a large repo, skeleton first; deepen as needed.
- Skip already-prepared projects and say so in the report.
