<!-- updatedAt: 2026-08-23T18:40:01.252Z -->
- packages/shared        : Zod semalari, durum makinesi, agentRegistry (tek dogruluk kaynagi)
- packages/server/src    : store.ts (JSON depo), mcp.ts (14 arac), http.ts (REST+/mcp), index.ts (CLI serve|mcp), scheduler.ts, config.ts, schedule.ts (parser), auth.ts, supabase.ts
- packages/ui/src        : App.tsx (router), pages/{Landing,Projects,Board,Settings,Guide,PortalPage,Login}, components/*, i18n.ts (TR/EN), api.ts, session.ts, router.ts
- commands/<agent>/      : slash komut dosyalari (relay*, her ajana kopya)
- scripts/               : smoke.mjs, seed-demo.mjs, agent-session.mjs, install-opencode.mjs
- docs/                  : DEPLOY.md, DECISIONS.md, ROADMAP.md
- supabase/migrations    : SQL semasi (calisma zamani gecisi beklemede)
- Entry point            : packages/server/dist/index.js  (serve | mcp)