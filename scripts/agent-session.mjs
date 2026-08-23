// Ornek MCP istemcisi: bir AI ajaninin bu sunucuya nasil baglanip
// list_projects/list_tasks/submit_plan cagirdigini gosterir.
//
// Kullanim:
//   node scripts/agent-session.mjs                          -> projeleri ve gorevleri listele
//   node scripts/agent-session.mjs submit '<plan-json>'     -> plan taslagi gonder
import process from "node:process";
import { existsSync, readFileSync } from "node:fs";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";

const dataDir = process.env.RELAY_DATA_DIR ?? "D:/repos/ai-update-mcp/.data";

const transport = new StdioClientTransport({
  command: "node",
  args: ["packages/server/dist/index.js", "mcp", "--data", dataDir],
});
const client = new Client({ name: "example-agent", version: "0.2.0" });
await client.connect(transport);
console.error(`[ajan] MCP baglantisi kuruldu (${dataDir})`);

try {
  const projects = await client.callTool({ name: "list_projects", arguments: {} });
  console.log("=== PROJELER ===");
  console.log(projects.content[0].text);

  const tasks = await client.callTool({ name: "list_tasks", arguments: {} });
  console.log("=== PLAN BEKLEYEN GOREVLER ===");
  console.log(tasks.content[0].text);

  if (process.argv[2] === "status") {
    for (const status of ["draft", "rejected", "approved", "in_progress", "done", "failed"]) {
      const res = JSON.parse(
        (await client.callTool({ name: "list_plans", arguments: { status } })).content[0].text
      );
      if (res.count > 0) {
        console.log(`--- ${status} (${res.count}) ---`);
        for (const p of res.plans) {
          console.log(`* [${p.id.slice(0, 8)}] ${p.title}`);
          if (p.rejectionReason) console.log(`    red sebebi: ${p.rejectionReason}`);
          if (p.result) console.log(`    sonuc: ${p.result.summary} | dosyalar: ${p.result.changedFiles.join(", ")}`);
        }
      }
    }
    const all = JSON.parse(
      (await client.callTool({ name: "list_tasks", arguments: {} })).content[0].text
    );
    void all;
  }

  if (process.argv[2] === "submit") {
    const arg = process.argv[3];
    if (!arg) throw new Error("submit icin plan json'i arguman veya dosya yolu ver");
    const raw = existsSync(arg) ? readFileSync(arg, "utf8") : arg;
    const payload = JSON.parse(raw);
    console.error(`[ajan] submit_plan gonderiliyor: ${payload.title}`);
    const res = await client.callTool({ name: "submit_plan", arguments: payload });
    console.log("=== SUBMIT_PLAN YANITI ===");
    console.log(res.content[0].text);
  }

  if (process.argv[2] === "claim") {
    const planId = process.argv[3];
    if (!planId) throw new Error("kullanim: claim <planId>");
    const res = await client.callTool({ name: "claim_task", arguments: { planId } });
    console.log("=== CLAIM_TASK YANITI ===");
    console.log(res.content[0].text);
  }

  if (process.argv[2] === "report") {
    const [planId, outcome, summary, filesArg, testsArg] = process.argv.slice(3);
    if (!planId || !outcome || !summary) {
      throw new Error('kullanim: report <planId> <done|failed> "<ozet>" ["dosya1,dosya2"] ["test1,test2"]');
    }
    const split = (s) => (s ? s.split(",").map((x) => x.trim()).filter(Boolean) : []);
    const res = await client.callTool({
      name: "report_result",
      arguments: {
        planId,
        outcome,
        summary,
        changedFiles: split(filesArg),
        testsRun: split(testsArg),
      },
    });
    console.log("=== REPORT_RESULT YANITI ===");
    console.log(res.content[0].text);
  }
} finally {
  await client.close();
}
