import { useEffect, useState } from "react";
import { Modal } from "./Modal";
import { FormattedContent } from "./FormattedContent";
import { api } from "../api";
import { IconSparkle, IconInfo } from "./icons";

const KB_KEYS = ["overview", "stack", "structure", "screens", "flows", "conventions", "glossary"];

interface KbDoc {
  key: string;
  exists: boolean;
  updatedAt?: string;
  content?: string;
}

export function KbModal({
  projectId,
  projectName,
  onClose,
}: {
  projectId: string;
  projectName: string;
  onClose: () => void;
}) {
  const [docs, setDocs] = useState<KbDoc[]>([]);
  const [active, setActive] = useState<string | null>(null);
  const [draft, setDraft] = useState("");
  const [mode, setMode] = useState<"edit" | "preview">("edit");
  const [saving, setSaving] = useState(false);

  const loadDocs = () => {
    api
      .kbList(projectId)
      .then((res) => {
        setDocs(res);
        if (!active && res.length > 0) {
          const first = res.find((d) => d.exists) ?? res[0];
          if (first) {
            setActive(first.key);
            setDraft(first.content ?? "");
          }
        }
      })
      .catch(() => {});
  };

  useEffect(loadDocs, [projectId]);

  const pick = (key: string) => {
    setActive(key);
    setDraft(docs.find((d) => d.key === key)?.content ?? "");
  };

  const save = () => {
    if (!active) return;
    setSaving(true);
    api
      .kbSave(projectId, active, draft)
      .then(loadDocs)
      .catch(() => {})
      .finally(() => setSaving(false));
  };

  const existingCount = docs.filter((d) => d.exists).length;
  const missingCore = !docs.find((d) => d.key === "structure" && d.exists) || !docs.find((d) => d.key === "overview" && d.exists);

  return (
    <Modal title={`Proje Hafızası — ${projectName} (.relay/kb)`} onClose={onClose} wide>
      <div className="row" style={{ justifyContent: "space-between", alignItems: "center", marginBottom: 12 }}>
        <div className="row" style={{ gap: 8, alignItems: "center" }}>
          <span className="chip" style={{ background: existingCount === 7 ? "var(--ok-soft)" : "var(--accent-soft)", color: "var(--ink)" }}>
            <IconSparkle size={12} /> {existingCount}/7 Doküman Hazır ({Math.round((existingCount / 7) * 100)}%)
          </span>
          {existingCount === 7 && <span className="muted small">Tüm hafıza belgeleri senkronize ●</span>}
        </div>
        {active && (
          <div className="seg" style={{ margin: 0 }}>
            <button className={`seg-btn${mode === "edit" ? " on" : ""}`} onClick={() => setMode("edit")}>Düzenle</button>
            <button className={`seg-btn${mode === "preview" ? " on" : ""}`} onClick={() => setMode("preview")}>Önizle</button>
          </div>
        )}
      </div>

      {missingCore && (
        <div className="banner info" style={{ marginBottom: 12 }}>
          <IconInfo size={14} />
          <span>
            Temel <strong>structure.md</strong> veya <strong>overview.md</strong> henüz oluşturulmamış. Ajanların projeyi sıfırdan taramadan hızlı planlayabilmesi için <code>/relay-prepare this</code> çalıştırabilir veya buradan kaydedebilirsiniz.
          </span>
        </div>
      )}

      <div className="kb-row">
        {KB_KEYS.map((key) => {
          const doc = docs.find((d) => d.key === key);
          return (
            <button
              key={key}
              className={`kb-doc-btn${doc?.exists ? " has" : ""}${active === key ? " selected" : ""}`}
              onClick={() => pick(key)}
            >
              {key}
              {doc?.exists ? " ●" : ""}
            </button>
          );
        })}
      </div>

      {active && (
        <>
          {mode === "edit" ? (
            <textarea
              rows={15}
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              className="mono"
              style={{ width: "100%", fontSize: 12.5, marginTop: 10 }}
              placeholder={`${active}.md içeriğini yazın...`}
            />
          ) : (
            <div className="card" style={{ marginTop: 10, minHeight: 240, maxHeight: 400, overflowY: "auto", padding: 14 }}>
              <FormattedContent content={draft || "*İçerik boş.*"} />
            </div>
          )}

          <div className="row end" style={{ marginTop: 10 }}>
            <span className="muted small">
              {docs.find((d) => d.key === active)?.updatedAt
                ? `Son güncelleme: ${new Date(docs.find((d) => d.key === active)!.updatedAt!).toLocaleString("tr-TR")}`
                : "henüz oluşturulmadı"}
            </span>
            <button className="btn primary small" disabled={saving} onClick={save}>
              {saving ? "Kaydediliyor…" : `${active}.md Kaydet`}
            </button>
          </div>
        </>
      )}
    </Modal>
  );
}
