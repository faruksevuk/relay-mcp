import { useEffect, useState } from "react";
import { AGENT_REGISTRY } from "@relay/shared";
import type { AgentDef } from "@relay/shared";
import { api } from "../api";
import type { Meta } from "../api";
import { CopyButton, Modal } from "../components/Modal";
import { getSession } from "../session";
import { useT } from "../i18n";
import { generateAllInOnePrompt } from "../utils/setupPrompts";

const toPosix = (p: string) => p.replace(/\\/g, "/");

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
  const session = getSession();
  const [meta, setMeta] = useState<Meta | null>(null);
  const [selected, setSelected] = useState<string | null>("cursor");
  const [commandMd, setCommandMd] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [apiKeys, setApiKeys] = useState<{ id: string; name: string; keyPrefix: string; createdAt: string }[]>([]);
  const [newKeyName, setNewKeyName] = useState("");
  const [createdKey, setCreatedKey] = useState<string | null>(null);
  const [roles, setRoles] = useState<{
    planner?: { agentId: string; extraArgs?: string[] };
    apply?: { agentId: string; extraArgs?: string[] };
  }>({});
  const [auditRows, setAuditRows] = useState<{ id: string; ts: string; actor: string; action: string; summary: string }[]>([]);
  const [showDeleteModal, setShowDeleteModal] = useState(false);

  const loadKeys = () => {
    fetch("/api/keys")
      .then((r) => (r.ok ? r.json() : []))
      .then(setApiKeys)
      .catch(() => {});
  };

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

    fetch("/api/audit?limit=20")
      .then((r) => (r.ok ? r.json() : []))
      .then(setAuditRows)
      .catch(() => {});

    fetch("/api/config")
      .then((r) => (r.ok ? r.json() : null))
      .then((cfg) => {
        if (!cfg) return;
        setRoles(cfg.roles ?? {});
      })
      .catch(() => {});

    loadKeys();
  }, []);

  const createApiKey = () => {
    if (!newKeyName) return;
    fetch("/api/keys", {
      method: "POST",
      headers: { "Content-Type": "application/json; charset=utf-8" },
      body: JSON.stringify({ name: newKeyName }),
    })
      .then(async (r) => {
        if (!r.ok) throw new Error(await r.text());
        const res = await r.json();
        setCreatedKey(res.apiKey);
        setNewKeyName("");
        loadKeys();
      })
      .catch((e) => setError(String(e)));
  };

  const revokeApiKey = (id: string) => {
    fetch(`/api/keys/${id}`, { method: "DELETE" })
      .then(() => loadKeys())
      .catch(() => {});
  };

  const handleLogout = () => {
    localStorage.removeItem("relay-session");
    window.location.hash = "";
    window.location.reload();
  };

  const handleDeleteAccount = () => {
    localStorage.removeItem("relay-session");
    window.location.hash = "";
    window.location.reload();
  };

  const agent = AGENT_REGISTRY.find((a) => a.id === selected) ?? null;

  return (
    <div className="page">
      <div className="page-head">
        <div>
          <h1>⚙️ Ayarlar & Entegrasyonlar</h1>
          <p className="muted">
            AI ajanlarınızı yapılandırın, API anahtarlarınızı yönetin ve hesap tercihlerinizi düzenleyin.
          </p>
        </div>
      </div>

      {error && <div className="error-banner">Hata: {error}</div>}

      {/* ---- 1. AJAN MCP YAPILANDIRMASI ---- */}
      <section className="settings-section">
        <h2>Ajan MCP Yapılandırması</h2>
        <p className="muted">Kurulum yapmak istediğiniz ajanı seçin; hazır yapılandırma dosyasını kopyalayın.</p>

        <div className="agent-grid" style={{ margin: "16px 0" }}>
          {AGENT_REGISTRY.map((a) => (
            <button
              key={a.id}
              className={`agent-tile${selected === a.id ? " selected" : ""}`}
              onClick={() => setSelected(selected === a.id ? null : a.id)}
            >
              {a.logoFile && <img className="agent-logo" src={a.logoFile} alt={a.name} />}
              <span className="agent-name">{a.name}</span>
            </button>
          ))}
        </div>

        {agent && (
          <div className="card" style={{ padding: 20 }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12 }}>
              <div>
                <strong style={{ fontSize: 15, color: "var(--text)" }}>✨ {agent.name} İçin Hepsi-Bir-Arada Kurulum Promptu (MCP + /relay)</strong>
                <span className="muted small mono" style={{ display: "block", marginTop: 2 }}>{agent.mcpConfigPath}</span>
              </div>
              <CopyButton text={generateAllInOnePrompt(agent, createdKey ?? (localStorage.getItem("relay_active_key") ?? ""))} />
            </div>
            <pre style={{ margin: 0, background: "var(--bg-subtle)", padding: 14, borderRadius: "var(--r-s)", maxHeight: 220, overflow: "auto" }}>
              <code>{generateAllInOnePrompt(agent, createdKey ?? (localStorage.getItem("relay_active_key") ?? ""))}</code>
            </pre>
          </div>
        )}
      </section>

      {/* ---- 2. API ANAHTARLARI (PAT) ---- */}
      <section className="settings-section">
        <h2>Kişisel Erişim Anahtarları (API Keys / PAT)</h2>
        <div className="card" style={{ padding: 16, marginBottom: 14 }}>
          <strong style={{ fontSize: 13 }}>Bu anahtar ne işe yarar?</strong>
          <p className="muted small" style={{ margin: "6px 0 0", lineHeight: 1.6 }}>
            Ajanın (Claude Code, Cursor vb.) bulutundaki Relay sunucusuna <strong>senin kimliğinle</strong>{" "}
            bağlanmasını sağlar. Anahtarı MCP config'indeki{" "}
            <code>headers.Authorization = "Bearer rk_..."</code> satırına gömersin — böylece ajanın
            hangi kullanıcı olduğu bellidir, görevleri senin projelerine açar. Auth kapalıysa
            (lokal mod) anahtara gerek yoktur.
          </p>
        </div>
        <p className="muted">Ajanlarınızın bulut MCP sunucusuna güvenli şekilde bağlanması için anahtar oluşturun.</p>

        <div className="card" style={{ padding: 20 }}>
          <div style={{ display: "flex", gap: 10, marginBottom: 16 }}>
            <input
              style={{ flex: 1 }}
              value={newKeyName}
              onChange={(e) => setNewKeyName(e.target.value)}
              placeholder="Anahtar adı (örn: Cursor Proje Worker)"
            />
            <button className="btn primary" disabled={!newKeyName} onClick={createApiKey}>
              + Yeni Anahtar Oluştur
            </button>
          </div>

          {createdKey && (
            <div className="banner info" style={{ marginBottom: 16 }}>
              <strong>Yeni Anahtarınız:</strong>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginTop: 6 }}>
                <code className="mono" style={{ fontSize: 13, background: "rgba(0,0,0,0.3)" }}>{createdKey}</code>
                <CopyButton text={createdKey} />
              </div>
              <p className="muted small" style={{ margin: "6px 0 0" }}>
                🔒 Bu anahtarı bir daha göremeyeceksiniz, lütfen güvenli bir yere kaydedin.
              </p>
            </div>
          )}

          <table className="kv" style={{ margin: 0 }}>
            <thead>
              <tr style={{ background: "rgba(255,255,255,0.02)" }}>
                <th style={{ padding: "8px", textAlign: "left", color: "var(--muted)", fontSize: 12 }}>Ad</th>
                <th style={{ padding: "8px", textAlign: "left", color: "var(--muted)", fontSize: 12 }}>Ön Ek</th>
                <th style={{ padding: "8px", textAlign: "left", color: "var(--muted)", fontSize: 12 }}>Tarih</th>
                <th style={{ padding: "8px", textAlign: "right", color: "var(--muted)", fontSize: 12 }}>İşlem</th>
              </tr>
            </thead>
            <tbody>
              {apiKeys.length === 0 ? (
                <tr>
                  <td colSpan={4} style={{ textAlign: "center", padding: 18, color: "var(--muted)" }}>
                    Henüz oluşturulmuş bir API anahtarı yok.
                  </td>
                </tr>
              ) : (
                apiKeys.map((k) => (
                  <tr key={k.id}>
                    <td style={{ fontWeight: 600 }}>{k.name}</td>
                    <td><code className="mono">{k.keyPrefix}…</code></td>
                    <td className="muted small">{new Date(k.createdAt).toLocaleDateString("tr-TR")}</td>
                    <td style={{ textAlign: "right" }}>
                      <button className="btn small danger" onClick={() => revokeApiKey(k.id)}>İptal Et</button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* ---- 3. ROLLER VE MODELLER ---- */}
      <section className="settings-section">
        <h2>Roller ve Modeller</h2>
        <p className="muted">
          Planlama (planner) ve kodlama (apply) aşamalarında kullanılacak model atamaları. (CLI: <code>/relay-model</code>)
        </p>
        <div className="card" style={{ padding: 18, display: "flex", alignItems: "center", justifyContent: "space-between" }}>
          <div style={{ display: "flex", gap: 14 }}>
            <span className="chip">Planner: {roles.planner?.agentId ?? "(atanmadı — varsayılan)"}</span>
            <span className="chip">Apply: {roles.apply?.agentId ?? "(atanmadı — varsayılan)"}</span>
          </div>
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
      </section>

      {/* ---- 4. AUDIT GÜNLÜĞÜ ---- */}
      <section className="settings-section">
        <h2>Son Hareketler & Denetim İzi (Audit Log)</h2>
        <div className="card" style={{ padding: 12 }}>
          {auditRows.length === 0 ? (
            <p className="muted small" style={{ margin: 8 }}>Henüz bir hareket kaydı yok.</p>
          ) : (
            auditRows.map((a) => (
              <div key={a.id} style={{ display: "flex", alignItems: "center", gap: 10, padding: "8px 4px", borderBottom: "1px solid var(--border)" }}>
                <span className={`badge ${a.actor === "human" ? "b-approved" : a.actor === "agent" ? "b-in_progress" : "b-archived"}`}>
                  {a.actor}
                </span>
                <span style={{ flex: 1, fontSize: 13 }}>{a.summary}</span>
                <span className="muted small mono">{new Date(a.ts).toLocaleTimeString("tr-TR")}</span>
              </div>
            ))
          )}
        </div>
      </section>

      {/* ---- 5. HESAP YÖNETİMİ & TEHLİKELİ BÖLGE (DANGER ZONE) ---- */}
      <section className="settings-section" style={{ marginTop: 50, borderTop: "1px solid var(--border-strong)", paddingTop: 28 }}>
        <h2 style={{ color: "var(--text)" }}>Hesap Yönetimi</h2>
        <p className="muted">Oturumunuzu sonlandırabilir veya hesabınızı silebilirsiniz.</p>

        <div className="card" style={{ padding: 20 }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 18 }}>
            <div>
              <strong style={{ fontSize: 14 }}>Aktif Oturum</strong>
              <p className="muted small" style={{ margin: "2px 0 0" }}>
                {session?.user?.email ?? "Oturum açık"}
              </p>
            </div>
            <button className="btn ghost" onClick={handleLogout}>
              ⏻ Oturumu Kapat (Çıkış Yap)
            </button>
          </div>

          <div style={{ borderTop: "1px solid var(--border)", paddingTop: 16, display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <div>
              <strong style={{ fontSize: 14, color: "var(--err)" }}>Hesabı Sil</strong>
              <p className="muted small" style={{ margin: "2px 0 0" }}>
                Hesabınızı, API anahtarlarınızı ve yerel oturum verilerinizi kalıcı olarak siler.
              </p>
            </div>
            <button className="btn danger" onClick={() => setShowDeleteModal(true)}>
              Hesabı Sil
            </button>
          </div>
        </div>
      </section>

      {/* Silme Onay Modalı */}
      {showDeleteModal && (
        <Modal title="Hesabı Silmek İstediğinize Emin Misiniz?" onClose={() => setShowDeleteModal(false)}>
          <p className="muted" style={{ margin: "0 0 18px", lineHeight: 1.6 }}>
            Bu işlem geri alınamaz. Tüm kişisel erişim anahtarlarınız ve oturumunuz sonlandırılacaktır.
          </p>
          <div style={{ display: "flex", justifyContent: "flex-end", gap: 10 }}>
            <button className="btn ghost" onClick={() => setShowDeleteModal(false)}>
              Vazgeç
            </button>
            <button className="btn danger" onClick={handleDeleteAccount}>
              Evet, Hesabımı Sil
            </button>
          </div>
        </Modal>
      )}
    </div>
  );
}
