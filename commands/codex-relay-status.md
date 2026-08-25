# /relay-status — status report

Call `overview` (no arguments) and summarize the result as a compact table:

| Project | New tasks | Draft plans | Rejected | Approved | Running | Done |

Rules:
- Numbers only — do not fetch task/plan contents.
- If everything is 0, say "Nothing in flight." and stop.
- If a project has rejected/failed items, remind the user they can re-run `/relay` to trigger a replan.
