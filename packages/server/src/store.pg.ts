// Postgres tabanli Store — JsonStore ile ayni public API (IStore).
// Aktif etmek icin ortam: STORE=db ve DATABASE_URL (Supabase pooler baglanti dizisi)
import postgres from "postgres";
import fs from "node:fs";
import path from "node:path";
import { randomUUID } from "node:crypto";
import type {
  ActorCtx,
  IStore,
  Project,
  Task,
  Plan,
  PlanStatus,
  TaskStatus,
  CreateProjectInput,
  UpdateProjectInput,
  CreateTaskInput,
  UpdateTaskInput,
  PlanInput,
  UpdatePlanInput,
  AuditEntry,
  AttachmentMeta,
} from "@relay/shared";
import { StoreError } from "./store.js";
import { canonicalRepoPath } from "@relay/shared";

type Sql = ReturnType<typeof postgres>;
type Row = Record<string, unknown>;

function nowIso(): string {
  return new Date().toISOString();
}

function sanitizeName(name: string): string {
  return name.replace(/[^a-zA-Z0-9._-]/g, "_").slice(-80) || "dosya";
}

interface ProjectRow extends Row {
  id: string;
  name: string;
  description: string;
  repo_path: string;
  portal_slug: string | null;
  portal_enabled: boolean;
  portal_welcome: string | null;
  owner_id: string | null;
  lock_token: string | null;
  lock_expires: Date | string | null;
  created_at: Date;
  updated_at: Date;
}
interface TaskRow extends Row {
  id: string;
  project_id: string;
  title: string;
  body: string;
  source: string;
  status: TaskStatus;
  analysis: string | null;
  attachments: Array<{ id: string; name: string; mime: string; size: number }> | null;
  owner_id: string | null;
  created_at: Date;
  updated_at: Date;
}
interface PlanRow extends Row {
  id: string;
  task_id: string;
  project_id: string;
  title: string;
  summary: string;
  sections: Array<{ title: string; body: string }>;
  affected_files: string[];
  supersedes_plan_id: string | null;
  merged_task_ids: string[] | null;
  status: PlanStatus;
  rejection_reason: string | null;
  result: { outcome: "done" | "failed"; summary: string; changedFiles: string[]; testsRun: string[] } | null;
  owner_id: string | null;
  created_at: Date;
  updated_at: Date;
}

export class PgStore implements IStore {
  readonly dataDir: string;
  readonly dbPath = "postgres";
  private sql: Sql;
  /** OAuth katmanı için ham SQL erişimi (IStore dışı, sunucu-özeli). */
  get sqlHandle(): Sql {
    return this.sql;
  }
  onTaskCreated?: (t: { id: string; projectId: string }) => void;

  constructor(dataDir: string) {
    this.dataDir = dataDir;
    const url = process.env.DATABASE_URL;
    if (!url) throw new Error("STORE=db icin DATABASE_URL zorunlu");
    this.sql = postgres(url, { prepare: false, max: 5 });
  }

  async close(): Promise<void> {
    await this.sql.end();
  }

  // ---- mappers ----
  private mapProject(r: Row): Project {
    const pr = r as ProjectRow;
    const lockExpires = pr.lock_expires ? new Date(pr.lock_expires).getTime() : 0;
    const isLocked = lockExpires > Date.now();
    return {
      id: String(pr.id),
      name: String(pr.name),
      description: String(pr.description ?? ""),
      repoPath: String(pr.repo_path ?? ""),
      portalSlug: pr.portal_slug ? String(pr.portal_slug) : undefined,
      portalEnabled: Boolean(pr.portal_enabled),
      portalWelcome: pr.portal_welcome ? String(pr.portal_welcome) : undefined,
      ownerId: pr.owner_id ? String(pr.owner_id) : undefined,
      lock:
        isLocked && pr.lock_token
          ? {
              token: String(pr.lock_token),
              expiresAt: lockExpires,
            }
          : undefined,
      createdAt: new Date(pr.created_at).toISOString(),
      updatedAt: new Date(pr.updated_at).toISOString(),
    };
  }

  private mapTask(r: Row): Task {
    const tr = r as TaskRow;
    return {
      id: String(tr.id),
      projectId: String(tr.project_id),
      title: String(tr.title),
      body: String(tr.body ?? ""),
      source: String(tr.source ?? "manual"),
      status: tr.status as TaskStatus,
      analysis: tr.analysis ? String(tr.analysis) : undefined,
      attachments: Array.isArray(tr.attachments)
        ? (tr.attachments as Array<{ id: string; name: string; mime: string; size: number }>)
        : [],
      ownerId: tr.owner_id ? String(tr.owner_id) : undefined,
      createdAt: new Date(tr.created_at).toISOString(),
      updatedAt: new Date(tr.updated_at).toISOString(),
    };
  }

  private mapPlan(r: Row): Plan {
    const plr = r as PlanRow;
    return {
      id: String(plr.id),
      taskId: String(plr.task_id),
      projectId: String(plr.project_id),
      title: String(plr.title),
      summary: String(plr.summary ?? ""),
      sections: Array.isArray(plr.sections)
        ? (plr.sections as Array<{ title: string; body: string }>)
        : [],
      affectedFiles: Array.isArray(plr.affected_files) ? (plr.affected_files as string[]) : [],
      supersedesPlanId: plr.supersedes_plan_id ? String(plr.supersedes_plan_id) : undefined,
      mergedTaskIds: Array.isArray(plr.merged_task_ids) ? (plr.merged_task_ids as string[]) : [],
      status: plr.status as PlanStatus,
      rejectionReason: plr.rejection_reason ? String(plr.rejection_reason) : undefined,
      result: (plr.result as PlanRow["result"]) ?? undefined,
      ownerId: plr.owner_id ? String(plr.owner_id) : undefined,
      createdAt: new Date(plr.created_at).toISOString(),
      updatedAt: new Date(plr.updated_at).toISOString(),
    };
  }

  // ---- Projects ----
  async listProjects(ctx?: ActorCtx): Promise<Project[]> {
    const rows = ctx?.actorId
      ? await this.sql`select * from projects where owner_id is null or owner_id = ${ctx.actorId} order by created_at`
      : await this.sql`select * from projects order by created_at`;
    return rows.map((r) => this.mapProject(r));
  }

  async getProject(id: string): Promise<Project | undefined> {
    const rows = await this.sql`select * from projects where id = ${id}`;
    return rows[0] ? this.mapProject(rows[0]) : undefined;
  }

  private async requireProject(id: string): Promise<Project> {
    const p = await this.getProject(id);
    if (!p) throw new StoreError(`Proje bulunamadi: ${id}`, 404);
    return p;
  }

  async createProject(input: CreateProjectInput, ctx?: ActorCtx): Promise<Project> {
    // Idempotent dedup: aynı kanonik repo yolu -> mevcut proje döner (çoklu-CLI güvenliği).
    if (input.repoPath?.trim()) {
      const canon = canonicalRepoPath(input.repoPath);
      const candidates = ctx?.actorId
        ? await this.sql`select * from projects where owner_id is null or owner_id = ${ctx.actorId}`
        : await this.sql`select * from projects`;
      const hit = candidates.find(
        (r) => r.repo_path && canonicalRepoPath(String(r.repo_path)) === canon
      );
      if (hit) return { ...this.mapProject(hit), existing: true } as unknown as Project;
    }
    const rows = ctx?.actorId
      ? await this.sql`insert into projects (name, description, repo_path, owner_id) values (${input.name.trim()}, ${input.description ?? ""}, ${input.repoPath ?? ""}, ${ctx.actorId}) returning *`
      : await this.sql`insert into projects (name, description, repo_path) values (${input.name.trim()}, ${input.description ?? ""}, ${input.repoPath ?? ""}) returning *`;
    const p = this.mapProject(rows[0]);
    await this.log("human", "project.created", "project", p.id, p.name);
    return p;
  }

  async updateProject(id: string, patch: UpdateProjectInput): Promise<Project> {
    await this.requireProject(id);
      const rows =
        await this.sql`update projects set
        name = coalesce(${patch.name !== undefined ? patch.name.trim() : null}, name),
        description = coalesce(${patch.description ?? null}, description),
        repo_path = coalesce(${patch.repoPath ?? null}, repo_path),
        portal_welcome = coalesce(${(patch as { portalWelcome?: string }).portalWelcome ?? null}, portal_welcome),
        updated_at = ${nowIso()}
      where id = ${id} returning *`;
    return this.mapProject(rows[0]);
  }

  async deleteProject(id: string): Promise<boolean> {
    const project = await this.requireProject(id);
    await this.sql`delete from projects where id = ${id}`;
    await this.log("system", "project.deleted", "project", id, project.name);
    return true;
  }

  // ---- Tasks ----
  async listTasks(filter?: { projectId?: string; status?: TaskStatus }, ctx?: ActorCtx): Promise<Task[]> {
    const ownerClause = ctx?.actorId ? this.sql` and (owner_id is null or owner_id = ${ctx.actorId})` : this.sql``;
    if (filter?.projectId && filter?.status) {
      return (
        await this.sql`select * from tasks where project_id = ${filter.projectId} and status = ${filter.status}${ownerClause} order by created_at desc`
      ).map((r) => this.mapTask(r));
    }
    if (filter?.projectId) {
      return (
        await this.sql`select * from tasks where project_id = ${filter.projectId}${ownerClause} order by created_at desc`
      ).map((r) => this.mapTask(r));
    }
    if (filter?.status) {
      return (
        await this.sql`select * from tasks where status = ${filter.status}${ownerClause} order by created_at desc`
      ).map((r) => this.mapTask(r));
    }
    return (
      await this.sql`select * from tasks where true${ownerClause} order by created_at desc`
    ).map((r) => this.mapTask(r));
  }

  async getTask(id: string): Promise<Task | undefined> {
    const rows = await this.sql`select * from tasks where id = ${id}`;
    return rows[0] ? this.mapTask(rows[0]) : undefined;
  }

  private async requireTask(id: string): Promise<Task> {
    const t = await this.getTask(id);
    if (!t) throw new StoreError(`Gorev bulunamadi: ${id}`, 404);
    return t;
  }

  async createTask(input: CreateTaskInput, ctx?: ActorCtx): Promise<Task> {
    await this.requireProject(input.projectId);
    const rows = ctx?.actorId
      ? await this.sql`insert into tasks (project_id, title, body, source, owner_id)
          values (${input.projectId}, ${input.title.trim()}, ${input.body ?? ""}, ${input.source ?? "manual"}, ${ctx.actorId})
          returning *`
      : await this.sql`insert into tasks (project_id, title, body, source)
          values (${input.projectId}, ${input.title.trim()}, ${input.body ?? ""}, ${input.source ?? "manual"})
          returning *`;
    const task = this.mapTask(rows[0]);
    await this.log("human", "task.created", "task", task.id, task.title);
    if (this.onTaskCreated) this.onTaskCreated({ id: task.id, projectId: task.projectId });
    return task;
  }

  async updateTask(id: string, patch: UpdateTaskInput): Promise<Task> {
    await this.requireTask(id);
    const rows =
      await this.sql`update tasks set
        title = coalesce(${patch.title !== undefined ? patch.title.trim() : null}, title),
        body = coalesce(${patch.body ?? null}, body),
        status = coalesce(${patch.status ?? null}, status),
        updated_at = ${nowIso()}
      where id = ${id} returning *`;
    return this.mapTask(rows[0]);
  }

  async deleteTask(id: string): Promise<boolean> {
    const task = await this.requireTask(id);
    await this.sql`delete from tasks where id = ${id}`;
    await this.log("system", "task.deleted", "task", id, task.title);
    return true;
  }

  // ---- Plans ----
  async listPlans(filter?: { projectId?: string; status?: PlanStatus }, ctx?: ActorCtx): Promise<Plan[]> {
    const ownerClause = ctx?.actorId ? this.sql` and (owner_id is null or owner_id = ${ctx.actorId})` : this.sql``;
    const rows = filter?.projectId && filter?.status
      ? await this.sql`select * from plans where project_id = ${filter.projectId} and status = ${filter.status}${ownerClause} order by created_at desc`
      : filter?.projectId
        ? await this.sql`select * from plans where project_id = ${filter.projectId}${ownerClause} order by created_at desc`
        : filter?.status
          ? await this.sql`select * from plans where status = ${filter.status}${ownerClause} order by created_at desc`
          : await this.sql`select * from plans where true${ownerClause} order by created_at desc`;
    return rows.map((r) => this.mapPlan(r));
  }

  async getPlan(id: string): Promise<Plan | undefined> {
    const rows = await this.sql`select * from plans where id = ${id}`;
    return rows[0] ? this.mapPlan(rows[0]) : undefined;
  }

  private async requirePlan(id: string): Promise<Plan> {
    const p = await this.getPlan(id);
    if (!p) throw new StoreError(`Plan bulunamadi: ${id}`, 404);
    return p;
  }

  async createPlan(input: PlanInput, ctx?: ActorCtx): Promise<Plan> {
    const task = await this.requireTask(input.taskId);
    const project = await this.requireProject(task.projectId);
    if (input.supersedesPlanId) {
      const prev = await this.requirePlan(input.supersedesPlanId);
      if (prev.taskId !== task.id) throw new StoreError("supersedesPlanId baska goreve ait");
      if (prev.status !== "rejected" && prev.status !== "failed") {
        throw new StoreError(`Yalnizca rejected/failed planin yerine yeni taslak cekilebilir (${prev.status})`);
      }
    }
    const merged: string[] = [];
    for (const dupId of input.mergedTaskIds ?? []) {
      if (dupId === task.id) throw new StoreError("mergedTaskIds ana gorevi iceremez");
      const dup = await this.requireTask(dupId);
      if (dup.projectId !== project.id) {
        throw new StoreError("Birlestirilecek gorev baska projede olamaz");
      }
      await this.sql`update tasks set status = 'archived', updated_at = ${nowIso()} where id = ${dup.id}`;
      merged.push(dup.id);
    }
    const rows = ctx?.actorId
      ? await this.sql`insert into plans (task_id, project_id, title, summary, sections, affected_files, supersedes_plan_id, merged_task_ids, owner_id)
          values (${task.id}, ${project.id}, ${input.title.trim()}, ${input.summary ?? ""},
                  ${this.sql.json(input.sections)}, ${this.sql.array(input.affectedFiles ?? [])},
                  ${input.supersedesPlanId ?? null}, ${this.sql.array(merged)}, ${ctx.actorId})
          returning *`
      : await this.sql`insert into plans (task_id, project_id, title, summary, sections, affected_files, supersedes_plan_id, merged_task_ids)
          values (${task.id}, ${project.id}, ${input.title.trim()}, ${input.summary ?? ""},
                  ${this.sql.json(input.sections)}, ${this.sql.array(input.affectedFiles ?? [])},
                  ${input.supersedesPlanId ?? null}, ${this.sql.array(merged)})
          returning *`;
    await this.sql`update tasks set status = 'planned', updated_at = ${nowIso()} where id = ${task.id} and status = 'new'`;
    const plan = this.mapPlan(rows[0]);
    await this.log("agent", "plan.created", "plan", plan.id, `${plan.title} (${task.title})`);
    return plan;
  }

  async updatePlan(id: string, patch: UpdatePlanInput): Promise<Plan> {
    const plan = await this.requirePlan(id);
    if (plan.status !== "draft" && plan.status !== "rejected") {
      throw new StoreError("Plan icerigi yalnizca draft/rejected durumunda duzenlenebilir");
    }
    const rows =
      await this.sql`update plans set
        title = coalesce(${patch.title !== undefined ? patch.title.trim() : null}, title),
        summary = coalesce(${patch.summary ?? null}, summary),
        sections = coalesce(${patch.sections ? this.sql.json(patch.sections) : null}, sections),
        affected_files = coalesce(${patch.affectedFiles ? this.sql.array(patch.affectedFiles) : null}, affected_files),
        updated_at = ${nowIso()}
      where id = ${id} returning *`;
    return this.mapPlan(rows[0]);
  }

  async transitionPlan(id: string, to: PlanStatus, reason?: string): Promise<Plan> {
    const plan = await this.requirePlan(id);
    const allowed: Record<string, string[]> = {
      draft: ["approved", "rejected"],
      rejected: ["draft", "approved"],
      approved: ["in_progress", "draft"],
      in_progress: ["done", "failed"],
      done: [],
      failed: ["draft", "approved"],
    };
    if (!(allowed[plan.status] ?? []).includes(to)) {
      throw new StoreError(`Gecis gecersiz: ${plan.status} -> ${to}`);
    }
    if (to === "rejected" && !(reason ?? "").trim()) {
      throw new StoreError("Reddetmek icin sebep zorunlu");
    }
    if (to === "rejected") {
      await this.sql`update plans set rejection_reason = ${(reason ?? "").trim()} where id = ${id}`;
      await this.log("human", "plan.rejected", "plan", id, `${plan.title}: ${reason}`);
    } else {
      await this.log("human", `plan.${to}`, "plan", id, plan.title);
    }
    await this.sql`update plans set status = ${to}, updated_at = ${nowIso()} where id = ${id}`;
    const updated = await this.getPlan(id);
    if (!updated) throw new StoreError("Plan guncellenemedi", 500);
    return updated;
  }

  async claimTask(id: string): Promise<{ plan: Plan; task: Task; project: Project }> {
    const plan = await this.requirePlan(id);
    if (plan.status !== "approved") {
      throw new StoreError("Gorev talep edilemedi: plan durumu 'approved' olmali");
    }
    await this.sql`update plans set status = 'in_progress', updated_at = ${nowIso()} where id = ${id}`;
    const planAfter = await this.requirePlan(id);
    const task = await this.requireTask(plan.taskId);
    const project = await this.requireProject(plan.projectId);
    return { plan: planAfter, task, project };
  }

  async reportResult(
    id: string,
    result: { outcome: "done" | "failed"; summary: string; changedFiles: string[]; testsRun: string[] }
  ): Promise<Plan> {
    const plan = await this.requirePlan(id);
    if (plan.status !== "in_progress") throw new StoreError("Sonuc bildirilemedi: in_progress olmali");
    const newStatus: PlanStatus = result.outcome === "done" ? "done" : "failed";
    await this.sql`update plans set status = ${newStatus}, result = ${this.sql.json(result)}, updated_at = ${nowIso()} where id = ${id}`;
    if (result.outcome === "done") {
      await this.sql`update tasks set status = 'done', updated_at = ${nowIso()} where id = ${plan.taskId}`;
    }
    await this.log("agent", `plan.${newStatus}`, "plan", id, `${plan.title}: ${result.summary.slice(0, 120)}`);
    const updated = await this.getPlan(id);
    if (!updated) throw new StoreError("Plan bulunamadi", 500);
    return updated;
  }

  async deletePlan(id: string): Promise<boolean> {
    const plan = await this.requirePlan(id);
    await this.sql`delete from plans where id = ${id}`;
    await this.log("system", "plan.deleted", "plan", id, plan.title);
    return true;
  }

  // ==== Overview / nextAction ====
  async overview(projectId?: string, ctx?: ActorCtx): Promise<Array<{
    projectId: string;
    name: string;
    repoPath: string;
    newTasks: number;
    draftPlans: number;
    rejectedPlans: number;
    approvedPlans: number;
    inProgressPlans: number;
    donePlans: number;
    failedPlans: number;
  }>> {
    const out: Array<{
      projectId: string;
      name: string;
      repoPath: string;
      newTasks: number;
      draftPlans: number;
      rejectedPlans: number;
      approvedPlans: number;
      inProgressPlans: number;
      donePlans: number;
      failedPlans: number;
    }> = [];
    for (const p of await this.listProjects(ctx)) {
      if (projectId && p.id !== projectId) continue;
      const tasks = await this.listTasks({ projectId: p.id }, ctx);
      const plans = await this.listPlans({ projectId: p.id }, ctx);
      const c = (s: PlanStatus) => plans.filter((x) => x.status === s).length;
      out.push({
        projectId: p.id,
        name: p.name,
        repoPath: p.repoPath,
        newTasks: tasks.filter((t) => t.status === "new").length,
        draftPlans: c("draft"),
        rejectedPlans: c("rejected"),
        approvedPlans: c("approved"),
        inProgressPlans: c("in_progress"),
        donePlans: c("done"),
        failedPlans: c("failed"),
      });
    }
    return out;
  }

  private kbIsEmpty(repoPath: string): boolean {
    try {
      const dir1 = path.join(repoPath, ".relay", "memory");
      if (fs.existsSync(dir1) && fs.readdirSync(dir1).some((x) => x.endsWith(".md"))) {
        return false;
      }
      const dir2 = path.join(repoPath, ".relay", "kb");
      if (fs.existsSync(dir2) && fs.readdirSync(dir2).some((x) => x.endsWith(".md"))) {
        return false;
      }
      return true;
    } catch {
      return true;
    }
  }

  async nextAction(projectId?: string, ctx?: ActorCtx): Promise<Record<string, unknown>> {
    const visibleProjects = new Set((await this.listProjects(ctx)).map((p) => p.id));
    const inScope = (id: string) => visibleProjects.has(id) && (!projectId || id === projectId);
    const locked = await this.lockedProjects();
    const plans = await this.listPlans(undefined, ctx);
    const tasks = await this.listTasks(undefined, ctx);

    // 1) Yarim kalan is: once tamamlansin
    const busy = plans.find(
      (p) => p.status === "in_progress" && inScope(p.projectId) && !locked.has(p.projectId)
    );
    if (busy) {
      return {
        action: "continue_work",
        instruction:
          "This plan was claimed earlier but never finished. Continue from where it stopped; call report_result(outcome=done) when finished, or report_result(outcome=failed) if stuck.",
        plan: busy,
        task: tasks.find((t) => t.id === busy.taskId),
        project: await this.getProject(busy.projectId),
      };
    }

    // 2) Onaylanmis is: uygulanmayi bekliyor
    const approved = [...plans]
      .filter((p) => p.status === "approved" && inScope(p.projectId) && !locked.has(p.projectId))
      .sort((a, b) => a.updatedAt.localeCompare(b.updatedAt))[0];
    if (approved) {
      return {
        action: "apply",
        instruction:
          "Call claim_task(planId), then implement the plan inside project.repoPath; when done, send report_result.",
        planId: approved.id,
        planTitle: approved.title,
        project: await this.getProject(approved.projectId),
      };
    }

    // 3) Reddedilen/basarili olmayan plan: sebebini okuyup supersedes ile yeni taslak uret
    const reworkable = [...plans]
      .filter(
        (p) =>
          (p.status === "rejected" || p.status === "failed") &&
          inScope(p.projectId) &&
          !locked.has(p.projectId)
      )
      .sort((a, b) => a.updatedAt.localeCompare(b.updatedAt));
    for (const r of reworkable) {
      const superseded = plans.some((p2) => p2.supersedesPlanId === r.id);
      if (!superseded) {
        const reason =
          r.status === "rejected"
            ? r.rejectionReason ?? "(sebep belirtilmemis)"
            : r.result?.summary ?? "(sonuc ozeti yok)";
        return {
          action: "replan",
          instruction:
            "This plan was rejected or failed; read its reason and produce a NEW draft via submit_plan using supersedesPlanId=<this plan id>. A verification section is mandatory.",
          reason,
          rejectedPlan: r,
          task: tasks.find((t) => t.id === r.taskId),
          project: await this.getProject(r.projectId),
          context: await this.kbPackFor(r.projectId),
        };
      }
    }

    // 4) Plan bekleyen yeni gorev (oncesi: KB yoksa onboarding)
    const pendingProjects = [
      ...new Set(
        tasks.filter((t) => t.status === "new" && inScope(t.projectId)).map((t) => t.projectId)
      ),
    ];
    for (const pid of pendingProjects) {
      if (locked.has(pid)) continue;
      const project = await this.getProject(pid);
      if (project?.repoPath) {
        const kbDir = path.join(project.repoPath, ".relay", "kb");
        if (this.kbIsEmpty(project.repoPath)) {
          return {
            action: "kb_onboard",
            instruction:
              "FIRST STEP: build this project's knowledge base. Explore the repo (folders, package.json, route definitions, key components) and fill these keys via kb_put: overview, stack, structure (folder map + one-line purpose per important file + entry points), screens (route->purpose table if any), flows, conventions. structure.md is the fast-reference layer; agents resolve most questions from it.",
            project,
            kbDir,
          };
        }
      }
    }

    const fresh = [...tasks]
      .filter((t) => t.status === "new" && inScope(t.projectId))
      .sort((a, b) => a.createdAt.localeCompare(b.createdAt))[0];
    if (fresh) {
      const words = (s: string) =>
        new Set(
          s
            .toLocaleLowerCase("tr")
            .split(/[^a-z0-9çğıöşü]+/i)
            .filter((w) => w.length > 2)
        );
      const cur = words(fresh.title);
      const relatedTasks = tasks
        .filter((t) => t.projectId === fresh.projectId && t.id !== fresh.id)
        .map((t) => ({
          taskId: t.id,
          title: t.title,
          status: t.status,
          score: [...cur].filter((w) => words(t.title).has(w)).length,
        }))
        .filter((t) => t.score > 0)
        .sort((a, b) => b.score - a.score)
        .slice(0, 5);
      const recentPlans = plans
        .filter(
          (pl) =>
            pl.projectId === fresh.projectId &&
            ["done", "rejected", "failed"].includes(pl.status)
        )
        .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
        .slice(0, 8)
        .map((pl) => ({
          id: pl.id,
          title: pl.title,
          status: pl.status,
          summary: pl.summary.slice(0, 200),
        }));
      const project = await this.getProject(fresh.projectId);
      const kbDir = project?.repoPath ? path.join(project.repoPath, ".relay", "kb") : null;
      return {
        action: "plan",
        instruction:
          "Read the task, interpret it, and submit a sectioned draft via submit_plan. Never start implementation without human approval. " +
          (kbDir ? `FIRST CONTEXT: if ${kbDir}\\overview.md and structure.md exist, Read them. ` : "") +
          "For image attachments, Read from absolute paths; if a url is given instead, download it with the PAT header (curl -H 'Authorization: Bearer rk_...'). " +
          "VERIFICATION CONTRACT: Read every file listed in affectedFiles BEFORE calling submit_plan; confirm symbols in code; if the KB is missing/wrong, investigate yourself and write findings back via kb_put; include a mandatory 'Doğrulama' section listing what you read. 'Not in KB' does not mean 'not in code'.",
        task: {
          ...fresh,
          attachments: (fresh.attachments ?? []).map((a) => ({
            ...a,
            url: `/api/tasks/${fresh.id}/attachments/${a.id}`,
          })),
        },
        project,
        context: await this.kbPackFor(fresh.projectId),
        relatedContext: { tasks: relatedTasks, recentPlans },
      };
    }

    return { action: "done", instruction: "Nothing for you to do right now." };
  }

  // ---- Personal Access Tokens (rk_...) ----
  async listApiKeys(): Promise<Array<{ id: string; label: string; keyPrefix?: string; createdAt: string }>> {
    const rows = await this.sql`select id, label, key, created_at from api_keys order by created_at desc`;
    return rows.map((r) => ({
      id: String(r.id),
      label: String(r.label),
      keyPrefix: String(r.key).slice(0, 11),
      createdAt: new Date(r.created_at as Date).toISOString(),
    }));
  }

  async createApiKey(label: string, ownerId?: string): Promise<{ id: string; label: string; keyPrefix: string; key: string; createdAt: string }> {
    const key = `rk_${randomUUID().replace(/-/g, "")}`;
    const ts = nowIso();
    const rows = ownerId
      ? await this.sql`insert into api_keys (label, key, owner_id, created_at) values (${label.trim() || "anahtar"}, ${key}, ${ownerId}, ${ts}) returning id, label, created_at`
      : await this.sql`insert into api_keys (label, key, created_at) values (${label.trim() || "anahtar"}, ${key}, ${ts}) returning id, label, created_at`;
    return {
      id: String(rows[0].id),
      label: String(rows[0].label),
      keyPrefix: key.slice(0, 11),
      key,
      createdAt: new Date(rows[0].created_at as Date).toISOString(),
    };
  }

  async deleteApiKey(id: string): Promise<boolean> {
    const rows = await this.sql`delete from api_keys where id = ${id} returning id`;
    return rows.length > 0;
  }

  async deleteApiKeysByOwner(ownerId: string): Promise<number> {
    const rows = await this.sql`delete from api_keys where owner_id = ${ownerId} returning id`;
    return rows.length;
  }

  async findByApiKey(key: string): Promise<{ id: string; label: string; ownerId?: string } | null> {
    const rows = await this.sql`select id, label, owner_id from api_keys where key = ${key}`;
    if (!rows[0]) return null;
    return {
      id: String(rows[0].id),
      label: String(rows[0].label),
      ownerId: rows[0].owner_id ? String(rows[0].owner_id) : undefined,
    };
  }

  /** Planlama paketleri icin kisaltilmis KB icerigi */
  private async kbPackFor(projectId: string) {
    const cap = (v: string | null, n: number) => (v ? v.slice(0, n) : undefined);
    return {
      overview: cap(await this.kbRead(projectId, "overview"), 2000),
      stack: cap(await this.kbRead(projectId, "stack"), 1500),
      structure: cap(await this.kbRead(projectId, "structure"), 2500),
    };
  }

  // ==== Audit / locks / portal / ekler / kb / analiz ====
  async listAudit(limit = 50): Promise<AuditEntry[]> {
    const rows = await this.sql`select * from audit order by ts desc limit ${limit}`;
    return rows.map((r) => ({
      id: String(r.id),
      ts: new Date(r.ts as Date).toISOString(),
      actor: String(r.actor) as "human" | "agent" | "system",
      action: String(r.action),
      entity: String(r.entity) as "project" | "task" | "plan",
      entityId: r.entity_id ? String(r.entity_id) : undefined,
      summary: String(r.summary),
    }));
  }

  private async log(actor: string, action: string, entity: string, entityId: string, summary: string) {
    await this.sql`insert into audit (actor, action, entity, entity_id, summary) values (${actor}, ${action}, ${entity}, ${entityId ?? null}, ${summary})`;
  }

  async acquireLock(projectId: string, minutes = 90): Promise<{ token: string } | { busy: true; until?: string }> {
    const project = await this.requireProject(projectId);
    const exp = (project as unknown as { lock_expires?: string }).lock_expires;
    if (exp && new Date(exp).getTime() > Date.now()) return { busy: true as const, until: exp };
    const token = randomUUID();
    await this.sql`update projects set lock_token = ${token}, lock_expires = ${new Date(Date.now() + minutes * 60000).toISOString()} where id = ${projectId}`;
    return { token };
  }

  async releaseLock(projectId: string, token: string): Promise<boolean> {
    await this.requireProject(projectId);
    const cur = await this.sql`select lock_token from projects where id = ${projectId}`;
    if ((cur[0]?.lock_token as string) !== token) return false;
    await this.sql`update projects set lock_token = null, lock_expires = null where id = ${projectId}`;
    return true;
  }

  private async lockedProjects(): Promise<Set<string>> {
    const rows = await this.sql`select id from projects where lock_expires is not null and lock_expires > now()`;
    return new Set(rows.map((r) => r.id as string));
  }

  async findProjectBySlug(slug: string): Promise<Project | undefined> {
    const rows = await this.sql`select * from projects where portal_slug = ${slug} and portal_enabled = true`;
    return rows[0] ? this.mapProject(rows[0]) : undefined;
  }

  async setPortal(projectId: string, enabled: boolean): Promise<Project | undefined> {
    await this.requireProject(projectId);
    let slug: string | null = enabled ? randomUUID().slice(0, 8) : null;
    if (enabled) {
      const cur = await this.sql`select portal_slug from projects where id = ${projectId}`;
      slug = (cur[0]?.portal_slug as string) ?? slug;
    }
    await this.sql`update projects set portal_enabled = ${enabled}, portal_slug = ${slug}, updated_at = ${nowIso()} where id = ${projectId}`;
    return this.getProject(projectId);
  }

  async createPortalTask(slug: string, input: { title: string; detail: string; email?: string }): Promise<Task> {
    const project = await this.findProjectBySlug(slug);
    if (!project) throw new StoreError("Portal bulunamadi veya kapali", 404);
    const task = await this.createTask({
      projectId: project.id,
      title: input.title,
      body: [input.detail, input.email ? `iletisim: ${input.email}` : ""].filter(Boolean).join("\n"),
      source: "portal",
    });
    await this.log("system", "portal.task_created", "task", task.id, `Portal feedback: ${task.title}`);
    return task;
  }

  // ==== Ekler: icerik DB'de (bytea) saklanir; serverless FS'e bagimlilik yok ====

  async addAttachment(
    taskId: string,
    input: { name: string; mime: string; dataBase64: string }
  ): Promise<AttachmentMeta & { absPath?: string }> {
    const task = await this.requireTask(taskId);
    const buf = Buffer.from(input.dataBase64, "base64");
    if (buf.length === 0) throw new StoreError("Bos ek");
    if (buf.length > 5 * 1024 * 1024) throw new StoreError("Dosya 5MB siniri asiyor");
    const total = (task.attachments ?? []).reduce((s2, a) => s2 + a.size, 0) + buf.length;
    if (total > 20 * 1024 * 1024) throw new StoreError("Gorev basina 20MB siniri asiyor");
    const safe = sanitizeName(input.name);
    const attId = randomUUID();
    const meta: AttachmentMeta = { id: attId, name: safe, mime: input.mime || "application/octet-stream", size: buf.length };
    await this.sql`insert into attachment_files (id, task_id, name, mime, bytes) values (${attId}, ${taskId}, ${safe}, ${meta.mime}, ${buf})`;
    const next = [...(task.attachments ?? []), meta];
    await this.sql`update tasks set attachments = ${this.sql.json(next)}, updated_at = ${nowIso()} where id = ${taskId}`;
    return meta;
  }

  async removeAttachment(taskId: string, attId: string): Promise<Task | undefined> {
    const task = await this.requireTask(taskId);
    await this.sql`delete from attachment_files where id = ${attId} and task_id = ${taskId}`;
    const next = (task.attachments ?? []).filter((a) => a.id !== attId);
    await this.sql`update tasks set attachments = ${this.sql.json(next)}, updated_at = ${nowIso()} where id = ${taskId}`;
    return this.getTask(taskId);
  }

  async getAttachmentFile(taskId: string, attId: string): Promise<{ mime: string; file?: string; bytes?: Buffer }> {
    const task = await this.requireTask(taskId);
    const att = (task.attachments ?? []).find((a) => a.id === attId);
    if (!att) throw new StoreError(`Ek bulunamadi: ${attId}`, 404);
    const rows = await this.sql`select bytes from attachment_files where id = ${attId} and task_id = ${taskId}`;
    if (!rows[0]) throw new StoreError(`Ek icerigi bulunamadi: ${attId}`, 404);
    return { mime: att.mime || "application/octet-stream", bytes: Buffer.from(rows[0].bytes as unknown as Uint8Array) };
  }

  async setAnalysis(taskId: string, analysis: string): Promise<Task> {
    await this.requireTask(taskId);
    await this.sql`update tasks set analysis = ${analysis.trim() || null}, updated_at = ${nowIso()} where id = ${taskId}`;
    const updated = await this.getTask(taskId);
    if (!updated) throw new StoreError("Gorev bulunamadi", 500);
    return updated;
  }

  async kbList(projectId: string): Promise<Array<{ key: string; exists: boolean; updatedAt?: string; content?: string }>> {
    const project = await this.requireProject(projectId);
    const keys = ["overview", "stack", "structure", "screens", "flows", "conventions", "glossary"];
    let memoryDir: string | null = null;
    if (project.repoPath) {
      const dir1 = path.join(project.repoPath, ".relay", "memory");
      const dir2 = path.join(project.repoPath, ".relay", "kb");
      if (fs.existsSync(dir1)) memoryDir = dir1;
      else if (fs.existsSync(dir2)) memoryDir = dir2;
      else memoryDir = dir1;
    }

    return keys.map((key) => {
      if (memoryDir) {
        try {
          const file = path.join(memoryDir, `${key}.md`);
          if (fs.existsSync(file)) {
            return {
              key,
              exists: true,
              updatedAt: fs.statSync(file).mtime.toISOString(),
              content: fs.readFileSync(file, "utf8").slice(0, 50000),
            };
          }
        } catch {}
      }
      return { key, exists: false };
    });
  }

  async kbRead(projectId: string, key: string): Promise<string | null> {
    const project = await this.getProject(projectId);
    if (!project?.repoPath) return null;
    try {
      const f1 = path.join(project.repoPath, ".relay", "memory", `${key}.md`);
      if (fs.existsSync(f1)) return fs.readFileSync(f1, "utf8");
      const f2 = path.join(project.repoPath, ".relay", "kb", `${key}.md`);
      if (fs.existsSync(f2)) return fs.readFileSync(f2, "utf8");
    } catch {}
    return null;
  }

  async kbWrite(projectId: string, key: string, content: string): Promise<{ key: string; path: string; bytes: number }> {
    const project = await this.requireProject(projectId);
    if (!project.repoPath) throw new StoreError("repoPath tanimsiz; hafiza dosyasi yazilamaz");
    const allowed = ["overview", "stack", "structure", "screens", "flows", "conventions", "glossary"];
    if (!allowed.includes(key)) throw new StoreError(`Gecersiz hafiza anahtari: ${key}`);

    const now = nowIso();
    const stamped = `<!-- updatedAt: ${now} -->\n${content}`;

    const dir = path.join(project.repoPath, ".relay", "memory");
    fs.mkdirSync(dir, { recursive: true });
    const file = path.join(dir, `${key}.md`);
    fs.writeFileSync(file, stamped, "utf8");

    return { key, path: file, bytes: Buffer.byteLength(stamped, "utf8") };
  }

  // ==== Cihaz-akisi login handshake ====

  private static HANDSHAKE_TTL_S = 10 * 60;

  async createHandshake(): Promise<{ code: string }> {
    const code = randomUUID().replace(/-/g, "").slice(0, 8).toUpperCase();
    await this.sql`insert into auth_handshakes (code) values (${code})`;
    return { code };
  }

  async handshakeStatus(
    code: string
  ): Promise<"pending" | "completed" | "expired" | "consumed" | "notfound"> {
    const rows = await this.sql`select status, created_at from auth_handshakes where code = ${code}`;
    if (!rows[0]) return "notfound";
    const ageS = (Date.now() - new Date(rows[0].created_at as Date).getTime()) / 1000;
    if (ageS > PgStore.HANDSHAKE_TTL_S && rows[0].status !== "consumed") return "expired";
    return rows[0].status as "pending" | "completed" | "consumed";
  }

  async completeHandshake(code: string, accountId: string): Promise<boolean> {
    const rows = await this.sql`
      update auth_handshakes
      set status = 'completed', account_id = ${accountId}, completed_at = now()
      where code = ${code} and status = 'pending'
        and created_at > now() - interval '10 minutes'
      returning code`;
    return rows.length > 0;
  }

  async consumeHandshake(code: string, label: string): Promise<{ apiKey: string } | null> {
    const rows = await this.sql`
      select account_id from auth_handshakes
      where code = ${code} and status = 'completed' and consumed_at is null
        and created_at > now() - interval '10 minutes'`;
    if (!rows[0]?.account_id) return null;
    const key = await this.createApiKey(label, String(rows[0].account_id));
    await this.sql`update auth_handshakes set status = 'consumed', consumed_at = now() where code = ${code}`;
    return { apiKey: key.key };
  }
}
