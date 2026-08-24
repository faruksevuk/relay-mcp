import { useCallback, useEffect, useRef, useState } from "react";
import type { Plan, Project, Task } from "@relay/shared";
import { api } from "../api";
import { PLAN_LABELS, TASK_LABELS } from "@relay/shared";
import { navigate } from "../router";
import { Badge } from "../components/Badge";
import { TaskDialog } from "../components/TaskDialog";import { PlanDialog } from "../components/PlanDialog";
import { RejectDialog } from "../components/RejectDialog";
import { ConfirmDialog } from "../components/ConfirmDialog";
import { DetailModal } from "../components/DetailModal";
import { useT } from "../i18n";
import { getCached, setCached } from "../cache";

type TaskDialogState = { mode: "create" } | { mode: "edit"; task: Task } | null;
type PlanDialogState =
  | { mode: "create"; taskId?: string }
  | { mode: "edit"; plan: Plan }
  | null;
type DeletingState = { kind: "task" | "plan"; id: string; name: string } | null;

function waitBadge(createdAt: string): { label: string; cls: string } {
  const hours = Math.floor((Date.now() - new Date(createdAt).getTime()) / 3600000);
  if (hours >= 72) return { label: `${Math.floor(hours / 24)} gündür bekliyor`, cls: "sla-err" };
  if (hours >= 24) return { label: `${hours} saattir bekliyor`, cls: "sla-warn" };
  return { label: "", cls: "" };
}

function Sections({ plan, open }: { plan: Plan; open?: boolean }) {
  const [t] = useT();
  return (
    <details className="sections" open={open}>
      <summary>
        {plan.sections.length} bölüm · {plan.affectedFiles.length} dosya
        {plan.supersedesPlanId ? ` · ${t("lbl.revision")}` : ""}
        {plan.mergedTaskIds?.length ? ` · ⧉ ${plan.mergedTaskIds.length} ${t("lbl.merged")}` : ""}
      </summary>
      {plan.summary && <p className="plan-summary">{plan.summary}</p>}
      {plan.sections.map((s, i) => (
        <div key={i} className="plan-section">
          <h5>{s.title}</h5>
          <p>{s.body}</p>
        </div>
      ))}
      {plan.rejectionReason && (
        <div className="reject-box">
          <strong>{t("reject.reason")}:</strong> {plan.rejectionReason}
        </div>
      )}
    </details>
  );
}

export function Board({ projectId }: { projectId?: string }) {
  const [t] = useT();
  const taskLabels = { new: t("status.new"), planned: t("status.planned"), done: t("status.done"), archived: t("status.archived") };
  const planLabels = { draft: t("status.draft"), approved: t("status.approved"), rejected: t("status.rejected"), in_progress: t("status.in_progress"), done: t("status.done"), failed: t("status.failed") };
  const [projects, setProjects] = useState<Project[]>(() => getCached("projects") ?? []);
  const [tasks, setTasks] = useState<Task[]>(() => getCached("tasks") ?? []);
  const [plans, setPlans] = useState<Plan[]>(() => getCached("plans") ?? []);
  const [loaded, setLoaded] = useState(false);
  const [taskDialog, setTaskDialog] = useState<TaskDialogState>(null);
  const [planDialog, setPlanDialog] = useState<PlanDialogState>(null);
  const [rejectTarget, setRejectTarget] = useState<Plan | null>(null);
  const [deleting, setDeleting] = useState<DeletingState>(null);
  const [drawerTaskId, setDrawerTaskId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const prevSnap = useRef("");

  const load = useCallback(async () => {
    try {
      const [pr, tk, pl] = await Promise.all([api.projects(), api.tasks(), api.plans()]);
      // perf: veri degismemisse re-render tetikleme (polling maliyeti)
      const snap = JSON.stringify([pr, tk, pl]);
      if (snap === prevSnap.current) {
        setLoaded(true);
        return;
      }
      prevSnap.current = snap;
      setCached("projects", pr);
      setCached("tasks", tk);
      setCached("plans", pl);
      setProjects(pr);
      setTasks(tk);
      setPlans(pl);
      setLoaded(true);
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  }, []);

  useEffect(() => {
    void load();
    const t = setInterval(() => void load(), 4000);
    return () => clearInterval(t);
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

  const activeProjects = projectId ? projects.filter((p) => p.id === projectId) : projects;
  const fTasks = projectId ? tasks.filter((t) => t.projectId === projectId) : tasks;
  const fPlans = projectId ? plans.filter((p) => p.projectId === projectId) : plans;
  const projectName = (id: string) => projects.find((p) => p.id === id)?.name ?? "?";
  const taskTitle = (id: string) => tasks.find((t) => t.id === id)?.title ?? "?";
  const activeTasks = fTasks.filter((t) => t.status === "new" || t.status === "planned");

  const openDrawerFor = (ref: string | undefined) => openDrawer(ref);
  const openDrawer = (taskId: string | undefined) => (e: React.MouseEvent<HTMLElement>) => {
    const target = e.target as HTMLElement;
    if (target.closest("button,a,input,textarea,select,details,summary,label")) return;
    if (window.getSelection()?.toString()) return;
    if (!taskId) return;
    setDrawerTaskId(taskId);
  };

  const reviewPlans = fPlans
    .filter((p) => p.status === "draft" || p.status === "rejected")
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  const donePlans = fPlans.filter((p) => p.status === "done");
  const archivedTasks = fTasks.filter((t) => t.status === "archived");
  const applyGroups: [Plan["status"], string][] = [
    ["approved", t("board.approved")],
    ["in_progress", t("board.inProgress")],
    ["failed", t("board.failed")],
  ];

  return (
    <div className="page wide">
      <div className="page-head" style={{ marginBottom: 12 }}>
        <div>
          <h1>{t("board.title")}</h1>
          <p className="muted">{t("board.sub")}</p>
        </div>
      </div>

      {/* Modern Yatay Proje Filtreleme Barı */}
      <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: 12, marginBottom: 20, borderBottom: "1px solid var(--border)", paddingBottom: 14 }}>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 8, alignItems: "center" }}>
          <button
            className={`btn small ${!projectId ? "primary" : "ghost"}`}
            onClick={() => navigate("board")}
            style={{ borderRadius: 99 }}
          >
            📁 {t("board.allProjects")} <span style={{ opacity: 0.8, fontSize: 11, marginLeft: 3 }}>({tasks.length})</span>
          </button>
          {projects.map((p) => {
            const pCount = tasks.filter((tk) => tk.projectId === p.id).length;
            return (
              <button
                key={p.id}
                className={`btn small ${projectId === p.id ? "primary" : "ghost"}`}
                onClick={() => navigate(`board/${p.id}`)}
                style={{ borderRadius: 99 }}
              >
                {p.name} <span style={{ opacity: 0.8, fontSize: 11, marginLeft: 3 }}>({pCount})</span>
              </button>
            );
          })}
          <button
            className="btn small ghost"
            onClick={() => navigate("projects")}
            title="Yeni Proje Ekle"
            style={{ borderRadius: 99, opacity: 0.8 }}
          >
            + Proje Ekle
          </button>
        </div>

        <button
          className="btn primary"
          onClick={() =>
            projects.length === 0 ? alert(t("board.noProjectWarn")) : setTaskDialog({ mode: "create" })
          }
        >
          + {t("board.newTask")}
        </button>
      </div>

      {error && <div className="error-banner">Hata: {error}</div>}
      {projects.length === 0 && (
        <div className="banner info">
          Henüz proje yok. <a href="#/projects">Projeler</a> sayfasından repo yolunu tanımla.
        </div>
      )}

      <main className="board">
        {/* ---- GÖREVLER ---- */}
        <section className="column">
          <header className="col-head">
            <h2>{t("board.tasks")}</h2>
            <span className="count">{activeTasks.length}</span>
          </header>
          <p className="col-hint">{t("board.tasksHint")}</p>
          <div className="cards">
            {!loaded &&
              [0, 1].map((i) => (
                <div key={i} className="card skeleton-card">
                  <div className="skel-line w60" />
                  <div className="skel-line w90" />
                  <div className="skel-line w80" />
                  <div className="skel-btn" />
                </div>
              ))}
            {loaded && activeTasks.length === 0 && <p className="empty">{t("board.emptyTasks")}</p>}
            {[...activeTasks]
              .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
              .map((tk) => (
                <article
                  key={tk.id}
                  className={`card expandable${tk.status !== "new" ? " dim-border" : ""}`}
                  onClick={(e) => openDrawerFor(tk.id)(e)}
                >
                  <div className="card-top">
                    <Badge status={tk.status} labels={taskLabels} />
                    {!projectId && <span className="chip accent-chip">{projectName(tk.projectId)}</span>}
                    <span className="chip">{tk.source}</span>
                    {!!tk.attachments?.length && <span className="chip">📎 {tk.attachments.length}</span>}
                    <span className="expand-chev">›</span>
                  </div>
                  <h3 className="card-title">{tk.title}</h3>
                  {tk.body && <p className="card-body">{tk.body}</p>}
                  <div className="row">
                    <button className="btn small primary" onClick={() => setPlanDialog({ mode: "create", taskId: tk.id })}>{t("btn.planCreate")}</button>
                    <button className="btn small ghost" onClick={() => setTaskDialog({ mode: "edit", task: tk })}>{t("btn.edit")}</button>
                    <button
                      className="btn small danger ghost"
                      onClick={() => setDeleting({ kind: "task", id: tk.id, name: tk.title })}
                    >
                      {t("btn.delete")}
                    </button>
                  </div>
                </article>
              ))}
          </div>
        </section>

        {/* ---- PLANLAR / İNCELEME ---- */}
        <section className="column">
          <header className="col-head">
            <h2>{t("board.review")}</h2>
            <span className="count">{reviewPlans.length}</span>
          </header>
          <p className="col-hint">
            {t("board.reviewHint")}
          </p>
          <div className="cards">
            {loaded && reviewPlans.length === 0 && <p className="empty">{t("board.emptyReview")}</p>}
            {reviewPlans.map((pl) => (
              <article
                key={pl.id}
                className="card expandable"
                onClick={(e) => openDrawerFor(pl.taskId)(e)}
              >
                <div className="card-top">
                  <Badge status={pl.status} labels={planLabels} />
                  {!projectId && <span className="chip accent-chip">{projectName(pl.projectId)}</span>}
                  <span className="expand-chev">›</span>
                </div>
                <h3 className="card-title">{pl.title}</h3>
                {pl.summary && <p className="card-body clamp2">{pl.summary}</p>}
                {(() => {
                  const w = waitBadge(pl.createdAt);
                  return (
                    <p className="meta">
                      {w.label ? <span className={`sla ${w.cls}`}>⏳ {w.label}</span> : "yeni geldi"}
                    </p>
                  );
                })()}
                <Sections plan={pl} />
                <div className="row">
                  <button className="btn small primary" onClick={() => void act(() => api.approvePlan(pl.id))}>{t("btn.approve")}</button>
                  <button className="btn small danger ghost" onClick={() => setRejectTarget(pl)}>{t("btn.reject")}</button>
                  <button className="btn small ghost" onClick={() => setPlanDialog({ mode: "edit", plan: pl })}>{t("btn.edit")}</button>
                  <button
                    className="btn small danger ghost"
                    onClick={() => setDeleting({ kind: "plan", id: pl.id, name: pl.title })}
                  >
                    {t("btn.delete")}
                  </button>
                </div>
              </article>
            ))}
          </div>
        </section>

        {/* ---- UYGULAMA ---- */}
        <section className="column">
          <header className="col-head">
            <h2>{t("board.apply")}</h2>
            <span className="count">
              {fPlans.filter((p) => ["approved", "in_progress", "failed"].includes(p.status)).length}
            </span>
          </header>
          <p className="col-hint">{t("board.applyHint")}</p>
          {applyGroups.map(([status, label]) => {
            const items = fPlans.filter((p) => p.status === status);
            if (items.length === 0) return null;
            return (
              <div key={status} className="apply-section">
                <h4>{label}</h4>
                <div className="cards">
                  {items.map((pl) => (
                    <article
                      key={pl.id}
                      className="card expandable"
                      onClick={(e) => openDrawerFor(pl.taskId)(e)}
                    >
                      <div className="card-top">
                        <Badge status={pl.status} labels={planLabels} />
                        {!projectId && <span className="chip accent-chip">{projectName(pl.projectId)}</span>}
                        <span className="expand-chev">›</span>
                      </div>
                      <h3 className="card-title">{pl.title}</h3>
                      {pl.summary && <p className="card-body clamp2">{pl.summary}</p>}
                      {(status === "in_progress" || status === "done" || status === "failed") && (
                        <Sections plan={pl} />
                      )}
                      {pl.result && (
                        <details className="result">
                          <summary>{t("board.result")}</summary>
                          <p>{pl.result.summary}</p>
                          {pl.result.changedFiles.length > 0 && (
                            <>
                              <strong>{t("board.files")}</strong>
                              <ul>
                                {pl.result.changedFiles.map((f) => (
                                  <li key={f} className="mono">
                                    {f}
                                  </li>
                                ))}
                              </ul>
                            </>
                          )}
                          {pl.result.testsRun.length > 0 && (
                            <>
                              <strong>{t("board.tests")}</strong>
                              <ul>
                                {pl.result.testsRun.map((t, i) => (
                                  <li key={i}>{t}</li>
                                ))}
                              </ul>
                            </>
                          )}
                        </details>
                      )}
                      <div className="row">
                        {status === "approved" && (
                          <button className="btn small ghost" onClick={() => void act(() => api.backToDraft(pl.id))}>
                            {t("btn.pullBack")}
                          </button>
                        )}
                        {status === "failed" && (
                          <button
                            className="btn small danger ghost"
                            onClick={() => setDeleting({ kind: "plan", id: pl.id, name: pl.title })}
                          >{t("btn.delete")}</button>
                        )}
                      </div>
                    </article>
                  ))}
                </div>
              </div>
            );
          })}
          {!["approved", "in_progress", "failed"].some(
            (s) => fPlans.filter((p) => p.status === s).length > 0
          ) && <p className="empty">{t("board.emptyApply")}</p>}
        </section>

        {/* ---- TAMAMLANANLAR ---- */}
        <section className="column">
          <header className="col-head">
            <h2>{t("board.completed")}</h2>
            <span className="count">{donePlans.length + archivedTasks.length}</span>
          </header>
          <p className="col-hint">{t("board.completedHint")}</p>
          <div className="cards">
            {donePlans.length === 0 && archivedTasks.length === 0 && (
              <p className="empty">{t("board.emptyDone")}</p>
            )}
            {[...donePlans]
              .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
              .map((pl) => (
                <article
                  key={pl.id}
                  className="card expandable"
                  onClick={(e) => openDrawerFor(pl.taskId)(e)}
                >
                  <div className="card-top">
                    <Badge status={pl.status} labels={planLabels} />
                    {!projectId && <span className="chip accent-chip">{projectName(pl.projectId)}</span>}
                    <span className="expand-chev">›</span>
                  </div>
                  <h3 className="card-title">{pl.title}</h3>
                  <p className="meta">{t("board.taskOf")} {taskTitle(pl.taskId)}</p>
                  {pl.result && (
                    <details className="result">
                      <summary>{t("board.result")}</summary>
                      <p>{pl.result.summary}</p>
                      {pl.result.changedFiles.length > 0 && (
                        <>
                          <strong>{t("board.files")}</strong>
                          <ul>
                            {pl.result.changedFiles.map((f) => (
                              <li key={f} className="mono">
                                {f}
                              </li>
                            ))}
                          </ul>
                        </>
                      )}
                      {pl.result.testsRun.length > 0 && (
                        <>
                          <strong>{t("board.tests")}</strong>
                          <ul>
                            {pl.result.testsRun.map((t, i) => (
                              <li key={i}>{t}</li>
                            ))}
                          </ul>
                        </>
                      )}
                    </details>
                  )}
                  <div className="row">
                    <button
                      className="btn small danger ghost"
                      onClick={() => setDeleting({ kind: "plan", id: pl.id, name: pl.title })}
                    >
                      {t("btn.delete")}
                    </button>
                  </div>
                </article>
              ))}
            {archivedTasks.map((tk) => (
              <article key={tk.id} className="card dim">
                <div className="card-top">
                  <Badge status={tk.status} labels={taskLabels} />
                  {!projectId && <span className="chip accent-chip">{projectName(tk.projectId)}</span>}
                </div>
                <h3 className="card-title">{tk.title}</h3>
                {tk.body && <p className="card-body clamp2">{tk.body}</p>}
                <div className="row">
                  <button
                    className="btn small danger ghost"
                    onClick={() => setDeleting({ kind: "task", id: tk.id, name: tk.title })}
                  >
                    {t("btn.delete")}
                  </button>
                </div>
              </article>
            ))}
          </div>
        </section>
      </main>

      {/* ---- detay cekmecesi ---- */}
      <DetailModal
        task={drawerTaskId ? fTasks.find((t) => t.id === drawerTaskId) ?? null : null}
        plans={drawerTaskId ? fPlans.filter((p) => p.taskId === drawerTaskId) : []}
        projectName={
          drawerTaskId
            ? projectName(fTasks.find((t) => t.id === drawerTaskId)?.projectId ?? "")
            : ""
        }
        onClose={() => setDrawerTaskId(null)}
      />

      {/* ---- diyaloglar ---- */}
      {taskDialog?.mode === "create" && (
        <TaskDialog
          projects={activeProjects.length ? activeProjects : projects}
          task={null}
          presetProjectId={projectId ?? null}
          onClose={() => setTaskDialog(null)}
          onSave={(data, files) => {
            void act(async () => {
              const created = await api.createTask(data);
              for (const f of files) {
                try { await api.addAttachment(created.id, f); } catch (err) { console.error(err); }
              }
              setTaskDialog(null);
            });
          }}
        />
      )}
      {taskDialog?.mode === "edit" && (
        <TaskDialog
          projects={projects}
          task={taskDialog.task}
          presetProjectId={null}
          onClose={() => setTaskDialog(null)}
          onSave={async (data, files, removeIds) => {
            const id = taskDialog.task.id;
            await act(async () => {
              await api.updateTask(id, data);
              for (const rid of removeIds) await api.deleteAttachment(id, rid);
              for (const f of files) {
                try { await api.addAttachment(id, f); } catch (err) { console.error(err); }
              }
              setTaskDialog(null);
            });
          }}
        />
      )}
      {planDialog?.mode === "create" && (
        <PlanDialog
          tasks={fTasks.filter((t) => t.status !== "archived")}
          projects={projects}
          plan={null}
          presetTaskId={planDialog.taskId ?? null}
          onClose={() => setPlanDialog(null)}
          onSave={(payload) => {
            void act(async () => {
              await api.createPlan(payload);
              setPlanDialog(null);
            });
          }}
        />
      )}
      {planDialog?.mode === "edit" && (
        <PlanDialog
          tasks={fTasks.filter((t) => t.status !== "archived")}
          projects={projects}
          plan={planDialog.plan}
          presetTaskId={null}
          onClose={() => setPlanDialog(null)}
          onSave={(payload) => {
            const id = planDialog.plan.id;
            void act(async () => {
              await api.updatePlan(id, payload);
              setPlanDialog(null);
            });
          }}
        />
      )}
      {rejectTarget && (
        <RejectDialog
          planTitle={rejectTarget.title}
          onClose={() => setRejectTarget(null)}
          onReject={(reason) => {
            const id = rejectTarget.id;
            setRejectTarget(null);
            void act(() => api.rejectPlan(id, reason));
          }}
        />
      )}
      {deleting && (
        <ConfirmDialog
          title={deleting.kind === "task" ? `Görevi Sil` : `Planı Sil`}
          description={`'${deleting.name}' ${deleting.kind === "task" ? "görevi tüm planlarıyla birlikte" : ""} kalıcı olarak silinecek. Bu işlem geri alınamaz.`}
          onClose={() => setDeleting(null)}
          onConfirm={() => {
            const { kind, id } = deleting;
            setDeleting(null);
            void act(() => (kind === "task" ? api.deleteTask(id) : api.deletePlan(id)));
          }}
        />
      )}
    </div>
  );
}
