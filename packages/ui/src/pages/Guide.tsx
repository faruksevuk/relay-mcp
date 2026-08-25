import { useEffect, useState } from "react";
import { AGENT_REGISTRY } from "@relay/shared";
import { CopyButton } from "../components/Modal";
import { getSession } from "../session";
import { navigate } from "../router";
import { api } from "../api";
import type { Project } from "@relay/shared";
import {
  generateAllInOnePrompt,
  getAgentDeepLink,
  downloadAgentConfigFile,
} from "../utils/setupPrompts";
import { toast } from "../components/Toast";
import { AgentMark } from "../components/BrandMarks";
import { useT } from "../i18n";
import {
  IconBolt, IconInbox, IconSparkle, IconCheckCircle, IconRocket,
  IconKey, IconFolder, IconGear, IconDownload,
} from "../components/icons";

const COMMANDS = [
  { cmd: "/relay", desc: "Tam döngü: plan bekleyenleri planlar, reddedilenleri revize eder, onaylıları repoda uygular.", usage: "/relay" },
  { cmd: "/relay-prepare", desc: "Bulunduğun repoyu Relay'e kaydeder ve .relay/kb proje hafızasını üretir.", usage: "/relay-prepare this" },
  { cmd: "/relay-status", desc: "Projelerdeki açık görev, taslak ve onay durumlarının anlık özeti.", usage: "/relay-status" },
];

const PLAYBOOKS = [
  ["Feedback geldiğinde", "Müşteri mesajını veya ekran görüntüsünü panoya '+ Yeni Görev' olarak ekle — ya da müşteri portalı linkini paylaş. Ajan görsel ekleri kendisi okur."],
  ["Plan incelemesinde", "Ajan bölümlü bir taslak sunar: gelen feedback, anlamlandırma, çözüm yaklaşımı, doğrulama. Beğenmediysen red sebebini net yaz; AI bu sebeple revize eder."],
  ["Onaydan sonra", "Onayladığın an ajan 'claim_task' ile işi üstlenir, repoda uygula, testlerini koşar ve sonucu panoya yazar."],
  ["Müşteri Portalı", "Projeler sayfasından portala aç: herkese özel link paylaş (kategori + Ctrl+V ekran görüntüsü destekli). Gelen her bildirim otomatik görev olur."],
] as const;

export function Guide() {
  const [t, lang] = useT();
  const L = lang === "en";
  const playbooks = L
    ? [
        ["When feedback arrives", "Paste the customer message or screenshot as '+ New Task' on the board — or share the customer portal link. The agent reads image attachments itself."],
        ["Reviewing a plan", "The agent submits a sectioned draft: incoming feedback, interpretation, approach, verification. If it misses, write a crisp rejection reason — the AI revises from it."],
        ["After approval", "The moment you approve, the agent claims the task, applies it in-repo, runs tests and reports back to the board."],
        ["Customer Portal", "Enable it from Projects: share a public link (categories + Ctrl+V screenshots). Every submission becomes a task automatically."],
      ] as const
    : PLAYBOOKS;
  const commands = L
    ? [
        { cmd: "/relay", desc: "Full cycle: plan pending tasks, revise rejected ones, apply approved plans in-repo.", usage: "/relay" },
        { cmd: "/relay-prepare", desc: "Register the current repo into Relay and build its .relay/kb project memory.", usage: "/relay-prepare this" },
        { cmd: "/relay-status", desc: "Instant summary of open tasks, drafts and approvals across projects.", usage: "/relay-status" },
      ]
    : COMMANDS;
  const session = getSession();
  const [tab, setTab] = useState<"setup" | "flow" | "commands" | "tools">("setup");
  const [selectedAgent, setSelectedAgent] = useState("cursor");
  const [projects, setProjects] = useState<Project[]>([]);
  const [activeKey, setActiveKey] = useState(() => localStorage.getItem("relay_active_key") ?? "");

  useEffect(() => {
    api.projects().then(setProjects).catch(() => {});
  }, []);

  const generateQuickKey = () => {
    api
      .createKey("Hızlı Kurulum Anahtarı")
      .then((res) => {
        if (!res.key) return;
        setActiveKey(res.key);
        localStorage.setItem("relay_active_key", res.key);
        toast("Anahtar oluşturuldu — prompta gömüldü", "ok");
      })
      .catch((e) => toast(String(e), "err"));
  };

  const agent = AGENT_REGISTRY.find((a) => a.id === selectedAgent) ?? AGENT_REGISTRY[0];
  const prompt = generateAllInOnePrompt(agent, activeKey, lang === "en" ? "en" : "tr");

  return (
    <div className="page wide">
      <header className="page-head">
        <div>
          <h1>{t("guide.title")}</h1>
          <p className="sub">{t("guide.sub")}</p>
        </div>
      </header>

      {/* onboarding durumu */}
      {session && (
        <div className="panel" style={{ marginBottom: 28, display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(230px, 1fr))", gap: 12 }}>
          <div style={{ display: "flex", gap: 10, alignItems: "flex-start" }}>
            <IconFolder size={16} style={{ color: projects.length ? "var(--ok)" : "var(--ink-4)", marginTop: 2 }} />
            <div>
              <strong style={{ fontSize: 13.5 }}>{t("guide.state.projects")}</strong>
              <p className="hint">{projects.length > 0 ? `${projects.length} proje tanımlı.` : "Henüz repo eklenmedi."}</p>
            </div>
          </div>
          <div style={{ display: "flex", gap: 10, alignItems: "flex-start" }}>
            <IconKey size={16} style={{ color: activeKey ? "var(--ok)" : "var(--ink-4)", marginTop: 2 }} />
            <div>
              <strong style={{ fontSize: 13.5 }}>{t("guide.state.key")}</strong>
              <p className="hint">{activeKey ? t("guide.state.keyReady") : t("guide.state.keyMissing")}</p>
              {!activeKey && (
                <button className="btn primary sm" style={{ marginTop: 6 }} onClick={generateQuickKey}>
                  {t("guide.state.keyGen")}
                </button>
              )}
            </div>
          </div>
          <div style={{ display: "flex", gap: 10, alignItems: "flex-start" }}>
            <IconCheckCircle size={16} style={{ color: "var(--ink-4)", marginTop: 2 }} />
            <div>
              <strong style={{ fontSize: 13.5 }}>{t("guide.state.relay")}</strong>
              <p className="hint">{t("guide.state.relayD")}</p>
            </div>
          </div>
        </div>
      )}

      <nav className="tabs" role="tablist">
        <button role="tab" aria-selected={tab === "setup"} className={`tab${tab === "setup" ? " on" : ""}`} onClick={() => setTab("setup")}>{t("guide.tab.setup")}</button>
        <button role="tab" aria-selected={tab === "flow"} className={`tab${tab === "flow" ? " on" : ""}`} onClick={() => setTab("flow")}>{t("guide.tab.flow")}</button>
        <button role="tab" aria-selected={tab === "commands"} className={`tab${tab === "commands" ? " on" : ""}`} onClick={() => setTab("commands")}>{t("guide.tab.commands")}</button>
        <button role="tab" aria-selected={tab === "tools"} className={`tab${tab === "tools" ? " on" : ""}`} onClick={() => setTab("tools")}>{t("guide.tab.tools")}</button>
      </nav>

      {tab === "setup" && (
        <>
          <div className="agent-grid" style={{ maxWidth: 780 }}>
            {AGENT_REGISTRY.map((a) => (
              <button key={a.id} className={`agent-tile${selectedAgent === a.id ? " selected" : ""}`} onClick={() => setSelectedAgent(a.id)}>
                <AgentMark id={a.id} size={36} />
                <span className="agent-name">{a.name}</span>
              </button>
            ))}
          </div>
          <div style={{ marginTop: 18 }}>
            {/* 1-Click Action Bar */}
            <div className="card" style={{ marginBottom: 14, padding: "14px 16px" }}>
              <div className="row" style={{ justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 10, marginBottom: 12 }}>
                <div>
                  <h4 style={{ margin: 0, fontSize: 14 }}>
                    {L ? `Connect ${agent.name}` : `${agent.name} ile Bağlan`}
                  </h4>
                  <p className="hint" style={{ margin: "2px 0 0", fontSize: 12 }}>
                    {L
                      ? "Choose the fastest method for your workflow:"
                      : "Çalışma şeklinize göre en uygun yöntemi seçin:"}
                  </p>
                </div>
                <div className="row" style={{ gap: 8, alignItems: "center" }}>
                  {getAgentDeepLink(agent, activeKey) && (
                    <a
                      href={getAgentDeepLink(agent, activeKey)!.url}
                      className="btn primary"
                      style={{ textDecoration: "none" }}
                      title={`${getAgentDeepLink(agent, activeKey)!.appName} uygulamasında doğrudan aç ve onayla`}
                    >
                      <IconSparkle size={14} />
                      <span>
                        {L
                          ? `Open in ${getAgentDeepLink(agent, activeKey)!.appName}`
                          : getAgentDeepLink(agent, activeKey)!.label}
                      </span>
                    </a>
                  )}
                  <button
                    type="button"
                    className="btn ghost"
                    onClick={() => downloadAgentConfigFile(agent, activeKey)}
                    title={L ? "Download configuration file" : "Konfigürasyon dosyasını indir"}
                  >
                    <IconDownload size={14} />
                    <span>{agent.mcpFormat === "toml" ? "config.toml İndir" : "mcp.json İndir"}</span>
                  </button>
                </div>
              </div>

              {/* Method 1: One-Line CLI */}
              <div style={{ background: "var(--bg-card-2)", padding: "10px 12px", borderRadius: "var(--r-md)", border: "1px solid var(--border)" }}>
                <div className="row" style={{ justifyContent: "space-between", marginBottom: 6 }}>
                  <span style={{ fontSize: 12.5, fontWeight: 650, color: "var(--ink)" }}>
                    {L ? "⚡ One-line CLI install (Fastest)" : "⚡ Terminalden Tek Satır Kurulum (Önerilen)"}
                  </span>
                  <CopyButton
                    text={
                      activeKey
                        ? `npx relay connect ${agent.id} --key ${activeKey}`
                        : `npx relay connect ${agent.id}`
                    }
                  />
                </div>
                <code style={{ fontSize: 12.5, wordBreak: "break-all" }}>
                  {activeKey
                    ? `npx relay connect ${agent.id} --key ${activeKey}`
                    : `npx relay connect ${agent.id}`}
                </code>
                <p className="hint" style={{ marginTop: 6, fontSize: 11.5 }}>
                  {L
                    ? "Safe merge with backup + automatically writes global /relay skill."
                    : "Mevcut ayarlarınızı bozmadan (.bak yedekli) birleştirir ve global /relay yeteneğini yükler."}
                </p>
              </div>
            </div>

            {/* Method 2: Manual Config / In-Chat Prompt */}
            <details className="card" style={{ padding: "10px 14px" }}>
              <summary style={{ cursor: "pointer", fontSize: 13, fontWeight: 600, color: "var(--ink-2)" }}>
                {L ? "Alternative: Manual JSON / Chat setup prompt" : "Alternatif: Manuel JSON veya Sohbet Kurulum Promptu"}
              </summary>
              <div className="term" style={{ marginTop: 12 }}>
                <div className="term-bar">
                  <span className="term-dot" /><span className="term-dot" /><span className="term-dot" />
                  <span className="t">
                    {L
                      ? `Chat setup prompt (${agent.name})`
                      : `Sohbet kurulum promptu (${agent.name})`}
                  </span>
                  <CopyButton text={prompt} />
                </div>
                <pre>{prompt}</pre>
              </div>
            </details>
          </div>
        </>
      )}

      {tab === "flow" && (
        <div style={{ display: "grid", gap: 10 }}>
          {PLAYBOOKS.map(([title, desc], i) => (
            <div className="card playbook" key={title}>
              <span className="playbook-num">{i + 1}</span>
              <div>
                <h3 style={{ fontSize: 14.5, fontWeight: 650, marginBottom: 4 }}>{title}</h3>
                <p style={{ color: "var(--ink-2)", fontSize: 13.5, lineHeight: 1.55 }}>{desc}</p>
              </div>
            </div>
          ))}
          <div className="card playbook">
            <span className="playbook-num"><IconBolt size={14} /></span>
            <div>
              <h3 style={{ fontSize: 14.5, fontWeight: 650, marginBottom: 4 }}>Tek komutla tümü</h3>
              <p style={{ color: "var(--ink-2)", fontSize: 13.5 }}>
                <code>/relay</code> yaz: ajan <code>overview</code> ile haritayı görür, iş olan her proje için{" "}
                <code>next_action</code> döngüsünü koşturur, bitince tablo halinde raporlar.
              </p>
            </div>
          </div>
        </div>
      )}

      {tab === "commands" && (
        <div className="cards" style={{ maxWidth: 720 }}>
          {commands.map((c) => (
            <div className="card row" key={c.cmd} style={{ justifyContent: "space-between" }}>
              <div>
                <code style={{ fontSize: 13.5, fontWeight: 700 }}>{c.cmd}</code>
                <p className="muted small" style={{ marginTop: 5, maxWidth: "48ch" }}>{c.desc}</p>
              </div>
              <CopyButton text={c.usage} />
            </div>
          ))}
          <p className="hint">/relay-schedule ve /relay-model yalnızca yerel workers modunda anlam taşır (D-024).</p>
        </div>
      )}

      {tab === "tools" && (
        <div className="tools-grid">
          {(L
            ? [
                ["overview", "Compact per-project counters of open work — minimum tokens"],
                ["next_action", "One prioritized work package; the agent loop follows it"],
                ["list_tasks", "Raw tasks with embedded repo paths"],
                ["analyze_task", "Cache a one-time interpretation of a task/screenshot"],
                ["submit_plan", "Submit the sectioned solution plan for human approval"],
                ["claim_task", "Claims only approved plans (the approval gate)"],
                ["report_result", "Reports outcome, changed files and test output"],
                ["whoami", "Connection/account sanity check — first call after setup"],
              ]
            : [
                ["overview", "Tüm projelerdeki açık iş sayaçları — minimum token"],
                ["next_action", "Önceliklendirilmiş tek iş paketi; ajan döngüsü bunu izler"],
                ["list_tasks", "Ham görevler + gömülü repo yolları"],
                ["analyze_task", "Görev/görsel yorumunu tek seferlik önbelleğe alır"],
                ["submit_plan", "Bölümlü çözüm planını insan onayına sunar"],
                ["claim_task", "Yalnızca onaylı planı üstlenir (onay kapısı)"],
                ["report_result", "Sonuç, değişen dosyalar ve test çıktılarını bildirir"],
                ["whoami", "Bağlantı/hesap teyidi — kurulum sonrası ilk çağrı"],
              ]
          ).map(([n, d]) => (
            <div className="tool-item" key={n}>
              <span className="n">{n}</span>
              <p className="d">{d}</p>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
