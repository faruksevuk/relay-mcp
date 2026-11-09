import { useState } from "react";
import { AGENT_REGISTRY } from "@relay/shared";
import { navigate } from "../router";
import { getSession } from "../session";
import { CopyButton } from "../components/Modal";
import { toast } from "../components/Toast";
import {
  generateAllInOnePrompt,
  getAgentDeepLink,
  downloadAgentConfigFile,
} from "../utils/setupPrompts";
import { useT } from "../i18n";
import { AgentMark } from "../components/BrandMarks";
import {
  IconInbox, IconSparkle, IconCheckCircle, IconRocket, IconBolt, IconArrowRight,
  IconCheck, IconExternal, IconFolder, IconDownload,
} from "../components/icons";

const TR = {
  heroTitle: ["Ham feedback'ten çalışan koda,", "tek komut."],
  heroSub1: "Çoklu proje geliştirenler için: Dağınık kullanıcı isteklerini ve hata bildirimlerini AI ajanları için yüksek isabetli planlara çevirir.",
  heroSub2: "Proje mimariniz ve kodunuz merkezi sunucularda değil, yalnızca yerel reponuzda (.relay/memory/) güvende kalır. Planı sen onaylarsın, ajan uygular.",
  ctaConnect: "Ajanını bağla",
  ctaBoard: "Panoyu gör",
  trust: "Yerel Proje Hafızası · Protokol Seviyesinde Onay Kapısı · 18 MCP Aracı · 7+ Ajan Desteği",
  pipeline: [
    ["01", "Ham Feedback Düş", "Müşteri sözü, ekran görüntüsü veya tek cümle — ham haliyle proje altına."],
    ["02", "AI Yorumlar & Planlar", "Ajan yerel .relay/memory hafızasını ve kodu okur; ham metni doğrulanmış teknik plana çevirir."],
    ["03", "Sen Onayla", "Planı düzenle ya da reddet (+sebep → AI revize eder). Onaysız kod değişikliği protokol seviyesinde imkansız."],
    ["04", "AI Uygular & Doğrular", "Onaylı plan yerel repoda uygulanır; değişen dosyalar ve test çıktıları panoya düşer."],
  ] as [string, string, string][],
  channelsTitle: "Feedback nereden gelirse gelsin",
  channelsSub: "Üç giriş kanalı, tek yapılandırılmış iş akışı:",
  channels: [
    ["Pano", "Ekibin elle eklediği görevler; kaynak etiketiyle ayrılır.", "Pano"],
    ["Müşteri Portalı", "Projene özel herkese açık link: kategori seçimi, ekran görüntüsü sürükle-bırak, hoşgeldin mesajı.", "Rehberde gör"],
    ["Webhook & API", "Zapier/Make/WhatsApp köprüleri için imzalı /api/hooks ucu; source alanı kanalı taşır.", ""],
  ] as [string, string, string][],
  demoTitle: "Panoyu deneyimle",
  demoChip: "etkileşimli demo — onayla butonuna bas",
  demoRejectHint: "Demo: red sebebini yaz, AI revize ederdi",
  demoApprovedEmpty: "Onaylandı — ajan üstlendi.",
  cols: ["Görevler", "Plan · İnceleme", "Uygulama", "Tamamlananlar"] as string[],
  dTaskTitle: "Karanlık modda buton kontrastı zayıf",
  dTaskBody: "WCAG AA standardına çekilmeli.",
  dPlanTitle: "Kontrast optimizasyonu",
  dPlanBody: "--accent WCAG AA 4.5:1'e çekilecek.",
  dVerify: "Doğrulama",
  dVerifyNote: "styles.css okundu; mevcut oran 3.1:1 ölçüldü.",
  dApprove: "Onayla",
  dReject: "Reddet",
  dRunning: "Cursor repoda çalışıyor…",
  dOldTitle: "Navbar responsive mobil menü",
  logosTitle: "Tüm popüler AI geliştirme araçlarıyla doğrudan entegre",
  setupTitle: "Kurulum: bir prompt, iki adım",
  setupSub1: "Ajanını seç; promptu sohbete yapıştır. Ajan MCP bağlantısını kendisi kurar,",
  setupSub2: "kuralını yazar ve bağlantıyı doğrular.",
  termSetupLabel: "kurulum promptu (MCP + /relay)",
  termSetupHint: "# Sağ üstteki kopyala ile promptu al,\n# ajanının sohbetine yapıştır.\n# Ajan bağlantıyı kurar ve onay linkini gösterir.",
  termRunLabel: "ajan oturumunda çalıştır",
  compareTitle: "Eski Jira'dan farkı",
  compareHead: ["", "Geleneksel Jira", "Relay"] as string[],
  compareRows: [
    ["Görev açma", "Hantal formlar, zorunlu alanlar", "Ham metin + ekran görüntüsü, sıfır sürtünme"],
    ["Planlama", "Günlerce manuel dokümantasyon", "AI proje hafızasından beslenen doğrulanmış plan"],
    ["Uygulama", "Bilet IDE'de elle açılır", "Onaylı plan ajan tarafından repoda uygulanır"],
    ["Proje hafızası & Gizlilik", "Merkezi DB'de saklanan bayat wiki'ler", "Sunucuda değil, yerel repoda Git ile versiyonlanan .relay/memory"],
  ] as [string, string, string][],
  ctaTitle: "Kontrolü elden bırakmadan hızlan",
  ctaSub: "İlk projeni ekle, ajanını bağla, ilk /relay'i koştur.",
  ctaGo: "Panoya git",
  ctaRegister: "Ücretsiz başla",
  ctaGuide: "Rehberi oku",
};

const EN = {
  heroTitle: ["From raw feedback", "to shipped code — one command."],
  heroSub1: "For multi-project developers: Turns scattered user requests and bug reports into high-precision plans for AI agents.",
  heroSub2: "Your codebase architecture and secrets stay 100% private in your local repo (.relay/memory/). You approve, agent ships.",
  ctaConnect: "Connect your agent",
  ctaBoard: "Open board",
  trust: "Local Project Memory · Protocol-Level Approval Gate · 18 MCP Tools · 7+ Agent Integrations",
  pipeline: [
    ["01", "Drop Raw Feedback", "User quotes, screenshots, one-liners — land raw under the project."],
    ["02", "AI Interprets & Plans", "Agent reads local .relay/memory and actual code; turns raw text into a verified technical plan."],
    ["03", "You Approve", "Edit or reject (+reason → AI revises). Unauthorized code changes are blocked at protocol level."],
    ["04", "AI Ships & Verifies", "Approved plans run in the local repo; verified files and test outputs land back on the board."],
  ] as [string, string, string][],
  channelsTitle: "Wherever feedback comes from",
  channelsSub: "Three intake channels, one structured workflow:",
  channels: [
    ["Board", "Tasks added by your team, tagged by source.", "Board"],
    ["Customer Portal", "Per-project public link: categories, drag-and-drop screenshots, welcome message.", "See in guide"],
    ["Webhook & API", "Signed /api/hooks endpoint for Zapier/Make/WhatsApp bridges; source field carries the channel.", ""],
  ] as [string, string, string][],
  demoTitle: "Try the board",
  demoChip: "interactive demo — press approve",
  demoRejectHint: "Demo: you would write a rejection reason here",
  demoApprovedEmpty: "Approved — the agent claimed it.",
  cols: ["Tasks", "Plan · Review", "In Flight", "Completed"] as string[],
  dTaskTitle: "Dark-mode button contrast is too low",
  dTaskBody: "Should meet WCAG AA.",
  dPlanTitle: "Contrast optimization",
  dPlanBody: "Raise --accent to WCAG AA 4.5:1.",
  dVerify: "Verification",
  dVerifyNote: "Read styles.css; measured ratio 3.1:1.",
  dApprove: "Approve",
  dReject: "Reject",
  dRunning: "Cursor is working in the repo…",
  dOldTitle: "Navbar mobile menu responsiveness",
  logosTitle: "Directly integrated with every popular AI coding tool",
  setupTitle: "Setup: one prompt, two steps",
  setupSub1: "Pick an agent and paste the prompt into its chat. It connects MCP itself, installs the",
  setupSub2: "rule, and verifies the connection.",
  termSetupLabel: "setup prompt (MCP + /relay)",
  termSetupHint: "# Copy the prompt with the button above,\n# paste it into your agent's chat.\n# The agent connects and shows the approval link.",
  termRunLabel: "run in agent session",
  compareTitle: "How it beats legacy Jira",
  compareHead: ["", "Legacy Jira", "Relay"] as string[],
  compareRows: [
    ["Opening tasks", "Heavy forms, required fields", "Raw text + screenshot, zero friction"],
    ["Planning", "Days of manual documentation", "Verified plan grounded in local project memory"],
    ["Implementation", "Ticket opened manually in IDE", "Approved plan applied by the agent in-repo"],
    ["Project Memory & Privacy", "Stale wikis stored in central SaaS DB", ".relay/memory kept in your repo and versioned with Git, not on our servers"],
  ] as [string, string, string][],
  ctaTitle: "Move faster without losing control",
  ctaSub: "Add your first project, connect an agent, run your first /relay.",
  ctaGo: "Go to board",
  ctaRegister: "Start free",
  ctaGuide: "Read the guide",
};

const PIPE_ICONS = [IconInbox, IconSparkle, IconCheckCircle, IconRocket];

export function Landing() {
  const session = getSession();
  const [, lang] = useT();
  const C = lang === "en" ? EN : TR;
  const st = (en: string, tr: string) => ({ new: lang === "en" ? en : tr });
  const taskLabels = st("New", "Yeni");
  const draftLabels = { draft: lang === "en" ? "Draft" : "Taslak" };
  const progLabels = { in_progress: lang === "en" ? "Running" : "Sürüyor" };
  const doneLabels = { done: lang === "en" ? "Done" : "Bitti" };

  const [selectedAgent, setSelectedAgent] = useState("cursor");
  const currentAgent = AGENT_REGISTRY.find((a) => a.id === selectedAgent) ?? AGENT_REGISTRY[0];
  const setupPrompt = generateAllInOnePrompt(currentAgent, localStorage.getItem("relay_active_key") ?? "", lang === "en" ? "en" : "tr");

  return (
    <div className="page wide">
      {/* ---- hero ---- */}
      <section className="landing-hero">
        <h1>{C.heroTitle[0]}<br />{C.heroTitle[1]}</h1>
        <p className="sub">
          {C.heroSub1}{" "}
          <strong style={{ color: "var(--ink)" }}>{C.heroSub2}</strong>
        </p>
        <div className="row">
          <button className="btn primary lg" onClick={() => document.getElementById("kurulum")?.scrollIntoView({ behavior: "smooth" })}>
            {C.ctaConnect} <IconArrowRight size={16} />
          </button>
          <button className="btn secondary lg" onClick={() => navigate("board")}>{C.ctaBoard}</button>
        </div>
        <div className="hero-trust"><IconCheckCircle size={14} />{C.trust}</div>
      </section>

      {/* ---- pipeline ---- */}
      <section className="pipeline" aria-label={lang === "en" ? "How it works" : "Nasıl çalışır"}>
        {C.pipeline.map(([no, title, desc]) => {
          const Ic = PIPE_ICONS[Number(no) - 1];
          return (
            <div className="pipe-node" key={no}>
              <div className="pipe-step row" style={{ gap: 6 }}>{Ic && <Ic size={15} />}{no}</div>
              <h3>{title}</h3>
              <p>{desc}</p>
            </div>
          );
        })}
      </section>

      {/* ---- kanallar (portal dahil) ---- */}
      <section style={{ margin: "48px 0 0" }}>
        <h2 style={{ fontSize: 19, fontWeight: 650 }}>{C.channelsTitle}</h2>
        <p className="muted" style={{ marginBottom: 14 }}>{C.channelsSub}</p>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))", gap: 12 }}>
          {C.channels.map(([t2, d, link], i) => (
            <div className="card" key={t2}>
              <div className="row" style={{ marginBottom: 6 }}>
                {[<IconFolder size={15} key="a" />, <IconExternal size={15} key="b" />, <IconBolt size={15} key="c" />][i]}
                <strong style={{ fontSize: 14 }}>{t2}</strong>
              </div>
              <p className="hint">{d}</p>
              {link && (
                <a className="btn ghost sm" style={{ marginTop: 10 }} href={i === 1 ? "#/guide" : "#/board"}>{link}</a>
              )}
            </div>
          ))}
        </div>
      </section>

      {/* ---- canlı demo ---- */}
      <section style={{ margin: "56px 0 0" }}>
        <div className="row" style={{ justifyContent: "space-between", marginBottom: 14 }}>
          <h2 style={{ fontSize: 19, fontWeight: 650 }}>{C.demoTitle}</h2>
          <span className="chip">{C.demoChip}</span>
        </div>
        <DemoBoard C={C} taskLabels={taskLabels} draftLabels={draftLabels} progLabels={progLabels} doneLabels={doneLabels} />
      </section>

      {/* ---- kurulum & ajan seçimi ---- */}
      <section id="kurulum" style={{ margin: "72px 0 0", scrollMarginTop: 80 }}>
        <div style={{ textAlign: "center", marginBottom: 20 }}>
          <h2 style={{ fontSize: 24, fontWeight: 700, marginBottom: 6 }}>{C.setupTitle}</h2>
          <p className="muted" style={{ maxWidth: "64ch", margin: "0 auto 16px", fontSize: 14 }}>
            {C.setupSub1} <code>/relay</code> {C.setupSub2}
          </p>
          <p className="muted small" style={{ marginBottom: 12, fontWeight: 600 }}>{C.logosTitle}</p>
          <div className="logo-bar" style={{ justifyContent: "center", gap: 8 }}>
            {AGENT_REGISTRY.map((a) => (
              <button
                key={a.id}
                className={`agent-pill-badge${selectedAgent === a.id ? " active" : ""}`}
                onClick={() => setSelectedAgent(a.id)}
                title={`${a.name} kurulumunu göster`}
              >
                <AgentMark id={a.id} size={22} />
                <span>{a.name}</span>
              </button>
            ))}
          </div>
        </div>

        {/* Full-width Setup Box */}
        <div className="card" style={{ width: "100%", padding: "16px 20px" }}>
          <div className="row" style={{ justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 12, marginBottom: 14 }}>
            <div>
              <h3 style={{ margin: 0, fontSize: 15, fontWeight: 650 }}>
                {lang === "en" ? `Connect ${currentAgent.name}` : `${currentAgent.name} ile Bağlan`}
              </h3>
              <p className="hint" style={{ margin: "3px 0 0", fontSize: 12.5 }}>
                {lang === "en"
                  ? "Choose the fastest method for your workflow:"
                  : "Çalışma şeklinize göre en uygun yöntemi seçin:"}
              </p>
            </div>
            <div className="row" style={{ gap: 8, alignItems: "center" }}>
              {getAgentDeepLink(currentAgent, localStorage.getItem("relay_active_key") ?? "") && (
                <a
                  href={getAgentDeepLink(currentAgent, localStorage.getItem("relay_active_key") ?? "")!.url}
                  className="btn primary"
                  style={{ textDecoration: "none" }}
                  title={`${getAgentDeepLink(currentAgent, localStorage.getItem("relay_active_key") ?? "")!.appName} uygulamasında doğrudan aç ve onayla`}
                >
                  <IconSparkle size={14} />
                  <span>
                    {lang === "en"
                      ? `Open in ${getAgentDeepLink(currentAgent, localStorage.getItem("relay_active_key") ?? "")!.appName}`
                      : getAgentDeepLink(currentAgent, localStorage.getItem("relay_active_key") ?? "")!.label}
                  </span>
                </a>
              )}
              <button
                type="button"
                className="btn ghost"
                onClick={() => downloadAgentConfigFile(currentAgent, localStorage.getItem("relay_active_key") ?? "")}
                title={lang === "en" ? "Download configuration file" : "Konfigürasyon dosyasını indir"}
              >
                <IconDownload size={14} />
                <span>{currentAgent.mcpFormat === "toml" ? "config.toml İndir" : "mcp.json İndir"}</span>
              </button>
            </div>
          </div>

          <div style={{ background: "var(--bg-card-2)", padding: "12px 14px", borderRadius: "var(--r-md)", border: "1px solid var(--border)" }}>
            <div className="row" style={{ justifyContent: "space-between", marginBottom: 6 }}>
              <span style={{ fontSize: 13, fontWeight: 650, color: "var(--ink)" }}>
                {lang === "en" ? "⚡ Terminal CLI install (Fastest):" : "⚡ Terminalden tek komutla kurulum (En Hızlı):"}
              </span>
              <CopyButton text={`npx relay connect ${currentAgent.id}`} />
            </div>
            <code style={{ fontSize: 13, wordBreak: "break-all" }}>{`npx relay connect ${currentAgent.id}`}</code>
          </div>
        </div>

        {/* Full-width Terminal prompts */}
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(340px, 1fr))", gap: 16, marginTop: 16, width: "100%" }}>
          <div className="term">
            <TermBar label={`${currentAgent.name} — ${C.termSetupLabel}`} text={setupPrompt} />
            <pre>{C.termSetupHint}</pre>
            <a className="btn ghost sm" style={{ margin: "0 14px 12px" }} href="#/guide">{C.ctaGuide}</a>
          </div>
          <div className="term">
            <TermBar label={C.termRunLabel} text="/relay" />
            <pre>{`/relay\n\n# loop: overview → next_action → … → done`}</pre>
          </div>
        </div>
      </section>

      {/* ---- karşılaştırma ---- */}
      <section style={{ margin: "72px 0 8px" }}>
        <h2 style={{ fontSize: 22, fontWeight: 650, marginBottom: 16 }}>{C.compareTitle}</h2>
        <div className="card" style={{ padding: 0, overflow: "hidden" }}>
          <table className="compare">
            <thead><tr>{C.compareHead.map((h, i) => <th key={i}>{h}</th>)}</tr></thead>
            <tbody>
              {C.compareRows.map(([f, jira, relay]) => (
                <tr key={f}>
                  <td style={{ fontWeight: 600 }}>{f}</td>
                  <td className="x">{jira}</td>
                  <td className="y"><IconCheck size={15} />{relay}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* ---- kapanış ---- */}
      <section className="panel" style={{ margin: "64px 0 0", textAlign: "center", padding: "44px 24px", background: "var(--accent-soft)", borderColor: "transparent" }}>
        <IconBolt size={22} style={{ color: "var(--accent)", marginBottom: 12 }} />
        <h2 style={{ fontSize: 21, fontWeight: 650, marginBottom: 6 }}>{C.ctaTitle}</h2>
        <p className="muted" style={{ maxWidth: "52ch", margin: "0 auto 20px" }}>{C.ctaSub}</p>
        <div className="row" style={{ justifyContent: "center" }}>
          {session ? (
            <button className="btn primary lg" onClick={() => navigate("board")}>{C.ctaGo}</button>
          ) : (
            <button className="btn primary lg" onClick={() => navigate("register")}>{C.ctaRegister}</button>
          )}
          <button className="btn secondary lg" onClick={() => navigate("guide")}>{C.ctaGuide}</button>
        </div>
      </section>
    </div>
  );
}

function TermBar({ label, text }: { label: string; text: string }) {
  return (
    <div className="term-bar">
      <span className="term-dot" /><span className="term-dot" /><span className="term-dot" />
      <span className="t">{label}</span>
      <CopyButton text={text} />
    </div>
  );
}

function DemoBoard({
  C, taskLabels, draftLabels, progLabels, doneLabels,
}: {
  C: typeof TR;
  taskLabels: Record<string, string>;
  draftLabels: Record<string, string>;
  progLabels: Record<string, string>;
  doneLabels: Record<string, string>;
}) {
  const [approved, setApproved] = useState(false);

  const cards: React.ReactNode[] = [];
  // kolon içerikleri sırayla: tasks / review / apply / done
  cards.push(
    <div className="panel" style={{ padding: 14 }} key="c0">
      <div className="col-head"><IconInbox size={14} /><h2>{C.cols[0]}</h2><span className="count">1</span></div>
      <div className="cards" style={{ marginTop: 10 }}>
        <div className="card">
          <div className="card-top"><span className="badge b-new"><span className="dot" />{taskLabels.new}</span></div>
          <strong style={{ fontSize: 13 }}>{C.dTaskTitle}</strong>
          <p className="card-body">{C.dTaskBody}</p>
        </div>
      </div>
    </div>
  );
  cards.push(
    <div className="panel" style={{ padding: 14 }} key="c1">
      <div className="col-head"><IconSparkle size={14} /><h2>{C.cols[1]}</h2><span className="count">{approved ? 0 : 1}</span></div>
      <div className="cards" style={{ marginTop: 10 }}>
        {approved ? (
          <p className="empty small" style={{ padding: "18px 6px" }}>{C.demoApprovedEmpty}</p>
        ) : (
          <div className="card">
            <div className="card-top"><span className="badge b-draft"><span className="dot" />{draftLabels.draft}</span><span className="chip accent">2</span></div>
            <strong style={{ fontSize: 13 }}>{C.dPlanTitle}</strong>
            <p className="card-body">{C.dPlanBody}</p>
            <details className="sections"><summary>{C.dVerify}</summary>
              <div className="plan-section"><p>{C.dVerifyNote}</p></div>
            </details>
            <div className="tcard-actions">
              <button className="btn primary sm" onClick={() => setApproved(true)}><IconCheck size={13} /> {C.dApprove}</button>
              <button className="btn danger sm" onClick={() => toast(C.demoRejectHint)}>{C.dReject}</button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
  cards.push(
    <div className="panel" style={{ padding: 14 }} key="c2">
      <div className="col-head"><IconRocket size={14} /><h2>{C.cols[2]}</h2><span className="count">{approved ? 1 : 0}</span></div>
      <div className="cards" style={{ marginTop: 10 }}>
        {approved && (
          <div className="card" style={{ animation: "pageIn .3s var(--e-out)" }}>
            <div className="card-top"><span className="badge b-in_progress"><span className="dot" />{progLabels.in_progress}</span></div>
            <strong style={{ fontSize: 13 }}>{C.dPlanTitle}</strong>
            <p className="card-body">{C.dRunning}</p>
          </div>
        )}
      </div>
    </div>
  );
  cards.push(
    <div className="panel" style={{ padding: 14 }} key="c3">
      <div className="col-head"><IconCheckCircle size={14} /><h2>{C.cols[3]}</h2><span className="count">{approved ? 2 : 1}</span></div>
      <div className="cards" style={{ marginTop: 10 }}>
        {approved && (
          <div className="card" style={{ animation: "pageIn .3s var(--e-out) .1s both" }}>
            <div className="card-top"><span className="badge b-done"><span className="dot" />{doneLabels.done}</span></div>
            <strong style={{ fontSize: 13 }}>{C.dPlanTitle}</strong>
            <ul className="result-files"><li>src/styles/tokens.css</li></ul>
            <p className="hint">✓ build · ✓ smoke</p>
          </div>
        )}
        <div className="card" style={{ opacity: 0.75 }}>
          <div className="card-top"><span className="badge b-done"><span className="dot" />{doneLabels.done}</span></div>
          <strong style={{ fontSize: 13 }}>{C.dOldTitle}</strong>
        </div>
      </div>
    </div>
  );

  return <div className="demo-board">{cards}</div>;
}
