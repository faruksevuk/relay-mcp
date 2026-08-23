import { useCallback, useEffect, useState } from "react";
import type { FormEvent } from "react";
import type { Plan, Project, Task } from "@relay/shared";
import { api } from "../api";
import { navigate } from "../router";
import { Modal } from "../components/Modal";
import { ConfirmDialog } from "../components/ConfirmDialog";
import { KbModal } from "../components/KbModal";
import { PortalModal } from "../components/PortalModal";

const KB_KEYS = ["overview", "stack", "structure", "screens", "flows", "conventions", "glossary"] as const;

function ProjectForm({
  initial,
  onClose,
  onSave,
}: {
  initial: Project | null;
  onClose: () => void;
  onSave: (data: { name: string; description: string; repoPath: string }) => void;
}) {
  const [name, setName] = useState(initial?.name ?? "");
  const [description, setDescription] = useState(initial?.description ?? "");
  const [repoPath, setRepoPath] = useState(initial?.repoPath ?? "");

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    onSave({ name: name.trim(), description, repoPath });
  };

  return (
    <Modal title={initial ? "Projeyi Düzenle" : "Yeni Proje"} onClose={onClose}>
      <form onSubmit={submit} className="form">
        <label className="field">
          Proje adı
          <input value={name} onChange={(e) => setName(e.target.value)} autoFocus placeholder="örn: A Projesi" />
        </label>
        <label className="field">
          Açıklama
          <textarea rows={2} value={description} onChange={(e) => setDescription(e.target.value)} />
        </label>
        <label className="field">
          Lokal repo yolu
          <input
            value={repoPath}
            onChange={(e) => setRepoPath(e.target.value)}
            placeholder="D:/repos/ornek-proje"
          />
          <span className="hint">Ajan onaylı planı bu klasörde uygular. GitHub entegrasyonu sonraki fazda.</span>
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

export function Projects() {
  const [projects, setProjects] = useState<Project[]>([]);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [plans, setPlans] = useState<Plan[]>([]);
  const [editing, setEditing] = useState<Project | null>(null);
  const [creating, setCreating] = useState(false);
  const [deleting, setDeleting] = useState<Project | null>(null);
  const [kbProject, setKbProject] = useState<Project | null>(null);
  const [portalProject, setPortalProject] = useState<Project | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const [p, t, pl] = await Promise.all([api.projects(), api.tasks(), api.plans()]);
      setProjects(p);
      setTasks(t);
      setPlans(pl);
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const act = async (fn: () => Promise<unknown>) => {
    try {
      await fn();
      await load();
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  };

  return (
    <div className="page">
      <div className="page-head">
        <div>
          <h1>Projeler</h1>
          <p className="muted">Her proje bir repoya bağlıdır; feedback'ler ve planlar proje bazında ayrılır.</p>
        </div>
        <button className="btn primary" onClick={() => setCreating(true)}>
          + Yeni Proje
        </button>
      </div>

      {error && <div className="error-banner">Hata: {error}</div>}

      {projects.length === 0 ? (
        <p className="empty big-empty">
          Henüz proje yok. İlk projeni ekleyerek başla — ajanın çalışacağı repo yolunu girmen yeterli.
        </p>
      ) : (
        <div className="project-grid">
          {projects.map((p) => {
            const taskCount = tasks.filter((t) => t.projectId === p.id).length;
            const openTasks = tasks.filter((t) => t.projectId === p.id && t.status === "new").length;
            const activePlans = plans.filter(
              (pl) => pl.projectId === p.id && ["draft", "approved", "in_progress"].includes(pl.status)
            ).length;
            const donePlans = plans.filter((pl) => pl.projectId === p.id && pl.status === "done").length;
            return (
              <article
                key={p.id}
                className="card project-card expandable"
                onClick={(e) => {
                  const target = e.target as HTMLElement;
                  if (target.closest("button,a,input,textarea,select,details,summary,label,.kb-panel")) return;
                  navigate(`board/${p.id}`);
                }}
              >
                <h3>{p.name}</h3>
                {p.description && <p className="card-body">{p.description}</p>}
                {p.repoPath && (
                  <p className="mono muted small">{p.repoPath}</p>
                )}
                <div className="stats-row">
                  <span className="stat warn-num">{openTasks} yeni görev</span>
                  <span className="stat">{taskCount} görev toplam</span>
                  <span className="stat accent-num">{activePlans} aktif plan</span>
                  <span className="stat ok-num">{donePlans} tamamlanan</span>
                </div>
                
                <div className="row">
                  <a className="btn small primary" href={`#/board/${p.id}`}>
                    Panoyu Aç →
                  </a>
                  <button className="btn small ghost" onClick={() => setKbProject(p)}>
                    Hafıza
                  </button>
                  <button className="btn small ghost" onClick={() => setPortalProject(p)}>
                    Feedback Portali
                  </button>
                  <button className="btn small ghost" onClick={() => setEditing(p)}>
                    Düzenle
                  </button>
                  <button
                    className="btn small danger ghost"
                    onClick={() => setDeleting(p)}
                  >
                    Sil
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {portalProject && (
        <PortalModal
          project={portalProject}
          onClose={() => {
            setPortalProject(null);
            void load();
          }}
        />
      )}

      {kbProject && (
        <KbModal
          projectId={kbProject.id}
          projectName={kbProject.name}
          onClose={() => setKbProject(null)}
        />
      )}

      {(creating || editing) && (
        <ProjectForm
          initial={editing}
          onClose={() => {
            setCreating(false);
            setEditing(null);
          }}
          onSave={(data) => {
            void act(async () => {
              if (editing) await api.updateProject(editing.id, data);
              else await api.createProject(data);
              setCreating(false);
              setEditing(null);
            });
          }}
        />
      )}

      {deleting && (
        <ConfirmDialog
          title={`Projeyi Sil — ${deleting.name}`}
          description={`'${deleting.name}' projesi, altındaki tüm görevler ve planlarla birlikte kalıcı olarak silinecek. Bu işlem geri alınamaz.`}
          onClose={() => setDeleting(null)}
          onConfirm={() => {
            const id = deleting.id;
            setDeleting(null);
            void act(() => api.deleteProject(id));
          }}
        />
      )}
    </div>
  );
}
