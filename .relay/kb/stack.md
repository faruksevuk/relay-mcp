<!-- updatedAt: 2026-08-23T18:40:01.249Z -->
- Node 22 / TypeScript 5 (ESM, NodeNext, import'larda .js)
- Zod v3 klasik API (semalar packages/shared)
- @modelcontextprotocol/sdk 1.x — stdio + stateless StreamableHTTP (/mcp)
- Express 5 (json limit 15mb, güvenlik başlıkları, rate-limit)
- React 19 + Vite 6 SPA, hash router (react-router yok)
- Depo: dataDir/store.json (atomik tmp+rename, mtime ile cok surec tazeligi)
- Test: npm run smoke (REST + stdio capraz, 20 kontrol)
- Build sirasi: shared -> server -> ui