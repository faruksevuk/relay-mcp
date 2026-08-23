import { readFileSync } from "node:fs";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";

const c = new Client({ name: "relay-worker", version: "0.4" });
await c.connect(
  new StdioClientTransport({
    command: "node",
    args: ["packages/server/dist/index.js", "mcp", "--data", "D:/repos/ai-update-mcp/.data"],
  })
);
const call = async (name, args) =>
  JSON.parse((await c.callTool({ name, arguments: args })).content[0].text);

// ---------- 1) KB ONBOARD ----------
const kb = {
  overview: `# Relay\nFeedback'ten uygulamaya giden görev orkestrasyon platformu.\nMüşteri/memur feedback'i proje altına düşer -> AI bölümlü plan üretir -> insan onaylar -> ajan hedef repoda uygular.\nTek kullanıcılı lokal kurulum; bulut çok-kullanıcı fazı planlandı.`,
  stack: `- Node 22 / TypeScript 5 (ESM, NodeNext, import'larda .js)\n- Zod v3 klasik API (semalar packages/shared)\n- @modelcontextprotocol/sdk 1.x — stdio + stateless StreamableHTTP (/mcp)\n- Express 5 (json limit 15mb, güvenlik başlıkları, rate-limit)\n- React 19 + Vite 6 SPA, hash router (react-router yok)\n- Depo: dataDir/store.json (atomik tmp+rename, mtime ile cok surec tazeligi)\n- Test: npm run smoke (REST + stdio capraz, 20 kontrol)\n- Build sirasi: shared -> server -> ui`,
  structure: `- packages/shared        : Zod semalari, durum makinesi, agentRegistry (tek dogruluk kaynagi)\n- packages/server/src    : store.ts (JSON depo), mcp.ts (14 arac), http.ts (REST+/mcp), index.ts (CLI serve|mcp), scheduler.ts, config.ts, schedule.ts (parser), auth.ts, supabase.ts\n- packages/ui/src        : App.tsx (router), pages/{Landing,Projects,Board,Settings,Guide,PortalPage,Login}, components/*, i18n.ts (TR/EN), api.ts, session.ts, router.ts\n- commands/<agent>/      : slash komut dosyalari (relay*, her ajana kopya)\n- scripts/               : smoke.mjs, seed-demo.mjs, agent-session.mjs, install-opencode.mjs\n- docs/                  : DEPLOY.md, DECISIONS.md, ROADMAP.md\n- supabase/migrations    : SQL semasi (calisma zamani gecisi beklemede)\n- Entry point            : packages/server/dist/index.js  (serve | mcp)`,
  screens: `# /                Landing: hero, akis kartlari, logo seridi, sunucu durumu\n#/projects         Proje kartlari (istatistikler, Hafiza/Portal modallari)\n#/board[/projectId] 4 sutun: Gorevler | Planlar-Inceleme | Uygulama | Tamamlananlar\n                   Kart tiklamasi -> DetailModal (merkez, genis)\n#/settings         Ajan grid, zamanlama secici (gun chip+saat slot), roller (readonly), audit tablosu, komutlar\n#/guide            Rehber: akis, kurulum adimlari, komut referansi, kurallar\n#/login|register   Auth (AUTH_REQUIRED=true iken zorunlu)\n#/portal/:slug     Herkese acik feedback formu (navbar'siz)`,
  flows: `1) Feedback: UI '+ Yeni Gorev' veya add_task/portal -> task(new)\n2) Planlama: next_action(action=plan) -> submit_plan(sections) -> draft\n   - Reddet(sebep) -> rejected -> ajan okur -> submit_plan(supersedesPlanId) -> yeni draft\n3) Onay: insan approve -> approved (REST in_progress'a gecemez)\n4) Uygulama: claim_task -> in_progress -> kod -> report_result -> done|failed (done ise task done)\nZamanlayici: schedules config.json; iki dalga (planner->apply); paralel, proje basina 1 worker\nTetikleyici: triggers.feedbackAdded aciksa createTask 5sn icin cycle baslatir`,
  conventions: `- ESM + NodeNext; import'larda .js uzantisi\n- Kullanici mesajlari Turkce (ASCII), tanimlayici/arac aciklamalari Ingilizce\n- stdio modda console.log YASAK (stdout protokol)\n- StoreError(status) -> REST 4xx / MCP isError:true\n- Onay kapisi: claim_task yalniz approved'da; REST in_progress'a gecemez\n- UI: hash router, useT() i18n, kart tiklamasi DetailModal, buton/badge tiklamasi kart tiklamasini tetiklemez\n- PowerShell'te && YOK; node -e yerine codemod .mjs (encoding!)\n- Her mutasyon audit log'a yazar (500 kayit cap)`,
  glossary: `- Gorev/Task: ham musteri feedback'i (planlanmamis)\n- Plan: AI'in urettigi bolumlu taslak (draft/approved/rejected/in_progress/done/failed)\n- Inceleme: insan onay kapisi (Pano 2. sutun)\n- Uygulama/Tamamlananlar: ajan isinin yasam dongusu sutunlari\n- KB (.relay/kb): repo icinde yasayan proje hafizasi (overview/stack/structure/screens/flows/conventions/glossary)\n- Portal: herkese acik feedback formu (/f/slug mantigi, #/portal/:slug)\n- supersedes: reddedilen planin yerine gecen yeni revizyon baglantisi`,
};

for (const [key, content] of Object.entries(kb)) {
  const r = await call("kb_put", { projectId: "3e696d33-830a-40d4-b9bd-247917968d5e", key, content });
  console.log("kb_put:", r.key, r.bytes, "bytes");
}

// ---------- 2) Portal testi görevini arşivle (tam ID çözümle) ----------
const tasks = JSON.parse((await c.callTool({ name: "list_tasks", arguments: {} })).content[0].text);
const portalTest = tasks.tasks.find((x) => x.id.startsWith("60e63921"));
if (portalTest) {
  const upd = await call("update_task", {
    taskId: portalTest.id,
    body: "[portal otomatik dogrulama kaydi - gercek feedback degil]",
    status: "archived",
  });
  console.log("arsiv:", upd.status);
}

// ---------- 3) next_action kontrol ----------
const na = await call("next_action", {});
console.log("NEXT_ACTION:", na.action);

await c.close();
