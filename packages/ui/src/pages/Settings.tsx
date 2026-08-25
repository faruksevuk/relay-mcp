import { useEffect, useState } from "react";
import { AGENT_REGISTRY } from "@relay/shared";
import type { AgentDef } from "@relay/shared";
import { api } from "../api";
import type { ApiKeyRow, AuditRow, RolesState } from "../api";
import { CopyButton, Modal } from "../components/Modal";
import { getSession } from "../session";
import { useT } from "../i18n";
import {
  generateAllInOnePrompt,
  getAgentDeepLink,
  downloadAgentConfigFile,
  getAgentConfigContent,
} from "../utils/setupPrompts";
import { toast } from "../components/Toast";
import {
  IconKey,
  IconAlert,
  IconCheckCircle,
  IconSparkle,
  IconDownload,
  IconExternal,
} from "../components/icons";
import { AgentMark } from "../components/BrandMarks";

const COMMAND_SOURCES: Record<string, string> = {
  md: "/commands/relay.md",
  prompts: "/commands/relay.md",
  toml: "/commands/antigravity/relay.toml",
};

export function Settings() {
  const session = getSession();
  const [t, lang] = useT();
  const [selected, setSelected] = useState<string | null>("cursor");
  const [error, setError] = useState<string | null>(null);
  const [apiKeys, setApiKeys] = useState<ApiKeyRow[]>([]);
  const [newKeyName, setNewKeyName] = useState("");
  const [createdKey, setCreatedKey] = useState<string | null>(null);
  const [deletingAccount, setDeletingAccount] = useState(false);
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [roles, setRoles] = useState<RolesState>({});
  const [auditRows, setAuditRows] = useState<AuditRow[]>([]);
  const [connections, setConnections] = useState<{ client_id: string; client_name: string; created_at: string }[]>([]);
  const [commandMd, setCommandMd] = useState<Record<string, string>>({});

  const loadKeys = () => {
    api.keys().then(setApiKeys).catch(() => {});
  };

  useEffect(() => {
    for (const src of Object.values(COMMAND_SOURCES)) {
      fetch(src)
        .then((r) => (r.ok ? r.text() : ""))
        .then((t) => setCommandMd((prev) => ({ ...prev, [src]: t })))
        .catch(() => {});
    }
    api.audit(20).then(setAuditRows).catch(() => {});
    api.getConfig().then((cfg) => cfg && setRoles(cfg.roles ?? {})).catch(() => {});
    api.oauthConnections().then(setConnections).catch(() => {});
    loadKeys();
  }, []);

  const createApiKey = () => {
    if (!newKeyName.trim()) return;
    api
      .createKey(newKeyName)
      .then((res) => {
        if (res.key) {
          setCreatedKey(res.key);
          localStorage.setItem("relay_active_key", res.key);
          toast("Anahtar oluşturuldu", "ok");
        }
        setNewKeyName("");
        loadKeys();
      })
      .catch((e) => toast(String(e), "err"));
  };

  const revokeApiKey = (id: string) => {
    api.deleteKey(id).then(loadKeys).catch((e) => setError(String(e)));
  };

  const handleLogout = () => {
    localStorage.removeItem("relay-session");
    window.location.hash = "";
    window.location.reload();
  };

  const handleDeleteAccount = async () => {
    setDeletingAccount(true);
    try {
      await api.deleteAccount();
    } catch {
      // sunucu hatasında bile yerel oturum temizlenir
    } finally {
      localStorage.removeItem("relay-session");
      localStorage.removeItem("relay_active_key");
      window.location.hash = "";
      window.location.reload();
    }
  };

  const agent: AgentDef | undefined = AGENT_REGISTRY.find((a) => a.id === selected);
  const prompt = agent ? generateAllInOnePrompt(agent, createdKey ?? localStorage.getItem("relay_active_key") ?? "", lang === "en" ? "en" : "tr") : "";

  return (
    <div className="page">
      <header className="page-head">
        <div>
          <h1>{t("nav.settings")}</h1>
        </div>
      </header>

      {error && <div className="banner error" role="alert">{error}</div>}

      {/* ---- ajan kurulumu ---- */}
      <section className="settings-section">
        <h2>{t("settings.agentTitle")}</h2>
        <p className="sec-sub">{t("settings.agentSub")}</p>
        <div className="agent-grid" style={{ maxWidth: 720 }}>
          {AGENT_REGISTRY.map((a) => (
            <button key={a.id} className={`agent-tile${selected === a.id ? " selected" : ""}`} onClick={() => setSelected(selected === a.id ? null : a.id)}>
              <AgentMark id={a.id} size={36} />
              <span className="agent-name">{a.name}</span>
            </button>
          ))}
        </div>

        {agent && (
          <div style={{ marginTop: 16 }}>
            {/* 1-Click Action Bar */}
            <div className="card" style={{ marginBottom: 14, padding: "14px 16px" }}>
              <div className="row" style={{ justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 10, marginBottom: 12 }}>
                <div>
                  <h4 style={{ margin: 0, fontSize: 14 }}>
                    {lang === "en" ? `Connect ${agent.name}` : `${agent.name} ile Bağlan`}
                  </h4>
                  <p className="hint" style={{ margin: "2px 0 0", fontSize: 12 }}>
                    {lang === "en"
                      ? "Choose the fastest method for your workflow:"
                      : "Çalışma şeklinize göre en uygun yöntemi seçin:"}
                  </p>
                </div>
                <div className="row" style={{ gap: 8, alignItems: "center" }}>
                  {getAgentDeepLink(agent, createdKey ?? localStorage.getItem("relay_active_key") ?? "") && (
                    <a
                      href={getAgentDeepLink(agent, createdKey ?? localStorage.getItem("relay_active_key") ?? "")!.url}
                      className="btn primary"
                      style={{ textDecoration: "none" }}
                      title={`${getAgentDeepLink(agent, createdKey ?? localStorage.getItem("relay_active_key") ?? "")!.appName} uygulamasında doğrudan aç ve onayla`}
                    >
                      <IconSparkle size={14} />
                      <span>
                        {lang === "en"
                          ? `Open in ${getAgentDeepLink(agent, createdKey ?? localStorage.getItem("relay_active_key") ?? "")!.appName}`
                          : getAgentDeepLink(agent, createdKey ?? localStorage.getItem("relay_active_key") ?? "")!.label}
                      </span>
                    </a>
                  )}
                  <button
                    type="button"
                    className="btn ghost"
                    onClick={() => downloadAgentConfigFile(agent, createdKey ?? localStorage.getItem("relay_active_key") ?? "")}
                    title={lang === "en" ? "Download configuration file" : "Konfigürasyon dosyasını indir"}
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
                    {lang === "en" ? "⚡ One-line CLI install (Fastest)" : "⚡ Terminalden Tek Satır Kurulum (Önerilen)"}
                  </span>
                  <CopyButton
                    text={
                      (createdKey ?? localStorage.getItem("relay_active_key"))
                        ? `npx relay connect ${agent.id} --key ${createdKey ?? localStorage.getItem("relay_active_key")}`
                        : `npx relay connect ${agent.id}`
                    }
                  />
                </div>
                <code style={{ fontSize: 12.5, wordBreak: "break-all" }}>
                  {(createdKey ?? localStorage.getItem("relay_active_key"))
                    ? `npx relay connect ${agent.id} --key ${createdKey ?? localStorage.getItem("relay_active_key")}`
                    : `npx relay connect ${agent.id}`}
                </code>
                <p className="hint" style={{ marginTop: 6, fontSize: 11.5 }}>
                  {lang === "en"
                    ? "Safe merge with backup + automatically writes global /relay skill."
                    : "Mevcut ayarlarınızı bozmadan (.bak yedekli) birleştirir ve global /relay yeteneğini yükler."}
                </p>
              </div>
            </div>

            {/* Method 2: Manual Config / In-Chat Prompt */}
            <details className="card" style={{ padding: "10px 14px" }}>
              <summary style={{ cursor: "pointer", fontSize: 13, fontWeight: 600, color: "var(--ink-2)" }}>
                {lang === "en" ? "Alternative: Manual JSON / Chat setup prompt" : "Alternatif: Manuel JSON veya Sohbet Kurulum Promptu"}
              </summary>
              <div className="term" style={{ marginTop: 12 }}>
                <div className="term-bar">
                  <span className="term-dot" /><span className="term-dot" /><span className="term-dot" />
                  <span className="t mono">
                    {lang === "en"
                      ? `Chat setup prompt (${agent.name})`
                      : `Sohbet kurulum promptu (${agent.name})`}
                  </span>
                  <CopyButton text={prompt} />
                </div>
                <pre>{prompt}</pre>
              </div>
            </details>
          </div>
        )}
      </section>

      {/* ---- PAT ---- */}
      <section className="settings-section">
        <h2>{t("settings.patTitle")}</h2>
        <p className="sec-sub">
          {t("settings.patSub")} — config'de <code>Authorization: Bearer rk_…</code> başlığı olarak kullanılır.
        </p>

        {createdKey && (
          <div className="key-callout">
            <IconKey size={17} />
            <code>{createdKey}</code>
            <CopyButton text={createdKey} />
            <span className="hint">{lang === "en" ? "Shown once — copy it somewhere safe." : "Tekrar gösterilmeyecek — güvenli bir yere kopyala."}</span>
          </div>
        )}

        <div className="card">
          <div className="row" style={{ marginBottom: 14 }}>
            <input
              className="input"
              style={{ flex: 1 }}
              value={newKeyName}
              onChange={(e) => setNewKeyName(e.target.value)}
              placeholder={t("settings.keyNamePh")}
              onKeyDown={(e) => e.key === "Enter" && createApiKey()}
            />
            <button className="btn primary" disabled={!newKeyName.trim()} onClick={createApiKey}>
              {t("settings.createKey")}
            </button>
          </div>

          {apiKeys.length === 0 ? (
            <p className="empty small" style={{ padding: "14px 4px" }}>{t("settings.noKeys")}</p>
          ) : (
            <table className="kv">
              <tbody>
                {apiKeys.map((k) => (
                  <tr key={k.id}>
                    <td style={{ fontWeight: 600, color: "var(--ink)" }}>{k.label ?? "anahtar"}</td>
                    <td><code>{k.keyPrefix ?? "rk_…"}…</code></td>
                    <td className="muted small nowrap">{k.createdAt ? new Date(k.createdAt).toLocaleDateString("tr-TR") : ""}</td>
                    <td style={{ textAlign: "right", width: 90 }}>
                      <button className="btn danger sm" onClick={() => revokeApiKey(k.id)}>{t("settings.revoke")}</button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </section>

      {/* ---- roller ---- */}
      {(roles.planner || roles.apply) && (
        <section className="settings-section">
          <h2>Roller ve modeller</h2>
          <p className="sec-sub">Yalnızca yerel workers modunda etkilidir (D-024). CLI: <code>/relay-model</code></p>
          <div className="card row" style={{ justifyContent: "space-between" }}>
            <div className="row">
              <span className="chip accent">planner: {roles.planner?.agentId}</span>
              <span className="chip accent">apply: {roles.apply?.agentId}</span>
            </div>
            <button
              className="btn ghost sm"
              onClick={() =>
                void api
                  .setRoles({})
                  .then(() => {
                    setRoles({});
                    toast("Roller temizlendi", "ok");
                  })
                  .catch(() => {})
              }
            >
              Temizle
            </button>
          </div>
        </section>
      )}

      {/* ---- bağlı uygulamalar (OAuth) ---- */}
      <section className="settings-section">
        <h2>{lang === "en" ? "Connected apps" : "Bağlı uygulamalar"}</h2>
        <p className="sec-sub">{lang === "en"
          ? "Agents/clients connected via OAuth. Revoking immediately drops all their access tokens."
          : "Hesabına OAuth ile bağlanan ajan/istemciler. İptal ettiğinde ilgili tüm erişim anahtarları anında düşer."}</p>
        <div className="card">
          {connections.length === 0 ? (
            <p className="empty small">{lang === "en" ? "No OAuth connections yet." : "Henüz OAuth bağlantısı yok."}</p>
          ) : (
            connections.map((c) => (
              <div key={c.client_id} className="row" style={{ justifyContent: "space-between", padding: "8px 2px", borderBottom: "1px solid var(--border)" }}>
                <div>
                  <strong style={{ fontSize: 13.5 }}>{c.client_name}</strong>
                  <p className="hint mono">{c.created_at ? new Date(c.created_at).toLocaleDateString("tr-TR") : ""}</p>
                </div>
                <button
                  className="btn danger sm"
                  onClick={() =>
                    void api
                      .revokeOauthConnection(c.client_id)
                      .then(() => setConnections((prev) => prev.filter((x) => x.client_id !== c.client_id)))
                      .catch((e) => setError(String(e)))
                  }
                >
                  {lang === "en" ? "Remove" : "Kaldır"}
                </button>
              </div>
            ))
          )}
        </div>
      </section>

      {/* ---- audit ---- */}
      <section className="settings-section">
        <h2>{t("settings.auditTitle")}</h2>
        <p className="sec-sub">{t("settings.auditSub")}</p>
        <div className="card">
          {auditRows.length === 0 ? (
            <p className="empty small">{t("settings.auditEmpty")}</p>
          ) : (
            auditRows.map((a) => (
              <div className="audit-row" key={a.id}>
                <time>{new Date(a.ts).toLocaleTimeString("tr-TR", { hour: "2-digit", minute: "2-digit" })}</time>
                <span className={`who ${a.actor}`}>{a.actor}</span>
                <span className="what">{a.summary}</span>
              </div>
            ))
          )}
        </div>
      </section>

      {/* ---- komut dosyaları ---- */}
      {commandMd["/commands/relay.md"] && (
        <section className="settings-section">
          <h2>/relay komut kaynağı</h2>
          <p className="sec-sub">Ajanlara dağıtılan orkestrasyon betiği — <code>/commands</code> altından servis edilir.</p>
          <details>
            <summary className="hint" style={{ cursor: "pointer" }}>İçeriği görüntüle</summary>
            <pre className="mono small" style={{ background: "var(--surface-sunken)", border: "1px solid var(--border)", borderRadius: "var(--r-lg)", padding: 14, overflow: "auto", maxHeight: 320 }}>
{commandMd["/commands/relay.md"]}
            </pre>
          </details>
        </section>
      )}

      {/* ---- hesap ---- */}
      <section className="settings-section">
        <h2>{t("settings.accountTitle")}</h2>
        <div className="card row" style={{ justifyContent: "space-between", marginBottom: 12 }}>
          <div>
            <strong style={{ fontSize: 13.5 }}>{t("settings.session")}</strong>
            <p className="hint">{session?.user?.email ?? "—"}</p>
          </div>
          <button className="btn secondary sm" onClick={handleLogout}>{t("settings.logout")}</button>
        </div>
        <div className="card row" style={{ justifyContent: "space-between" }}>
          <div>
            <strong style={{ fontSize: 13.5, color: "var(--err)" }}>{t("settings.deleteTitle")}</strong>
            <p className="hint">{t("settings.deleteD")}</p>
          </div>
          <button className="btn danger sm" disabled={deletingAccount} onClick={() => setShowDeleteModal(true)}>
            Hesabı Sil
          </button>
        </div>
      </section>

      {showDeleteModal && (
        <Modal title="Hesabı silmek istediğine emin misin?" onClose={() => setShowDeleteModal(false)}>
          <div className="form">
            <div className="banner error" style={{ marginBottom: 0 }}>
              <IconAlert size={15} />
              Bu işlem geri alınamaz. Tüm kişisel erişim anahtarların iptal edilir.
            </div>
            <div className="row end">
              <button className="btn ghost" onClick={() => setShowDeleteModal(false)}>Vazgeç</button>
              <button className="btn danger solid" disabled={deletingAccount} onClick={() => void handleDeleteAccount()}>
                {deletingAccount ? "Siliniyor…" : "Evet, hesabımı sil"}
              </button>
            </div>
          </div>
        </Modal>
      )}

      <p className="hint row" style={{ gap: 6 }}>
        <IconCheckCircle size={13} /> Değişiklikler anında geçerli; yenileme gerekmez.
      </p>
    </div>
  );
}
