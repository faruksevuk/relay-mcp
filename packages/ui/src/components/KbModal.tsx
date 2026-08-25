import { Modal, CopyButton } from "./Modal";
import { MEMORY_DOC_KEYS, MEMORY_DOC_LABELS, type Project } from "@relay/shared";
import { IconSparkle, IconExternal, IconFolder } from "./icons";

export function KbModal({
  project,
  onClose,
}: {
  project: Project;
  onClose: () => void;
}) {
  const normalizedRepo = project.repoPath?.replace(/\\/g, "/");

  return (
    <Modal title={`Proje Hafızası — ${project.name}`} onClose={onClose} wide>
      {/* Zero-Knowledge Privacy Banner */}
      <div
        className="card"
        style={{
          marginBottom: 14,
          padding: "12px 14px",
          background: "var(--bg-card-2)",
          border: "1px solid var(--border)",
        }}
      >
        <div className="row" style={{ gap: 8, alignItems: "flex-start" }}>
          <IconSparkle size={15} style={{ color: "var(--accent)", flexShrink: 0, marginTop: 2 }} />
          <div style={{ fontSize: 12.5, lineHeight: 1.5 }}>
            <strong>🔒 Sıfır-Bilgi Gizliliği (Zero-Knowledge Memory):</strong>
            <span style={{ color: "var(--ink-2)", marginLeft: 4 }}>
              Proje mimariniz ve kodunuz sunucularda saklanmaz; yalnızca yerel Git reponuzdaki{" "}
              <code>.relay/memory/</code> klasöründe barınır ve projenizle birlikte versiyonlanır.
            </span>
          </div>
        </div>
      </div>

      {/* Local Path & IDE Deep Links */}
      {project.repoPath && (
        <div
          className="card"
          style={{
            padding: "14px",
            marginBottom: 14,
            background: "var(--surface)",
            border: "1px solid var(--border)",
          }}
        >
          <div className="row" style={{ justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 12 }}>
            <div>
              <div style={{ fontSize: 11, fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.06em", color: "var(--ink-3)" }}>
                Yerel Hafıza Klasörü
              </div>
              <code style={{ fontSize: 13, marginTop: 4, display: "inline-block", wordBreak: "break-all", color: "var(--ink)" }}>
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
          padding: "10px 14px",
          borderRadius: "var(--r-md)",
          border: "1px solid var(--border)",
          marginBottom: 16,
        }}
      >
        <div className="row" style={{ justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 6 }}>
          <span style={{ fontSize: 12.5, color: "var(--ink-2)" }}>
            ⚡ Ajanın repoyu inceleyip hafıza dosyalarını oluşturması veya güncellemesi için:
          </span>
          <CopyButton text="/relay-prepare this" />
        </div>
        <code style={{ fontSize: 12.5, color: "var(--accent)", marginTop: 4, display: "inline-block" }}>
          /relay-prepare this
        </code>
      </div>

      {/* Directory Contents Reference */}
      <div>
        <div style={{ fontSize: 12, fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.06em", color: "var(--ink-3)", marginBottom: 8 }}>
          Klasörde Barınan 7 Temel Hafıza Belgesi
        </div>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(280px, 1fr))", gap: 8 }}>
          {MEMORY_DOC_KEYS.map((key) => {
            const meta = MEMORY_DOC_LABELS[key];
            return (
              <div
                key={key}
                className="card"
                style={{
                  padding: "8px 12px",
                  background: "var(--bg-card-2)",
                  border: "1px solid var(--border)",
                }}
              >
                <div className="row" style={{ justifyContent: "space-between", alignItems: "center" }}>
                  <span style={{ fontSize: 12.5, fontWeight: 650 }}>{meta.title}</span>
                  <code style={{ fontSize: 11, color: "var(--ink-3)" }}>{key}.md</code>
                </div>
                <p className="hint" style={{ margin: "3px 0 0", fontSize: 11.5 }}>{meta.desc}</p>
              </div>
            );
          })}
        </div>
      </div>
    </Modal>
  );
}
