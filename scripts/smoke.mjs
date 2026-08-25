import { spawn } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import assert from "node:assert";

const ROOT = path.resolve(import.meta.dirname, "..");
const SERVER_ENTRY = path.join(ROOT, "packages", "server", "dist", "index.js");
const PORT = Number(process.env.SMOKE_PORT ?? 3899);
const BASE = `http://localhost:${PORT}`;

const dataDir = mkdtempSync(path.join(os.tmpdir(), "ai-update-mcp-smoke-"));
console.log("data dir:", dataDir);

let serveProc = null;

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

async function startServe() {
  serveProc = spawn(
    process.execPath,
    [SERVER_ENTRY, "serve", "--port", String(PORT), "--data", dataDir],
    { stdio: ["ignore", "ignore", "inherit"] }
  );
  for (let i = 0; i < 50; i++) {
    try {
      const res = await fetch(`${BASE}/api/health`);
      if (res.ok) return;
    } catch {}
    await sleep(200);
  }
  throw new Error("serve baslatilamadi");
}

class McpClient {
  constructor() {
    this.proc = spawn(process.execPath, [SERVER_ENTRY, "mcp", "--data", dataDir], {
      stdio: ["pipe", "pipe", "pipe"],
    });
    this.nextId = 1;
    this.pending = new Map();
    this.buffer = "";
    this.proc.stdout.on("data", (chunk) => this.#onData(chunk));
    this.proc.stderr.on("data", (d) => process.stderr.write("[mcp] " + d));
  }

  #onData(chunk) {
    this.buffer += chunk.toString();
    let idx;
    while ((idx = this.buffer.indexOf("\n")) >= 0) {
      const line = this.buffer.slice(0, idx).trim();
      this.buffer = this.buffer.slice(idx + 1);
      if (!line) continue;
      const msg = JSON.parse(line);
      if (msg.id !== undefined && this.pending.has(msg.id)) {
        const resolve = this.pending.get(msg.id);
        this.pending.delete(msg.id);
        resolve(msg);
      }
    }
  }

  request(method, params) {
    return new Promise((resolve, reject) => {
      const id = this.nextId++;
      const timer = setTimeout(() => reject(new Error(`timeout: ${method}`)), 10000);
      this.pending.set(id, (msg) => {
        clearTimeout(timer);
        resolve(msg);
      });
      this.proc.stdin.write(JSON.stringify({ jsonrpc: "2.0", id, method, params }) + "\n");
    });
  }

  notify(method, params) {
    this.proc.stdin.write(JSON.stringify({ jsonrpc: "2.0", method, params }) + "\n");
  }

  async close() {
    this.proc.stdin.end();
    this.proc.kill();
    await sleep(150);
  }
}

async function initClient(client) {
  const res = await client.request("initialize", {
    protocolVersion: "2025-06-18",
    capabilities: {},
    clientInfo: { name: "smoke-client", version: "0.0.0" },
  });
  assert.equal(res.result.serverInfo.name, "relay", "server adi");
  client.notify("notifications/initialized");
}

async function callTool(client, name, args = {}) {
  const res = await client.request("tools/call", { name, arguments: args });
  return res.result;
}

try {
  // ---------- 1: REST — proje + gorev ----------
  await startServe();
  console.log("✓ serve ayakta");

  const meta = await (await fetch(`${BASE}/api/meta`)).json();
  assert.ok(meta.serverRoot.length > 0, "meta.serverRoot dolu olmali");
  assert.ok(meta.dataDir.includes("store") === false && meta.dataDir.length > 0, "meta.dataDir");
  console.log("✓ /api/meta (serverRoot + dataDir)");

  const project = await (
    await fetch(`${BASE}/api/projects`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: "A Projesi", repoPath: path.join(dataDir, "repo-a") }),
    })
  ).json();

  // idempotent dedup: aynı yolun farklı yazımı MEVCUT projeyi döndürmeli
  const dupProjRes = await fetch(`${BASE}/api/projects`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ name: "A Projesi (tekrar)", repoPath: `${dataDir.replace(/\\/g, "/")}/REPO-A/` }),
  });
  const dupProj = await dupProjRes.json();
  assert.equal(dupProj.id, project.id, "aynı kanonik yol -> aynı proje");
  assert.equal(dupProj.existing, true, "existing:true işareti gelmeli");
  console.log("✓ proje dedup (kanonik repo yolu)");

  const task = await (
    await fetch(`${BASE}/api/tasks`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        projectId: project.id,
        title: "navbar hoşuma gitmedi",
        body: "müşteri feedback'i",
      }),
    })
  ).json();
  assert.equal(task.status, "new");
  const dupTask = await (
    await fetch(`${BASE}/api/tasks`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        projectId: project.id,
        title: "navbar kötü duruyor (kopya rapor)",
      }),
    })
  ).json();

  // ek yukle (1x1 png) + sunum kontrolu
  const TINY_PNG =
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==";
  const attRes = await fetch(`${BASE}/api/tasks/${task.id}/attachments?name=ss.png`, {
    method: "POST",
    headers: { "Content-Type": "image/png" },
    body: Buffer.from(TINY_PNG, "base64"),
  });
  assert.equal(attRes.status, 201, "ek yukleme 201 olmalı");
  const att = await attRes.json();
  const attBytes = await fetch(`${BASE}/api/tasks/${task.id}/attachments/${att.id}`);
  assert.equal(attBytes.status, 200);
  assert.match(attBytes.headers.get("content-type") || "", /png/);
  console.log("✓ ek yüklendi ve doğru mime ile sunuluyor");

  const badTask = await fetch(`${BASE}/api/tasks`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ title: "projessiz" }),
  });
  assert.equal(badTask.status, 400, "projessiz gorev 400 olmali");
  console.log("✓ proje + görev oluşturuldu, doğrulama 400");

  // ---------- 1b: PAT sozlesmesi + yeni uc noktalar ----------
  const keyRes = await fetch(`${BASE}/api/keys`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ label: "smoke-anahtar" }),
  });
  assert.equal(keyRes.status, 201, "anahtar olusturma 201 olmali");
  const createdKey = await keyRes.json();
  assert.match(createdKey.key, /^rk_/, "anahtar rk_ ile baslamali");
  assert.equal(createdKey.label, "smoke-anahtar", "label alinmali");
  const keysList = await (await fetch(`${BASE}/api/keys`)).json();
  const foundKey = keysList.find((k) => k.id === createdKey.id);
  assert.ok(foundKey?.keyPrefix?.startsWith("rk_"), "liste keyPrefix icermeli");
  assert.ok(!("key" in foundKey), "liste tam anahtari SIZDIRMAMALI");
  const prm = await fetch(`${BASE}/.well-known/oauth-protected-resource`);
  assert.equal(prm.status, 200, "PRM dokumu yayinda olmali");
  const refreshProbe = await fetch(`${BASE}/api/auth/refresh`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ refresh_token: "x" }),
  });
  assert.notEqual(refreshProbe.status, 404, "/api/auth/refresh rotasi mevcut olmali");
  console.log("✓ PAT sözleşmesi (label+keyPrefix) · PRM dokümü · refresh rotası");

  // ---------- 2: stdio MCP — plan uretimi ----------
  let client = new McpClient();
  await initClient(client);

  const tools = await client.request("tools/list", {});
  const toolNames = tools.result.tools.map((t) => t.name);
  for (const expected of [
    "list_projects",
    "add_project",
    "list_tasks",
    "add_task",
    "update_task",
    "submit_plan",
    "list_plans",
    "claim_task",
    "report_result",
    "overview",
    "next_action",
    "kb_get",
    "kb_put",
    "prepare_project",
    "analyze_task",
    "whoami",
    "auth_login",
    "auth_poll",
  ]) {
    assert.ok(toolNames.includes(expected), `tool eksik: ${expected}`);
  }
  console.log("✓ 18 araç kayıtlı");

  const who = JSON.parse((await callTool(client, "whoami")).content[0].text);
  assert.equal(who.mode, "local", "yerel modda whoami local demeli");
  assert.equal(who.projects, 1, "whoami proje sayisini gormeli");

  const listedTasks = JSON.parse((await callTool(client, "list_tasks")).content[0].text);
  assert.equal(listedTasks.count, 2, "yeni gorevler gorunmeli");
  assert.equal(listedTasks.tasks[0].project.repoPath, project.repoPath, "list_tasks proje bağlamı gömeli");

  // KB onboarding: kb bosken ilk aksiyon bu olmali
  const naKb = JSON.parse((await callTool(client, "next_action", {})).content[0].text);
  assert.equal(naKb.action, "kb_onboard", "KB bosken ilk aksiyon onboarding olmalı");

  const kbp = JSON.parse(
    (
      await callTool(client, "kb_put", {
        projectId: project.id,
        key: "overview",
        content: "# Test projesi\n- Node tabanlı",
      })
    ).content[0].text
  );
  assert.ok(kbp.path.includes(".relay"), "kb yolu .relay icinde olmalı");

  await callTool(client, "analyze_task", {
    taskId: task.id,
    analysis: "ek1: mobilde navbar taşıyor",
  });

  const naPlan = JSON.parse((await callTool(client, "next_action", {})).content[0].text);
  assert.equal(naPlan.action, "plan");
  assert.equal(naPlan.task.analysis, "ek1: mobilde navbar taşıyor", "analiz pakete gömülmeli");
  assert.ok(naPlan.task.attachments[0]?.absPath, "ek mutlak yolu pakette olmalı");
  console.log("✓ kb_onboard → kb_put → analyze_task → plan paketi zengin");
  console.log("✓ list_tasks cross-process + repoPath gömülü");

  const submitted = JSON.parse(
    (
      await callTool(client, "submit_plan", {
        taskId: task.id,
        title: "Navbar yenileme",
        summary: "sıkışıklık + solukluk çözümü",
        sections: [
          { title: "Gelen Feedback", body: "menü sıkışık, renkler sönük" },
          { title: "Çözüm Yaklaşımı", body: "gap artır, kontrast yükselt" },
        ],
        affectedFiles: ["src/Navbar.tsx"],
        mergedTaskIds: [dupTask.id],
      })
    ).content[0].text
  );
  const planV1 = submitted.plan;
  assert.ok(planV1.id);
  assert.deepEqual(planV1.mergedTaskIds, [dupTask.id], "merge kaydedilmeli");

  const tasksAfterMerge = await (await fetch(`${BASE}/api/tasks`)).json();
  assert.equal(
    tasksAfterMerge.find((t) => t.id === dupTask.id).status,
    "archived",
    "birleştirilen görev arşivlenmeli"
  );

  const earlyClaim = await callTool(client, "claim_task", { planId: planV1.id });
  assert.equal(earlyClaim.isError, true, "onaysız claim hata vermeli");
  console.log("✓ submit_plan → taslak; onaysız claim reddedildi");

  // taslak insan incelemesinde: ajana yapilacak is yok
  let na = JSON.parse((await callTool(client, "next_action")).content[0].text);
  assert.equal(na.action, "done", "taslak beklerken ajan isine devam etmemeli");

  // ---------- 3: REST — insan reddi (+ sebep) ----------
  const rejectRes = await fetch(`${BASE}/api/plans/${planV1.id}/transition`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ to: "rejected" }),
  });
  assert.equal(rejectRes.status, 400, "sebepsiz red 400 olmalı");
  const rejectedPlan = await (
    await fetch(`${BASE}/api/plans/${planV1.id}/transition`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ to: "rejected", reason: "Mobilde çalışmaz, sadece CSS'i düzelt bileşeni değiştirme" }),
    })
  ).json();
  assert.match(rejectedPlan.rejectionReason, /CSS/, "red sebebi kaydedilmeli");
  console.log("✓ sebepsiz red engellendi; sebebli red kaydedildi");

  // ---------- 4: stdio MCP — revizyon döngüsü ----------
  const rejectedList = JSON.parse(
    (await callTool(client, "list_plans", { status: "rejected" })).content[0].text
  );
  assert.match(rejectedList.plans[0].rejectionReason, /CSS/, "ajan red sebebini okuyabilmeli");

  const v2 = JSON.parse(
    (
      await callTool(client, "submit_plan", {
        taskId: task.id,
        title: "Navbar CSS düzeltmesi (yalnız stil)",
        summary: "yalnızca gap ve renk değişkenleri",
        sections: [{ title: "Çözüm Yaklaşımı", body: "nav.css içinde gap 12→20px, kontrast düzeltmesi" }],
        supersedesPlanId: planV1.id,
      })
    ).content[0].text
  );
  assert.equal(v2.plan.supersedesPlanId, planV1.id, "revizyon zinciri kurulmalı");
  console.log("✓ ajan red sebebini okudu, supersedes ile yeni taslak verdi");

  // ---------- 5: REST — onay + korumalar ----------
  const approve = await fetch(`${BASE}/api/plans/${v2.plan.id}/transition`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ to: "approved" }),
  });
  assert.equal(approve.status, 200);

  na = JSON.parse((await callTool(client, "next_action")).content[0].text);
  assert.equal(na.action, "apply", "onay sonrasi next_action=apply olmali");
  assert.equal(na.planId, v2.plan.id);

  const restInProgress = await fetch(`${BASE}/api/plans/${v2.plan.id}/transition`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ to: "in_progress" }),
  });
  assert.equal(restInProgress.status, 400, "REST üzerinden in_progress yasak olmalı (insan onay kapısı)");
  console.log("✓ onay verildi; next_action=apply; REST in_progress engellendi");

  await client.close();

  // ---------- 6: stdio MCP — uygulama ----------
  client = new McpClient();
  await initClient(client);

  const claimed = JSON.parse(
    (await callTool(client, "claim_task", { planId: v2.plan.id })).content[0].text
  );
  assert.equal(claimed.plan.status, "in_progress");
  assert.equal(claimed.project.repoPath, project.repoPath, "claim yanıtı repoyu içermeli");
  assert.match(claimed.guidance, /Implement the plan inside/, "yönlendirme metni");
  console.log("✓ claim_task → in_progress (proje+repo bağlamıyla)");

  const ov = JSON.parse((await callTool(client, "overview")).content[0].text);
  assert.equal(ov.projects[0].inProgressPlans, 1, "overview sürüyor sayısını görmeli");
  console.log("✓ overview kompakt sayıları veriyor");

  await callTool(client, "report_result", {
    planId: v2.plan.id,
    outcome: "done",
    summary: "CSS düzeltildi",
    changedFiles: ["src/styles/nav.css"],
    testsRun: ["npm test ✓"],
  });
  console.log("✓ report_result → done");

  na = JSON.parse((await callTool(client, "next_action")).content[0].text);
  assert.equal(na.action, "done", "her şey bitince next_action=done olmalı");
  console.log("✓ next_action döngüsü kapanıyor (done)");

  await client.close();

  // ---------- 7: son durum kontrolleri ----------
  const donePlans = await (await fetch(`${BASE}/api/plans?status=done`)).json();
  assert.equal(donePlans.length, 1);

  const tasksNow = await (await fetch(`${BASE}/api/tasks`)).json();
  const mainTask = tasksNow.find((t) => t.id === task.id);
  assert.equal(mainTask.status, "done", "görev otomatik 'done' olmalı");

  const projectsNow = await (await fetch(`${BASE}/api/projects`)).json();
  assert.equal(projectsNow.length, 1);
  console.log("✓ görev otomatik tamamlandı; proje/görev/plan tutarlı");

  // ---------- 8: OAuth 2.1 E2E ----------
  {
    const { randomBytes, createHash } = await import("node:crypto");

    const reg = await fetch(`${BASE}/api/oauth/register`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ client_name: "smoke-cli", redirect_uris: ["http://127.0.0.1:8765/callback"] }),
    });
    assert.equal(reg.status, 201, "DCR 201 olmalı");
    const client = await reg.json();
    assert.ok(client.client_id.startsWith("rc_"), "client_id rc_ ile başlamalı");

    const verifier = randomBytes(48).toString("base64url");
    const challenge = createHash("sha256").update(verifier).digest("base64url");

    const appr = await fetch(`${BASE}/api/oauth/authorize/approve`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${createdKey.key}` },
      body: JSON.stringify({
        client_id: client.client_id,
        redirect_uri: "http://127.0.0.1:8765/callback",
        code_challenge: challenge,
        state: "st-1",
      }),
    });
    assert.equal(appr.status, 200, "onay 200 olmalı");
    const { redirect } = await appr.json();
    const code = new URL(redirect).searchParams.get("code");
    assert.ok(code && new URL(redirect).searchParams.get("state") === "st-1", "code+state dönmeli");

    const tok = await fetch(`${BASE}/api/oauth/token`, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        grant_type: "authorization_code",
        code,
        client_id: client.client_id,
        redirect_uri: "http://127.0.0.1:8765/callback",
        code_verifier: verifier,
      }),
    });
    assert.equal(tok.status, 200);
    const tokens = await tok.json();
    assert.equal(tokens.access_token.split(".").length, 3, "access token JWT şeklinde olmalı");
    assert.equal(tokens.scope, "relay:use");

    const mcpRes = await fetch(`${BASE}/mcp`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json, text/event-stream",
        Authorization: `Bearer ${tokens.access_token}`,
      },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name: "whoami", arguments: {} } }),
    });
    const raw = await mcpRes.text();
    const dataLine = raw.split("\n").find((l) => l.startsWith("data:"));
    const payload = JSON.parse(dataLine ? dataLine.replace(/^data:\s*/, "") : raw);
    const who = JSON.parse(payload.result?.content?.[0]?.text ?? "{}");
    assert.equal(who.mode, "account-scoped", "JWT ile hesap kapsamı açılmalı");
    console.log("✓ OAuth: DCR → onay → code exchange → JWT'li MCP çağrısı");

    const rot = await fetch(`${BASE}/api/oauth/token`, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ grant_type: "refresh_token", refresh_token: tokens.refresh_token, client_id: client.client_id }),
    });
    assert.equal(rot.status, 200, "ilk rotasyon 200 olmalı");
    const rt2 = await rot.json();

    const reuse = await fetch(`${BASE}/api/oauth/token`, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ grant_type: "refresh_token", refresh_token: tokens.refresh_token, client_id: client.client_id }),
    });
    assert.equal(reuse.status, 400, "eski refresh reuse invalid_grant olmalı");

    const after = await fetch(`${BASE}/api/oauth/token`, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ grant_type: "refresh_token", refresh_token: rt2.refresh_token, client_id: client.client_id }),
    });
    assert.equal(after.status, 400, "reuse sonrası aile iptal edilmeli");
    console.log("✓ OAuth refresh rotasyonu + reuse'te aile iptali");
  }

  console.log("\nSMOKE TEST BAŞARILI ✔");
} finally {
  if (serveProc) serveProc.kill();
  await sleep(200);
  try {
    rmSync(dataDir, { recursive: true, force: true });
  } catch {}
}
