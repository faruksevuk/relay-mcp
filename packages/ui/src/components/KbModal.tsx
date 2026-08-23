import { useEffect, useState } from "react";
import { Modal } from "./Modal";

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
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    fetch(`/api/projects/${projectId}/kb`)
      .then((r) => r.json())
      .then(setDocs)
      .catch(() => {});
  }, [projectId]);

  const pick = (key: string) => {
    setActive(key);
    setDraft(docs.find((d) => d.key === key)?.content ?? "");
  };

  const save = () => {
    if (!active) return;
    setSaving(true);
    fetch(`/api/projects/${projectId}/kb/${active}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json; charset=utf-8" },
      body: JSON.stringify({ content: draft }),
    })
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error("kaydedilemedi"))))
      .then(() => fetch(`/api/projects/${projectId}/kb`))
      .then((r) => r.json())
      .then(setDocs)
      .catch(() => {})
      .finally(() => setSaving(false));
  };

  return (
    <Modal title={`Proje Hafızası — ${projectName} (.relay/kb)`} onClose={onClose} wide>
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

      <p className="hint" style={{ marginBottom: 10 }}>
        Ajanlar bu dokümanları okuyup güncelleyebilir (<code>kb_get</code>/<code>kb_put</code>).
        Eksik anahtarı seçip kaydedersen dosya oluşur. <code>structure.md</code> klasör haritası +
        her önemli dosyanın tek satır amacı olmalı — ajanların codebase taramadan iş yapmasını
        sağlayan hız katmanı budur.
      </p>

      {active && (
        <>
          <textarea
            rows={16}
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            className="mono"
            style={{ width: "100%", fontSize: 12.5 }}
          />
          <div className="row end" style={{ marginTop: 10 }}>
            <span className="muted small">
              {docs.find((d) => d.key === active)?.updatedAt
                ? `güncellendi: ${new Date(docs.find((d) => d.key === active)!.updatedAt!).toLocaleString("tr-TR")}`
                : "henüz oluşturulmadı"}
            </span>
            <button className="btn primary small" disabled={saving} onClick={save}>
              {saving ? "Kaydediliyor…" : "KB Kaydet"}
            </button>
          </div>
        </>
      )}
    </Modal>
  );
}
