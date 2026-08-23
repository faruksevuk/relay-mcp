import { useState } from "react";
import type { FormEvent } from "react";
import type { Plan, Project, Task } from "@relay/shared";
import { useT } from "../i18n";
import { Modal } from "./Modal";

interface SectionDraft {
  title: string;
  body: string;
}

export function PlanDialog({
  tasks,
  projects,
  plan,
  presetTaskId,
  onClose,
  onSave,
}: {
  tasks: Task[];
  projects: Project[];
  plan: Plan | null;
  presetTaskId: string | null;
  onClose: () => void;
  onSave: (payload: {
    taskId: string;
    title: string;
    summary: string;
    sections: SectionDraft[];
    affectedFiles: string[];
  }) => void;
}) {
  const [t] = useT();
  const [taskId, setTaskId] = useState(plan?.taskId ?? presetTaskId ?? tasks[0]?.id ?? "");
  const [title, setTitle] = useState(plan?.title ?? "");
  const [summary, setSummary] = useState(plan?.summary ?? "");
  const [sections, setSections] = useState<SectionDraft[]>(
    plan?.sections.length ? [...plan.sections] : [{ title: "", body: "" }]
  );
  const [affectedFiles, setAffectedFiles] = useState((plan?.affectedFiles ?? []).join("\n"));

  if (tasks.length === 0) {
    return (
      <Modal title="Plan" onClose={onClose}>
        <p className="empty">Önce bir görev eklemelisin.</p>
      </Modal>
    );
  }

  const projectOf = (t: Task) => projects.find((p) => p.id === t.projectId)?.name ?? "?";

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!taskId || !title.trim()) return;
    const clean = sections
      .map((s) => ({ title: s.title.trim(), body: s.body }))
      .filter((s) => s.title.length > 0);
    if (clean.length === 0) return;
    onSave({
      taskId,
      title: title.trim(),
      summary,
      sections: clean,
      affectedFiles: affectedFiles
        .split("\n")
        .map((x) => x.trim())
        .filter(Boolean),
    });
  };

  return (
    <Modal title={plan ? t("plan.edit") : t("plan.create")} onClose={onClose} wide>
      <form onSubmit={submit} className="form">
        <label className="field">
          {t("plan.linkedTask")}
          <select value={taskId} onChange={(e) => setTaskId(e.target.value)}>
            {tasks.map((t) => (
              <option key={t.id} value={t.id}>
                [{projectOf(t)}] {t.title}
              </option>
            ))}
          </select>
        </label>
        <label className="field">
          {t("plan.titleField")}
          <input value={title} onChange={(e) => setTitle(e.target.value)} autoFocus />
        </label>
        <label className="field">
          {t("plan.summary")}
          <textarea rows={2} value={summary} onChange={(e) => setSummary(e.target.value)} />
        </label>

        <div className="field">
          <span>{t("plan.sectionsLabel")} (örn: Gelen Feedback, Anlamlandırma, Çözüm Yaklaşımı)</span>
          {sections.map((s, i) => (
            <div key={i} className="section-editor">
              <div className="section-head">
                <input
                  value={s.title}
                  placeholder={t("plan.sectionPh")}
                  onChange={(e) =>
                    setSections(sections.map((x, j) => (j === i ? { ...x, title: e.target.value } : x)))
                  }
                />
                {sections.length > 1 && (
                  <button
                    type="button"
                    className="btn small danger ghost"
                    onClick={() => setSections(sections.filter((_, j) => j !== i))}
                  >
                    ✕
                  </button>
                )}
              </div>
              <textarea
                rows={3}
                value={s.body}
                placeholder="Bölüm içeriği…"
                onChange={(e) =>
                  setSections(sections.map((x, j) => (j === i ? { ...x, body: e.target.value } : x)))
                }
              />
            </div>
          ))}
          <button
            type="button"
            className="btn small block"
            onClick={() => setSections([...sections, { title: "", body: "" }])}
          >
            {t("plan.addSection")}
          </button>
        </div>

        <label className="field">
          {t("plan.files")}
          <textarea rows={2} value={affectedFiles} onChange={(e) => setAffectedFiles(e.target.value)} />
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
