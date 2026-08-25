import { useCallback, useEffect, useRef, useState } from "react";
import type { Plan, Project, Task } from "@relay/shared";
import { api } from "../api";
import { PLAN_LABELS, TASK_LABELS } from "@relay/shared";
import { navigate } from "../router";
import { Badge } from "../components/Badge";
import { TaskDialog } from "../components/TaskDialog";
import { PlanDialog } from "../components/PlanDialog";
import { RejectDialog } from "../components/RejectDialog";
import { ConfirmDialog } from "../components/ConfirmDialog";
import { DetailModal } from "../components/DetailModal";
import { FormattedContent } from "../components/FormattedContent";
import { toast } from "../components/Toast";
import { useT } from "../i18n";
import { getCached, setCached } from "../cache";
import {
  IconInbox, IconSparkle, IconRocket, IconCheckCircle, IconPlus, IconPaperclip,
  IconClock, IconFolder, IconChevronRight, IconCheck,
} from "../components/icons";

type TaskDialogState = { mode: "create" } | { mode: "edit"; task: Task } | null;
type PlanDialogState = { mode: "create"; taskId?: string } | { mode: "edit"; plan: Plan } | null;
type DeletingState = { kind: "task" | "plan"; id: string; name: string } | null;

function waitBadge(createdAt: string) {
  const hours = Math.floor((Date.now() - new Date(createdAt).getTime()) / 3600000);
  if (hours >= 72)
    return (
      <span className="sla err"><IconClock size={12} />{Math.floor(hours / 24)} gündür bekliyor</span>
    );
  if (hours >= 24)
    return <span className="sla warn"><IconClock size={12} />{hours} saattir bekliyor</span>;
  return null;
}

function Sections({ plan, open }: { plan: Plan; open?: boolean }) {
  const [t] = useT();
  return (
    <details className="sections" open={open}>
      <summary>
        {plan.sections.length} bölüm · {plan.affectedFiles.length} dosya
        {plan.supersedesPlanId ? ` · ${t("lbl.revision")}` : ""}
        {!!plan.mergedTaskIds?.length && ` · ${plan.mergedTaskIds.length} ${t("lbl.merged")}`}
      </summary>
      {plan.summary && <p className="plan-summary">{plan.summary}</p>}
      {plan.sections.map((s, i) => (
        <div className="plan-section" key={i}>
          <h5>{s.title}</h5>
          <FormattedContent content={s.body} />
        </div>
      ))}
      {plan.rejectionReason && (
        <div className="reject-box">
          <strong>{t("reject.reason")}: </strong>
          {plan.rejectionReason}
        </div>
      )}
    </details>
  );
}

function ResultDetails({ plan }: { plan: Plan }) {
  const [t] = useT();
  if (!plan.result) return null;
  return (
    <details className="result">
      <summary>{t("board.result")}</summary>
      <div style={{ margin: "8px 0 4px" }}>
        <FormattedContent content={plan.result.summary} />
      </div>
      {plan.result.changedFiles.length > 0 && (
        <>
          <strong style={{ fontSize: 11.5, color: "var(--ink-3)" }}>{t("board.files")}</strong>
          <ul className="result-files">
            {plan.result.changedFiles.map((f) => <li key={f}><code>{f}</code></li>)}
          </ul>
        </>
      )}
      {plan.result.testsRun.length > 0 && (
        <>
          <strong style={{ fontSize: 11.5, color: "var(--ink-3)" }}>{t("board.tests")}</strong>
          <ul className="result-files">
            {plan.result.testsRun.map((x, i) => <li key={i}><FormattedContent content={x} /></li>)}
          </ul>
        </>
      )}
    </details>
  );
}

export function Board({ projectId }: { projectId?: string }) {
  const [t] = useT();
  const taskLabels: Record<string, string> = {
    new: t("status.new"), planned: t("status.planned"), done: t("status.done"), archived: t("status.archived"),
  };
  const planLabels: Record<string, string> = {
    draft: t("status.draft"), approved: t("status.approved"), rejected: t("status.rejected"),
    in_progress: t("status.in_progress"), done: t("status.done"), failed: t("status.failed"),
  };
  const [projects, setProjects] = useState<Project[]>(() => getCached("projects") ?? []);
  const [tasks, setTasks] = useState<Task[]>(() => getCached("tasks") ?? []);
  const [plans, setPlans] = useState<Plan[]>(() => getCached("plans") ?? []);
  const [loaded, setLoaded] = useState(false);
  const [liveConnected, setLiveConnected] = useState(false);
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
      // perf: veri değişmemişse re-render atla (polling maliyeti)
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
    const unsubscribe = api.subscribeEvents((event) => {
      setLiveConnected(true);
      if (event.type === "change") {
        void load();
        if (event.entity === "plan" && event.action === "create") {
          toast(`🤖 Ajan yeni plan sundu: ${event.summary ?? ""}`, "info");
        } else if (event.entity === "plan" && event.action === "report") {
          toast(`✅ Ajan görevi tamamladı: ${event.summary ?? ""}`, "ok");
        }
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
      const msg = e instanceof Error ? e.message : String(e);
      setError(msg);
      toast(msg, "err");
    }
  };

  const activeProjects = projectId ? projects.filter((p) => p.id === projectId) : projects;
  const fTasks = projectId ? tasks.filter((tk) => tk.projectId === projectId) : tasks;
  const fPlans = projectId ? plans.filter((p) => p.projectId === projectId) : plans;
  const projectName = (id: string) => projects.find((p) => p.id === id)?.name ?? "?";
  const taskTitle = (id: string) => tasks.find((tk) => tk.id === id)?.title ?? "?";
  const activeTasks = fTasks.filter((tk) => tk.status === "new" || tk.status === "planned");

  const openCard =
    (taskId: string | undefined) =>
    (e: React.MouseEvent<HTMLElement>) => {
      const target = e.target as HTMLElement;
      if (target.closest("button,a,input,textarea,select,details,summary,label")) return;
      if (window.getSelection()?.toString()) return;
      if (taskId) setDrawerTaskId(taskId);
    };

  const reviewPlans = [...fPlans]
    .filter((p) => p.status === "draft" || p.status === "rejected")
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  const donePlans = [...fPlans].filter((p) => p.status === "done")
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  const archivedTasks = fTasks.filter((tk) => tk.status === "archived");
  const applyGroups: [Plan["status"], string][] = [
    ["approved", t("board.approved")],
    ["in_progress", t("board.inProgress")],
    ["failed", t("board.failed")],
  ];

  return (
    <div className="page wide">
      <header className="page-head">
        <div>
          <div className="row" style={{ gap: 10, alignItems: "center" }}>
            <h1 style={{ margin: 0 }}>{t("board.title")}</h1>
            <div className="live-pill" title="Canlı SSE senkronizasyonu aktif">
              <span className="live-dot" />
              <span>{liveConnected ? "Canlı" : "Bağlanıyor…"}</span>
            </div>
          </div>
          <p className="sub">{t("board.sub")}</p>
        </div>
        <button
          className="btn primary"
          onClick={() =>
            projects.length === 0 ? toast(t("board.noProjectWarn"), "err") : setTaskDialog({ mode: "create" })
          }
        >
          <IconPlus size={15} />
          {t("board.newTask")}
        </button>
      </header>

      {/* proje filtresi */}
      <div className="filterbar">
        <button className={`fpill${!projectId ? " on" : ""}`} onClick={() => navigate("board")}>
          <IconFolder size={13} /> {t("board.allProjects")} <span className="n">{tasks.length}</span>
        </button>
        {projects.map((p) => (
          <button key={p.id} className={`fpill${projectId === p.id ? " on" : ""}`} onClick={() => navigate(`board/${p.id}`)}>
            {p.name} <span className="n">{tasks.filter((tk) => tk.projectId === p.id).length}</span>
          </button>
        ))}
        <button className="fpill" onClick={() => navigate("projects")} title="Yeni proje ekle">
          <IconPlus size={13} /> {t("nav.projects")}
        </button>
      </div>

      {error && <div className="banner error" role="alert"><IconInbox size={15} />{error}</div>}

      {projects.length === 0 && loaded && (
        <div className="empty-state card" style={{ marginTop: 20 }}>
          <IconFolder size={26} />
          <p className="t">Henüz proje yok</p>
          <p className="d">Ajanın çalışacağı repo yolunu tanımla; feedback&apos;ler proje altına düşer.</p>
          <button className="btn primary sm" onClick={() => navigate("projects")}>Projelere git</button>
        </div>
      )}

      <main className="board">
        {/* ---- GÖREVLER ---- */}
        <section className="column">
          <div className="col-head"><IconInbox size={14} /><h2>{t("board.tasks")}</h2><span className="count">{activeTasks.length}</span></div>
          <p className="col-hint">{t("board.tasksHint")}</p>
          <div className="cards">
            {!loaded &&
              [0, 1].map((i) => (
                <div key={i} className="card skel-card">
                  <div className="skel-line w60" /><div className="skel-line w90" /><div className="skel-line w80" />
                </div>
              ))}
            {loaded && activeTasks.length === 0 && <p className="empty small">{t("board.emptyTasks")}</p>}
            {[...activeTasks]
              .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
              .map((tk) => (
                <article key={tk.id} className="card interactive tcard" onClick={openCard(tk.id)}>
                  <IconChevronRight size={14} className="expand-chev" />
                  <div className="card-top">
                    <Badge status={tk.status} labels={taskLabels} />
                    {!projectId && <span className="chip accent">{projectName(tk.projectId)}</span>}
                    <span className="chip">{tk.source}</span>
                    {!!tk.attachments?.length && (
                      <span className="chip"><IconPaperclip size={11} />{tk.attachments.length}</span>
                    )}
                  </div>
                  <h3>{tk.title}</h3>
                  {tk.body && <p className="card-body">{tk.body}</p>}
                  <div className="tcard-actions">
                    <button className="btn primary sm" onClick={() => setPlanDialog({ mode: "create", taskId: tk.id })}>
                      <IconSparkle size={13} />{t("btn.planCreate")}
                    </button>
                    <button className="btn ghost sm" aria-label={t("btn.edit")} onClick={() => setTaskDialog({ mode: "edit", task: tk })}>
                      {t("btn.edit")}
                    </button>
                    <button className="btn danger sm" onClick={() => setDeleting({ kind: "task", id: tk.id, name: tk.title })}>
                      {t("btn.delete")}
                    </button>
                  </div>
                </article>
              ))}
          </div>
        </section>

        {/* ---- PLANLAR / İNCELEME ---- */}
        <section className="column">
          <div className="col-head"><IconSparkle size={14} /><h2>{t("board.review")}</h2><span className="count">{reviewPlans.length}</span></div>
          <p className="col-hint">{t("board.reviewHint")}</p>
          <div className="cards">
            {loaded && reviewPlans.length === 0 && <p className="empty small">{t("board.emptyReview")}</p>}
            {reviewPlans.map((pl) => (
              <article key={pl.id} className="card interactive tcard" onClick={openCard(pl.taskId)}>
                <IconChevronRight size={14} className="expand-chev" />
                <div className="card-top">
                  <Badge status={pl.status} labels={planLabels} />
                  {!projectId && <span className="chip accent">{projectName(pl.projectId)}</span>}
                </div>
                <h3>{pl.title}</h3>
                {pl.summary && <p className="card-body">{pl.summary}</p>}
                <div className="meta">{waitBadge(pl.createdAt)}</div>
                <Sections plan={pl} />
                <div className="tcard-actions">
                  <button className="btn primary sm" onClick={(e) => { e.stopPropagation(); void act(() => api.approvePlan(pl.id), "Plan onaylandı — ajan üstlenebilir"); }}>
                    <IconCheck size={13} />{t("btn.approve")}
                  </button>
                  <button className="btn danger sm" onClick={(e) => { e.stopPropagation(); setRejectTarget(pl); }}>
                    {t("btn.reject")}
                  </button>
                  <button className="btn ghost sm" onClick={(e) => { e.stopPropagation(); setPlanDialog({ mode: "edit", plan: pl }); }}>
                    {t("btn.edit")}
                  </button>
                  <button className="btn ghost sm" onClick={(e) => { e.stopPropagation(); setDeleting({ kind: "plan", id: pl.id, name: pl.title }); }}>
                    {t("btn.delete")}
                  </button>
                </div>
              </article>
            ))}
          </div>
        </section>

        {/* ---- UYGULAMA ---- */}
        <section className="column">
          <div className="col-head"><IconRocket size={14} /><h2>{t("board.apply")}</h2><span className="count">{fPlans.filter((p) => ["approved", "in_progress", "failed"].includes(p.status)).length}</span></div>
          <p className="col-hint">{t("board.applyHint")}</p>
          {applyGroups.map(([status, label]) => {
            const items = fPlans.filter((p) => p.status === status);
            if (items.length === 0) return null;
            return (
              <div key={status} className="apply-section">
                <h4>{label}</h4>
                <div className="cards">
                  {items.map((pl) => (
                    <article key={pl.id} className="card interactive tcard" onClick={openCard(pl.taskId)}>
                      <IconChevronRight size={14} className="expand-chev" />
                      <div className="card-top">
                        <Badge status={pl.status} labels={planLabels} />
                        {!projectId && <span className="chip accent">{projectName(pl.projectId)}</span>}
                      </div>
                      <h3>{pl.title}</h3>
                      {pl.summary && <p className="card-body">{pl.summary}</p>}
                      <Sections plan={pl} open={pl.status !== "in_progress"} />
                      <ResultDetails plan={pl} />
                      {(status === "approved" || status === "failed") && (
                        <div className="tcard-actions">
                          {status === "approved" && (
                            <button className="btn ghost sm" onClick={(e) => { e.stopPropagation(); void act(() => api.backToDraft(pl.id), "Onay geri çekildi"); }}>
                              {t("btn.pullBack")}
                            </button>
                          )}
                          {status === "failed" && (
                            <button className="btn danger sm" onClick={(e) => { e.stopPropagation(); setDeleting({ kind: "plan", id: pl.id, name: pl.title }); }}>
                              {t("btn.delete")}
                            </button>
                          )}
                        </div>
                      )}
                    </article>
                  ))}
                </div>
              </div>
            );
          })}
          {!["approved", "in_progress", "failed"].some((s) => fPlans.some((p) => p.status === s)) && (
            <p className="empty small">{t("board.emptyApply")}</p>
          )}
        </section>

        {/* ---- TAMAMLANANLAR ---- */}
        <section className="column">
          <div className="col-head"><IconCheckCircle size={14} /><h2>{t("board.completed")}</h2><span className="count">{donePlans.length + archivedTasks.length}</span></div>
          <p className="col-hint">{t("board.completedHint")}</p>
          <div className="cards">
            {donePlans.length === 0 && archivedTasks.length === 0 && <p className="empty small">{t("board.emptyDone")}</p>}
            {donePlans.map((pl) => (
              <article key={pl.id} className="card interactive tcard" onClick={openCard(pl.taskId)}>
                <IconChevronRight size={14} className="expand-chev" />
                <div className="card-top">
                  <Badge status={pl.status} labels={planLabels} />
                  {!projectId && <span className="chip accent">{projectName(pl.projectId)}</span>}
                </div>
                <h3>{pl.title}</h3>
                <p className="meta muted small">{t("lbl.taskOf")} {taskTitle(pl.taskId)}</p>
                <ResultDetails plan={pl} />
                <div className="tcard-actions">
                  <button className="btn ghost sm" onClick={(e) => { e.stopPropagation(); setDeleting({ kind: "plan", id: pl.id, name: pl.title }); }}>
                    {t("btn.delete")}
                  </button>
                </div>
              </article>
            ))}
            {archivedTasks.map((tk) => (
              <article key={tk.id} className="card tcard" style={{ opacity: 0.7 }} onClick={openCard(tk.id)}>
                <div className="card-top">
                  <Badge status={tk.status} labels={taskLabels} />
                  {!projectId && <span className="chip accent">{projectName(tk.projectId)}</span>}
                </div>
                <h3>{tk.title}</h3>
                <div className="tcard-actions">
                  <button className="btn ghost sm" onClick={(e) => { e.stopPropagation(); setDeleting({ kind: "task", id: tk.id, name: tk.title }); }}>
                    {t("btn.delete")}
                  </button>
                </div>
              </article>
            ))}
          </div>
        </section>
      </main>

      <DetailModal
        task={drawerTaskId ? fTasks.find((tk) => tk.id === drawerTaskId) ?? null : null}
        plans={drawerTaskId ? fPlans.filter((p) => p.taskId === drawerTaskId) : []}
        projectName={drawerTaskId ? projectName(fTasks.find((tk) => tk.id === drawerTaskId)?.projectId ?? "") : ""}
        onClose={() => setDrawerTaskId(null)}
      />

      {taskDialog?.mode === "create" && (
        <TaskDialog
          projects={activeProjects.length ? activeProjects : projects}
          task={null}
          presetProjectId={projectId ?? null}
          onClose={() => setTaskDialog(null)}
          onSave={(data, files) => {
            void act(async () => {
              const created = await api.createTask(data);
              for (const f of files) await api.addAttachment(created.id, f).catch((err) => console.error(err));
              setTaskDialog(null);
              toast("Görev eklendi", "ok");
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
              for (const f of files) await api.addAttachment(id, f).catch((err) => console.error(err));
              setTaskDialog(null);
              toast("Görev güncellendi", "ok");
            });
          }}
        />
      )}
      {planDialog?.mode === "create" && (
        <PlanDialog
          tasks={fTasks.filter((tk) => tk.status !== "archived")}
          projects={projects}
          plan={null}
          presetTaskId={planDialog.taskId ?? null}
          onClose={() => setPlanDialog(null)}
          onSave={(payload) => {
            void act(async () => {
              await api.createPlan(payload);
              setPlanDialog(null);
              toast("Taslak plan oluşturuldu", "ok");
            });
          }}
        />
      )}
      {planDialog?.mode === "edit" && (
        <PlanDialog
          tasks={fTasks.filter((tk) => tk.status !== "archived")}
          projects={projects}
          plan={planDialog.plan}
          presetTaskId={null}
          onClose={() => setPlanDialog(null)}
          onSave={(payload) => {
            const id = planDialog.plan.id;
            void act(async () => {
              await api.updatePlan(id, payload);
              setPlanDialog(null);
              toast("Plan güncellendi", "ok");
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
            void act(() => api.rejectPlan(id, reason), "Reddedildi — sebep AI'a iletildi");
          }}
        />
      )}
      {deleting && (
        <ConfirmDialog
          title={deleting.kind === "task" ? "Görevi Sil" : "Planı Sil"}
          description={`'${deleting.name}' ${deleting.kind === "task" ? "görevi tüm planlarıyla birlikte" : ""} kalıcı olarak silinecek. Bu işlem geri alınamaz.`}
          onClose={() => setDeleting(null)}
          onConfirm={() => {
            const { kind, id } = deleting;
            setDeleting(null);
            void act(
              kind === "task" ? () => api.deleteTask(id) : () => api.deletePlan(id),
              kind === "task" ? "Görev silindi" : "Plan silindi"
            );
          }}
        />
      )}
    </div>
  );
}
