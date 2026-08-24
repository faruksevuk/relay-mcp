import { useEffect, useState } from "react";
import { AGENT_REGISTRY } from "@relay/shared";
import type { AgentDef } from "@relay/shared";
import { api } from "../api";
import type { Meta } from "../api";
import { CopyButton } from "../components/Modal";

import { useT } from "../i18n";

const toPosix = (p: string) => p.replace(/\\/g, "/");
const NL = String.fromCharCode(10);

function mcpConfigFor(agent: AgentDef, meta: Meta): string {
  const entry = `${toPosix(meta.serverRoot)}/packages/server/dist/index.js`;
  const data = toPosix(meta.dataDir);
  if (agent.mcpFormat === "toml") {
    return `[mcp_servers.relay]\ncommand = "node"\nargs = ["${entry}", "mcp", "--data", "${data}"]`;
  }
  const block =
    agent.id === "opencode"
      ? {
          $schema: "https://opencode.ai/config.json",
          mcp: {
            relay: {
              type: "local" as const,
              command: ["node", entry, "mcp", "--data", data],
            },
          },
        }
      : { mcpServers: { relay: { command: "node", args: [entry, "mcp", "--data", data] } } };
  return JSON.stringify(block, null, 2);
}

const COMMAND_SOURCES: Record<string, string> = {
  md: "/commands/relay.md",
  prompts: "/commands/relay.md",
  toml: "/commands/antigravity/relay.toml",
};

export function Settings() {
  const [t] = useT();
  const [meta, setMeta] = useState<Meta | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [commandMd, setCommandMd] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [scheduleRaw, setScheduleRaw] = useState("");
  const [schedules, setSchedules] = useState<{ id: string; raw: string; days: number[]; times: string[] }[]>([]);
  const [schedErr, setSchedErr] = useState<string | null>(null);
  const [schedDays, setSchedDays] = useState<number[]>([]);
  const [schedTimes, setSchedTimes] = useState<string[]>([]);
  const normTime = (h: number) => `${String(h).padStart(2, "0")}:00`;
  const [roles, setRoles] = useState<{
    planner?: { agentId: string; extraArgs?: string[] };
    apply?: { agentId: string; extraArgs?: string[] };
  }>({});
  const [triggers, setTriggers] = useState<{ feedbackAdded?: boolean }>({});
  const [auditRows, setAuditRows] = useState<{ id: string; ts: string; actor: string; action: string; summary: string }[]>([]);

  useEffect(() => {
    api
      .meta()
      .then(setMeta)
      .catch((e) => setError(String(e)));
    for (const src of Object.values(COMMAND_SOURCES)) {
      if (commandMd[src]) continue;
      fetch(src)
        .then((r) => (r.ok ? r.text() : ""))
        .then((t) => setCommandMd((prev) => ({ ...prev, [src]: t })))
        .catch(() => {});
    }
    fetch("/api/audit?limit=30")
      .then((r) => (r.ok ? r.json() : []))
      .then((rows) => setAuditRows(rows))
      .catch(() => {});
    fetch("/api/config")
      .then((r) => (r.ok ? r.json() : null))
      .then((cfg) => {
        if (!cfg) return;
        setSchedules(cfg.schedules ?? []);
        setRoles(cfg.roles ?? {});
        setTriggers(cfg.triggers ?? {});
      })
      .catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (error) {
    return (
      <div className="page">
        <h1>Ayarlar</h1>
        <div className="error-banner">Sunucu bilgisi alınamadı: {error}</div>
      </div>
    );
  }

  const agent = AGENT_REGISTRY.find((a) => a.id === selected) ?? null;

  return (
    <div className="page">
      <div className="page-head">
        <div>
          <h1>Ayarlar</h1>
          <p className="muted">
            Bir ajan seç — kurulum dosyası ve <code>/relay</code> komutunu nereye koyacağın açılır.
          </p>
        </div>
      </div>

      {/* ---- ajan logo grid ---- */}
      <div className="agent-grid">
        {AGENT_REGISTRY.map((a) => (
          <button
            key={a.id}
            className={`agent-tile${selected === a.id ? " selected" : ""}`}
            onClick={() => setSelected(selected === a.id ? null : a.id)}
          >
            {a.logoFile ? (
              <img className="agent-logo" src={a.logoFile} alt={a.name} loading="lazy" />
            ) : (
              <span className="agent-icon">{a.icon}</span>
            )}
            <span className="agent-name">{a.name}</span>
            <span className={`agent-tag ${a.commandPath ? "full" : "mcp-only"}`}>
              {a.commandPath ? "MCP + /relay" : "yalnız MCP"}
            </span>
          </button>
        ))}
      </div>

      {/* ---- secilen ajana ait detay ---- */}
      {agent && meta && (
        <section className="settings-section status-card">
          <h3>
            {agent.icon} {agent.name}
          </h3>

          <h4>Kurulum Promptu (yapıştır → ajan kendisi kursun)</h4>
          <p className="muted small">
            Aşağıdaki promptu kopyalayıp yeni bir {agent.name} oturumuna yapıştır; config dosyasını
            ajan kendisi düzenler. Hesap gerekmez.
          </p>
          {(() => {
            const entry = `${toPosix(meta.serverRoot)}/packages/server/dist/index.js`;
            const data = toPosix(meta.dataDir);
            const NL2 = String.fromCharCode(10);
            const jsonCfg = JSON.stringify(
              {
                mcpServers: {
                  relay: { command: "node", args: [entry, "mcp", "--data", data] },
                },
              },
              null,
              2
            );
            const tomlCfg =
              `[mcp_servers.relay]` + NL2 + `command = "node"` + NL2 + `args = ["${entry}", "mcp", "--data", "${data}"]`;
            const cfg = agent.mcpFormat === "toml" ? tomlCfg : jsonCfg;
            const prompt =
              `Aşağıdaki MCP sunucusunu ${agent.name} kurulumuma ekle ve overview aracıyla çalıştığını doğrula.` +
              NL2 +
              NL2 +
              "Config:" +
              NL2 +
              cfg;
            return (
              <>
                <pre>
                  <code>{prompt}</code>
                </pre>
                <div className="row end">
                  <CopyButton text={prompt} />
                </div>
              </>
            );
          })()}

          <h4 style={{ marginTop: 18 }}>MCP bağlantısı</h4>
          <p className="muted small mono">{agent.mcpConfigPath}</p>
          <pre>
            <code>{mcpConfigFor(agent, meta)}</code>
          </pre>
          <div className="row end">
            <CopyButton text={mcpConfigFor(agent, meta)} />
          </div>

          {agent.commandFormat && agent.commandPath && (
            <>
              <h4 style={{ marginTop: 18 }}>/relay komutu</h4>
              <p className="muted small mono">{agent.commandPath}</p>
              {(() => {
                const content = commandMd[COMMAND_SOURCES[agent.commandFormat!]] ?? "";
                return content ? (
                  <>
                    <details>
                      <summary className="muted small">dosya içeriğini gör</summary>
                      <pre>
                        <code>{content}</code>
                      </pre>
                    </details>
                    <div className="row end">
                      <CopyButton text={content} />
                    </div>
                  </>
                ) : (
                  <p className="muted small">İçerik yüklenemedi — kaynak: commands/relay.md</p>
                );
              })()}
            </>
          )}

          {agent.headlessCmd && (
            <p className="alt-cmd">
              <span className="chip">headless (worker için)</span>{" "}
              <code className="mono small">{agent.headlessCmd}</code>
            </p>
          )}
        </section>
      )}

      <section className="settings-section">
        <h2>{t("settings.scheduleTitle")}</h2>
        <p className="muted">{t("settings.scheduleHint")}</p>

        <div
          className="card"
          style={{ marginBottom: 14, display: "flex", alignItems: "center", gap: 12, cursor: "pointer" }}
          onClick={() => {
            const next = !(triggers.feedbackAdded ?? false);
            setTriggers({ feedbackAdded: next });
            fetch("/api/config/triggers", {
              method: "PUT",
              headers: { "Content-Type": "application/json; charset=utf-8" },
              body: JSON.stringify({ feedbackAdded: next }),
            });
          }}
        >
          <span className={`badge ${triggers.feedbackAdded ? "b-done" : "b-draft"}`}>
            {triggers.feedbackAdded ? "AÇIK" : "KAPALI"}
          </span>
          <span>
            <strong>Feedback gelir gelmez işleme al</strong>
            <br />
            <span className="muted small">Yeni görev düştüğünde 5 sn içinde planlama dalgası tetiklenir.</span>
          </span>
        </div>

        {/* --- görsel seçici: gün çipleri + saat slotları --- */}
        <div className="kb-row" style={{ marginTop: 12 }}>
          {["Pzt", "Sal", "Çar", "Per", "Cum", "Cmt", "Paz"].map((label, i) => {
            const day = i === 6 ? 0 : i + 1;
            const on = schedDays.includes(day);
            return (
              <button
                key={day}
                type="button"
                className={`day-chip${on ? " on" : ""}`}
                onClick={() =>
                  setSchedDays(on ? schedDays.filter((d) => d !== day) : [...schedDays, day])
                }
              >
                {label}
              </button>
            );
          })}
          <button
            type="button"
            className={`time-slot${schedDays.length === 7 ? " on" : ""}`}
            onClick={() => setSchedDays(schedDays.length === 7 ? [] : [0, 1, 2, 3, 4, 5, 6])}
          >
            her gün
          </button>
        </div>
        <div className="time-grid">
          {Array.from({ length: 24 }, (_, h) => normTime(h)).map((tm) => {
            const on = schedTimes.includes(tm);
            return (
              <button
                key={tm}
                type="button"
                className={`time-slot${on ? " on" : ""}`}
                onClick={() =>
                  setSchedTimes(on ? schedTimes.filter((x) => x !== tm) : [...schedTimes, tm].sort())
                }
              >
                {tm}
              </button>
            );
          })}
        </div>
        <div className="row" style={{ marginTop: 10 }}>
          <button
            className="btn primary small"
            disabled={schedDays.length === 0 || schedTimes.length === 0}
            onClick={() => {
              const dayNames = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"];
              const raw = `${schedDays.map((d) => dayNames[d]).join(",")} at ${schedTimes.join(", ")}`;
              fetch("/api/schedules", {
                method: "POST",
                headers: { "Content-Type": "application/json; charset=utf-8" },
                body: JSON.stringify({ raw }),
              })
                .then(async (r) => {
                  if (!r.ok) throw new Error(await r.text());
                  setSchedErr(null);
                  setSchedules(await (await fetch("/api/schedules")).json());
                  setSchedDays([]);
                  setSchedTimes([]);
                })
                .catch((e) => setSchedErr(String(e)));
            }}
          >
            {t("settings.scheduleAdd")}
          </button>
        </div>

        {/* --- serbest yazim (ileri) --- */}
        <details style={{ marginTop: 12 }}>
          <summary className="muted small">serbest metin (ileri)</summary>
          <div className="row" style={{ marginTop: 8 }}>
            <input
              style={{ flex: 1, minWidth: 260 }}
              value={scheduleRaw}
              onChange={(e) => setScheduleRaw(e.target.value)}
              placeholder={t("settings.schedulePh")}
            />
            <button
              className="btn primary small"
              onClick={() =>
                fetch("/api/schedules", {
                  method: "POST",
                  headers: { "Content-Type": "application/json; charset=utf-8" },
                  body: JSON.stringify({ raw: scheduleRaw }),
                })
                  .then(async (r) => {
                    if (!r.ok) throw new Error(await r.text());
                    setSchedErr(null);
                    setScheduleRaw("");
                    setSchedules(await (await fetch("/api/schedules")).json());
                  })
                  .catch((e) => setSchedErr(String(e)))
              }
            >
              {t("settings.scheduleAdd")}
            </button>
          </div>
        </details>
        {schedErr && <div className="error-banner">{schedErr}</div>}
        {schedules.length > 0 && (
          <div className="cards" style={{ marginTop: 12 }}>
            {schedules.map((s) => (
              <div key={s.id} className="card">
                <div className="card-top">
                  <span className="mono small">{s.raw}</span>
                  <button
                    className="btn small danger ghost"
                    onClick={() =>
                      void fetch(`/api/schedules/${s.id}`, { method: "DELETE" }).then(() =>
                        setSchedules((prev) => prev.filter((x) => x.id !== s.id))
                      )
                    }
                  >
                    Sil
                  </button>
                </div>
                <p className="muted small mono">
                  günler: {s.days.join(",")} · saatler: {s.times.join(", ")}
                </p>
              </div>
            ))}
          </div>
        )}
      </section>

      <section className="settings-section">
        <h2>Roller ve modeller</h2>
        <p className="muted">
          Bu ayar CLI komutuyla yapılır: <strong>/relay-model</strong>. Örn.{" "}
          <code>/relay-model planner opus</code> veya{" "}
          <code>/relay-model apply codex gpt-5-mini</code>. Temizlemek için{" "}
          <code>/relay-model clear</code>. Aşağıda güncel atama görünür.
        </p>
        {(() => {
          const fmt = (role?: { agentId: string; extraArgs?: string[] }) =>
            role
              ? `${role.agentId}${role.extraArgs?.length ? " " + role.extraArgs.join(" ") : ""}`
              : "(atanmadı — tek ajan modu)";
          return (
            <div className="row" style={{ alignItems: "center", gap: 12 }}>
              <span className="chip">planner: {fmt(roles.planner)}</span>
              <span className="chip">apply: {fmt(roles.apply)}</span>
              {(roles.planner || roles.apply) && (
                <button
                  className="btn small ghost"
                  onClick={() =>
                    void fetch("/api/config/roles", {
                      method: "PUT",
                      headers: { "Content-Type": "application/json; charset=utf-8" },
                      body: JSON.stringify({ roles: {} }),
                    }).then(() => setRoles({}))
                  }
                >
                  Temizle
                </button>
              )}
            </div>
          );
        })()}
        <p className="hint">Değişiklikleri /relay-model komutu yapar; zamanlayıcı da bu rolleri kullanır.</p>
      </section>

      <section className="settings-section">
        <h2>Komutlar</h2>
        <p className="muted">
          Ajan oturumunda yazdığın slash komutları. Dosyalar <code>commands/</code> altında;
          kopyalamak için ilgili ajanı seç (yukarıdaki grid).
        </p>
        <table className="kv" style={{ marginTop: 10 }}>
          <tbody>
            <tr><td><code>/relay</code></td><td>Tüm akışı koştur: planla → onaylanmışları uygula → bildir</td></tr>
            <tr><td><code>/relay-prepare</code></td><td>Proje kaydet + hafızasını oluştur (<code>/relay-prepare this</code> = bulunduğun klasör)</td></tr>
            <tr><td><code>/relay-status</code></td><td>Sadece durum raporu — hiçbir iş yapmaz</td></tr>
            <tr><td><code>/relay-schedule</code></td><td>Zamanlama yönetimi (aşağıdaki panel ile aynı yer)</td></tr>
            <tr><td><code>/relay-model</code></td><td>Planner/apply rollerine ajan+model ata (örn. planner=opus, apply=mini)</td></tr>
          </tbody>
        </table>
        <p className="hint">
          Varsayılan: rol atanmamışsa /relay'i yazdığın CLI ve model her şeyi yapar. Roller{" "}
          <code>/relay-model</code> ile config.json'a yazılır; zamanlayıcı da bu rolleri kullanır.
        </p>
      </section>

      <section className="settings-section">
        <h2>Mevcut roller</h2>
        {(() => {
          const r = roles;
          const fmt = (role?: { agentId: string; extraArgs?: string[] }) =>
            role ? `${role.agentId}${role.extraArgs?.length ? " " + role.extraArgs.join(" ") : ""}` : "(atanmadı — tek ajan modu)";
          return (
            <div className="row" style={{ alignItems: "center", gap: 12 }}>
              <span className="chip">planner: {fmt(r.planner)}</span>
              <span className="chip">apply: {fmt(r.apply)}</span>
              {(r.planner || r.apply) && (
                <button
                  className="btn small ghost"
                  onClick={() =>
                    void fetch("/api/config/roles", {
                      method: "PUT",
                      headers: { "Content-Type": "application/json; charset=utf-8" },
                      body: JSON.stringify({ roles: {} }),
                    })
                  }
                >
                  Temizle
                </button>
              )}
            </div>
          );
        })()}
        <p className="hint">Değiştirmek için CLI'da /relay-model komutunu kullan.</p>
      </section>

      <section className="settings-section">
      <section className="settings-section">
        <h2>Audit · Son hareketler</h2>
        <div className="card" style={{ padding: 10 }}>
          {auditRows.length === 0 && <p className="muted small">Kayıt yok.</p>}
          {auditRows.map((a) => (
            <div key={a.id} className="audit-row">
              <span className={`badge ${a.actor === "human" ? "b-approved" : a.actor === "agent" ? "b-in_progress" : "b-archived"}`}>
                {a.actor}
              </span>
              <span style={{ flex: 1 }}>{a.summary}</span>
              <span className="muted small mono">{new Date(a.ts).toLocaleString("tr-TR")}</span>
            </div>
          ))}
        </div>
      </section>
        <h2>Sunucu</h2>
        {meta && (
          <table className="kv">
            <tbody>
              <tr><td>Sürüm</td><td>v{meta.version}</td></tr>
              <tr><td>Web UI / API</td><td><code>http://localhost:{meta.port}</code></td></tr>
              <tr><td>MCP (HTTP, stateless)</td><td><code>{meta.httpMcpUrl}</code></td></tr>
              <tr><td>Sunucu kökü</td><td><code>{toPosix(meta.serverRoot)}</code></td></tr>
              <tr><td>Veri dizini</td><td><code>{toPosix(meta.dataDir)}</code> — tüm ajanlar AYNI dizine bakmalı</td></tr>
            </tbody>
          </table>
        )}
      </section>

      <section className="settings-section">
        <h2>Kullanım Akışı</h2>
        <ol className="flow-ol">
          <li>Panodan (veya ajana <code>add_task</code>'la) proje altına ham feedback düş.</li>
          <li>Ajana de: <em>"Relay'deki yeni görevleri incele ve plan üret"</em>.</li>
          <li>Pano → İnceleme: oku/düzenle; <strong>Onayla</strong> veya <strong>Reddet (+sebep)</strong>.</li>
          <li>Ajana de: <em>"onaylı planı uygula"</em> — ya da hepsini tek komutta: <strong>/relay</strong>.</li>
        </ol>
      </section>
    </div>
  );
}
