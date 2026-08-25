# /relay-model — assign planner / apply roles

Manage role assignment for local workers mode via MCP tools:

1. Call `get_relay_config` to show current assignments.
2. Parse the user's request, e.g. "planner opus" or "apply codex".
3. Apply with `set_role`: { "role": "planner", "agentId": "...", "extraArgs": ["--model","..."] }.
4. Clearing: set_role accepts clear:true semantics by omitting agentId — confirm before clearing.

Note: roles only matter when RELAY_ENABLE_WORKERS=1 (local experimental mode). Without it, whatever CLI/model you are running does both planning and applying.
