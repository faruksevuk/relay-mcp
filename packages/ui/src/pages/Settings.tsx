import { useEffect, useState } from "react";
import { AGENT_REGISTRY } from "@relay/shared";
import type { AgentDef } from "@relay/shared";
import { api } from "../api";
import type { ApiKeyRow } from "../api";
import { CopyButton, Modal } from "../components/Modal";
import { getSession } from "../session";
import { useT } from "../i18n";
import { generateAllInOnePrompt } from "../utils/setupPrompts";
import { toast } from "../components/Toast";
import { IconKey, IconAlert, IconCheckCircle } from "../components/icons";
import { AgentMark } from "../components/BrandMarks";

const COMMAND_SOURCES: Record<string, string> = {
  md: "/commands/relay.md",
  prompts: "/commands/relay.md",
  toml: "/commands/antigravity/relay.toml",
};

export function Settings() {
  const session = getSession();
  const [t] = useT();
  const [selected, setSelected] = useState<string | null>("cursor");
  const [error, setError] = useState<string | null>(null);
  const [apiKeys, setApiKeys] = useState<ApiKeyRow[]>([]);
  const [newKeyName, setNewKeyName] = useState("");
  const [createdKey, setCreatedKey] = useState<string | null>(null);
  const [deletingAccount, setDeletingAccount] = useState(false);
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [roles, setRoles] = useState<{
    planner?: { agentId: string; extraArgs?: string[] };
    apply?: { agentId: string; extraArgs?: string[] };
  }>({});
  const [auditRows, setAuditRows] = useState<{ id: string; ts: string; actor: string; action: string; summary: string }[]>([]);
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
    fetch("/api/audit?limit=20")
      .then((r) => (r.ok ? r.json() : []))
      .then(setAuditRows)
      .catch(() => {});
    fetch("/api/config")
      .then((r) => (r.ok ? r.json() : null))
      .then((cfg) => cfg && setRoles(cfg.roles ?? {}))
      .catch(() => {});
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
  const prompt = agent ? generateAllInOnePrompt(agent, createdKey ?? localStorage.getItem("relay_active_key") ?? "") : "";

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
          <div className="term" style={{ marginTop: 16 }}>
            <div className="term-bar">
              <span className="term-dot" /><span className="term-dot" /><span className="term-dot" />
              <span className="t mono">{agent.mcpConfigPath}</span>
              <CopyButton text={prompt} />
            </div>
            <pre>{prompt}</pre>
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
            <span className="hint">Tekrar gösterilmeyecek — güvenli bir yere kopyala.</span>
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
                void fetch("/api/config/roles", {
                  method: "PUT",
                  headers: { "Content-Type": "application/json; charset=utf-8" },
                  body: JSON.stringify({}),
                }).then(() => {
                  setRoles({});
                  toast("Roller temizlendi", "ok");
                })
              }
            >
              Temizle
            </button>
          </div>
        </section>
      )}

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
