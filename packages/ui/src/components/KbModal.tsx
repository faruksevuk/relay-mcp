import { useEffect, useState } from "react";
import { Modal, CopyButton } from "./Modal";
import { FormattedContent } from "./FormattedContent";
import { api } from "../api";
import { MEMORY_DOC_KEYS, MEMORY_DOC_LABELS, type MemoryDocKey, type Project } from "@relay/shared";
import { IconSparkle, IconExternal, IconFolder } from "./icons";

interface MemoryDocState {
  key: string;
  exists: boolean;
  updatedAt?: string;
  content?: string;
}

export function KbModal({
  project,
  onClose,
}: {
  project: Project;
  onClose: () => void;
}) {
  const [docs, setDocs] = useState<MemoryDocState[]>([]);
  const [active, setActive] = useState<MemoryDocKey>("overview");
  const [draft, setDraft] = useState("");
  const [mode, setMode] = useState<"edit" | "preview">("preview");
  const [saving, setSaving] = useState(false);

  const loadDocs = () => {
    api
      .kbList(project.id)
      .then((res) => {
        setDocs(res);
        const currentDoc = res.find((d) => d.key === active);
        if (currentDoc?.content) {
          setDraft(currentDoc.content);
        }
      })
      .catch(() => {});
  };

  useEffect(loadDocs, [project.id]);

  const pick = (key: MemoryDocKey) => {
    setActive(key);
    const doc = docs.find((d) => d.key === key);
    setDraft(doc?.content ?? "");
  };

  const save = () => {
    if (!active) return;
    setSaving(true);
    api
      .kbSave(project.id, active, draft)
      .then(loadDocs)
      .catch(() => {})
      .finally(() => setSaving(false));
  };

  const existingCount = docs.filter((d) => d.exists).length;
  const currentDocMeta = MEMORY_DOC_LABELS[active] ?? { title: active, desc: "" };
  const currentDocState = docs.find((d) => d.key === active);
  const normalizedRepo = project.repoPath?.replace(/\\/g, "/");

  return (
    <Modal title={`🧠 Proje Hafızası (Project Memory) — ${project.name}`} onClose={onClose} wide>
      {/* Zero-Knowledge Privacy Banner */}
      <div
        className="card"
        style={{
          marginBottom: 12,
          padding: "10px 14px",
          background: "var(--bg-card-2)",
          border: "1px solid var(--border)",
        }}
      >
        <div className="row" style={{ gap: 8, alignItems: "flex-start" }}>
          <IconSparkle size={15} style={{ color: "var(--accent)", flexShrink: 0, marginTop: 2 }} />
          <div style={{ fontSize: 12.5, lineHeight: 1.45 }}>
            <strong>🔒 Sıfır-Bilgi Gizliliği (Zero-Knowledge Memory):</strong>
            <span style={{ color: "var(--ink-2)", marginLeft: 4 }}>
              Proje mimariniz ve kodunuz merkezi sunucularda saklanmaz; yalnızca yerel Git reponuzdaki{" "}
              <code>.relay/memory/</code> klasöründe barınır ve projeyle birlikte versiyonlanır.
            </span>
          </div>
        </div>
      </div>

      {/* Local Path & IDE Deep Links */}
      {project.repoPath && (
        <div
          className="card"
          style={{
            padding: "10px 14px",
            marginBottom: 12,
            background: "var(--surface)",
            border: "1px solid var(--border)",
          }}
        >
          <div className="row" style={{ justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 10 }}>
            <div>
              <div style={{ fontSize: 11, fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.06em", color: "var(--ink-3)" }}>
                Yerel Hafıza Klasörü
              </div>
              <code style={{ fontSize: 12.5, marginTop: 2, display: "inline-block", wordBreak: "break-all" }}>
                {normalizedRepo}/.relay/memory
              </code>
            </div>
            <div className="row" style={{ gap: 8, alignItems: "center" }}>
              <a
                href={`cursor://file/${normalizedRepo}/.relay/memory`}
                className="btn primary sm"
                style={{ textDecoration: "none" }}
                title="Cursor uygulamasında hafıza klasörünü aç"
              >
                <IconExternal size={13} /> Cursor'da Aç
              </a>
              <a
                href={`vscode://file/${normalizedRepo}/.relay/memory`}
                className="btn ghost sm"
                style={{ textDecoration: "none" }}
                title="VS Code uygulamasında hafıza klasörünü aç"
              >
                <IconExternal size={13} /> VS Code'da Aç
              </a>
              <CopyButton text={`${normalizedRepo}/.relay/memory`} />
            </div>
          </div>
        </div>
      )}

      {/* Re-generate Prompt Snippet */}
      <div
        style={{
          background: "var(--surface-sunken)",
          padding: "8px 12px",
          borderRadius: "var(--r-md)",
          border: "1px solid var(--border)",
          marginBottom: 12,
        }}
      >
        <div className="row" style={{ justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 6 }}>
          <span style={{ fontSize: 12, color: "var(--ink-2)" }}>
            ⚡ Ajanın repoyu baştan inceleyip hafızayı güncellemesi için terminalinizde çalıştırın:
          </span>
          <CopyButton text="/relay-prepare this" />
        </div>
        <code style={{ fontSize: 12, color: "var(--accent)", marginTop: 2, display: "inline-block" }}>
          /relay-prepare this
        </code>
      </div>

      {/* 7 Doc Selector Tabs */}
      <div className="row" style={{ justifyContent: "space-between", alignItems: "center", marginBottom: 8 }}>
        <span style={{ fontSize: 12.5, fontWeight: 650, color: "var(--ink)" }}>
          Hafıza Belgeleri ({existingCount}/7 Hazır):
        </span>
        <div className="seg" style={{ margin: 0 }}>
          <button className={`seg-btn${mode === "preview" ? " on" : ""}`} onClick={() => setMode("preview")}>
            Önizle
          </button>
          <button className={`seg-btn${mode === "edit" ? " on" : ""}`} onClick={() => setMode("edit")}>
            Düzenle
          </button>
        </div>
      </div>

      <div className="kb-row" style={{ marginBottom: 12 }}>
        {MEMORY_DOC_KEYS.map((key) => {
          const doc = docs.find((d) => d.key === key);
          const meta = MEMORY_DOC_LABELS[key];
          return (
            <button
              key={key}
              className={`kb-doc-btn${doc?.exists ? " has" : ""}${active === key ? " selected" : ""}`}
              onClick={() => pick(key)}
              title={meta.desc}
            >
              <span>{meta.title}</span>
              <small style={{ opacity: 0.65, fontSize: 11, marginLeft: 4 }}>({key}.md)</small>
              {doc?.exists && <span style={{ color: "var(--ok)", marginLeft: 3 }}>●</span>}
            </button>
          );
        })}
      </div>

      {/* Active Doc Body */}
      <div style={{ background: "var(--bg-card-2)", padding: "8px 12px", borderRadius: "var(--r-md)", marginBottom: 8 }}>
        <span style={{ fontSize: 12.5, fontWeight: 650 }}>{currentDocMeta.title} ({active}.md)</span>
        <p className="hint" style={{ margin: "2px 0 0", fontSize: 12 }}>{currentDocMeta.desc}</p>
      </div>

      {mode === "edit" ? (
        <textarea
          rows={14}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          className="mono"
          style={{ width: "100%", fontSize: 12.5, marginTop: 4 }}
          placeholder={`# ${currentDocMeta.title}\n\n${currentDocMeta.desc}...`}
        />
      ) : (
        <div
          className="card"
          style={{
            marginTop: 4,
            minHeight: 220,
            maxHeight: 380,
            overflowY: "auto",
            padding: 14,
            background: "var(--surface)",
          }}
        >
          <FormattedContent
            content={
              draft.trim() ||
              `*Bu belge henüz oluşturulmamış.* \n\nAjanın bu belgeyi doldurması için terminalde \`/relay-prepare this\` çalıştırabilir veya 'Düzenle' sekmesinden kendiniz yazabilirsiniz.`
            }
          />
        </div>
      )}

      <div className="row" style={{ justifyContent: "space-between", alignItems: "center", marginTop: 10 }}>
        <span className="muted small">
          {currentDocState?.updatedAt
            ? `Son yerel güncelleme: ${new Date(currentDocState.updatedAt).toLocaleString("tr-TR")}`
            : "Yerel diskte henüz mevcut değil"}
        </span>
        <button className="btn primary small" disabled={saving} onClick={save}>
          {saving ? "Kaydediliyor…" : `${active}.md Yerel Kaydet`}
        </button>
      </div>
    </Modal>
  );
}
