import { useState } from "react";
import type { FormEvent } from "react";
import type { Project, Task } from "@relay/shared";
import { useT } from "../i18n";
import { Modal } from "./Modal";

export function TaskDialog({
  projects,
  task,
  presetProjectId,
  onClose,
  onSave,
}: {
  projects: Project[];
  task: Task | null;
  presetProjectId: string | null;
  onClose: () => void;
  onSave: (data: { projectId: string; title: string; body: string; source: string }, files: File[], removeIds: string[]) => void;
}) {
  const [t] = useT();
  const [projectId, setProjectId] = useState(
    task?.projectId ?? presetProjectId ?? projects[0]?.id ?? ""
  );
  const [title, setTitle] = useState(task?.title ?? "");
  const [body, setBody] = useState(task?.body ?? "");
  const [source, setSource] = useState(task?.source ?? "manual");
  const [files, setFiles] = useState<File[]>([]);
  const [removeIds, setRemoveIds] = useState<string[]>([]);

  if (projects.length === 0) {
    return (
      <Modal title="Yeni Görev" onClose={onClose}>
        <p className="empty">Önce bir proje eklemelisin. Projeler sayfasına git.</p>
      </Modal>
    );
  }

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!projectId || !title.trim()) return;
    onSave({ projectId, title: title.trim(), body, source: source.trim() || "manual" }, files, removeIds);
  };

  const existing = (task?.attachments ?? []).filter((a) => !removeIds.includes(a.id));

  return (
    <Modal title={task ? t("task.edit") : t("task.new")} onClose={onClose}>
      <form onSubmit={submit} className="form">
        <label className="field">
          {t("task.project")}
          <select value={projectId} onChange={(e) => setProjectId(e.target.value)}>
            {projects.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        </label>
        <label className="field">
          Başlık
          <input
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder={t("task.titlePh")}
            autoFocus
          />
        </label>
        <label className="field">
          {t("task.body")}
          <textarea
            rows={5}
            value={body}
            onChange={(e) => setBody(e.target.value)}
            placeholder={t("task.bodyPh")}
          />
        </label>

        <div className="field">
          {t("task.attachments")}
          {existing.length > 0 && (
            <div className="attach-grid">
              {existing.map((a) => (
                <span key={a.id} className={`chip attach-chip${removeIds.includes(a.id) ? " removed" : ""}`}>
                  📎 {a.name}
                  {!removeIds.includes(a.id) && (
                    <button
                      type="button"
                      className="attach-x"
                      onClick={() => setRemoveIds([...removeIds, a.id])}
                    >
                      ✕
                    </button>
                  )}
                </span>
              ))}
            </div>
          )}
          {files.length > 0 && (
            <div className="attach-grid">
              {files.map((f) => (
                <span key={f.name + f.size} className="chip attach-chip new">
                  {f.name} ({Math.ceil(f.size / 1024)}KB)
                  <button
                    type="button"
                    className="attach-x"
                    onClick={() => setFiles(files.filter((x) => x !== f))}
                  >
                    ✕
                  </button>
                </span>
              ))}
            </div>
          )}
          <input
            type="file"
            multiple
            onChange={(e) => setFiles([...files, ...Array.from(e.target.files ?? [])])}
          />
        </div>

        <label className="field">
          {t("task.source")}
          <input value={source} onChange={(e) => setSource(e.target.value)} placeholder="manual | widget | whatsapp | ..." />
        </label>
        <div className="row end">
          <button type="button" className="btn ghost" onClick={onClose}>
            Vazgeç
          </button>
          <button type="submit" className="btn primary">
            Kaydet
          </button>
        </div>
      </form>
    </Modal>
  );
}
