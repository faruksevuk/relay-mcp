import { useCallback, useEffect, useState } from "react";
import type { FormEvent } from "react";
import type { Plan, Project, Task } from "@relay/shared";
import { api } from "../api";
import { useT } from "../i18n";
import { navigate } from "../router";
import { getCached, setCached } from "../cache";
import { Modal } from "../components/Modal";
import { ConfirmDialog } from "../components/ConfirmDialog";
import { KbModal } from "../components/KbModal";
import { PortalModal } from "../components/PortalModal";
import { toast } from "../components/Toast";
import {
  IconPlus, IconFolder, IconInbox, IconSparkle, IconCheckCircle,
  IconPencil, IconTrash,
} from "../components/icons";

function ProjectForm({
  initial,
  onClose,
  onSave,
}: {
  initial: Project | null;
  onClose: () => void;
  onSave: (data: { name: string; description: string; repoPath: string }) => void;
}) {
  const [t] = useT();
  const [name, setName] = useState(initial?.name ?? "");
  const [description, setDescription] = useState(initial?.description ?? "");
  const [repoPath, setRepoPath] = useState(initial?.repoPath ?? "");

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    onSave({ name: name.trim(), description, repoPath });
  };

  return (
    <Modal title={initial ? t("projects.editTitle") : t("projects.newTitle")} onClose={onClose}>
      <form onSubmit={submit} className="form">
        <label className="field">
          {t("projects.form.name")}
          <input value={name} onChange={(e) => setName(e.target.value)} autoFocus placeholder="örn: A Projesi" />
        </label>
        <label className="field">
          {t("projects.form.desc")}
          <textarea rows={2} value={description} onChange={(e) => setDescription(e.target.value)} />
        </label>
        <label className="field">
          {t("projects.form.repo")}
          <input className="mono" style={{ fontSize: 12.5 }} value={repoPath} onChange={(e) => setRepoPath(e.target.value)} placeholder="D:/repos/ornek-proje" />
          <span className="hint">{t("projects.form.repoHint")}</span>
        </label>
        <div className="row end">
          <button type="button" className="btn ghost" onClick={onClose}>{t("common.cancel")}</button>
          <button type="submit" className="btn primary">{t("common.save")}</button>
        </div>
      </form>
    </Modal>
  );
}

export function Projects() {
  const [t] = useT();
  const [projects, setProjects] = useState<Project[]>(() => getCached("projects") ?? []);
  const [tasks, setTasks] = useState<Task[]>(() => getCached("tasks") ?? []);
  const [plans, setPlans] = useState<Plan[]>(() => getCached("plans") ?? []);
  const [loaded, setLoaded] = useState(false);
  const [liveConnected, setLiveConnected] = useState(false);
  const [editing, setEditing] = useState<Project | null>(null);
  const [creating, setCreating] = useState(false);
  const [deleting, setDeleting] = useState<Project | null>(null);
  const [kbProject, setKbProject] = useState<Project | null>(null);
  const [portalProject, setPortalProject] = useState<Project | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const [p, tk, pl] = await Promise.all([api.projects(), api.tasks(), api.plans()]);
      setCached("projects", p);
      setCached("tasks", tk);
      setCached("plans", pl);
      setProjects(p);
      setTasks(tk);
      setPlans(pl);
      setLoaded(true);
      setError(null);
    } catch (e) {
      setLoaded(true);
      setError(e instanceof Error ? e.message : String(e));
    }
  }, []);

  useEffect(() => {
    void load();
    const unsubscribe = api.subscribeEvents((event) => {
      setLiveConnected(true);
      if (event.type === "change") {
        void load();
      }
    });

    const timer = setInterval(() => void load(), 12000);
    return () => {
      unsubscribe();
      clearInterval(timer);
    };
  }, [load]);

  const act = async (fn: () => Promise<unknown>, okMsg?: string) => {
    try {
      await fn();
      await load();
      setError(null);
      if (okMsg) toast(okMsg, "ok");
    } catch (e) {
      toast(e instanceof Error ? e.message : String(e), "err");
    }
  };

  return (
    <div className="page wide">
      <header className="page-head">
        <div>
          <div className="row" style={{ gap: 10, alignItems: "center" }}>
            <h1 style={{ margin: 0 }}>{t("projects.title")}</h1>
            <div className="live-pill" title="Canlı SSE senkronizasyonu aktif">
              <span className="live-dot" />
              <span>{liveConnected ? "Canlı" : "Bağlanıyor…"}</span>
            </div>
          </div>
          <p className="sub">{t("projects.sub")}</p>
        </div>
        <button className="btn primary" onClick={() => setCreating(true)}>
          <IconPlus size={15} /> {t("projects.new")}
        </button>
      </header>

      {error && <div className="banner error" role="alert">{error}</div>}

      {!loaded && projects.length === 0 ? (
        <div className="project-grid" aria-hidden="true">
          {[0, 1, 2].map((i) => (
            <div key={i} className="card skel-card">
              <div className="skel-line w60" />
              <div className="skel-line w90" />
              <div className="skel-line w80" />
            </div>
          ))}
        </div>
      ) : loaded && projects.length === 0 ? (
        <div className="empty-state card">
          <IconFolder size={26} />
          <p className="t">{t("projects.empty")}</p>
          <button className="btn primary sm" onClick={() => setCreating(true)}>
            <IconPlus size={13} /> {t("projects.new")}
          </button>
        </div>
      ) : (
        <div className="project-grid">
          {projects.map((p) => {
            const openTasks = tasks.filter((tk) => tk.projectId === p.id && tk.status === "new").length;
            const totalTasks = tasks.filter((tk) => tk.projectId === p.id).length;
            const activePlans = plans.filter(
              (pl) => pl.projectId === p.id && ["draft", "approved", "in_progress"].includes(pl.status)
            ).length;
            const donePlans = plans.filter((pl) => pl.projectId === p.id && pl.status === "done").length;
            return (
              <article
                key={p.id}
                className="card interactive project-card"
                onClick={(e) => {
                  const target = e.target as HTMLElement;
                  if (target.closest("button,a,input,textarea,select,details,summary,label")) return;
                  navigate(`board/${p.id}`);
                }}
              >
                <div className="row" style={{ justifyContent: "space-between", alignItems: "flex-start" }}>
                  <h3 style={{ margin: 0 }}>{p.name}</h3>
                  <button
                    className="chip"
                    style={{ cursor: "pointer", border: "1px solid var(--border)", background: "var(--bg-card-2)" }}
                    onClick={(e) => {
                      e.stopPropagation();
                      setKbProject(p);
                    }}
                    title="Proje hafızasını incele/düzenle"
                  >
                    <IconSparkle size={11} /> Hafıza: .relay/kb
                  </button>
                </div>
                {p.description && <p style={{ color: "var(--ink-2)", fontSize: 13, marginTop: 6 }}>{p.description}</p>}
                {p.repoPath && <p className="repo">{p.repoPath}</p>}
                <div className="stat-row">
                  <span className="warn"><IconInbox size={12} /> <b>{openTasks}</b> yeni</span>
                  <span><b>{totalTasks}</b> görev</span>
                  <span className="acc"><IconSparkle size={12} /> <b>{activePlans}</b> plan</span>
                  <span className="okc"><IconCheckCircle size={12} /> <b>{donePlans}</b> bitti</span>
                </div>
                <div className="row" style={{ marginTop: 12 }}>
                  <a className="btn primary sm" href={`#/board/${p.id}`}>{t("projects.openBoard")}</a>
                  <button className="btn ghost sm" title="Proje hafızası (.relay/kb)" onClick={() => setKbProject(p)}>{t("projects.memory")}</button>
                  <button className="btn ghost sm" onClick={() => setPortalProject(p)}>{t("projects.portal")}</button>
                  <span className="spacer" />
                  <button className="icon-btn" aria-label="Düzenle" onClick={() => setEditing(p)}><IconPencil size={14} /></button>
                  <button className="icon-btn" aria-label="Sil" onClick={() => setDeleting(p)}><IconTrash size={14} /></button>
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
        <KbModal projectId={kbProject.id} projectName={kbProject.name} onClose={() => setKbProject(null)} />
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
              toast(editing ? "Proje güncellendi" : "Proje eklendi", "ok");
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
            void act(() => api.deleteProject(id), "Proje silindi");
          }}
        />
      )}
    </div>
  );
}
