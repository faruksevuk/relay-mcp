import fs from "node:fs";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { z } from "zod";
import {
  ProjectSchema,
  TaskSchema,
  PlanSchema,
  PlanStatus,
  TaskStatus,
  canTransition,
  canonicalRepoPath,
  type ActorCtx,
  type IStore,
  type Project,
  type Task,
  type Plan,
  type AuditEntry,
  type AttachmentMeta,
} from "@relay/shared";

export class StoreError extends Error {
  constructor(
    message: string,
    public status = 400
  ) {
    super(message);
    this.name = "StoreError";
  }
}

const DbSchema = z.object({
  projects: z.array(ProjectSchema),
  tasks: z.array(TaskSchema),
  plans: z.array(PlanSchema),
  audit: z
    .array(
      z.object({
        id: z.string(),
        ts: z.string(),
        actor: z.enum(["human", "agent", "system"]),
        action: z.string(),
        entity: z.enum(["project", "task", "plan"]),
        entityId: z.string().optional(),
        summary: z.string(),
      })
    )
    .default([]),
  apiKeys: z
    .array(
      z.object({
        id: z.string(),
        label: z.string(),
        key: z.string(),
        ownerId: z.string().optional(),
        createdAt: z.string(),
      })
    )
    .default([]),
});

type DbShape = z.infer<typeof DbSchema>;

export interface CreateProjectInput {
  name: string;
  description?: string;
  repoPath?: string;
}
export interface UpdateProjectInput {
  name?: string;
  description?: string;
  repoPath?: string;
}

export interface CreateTaskInput {
  projectId: string;
  title: string;
  body?: string;
  source?: string;
}
export interface UpdateTaskInput {
  title?: string;
  body?: string;
  status?: TaskStatus;
}

export interface CreatePlanInput {
  taskId: string;
  title: string;
  summary?: string;
  sections: { title: string; body: string }[];
  affectedFiles?: string[];
  supersedesPlanId?: string;
  mergedTaskIds?: string[];
}
export interface UpdatePlanInput {
  title?: string;
  summary?: string;
  sections?: { title: string; body: string }[];
  affectedFiles?: string[];
}

function nowIso(): string {
  return new Date().toISOString();
}

/** v0.1 deposunu (notes/plans, projeler yok) v0.2 sekline cevirir. */
function migrateV1(raw: any): unknown {
  const ts = nowIso();
  const projectId = randomUUID();
  const projects = [
    {
      id: projectId,
      name: "Genel Proje",
      description: "v0.1 verisinden otomatik tasinmis kayitlar",
      repoPath: "",
      createdAt: ts,
      updatedAt: ts,
    },
  ];
  const idMap = new Map<string, string>();
  const tasks = (raw.notes ?? []).map((n: any) => {
    const id = randomUUID();
    idMap.set(n.id, id);
    return {
      id,
      projectId,
      title: n.title,
      body: n.body ?? "",
      source: n.source ?? "board",
      status: n.status === "new" ? "new" : n.status === "planned" ? "planned" : "archived",
      createdAt: n.createdAt ?? ts,
      updatedAt: n.updatedAt ?? ts,
    };
  });
  const plans = (raw.plans ?? []).map((p: any) => {
    const sections = [
      ...(p.steps?.length ? [{ title: "Adımlar", body: p.steps.join("\n") }] : []),
      ...(p.acceptanceCriteria?.length
        ? [{ title: "Kabul Kriterleri", body: p.acceptanceCriteria.join("\n") }]
        : []),
    ];
    return {
      id: p.id ?? randomUUID(),
      taskId: idMap.get(p.noteId) ?? tasks[0]?.id ?? "",
      projectId,
      title: p.title,
      summary: p.summary ?? "",
      sections: sections.length > 0 ? sections : [{ title: "Plan", body: p.summary ?? "" }],
      affectedFiles: p.affectedFiles ?? [],
      status: p.status,
      result: p.result,
      createdAt: p.createdAt ?? ts,
      updatedAt: p.updatedAt ?? ts,
    };
  });
  return { projects, tasks, plans, audit: [], apiKeys: [] };
}

export class Store implements IStore {
  onTaskCreated?: (task: { id: string; projectId: string }) => void;
  readonly dbPath: string;
  readonly dataDir: string;
  private data: DbShape;
  private lastMtime = 0;
  /** Cihaz-akisi handshake'leri — kisa omurlu, dosyaya yazilmaz. */
  private handshakes = new Map<string, { createdAt: number; status: "pending" | "completed" | "consumed"; accountId?: string }>();

  constructor(dataDir: string) {
    this.dataDir = dataDir;
    fs.mkdirSync(dataDir, { recursive: true });
    this.dbPath = path.join(dataDir, "store.json");
    this.data = this.load();
    this.lastMtime = this.statMtime();
  }

  /**
   * Cok surecli kullanim: serve + stdio mcp ayni dosyayi paylasir.
   * Her public islemden once disk degismisse yeniden yuklenir.
   */
  private statMtime(): number {
    try {
      return fs.statSync(this.dbPath).mtimeMs;
    } catch {
      return 0;
    }
  }

  private ensureFresh(): void {
    const m = this.statMtime();
    if (m !== this.lastMtime) {
      this.data = this.load();
      this.lastMtime = m;
    }
  }

  private load(): DbShape {
    if (!fs.existsSync(this.dbPath)) return { projects: [], tasks: [], plans: [], audit: [], apiKeys: [] };
    let raw: any;
    try {
      raw = JSON.parse(fs.readFileSync(this.dbPath, "utf8"));
    } catch {
      throw new StoreError(`Depo dosyasi okunamadi/bozuk JSON: ${this.dbPath}`, 500);
    }
    // v0.1 -> v0.2 migrasyon
    if (raw && Array.isArray(raw.notes) && !raw.tasks) {
      raw = migrateV1(raw);
    }
    const parsed = DbSchema.safeParse(raw);
    if (!parsed.success) {
      throw new StoreError(`Depo semaya uymuyor: ${this.dbPath}: ${parsed.error.message}`, 500);
    }
    return parsed.data;
  }

  private save(): void {
    const tmp = `${this.dbPath}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(this.data, null, 2), "utf8");
    fs.renameSync(tmp, this.dbPath);
    this.lastMtime = this.statMtime();
  }

  // ================= Projects =================

  async listProjects(ctx?: ActorCtx): Promise<Project[]> {
    this.ensureFresh();
    const rows = ctx?.actorId
      ? this.data.projects.filter((p) => !p.ownerId || p.ownerId === ctx.actorId)
      : this.data.projects;
    return [...rows];
  }

  async getProject(id: string): Promise<Project | undefined> {
    this.ensureFresh();
    return this.data.projects.find((p) => p.id === id);
  }

  private requireProject(id: string): Project {
    const p = this.data.projects.find((pr) => pr.id === id);
    if (!p) throw new StoreError(`Proje bulunamadi: ${id}`, 404);
    return p;
  }

  async createProject(input: CreateProjectInput, ctx?: ActorCtx): Promise<Project> {
    this.ensureFresh();
    // Idempotent: aynı kanonik repo yolu için mevcut projeyi döndür (çoklu-CLI dedup).
    if (input.repoPath?.trim()) {
      const canon = canonicalRepoPath(input.repoPath);
      const visible = this.data.projects.filter(
        (p) => !ctx?.actorId || !p.ownerId || p.ownerId === ctx.actorId
      );
      const found = visible.find((p) => p.repoPath && canonicalRepoPath(p.repoPath) === canon);
      if (found) return { ...found, existing: true } as Project;
    }
    const ts = nowIso();
    const project: Project = {
      id: randomUUID(),
      name: input.name.trim(),
      description: input.description ?? "",
      repoPath: input.repoPath ?? "",
      ...(ctx?.actorId ? { ownerId: ctx.actorId } : {}),
      createdAt: ts,
      updatedAt: ts,
    };
    this.data.projects.push(project);
    this.log("human", "project.created", "project", project.id, project.name);
    this.save();
    return project;
  }

  async updateProject(id: string, patch: UpdateProjectInput): Promise<Project> {
    this.ensureFresh();
    const project = this.requireProject(id);
    if (patch.name !== undefined) project.name = patch.name.trim();
    if (patch.description !== undefined) project.description = patch.description;
    if (patch.repoPath !== undefined) project.repoPath = patch.repoPath;
    if ((patch as { portalWelcome?: string }).portalWelcome !== undefined) {
      project.portalWelcome = (patch as { portalWelcome?: string }).portalWelcome;
    }
    project.updatedAt = nowIso();
    this.save();
    return project;
  }

  async deleteProject(id: string): Promise<boolean> {
    this.ensureFresh();
    const idx = this.data.projects.findIndex((p) => p.id === id);
    if (idx === -1) throw new StoreError(`Proje bulunamadi: ${id}`, 404);
    this.data.projects.splice(idx, 1);
    const taskIds = new Set(this.data.tasks.filter((t) => t.projectId === id).map((t) => t.id));
    for (const tid of taskIds) this.purgeAttachments(tid);
    this.data.tasks = this.data.tasks.filter((t) => !taskIds.has(t.id));
    this.data.plans = this.data.plans.filter((p) => p.projectId !== id);
    this.save();
    return true;
  }

  // ================= Tasks =================

  async listTasks(filter?: { projectId?: string; status?: TaskStatus }, ctx?: ActorCtx): Promise<Task[]> {
    this.ensureFresh();
    let tasks = this.data.tasks;
    if (ctx?.actorId) tasks = tasks.filter((t) => !t.ownerId || t.ownerId === ctx.actorId);
    if (filter?.projectId) tasks = tasks.filter((t) => t.projectId === filter.projectId);
    if (filter?.status) tasks = tasks.filter((t) => t.status === filter.status);
    return [...tasks];
  }

  async getTask(id: string): Promise<Task | undefined> {
    this.ensureFresh();
    return this.data.tasks.find((t) => t.id === id);
  }

  private requireTask(id: string): Task {
    const t = this.data.tasks.find((tk) => tk.id === id);
    if (!t) throw new StoreError(`Gorev bulunamadi: ${id}`, 404);
    return t;
  }

  async createTask(input: CreateTaskInput, ctx?: ActorCtx): Promise<Task> {
    this.ensureFresh();
    this.requireProject(input.projectId);
    const ts = nowIso();
    const task: Task = {
      id: randomUUID(),
      projectId: input.projectId,
      title: input.title.trim(),
      body: input.body ?? "",
      source: input.source ?? "manual",
      status: "new" as TaskStatus,
      ...(ctx?.actorId ? { ownerId: ctx.actorId } : {}),
      createdAt: ts,
      updatedAt: ts,
    };
    this.data.tasks.push(task);
    this.log("human", "task.created", "task", task.id, task.title);
    this.save();
    if (this.onTaskCreated) this.onTaskCreated({ id: task.id, projectId: task.projectId });
    return task;
  }

  async updateTask(id: string, patch: UpdateTaskInput): Promise<Task> {
    this.ensureFresh();
    const task = this.requireTask(id);
    if (patch.title !== undefined) task.title = patch.title.trim();
    if (patch.body !== undefined) task.body = patch.body;
    if (patch.status !== undefined) task.status = patch.status;
    task.updatedAt = nowIso();
    this.save();
    return task;
  }

  async deleteTask(id: string): Promise<boolean> {
    this.ensureFresh();
    const idx = this.data.tasks.findIndex((t) => t.id === id);
    if (idx === -1) throw new StoreError(`Gorev bulunamadi: ${id}`, 404);
    this.data.tasks.splice(idx, 1);
    this.data.plans = this.data.plans.filter((p) => p.taskId !== id);
    this.save();
    this.purgeAttachments(id);
    return true;
  }

  // ================= Plans =================

  async listPlans(filter?: { projectId?: string; status?: PlanStatus }, ctx?: ActorCtx): Promise<Plan[]> {
    this.ensureFresh();
    let plans = this.data.plans;
    if (ctx?.actorId) plans = plans.filter((p) => !p.ownerId || p.ownerId === ctx.actorId);
    if (filter?.projectId) plans = plans.filter((p) => p.projectId === filter.projectId);
    if (filter?.status) plans = plans.filter((p) => p.status === filter.status);
    return [...plans].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  async getPlan(id: string): Promise<Plan | undefined> {
    this.ensureFresh();
    return this.data.plans.find((p) => p.id === id);
  }

  private requirePlan(id: string): Plan {
    const p = this.data.plans.find((pl) => pl.id === id);
    if (!p) throw new StoreError(`Plan bulunamadi: ${id}`, 404);
    return p;
  }

  async createPlan(input: CreatePlanInput, ctx?: ActorCtx): Promise<Plan> {
    this.ensureFresh();
    const task = this.requireTask(input.taskId);
    const project = this.requireProject(task.projectId);
    if (input.supersedesPlanId) {
      const prev = this.requirePlan(input.supersedesPlanId);
      if (prev.taskId !== task.id) {
        throw new StoreError("supersedesPlanId baska bir goreve ait");
      }
      if (prev.status !== "rejected" && prev.status !== "failed") {
        throw new StoreError(
          `Yalnizca rejected/failed planin yerine yeni taslak cekilebilir (mevcut: ${prev.status})`
        );
      }
    }
    const ts = nowIso();
    const mergedTaskIds: string[] = [];
    for (const dupId of input.mergedTaskIds ?? []) {
      if (dupId === task.id) throw new StoreError("mergedTaskIds ana gorevi iceremez");
      const dup = this.requireTask(dupId);
      if (dup.projectId !== project.id) {
        throw new StoreError("Birlestirilecek gorev baska projede olamaz");
      }
      dup.status = "archived";
      dup.updatedAt = ts;
      mergedTaskIds.push(dup.id);
    }
    const plan: Plan = {
      id: randomUUID(),
      taskId: task.id,
      projectId: project.id,
      title: input.title.trim(),
      summary: input.summary ?? "",
      sections: input.sections,
      affectedFiles: input.affectedFiles ?? [],
      supersedesPlanId: input.supersedesPlanId,
      ...(mergedTaskIds.length ? { mergedTaskIds } : {}),
      status: "draft" as PlanStatus,
      ...(ctx?.actorId ? { ownerId: ctx.actorId } : {}),
      createdAt: ts,
      updatedAt: ts,
    };
    this.data.plans.push(plan);
    this.log("agent", "plan.created", "plan", plan.id, `${plan.title} (${task.title})`);
    if (task.status === "new") {
      task.status = "planned";
      task.updatedAt = ts;
    }
    this.save();
    return plan;
  }

  async updatePlan(id: string, patch: UpdatePlanInput): Promise<Plan> {
    this.ensureFresh();
    const plan = this.requirePlan(id);
    if (plan.status !== "draft" && plan.status !== "rejected") {
      throw new StoreError(
        `Plan icerigi yalnizca draft/rejected durumunda duzenlenebilir (mevcut: ${plan.status})`
      );
    }
    if (patch.title !== undefined) plan.title = patch.title.trim();
    if (patch.summary !== undefined) plan.summary = patch.summary;
    if (patch.sections !== undefined) plan.sections = patch.sections;
    if (patch.affectedFiles !== undefined) plan.affectedFiles = patch.affectedFiles;
    plan.updatedAt = nowIso();
    this.save();
    return plan;
  }

  async transitionPlan(id: string, to: PlanStatus, reason?: string): Promise<Plan> {
    this.ensureFresh();
    const plan = this.requirePlan(id);
    if (!canTransition(plan.status, to)) {
      throw new StoreError(`Gecis gecersiz: ${plan.status} -> ${to}`);
    }
    if (to === "rejected" && !(reason ?? "").trim()) {
      throw new StoreError("Reddetmek icin sebep zorunlu (ai yeniden planlamada bunu kullanir)");
    }
    if (to === "rejected") plan.rejectionReason = (reason ?? "").trim();
    if (to === "rejected") {
      this.log("human", "plan.rejected", "plan", plan.id, `${plan.title}: ${plan.rejectionReason}`);
    } else {
      this.log("human", `plan.${to}`, "plan", plan.id, plan.title);
    }
    plan.status = to;
    plan.updatedAt = nowIso();
    this.save();
    return plan;
  }

  async claimTask(id: string): Promise<{ plan: Plan; task: Task; project: Project }> {
    this.ensureFresh();
    const plan = this.requirePlan(id);
    if (plan.status !== "approved") {
      throw new StoreError(
        `Gorev talep edilemedi: plan durumu 'approved' olmali (mevcut: ${plan.status})`
      );
    }
    plan.status = "in_progress";
    plan.updatedAt = nowIso();
    const task = this.requireTask(plan.taskId);
    const project = this.requireProject(plan.projectId);
    this.save();
    return { plan, task, project };
  }

  async reportResult(
    id: string,
    result: { outcome: "done" | "failed"; summary: string; changedFiles: string[]; testsRun: string[] }
  ): Promise<Plan> {
    this.ensureFresh();
    const plan = this.requirePlan(id);
    if (plan.status !== "in_progress") {
      throw new StoreError(
        `Sonuc bildirilemedi: plan durumu 'in_progress' olmali (mevcut: ${plan.status})`
      );
    }
    plan.result = result;
    this.log(
      result.outcome === "done" ? "agent" : "system",
      `plan.${result.outcome}`,
      "plan",
      plan.id,
      `${plan.title}: ${result.summary.slice(0, 120)}`
    );
    plan.status = result.outcome === "done" ? "done" : "failed";
    plan.updatedAt = nowIso();
    if (result.outcome === "done") {
      const task = this.requireTask(plan.taskId);
      task.status = "done";
      task.updatedAt = nowIso();
    }
    this.save();
    return plan;
  }

  async deletePlan(id: string): Promise<boolean> {
    this.ensureFresh();
    const idx = this.data.plans.findIndex((p) => p.id === id);
    if (idx === -1) throw new StoreError(`Plan bulunamadi: ${id}`, 404);
    this.data.plans.splice(idx, 1);
    this.save();
    return true;
  }

  // ================= Audit + Portal =================
  // ================= Personal Access Tokens (rk_...) =================
  async listApiKeys(): Promise<Array<{ id: string; label: string; keyPrefix?: string; createdAt: string }>> {
    this.ensureFresh();
    return this.data.apiKeys.map((k) => ({
      id: k.id,
      label: k.label,
      keyPrefix: k.key.slice(0, 11),
      createdAt: k.createdAt,
    }));
  }

  async createApiKey(label: string, ownerId?: string): Promise<{ id: string; label: string; keyPrefix: string; key: string; createdAt: string }> {
    this.ensureFresh();
    const key = `rk_${randomUUID().replace(/-/g, "")}`;
    const entry = {
      id: randomUUID(),
      label: label.trim() || "anahtar",
      key,
      ...(ownerId ? { ownerId } : {}),
      createdAt: nowIso(),
    };
    this.data.apiKeys.push(entry);
    this.save();
    return { id: entry.id, label: entry.label, keyPrefix: key.slice(0, 11), key, createdAt: entry.createdAt };
  }

  async deleteApiKey(id: string): Promise<boolean> {
    this.ensureFresh();
    const before = this.data.apiKeys.length;
    this.data.apiKeys = this.data.apiKeys.filter((k) => k.id !== id);
    if (this.data.apiKeys.length === before) return false;
    this.save();
    return true;
  }

  async deleteApiKeysByOwner(ownerId: string): Promise<number> {
    this.ensureFresh();
    const keep = this.data.apiKeys.filter((k) => k.ownerId !== ownerId);
    const removed = this.data.apiKeys.length - keep.length;
    this.data.apiKeys = keep;
    if (removed > 0) this.save();
    return removed;
  }

  async findByApiKey(key: string): Promise<{ id: string; label: string; ownerId?: string } | null> {
    this.ensureFresh();
    const found = this.data.apiKeys.find((k) => k.key === key);
    return found ? { id: found.id, label: found.label, ownerId: found.ownerId } : null;
  }

  /** Planlama paketleri icin kisaltilmis KB icerigi (token ekonomisi) */
  private async kbPackFor(projectId: string) {
    const cap = (v: string | null | undefined, n: number) => (v ? v.slice(0, n) : undefined);
    return {
      overview: cap(await this.kbRead(projectId, "overview"), 2000),
      stack: cap(await this.kbRead(projectId, "stack"), 1500),
      structure: cap(await this.kbRead(projectId, "structure"), 2500),
    };
  }

  private log(
    actor: "human" | "agent" | "system",
    action: string,
    entity: "project" | "task" | "plan",
    entityId: string,
    summary: string
  ) {
    this.data.audit.unshift({
      id: randomUUID(),
      ts: nowIso(),
      actor,
      action,
      entity,
      entityId,
      summary,
    });
    if (this.data.audit.length > 500) this.data.audit.length = 500;
  }

  async listAudit(limit = 50): Promise<AuditEntry[]> {
    this.ensureFresh();
    return this.data.audit.slice(0, limit);
  }

  async setPortal(projectId: string, enabled: boolean): Promise<Project | undefined> {
    this.ensureFresh();
    const project = this.requireProject(projectId);
    project.portalEnabled = enabled;
    if (enabled && !project.portalSlug) {
      project.portalSlug = randomUUID().slice(0, 8);
    }
    project.updatedAt = nowIso();
    this.save();
    return project;
  }

  async findProjectBySlug(slug: string): Promise<Project | undefined> {
    this.ensureFresh();
    return this.data.projects.find((p) => p.portalSlug === slug && p.portalEnabled);
  }

  /** Herkese acik portal feedback'i — rate limit HTTP katmaninda */
  async createPortalTask(slug: string, input: { title: string; detail: string; email?: string }): Promise<Task> {
    const project = await this.findProjectBySlug(slug);
    if (!project) throw new StoreError("Portal bulunamadi veya kapali", 404);
    const task = await this.createTask({
      projectId: project.id,
      title: input.title.trim(),
      body: [input.detail, input.email ? `iletisim: ${input.email}` : ""].filter(Boolean).join("\n"),
      source: "portal",
    });
    this.log("system", "portal.task_created", "task", task.id, `Portal feedback: ${task.title}`);
    this.save();
    return task;
  }

  // ================= Ekler (disk tabanli) =================

  private attachmentsDir(taskId: string) {
    return path.join(this.dataDir, "attachments", taskId);
  }

  async addAttachment(
    taskId: string,
    input: { name: string; mime: string; dataBase64: string }
  ): Promise<AttachmentMeta & { absPath: string }> {
    this.ensureFresh();
    const task = this.requireTask(taskId);
    const buf = Buffer.from(input.dataBase64, "base64");
    if (buf.length === 0) throw new StoreError("Bos ek");
    if (buf.length > 5 * 1024 * 1024) throw new StoreError("Dosya 5MB siniri asiyor");
    const total = (task.attachments ?? []).reduce((s, a) => s + a.size, 0) + buf.length;
    if (total > 20 * 1024 * 1024) throw new StoreError("Gorev basina ek toplami 20MB siniri asiyor");
    const safe = input.name.replace(/[^a-zA-Z0-9._-]/g, "_").slice(-80) || "dosya";
    const id = randomUUID();
    const dir = this.attachmentsDir(taskId);
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, `${id}-${safe}`), buf);
    const meta: AttachmentMeta = { id, name: safe, mime: input.mime || "application/octet-stream", size: buf.length };
    task.attachments = [...(task.attachments ?? []), meta];
    task.updatedAt = nowIso();
    this.save();
    return { ...meta, absPath: path.join(dir, `${id}-${safe}`) };
  }

  async removeAttachment(taskId: string, attId: string): Promise<Task | undefined> {
    this.ensureFresh();
    const task = this.requireTask(taskId);
    const att = (task.attachments ?? []).find((a) => a.id === attId);
    if (!att) throw new StoreError(`Ek bulunamadi: ${attId}`, 404);
    try {
      const files = fs.readdirSync(this.attachmentsDir(taskId));
      const match = files.find((f) => f.startsWith(attId));
      if (match) fs.unlinkSync(path.join(this.attachmentsDir(taskId), match));
    } catch {}
    task.attachments = (task.attachments ?? []).filter((a) => a.id !== attId);
    task.updatedAt = nowIso();
    this.save();
    return task;
  }

  async getAttachmentFile(taskId: string, attId: string): Promise<{ mime: string; file?: string }> {
    this.ensureFresh();
    const task = this.requireTask(taskId);
    const att = (task.attachments ?? []).find((a) => a.id === attId);
    if (!att) throw new StoreError(`Ek bulunamadi: ${attId}`, 404);
    const dir = this.attachmentsDir(taskId);
    const file = fs.readdirSync(dir).find((f) => f.startsWith(attId));
    if (!file) throw new StoreError(`Ek dosyasi diskte yok: ${attId}`, 404);
    return { mime: att.mime, file: path.join(dir, file) };
  }

  async setAnalysis(taskId: string, analysis: string): Promise<Task> {
    this.ensureFresh();
    const task = this.requireTask(taskId);
    task.analysis = analysis.trim() || undefined;
    task.updatedAt = nowIso();
    this.save();
    return task;
  }

  private purgeAttachments(taskId: string) {
    try {
      fs.rmSync(this.attachmentsDir(taskId), { recursive: true, force: true });
    } catch {}
  }

  // ================= Proje kilidi (paralel /relay guvenligi) =================

  async acquireLock(projectId: string, minutes = 90): Promise<{ token: string } | { busy: true; until?: string }> {
    this.ensureFresh();
    const project = this.requireProject(projectId);
    const now = Date.now();
    const lock = project.lock;
    if (lock && lock.expiresAt > now) {
      return { busy: true, until: new Date(lock.expiresAt).toISOString() };
    }
    const token = randomUUID();
    project.lock = {
      token,
      expiresAt: now + minutes * 60_000,
    };
    project.updatedAt = nowIso();
    this.save();
    return { token };
  }

  async releaseLock(projectId: string, token: string): Promise<boolean> {
    this.ensureFresh();
    const project = this.requireProject(projectId);
    if (!project.lock || project.lock.token !== token) return false;
    delete project.lock;
    project.updatedAt = nowIso();
    this.save();
    return true;
  }

  private isLocked(projectId: string): boolean {
    const project = this.data.projects.find((p) => p.id === projectId);
    const lock = project?.lock;
    return !!lock && lock.expiresAt > Date.now();
  }

  // ================= Proje Hafızası (Project Memory: .relay/memory) =================

  async kbList(projectId: string): Promise<Array<{ key: string; exists: boolean; updatedAt?: string; content?: string }>> {
    this.ensureFresh();
    const project = this.requireProject(projectId);
    const keys = ["overview", "stack", "structure", "screens", "flows", "conventions", "glossary"];
    const out: { key: string; exists: boolean; updatedAt?: string; content?: string }[] = [];

    let memoryDir: string | null = null;
    if (project.repoPath) {
      const dir1 = path.join(project.repoPath, ".relay", "memory");
      const dir2 = path.join(project.repoPath, ".relay", "kb");
      if (fs.existsSync(dir1)) memoryDir = dir1;
      else if (fs.existsSync(dir2)) memoryDir = dir2;
      else memoryDir = dir1;
    }

    for (const key of keys) {
      if (memoryDir) {
        try {
          const file = path.join(memoryDir, `${key}.md`);
          if (fs.existsSync(file)) {
            const st = fs.statSync(file);
            out.push({
              key,
              exists: true,
              updatedAt: st.mtime.toISOString(),
              content: fs.readFileSync(file, "utf8").slice(0, 50000),
            });
            continue;
          }
        } catch {}
      }
      out.push({ key, exists: false });
    }
    return out;
  }

  async kbRead(projectId: string, key: string): Promise<string | null> {
    this.ensureFresh();
    const project = this.requireProject(projectId);
    if (!project.repoPath) return null;
    try {
      const f1 = path.join(project.repoPath, ".relay", "memory", `${key}.md`);
      if (fs.existsSync(f1)) return fs.readFileSync(f1, "utf8");
      const f2 = path.join(project.repoPath, ".relay", "kb", `${key}.md`);
      if (fs.existsSync(f2)) return fs.readFileSync(f2, "utf8");
    } catch {}
    return null;
  }

  async kbWrite(projectId: string, key: string, content: string): Promise<{ key: string; path: string; bytes: number }> {
    this.ensureFresh();
    const project = this.requireProject(projectId);
    if (!project.repoPath) throw new StoreError("repoPath tanimsiz; hafiza dosyasi yazilamaz");
    const allowed = ["overview", "stack", "structure", "screens", "flows", "conventions", "glossary"];
    if (!allowed.includes(key)) throw new StoreError(`Gecersiz hafiza anahtari: ${key}`);

    const now = nowIso();
    const stamped = `<!-- updatedAt: ${now} -->\n${content}`;

    // Yalnizca yerel repoda .relay/memory/*.md altina yaz
    const dir = path.join(project.repoPath, ".relay", "memory");
    fs.mkdirSync(dir, { recursive: true });
    const file = path.join(dir, `${key}.md`);
    fs.writeFileSync(file, stamped, "utf8");

    return { key, path: file, bytes: Buffer.byteLength(stamped, "utf8") };
  }

  // ================= Orkestrasyon =================

  /** Proje basina kompakt sayilar — orchestrator context'in şişmemesi için içerik yüklemez. */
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
    this.ensureFresh();
    const visible = new Set((await this.listProjects(ctx)).map((p) => p.id));
    return this.data.projects
      .filter((p) => visible.has(p.id))
      .filter((p) => !projectId || p.id === projectId)
      .map((p) => {
        const tasks = this.data.tasks.filter((t) => t.projectId === p.id);
        const plans = this.data.plans.filter((pl) => pl.projectId === p.id);
        const count = (s: PlanStatus) => plans.filter((pl) => pl.status === s).length;
        return {
          projectId: p.id,
          name: p.name,
          repoPath: p.repoPath,
          newTasks: tasks.filter((t) => t.status === "new").length,
          draftPlans: count("draft"),
          rejectedPlans: count("rejected"),
          approvedPlans: count("approved"),
          inProgressPlans: count("in_progress"),
          donePlans: count("done"),
          failedPlans: count("failed"),
        };
      });
  }

  /**
   * Sunucu tarafindan önceliklendirilmis TEK iş paketi döner.
   * Ajan context ekonomisi için bu aracı döngüde kullanır: continue -> apply -> replan -> plan.
   */
  async nextAction(projectId?: string, ctx?: ActorCtx): Promise<Record<string, unknown>> {
    this.ensureFresh();
    const visibleProjects = new Set((await this.listProjects(ctx)).map((p) => p.id));
    const inScope = (id: string) => visibleProjects.has(id) && (!projectId || id === projectId);

    // 1) Yarım kalan is: once tamamlansin
    const busy = this.data.plans.find(
      (p) => p.status === "in_progress" && inScope(p.projectId) && !this.isLocked(p.projectId)
    );
    if (busy) {
      return {
        action: "continue_work",
        instruction:
          "This plan was claimed earlier but never finished. Continue from where it stopped; call report_result(outcome=done) when finished, or report_result(outcome=failed) if stuck.",
        plan: busy,
        project: this.requireProject(busy.projectId),
        task: this.requireTask(busy.taskId),
      };
    }

    // 2) Onaylanmis is: uygulanmayi bekliyor
    const approved = this.data.plans
      .filter((p) => p.status === "approved" && inScope(p.projectId) && !this.isLocked(p.projectId))
      .sort((a, b) => a.updatedAt.localeCompare(b.updatedAt))[0];
    if (approved) {
      return {
        action: "apply",
        instruction:
          "Call claim_task(planId), then implement the plan inside project.repoPath; when done, send report_result.",
        planId: approved.id,
        planTitle: approved.title,
        project: this.requireProject(approved.projectId),
      };
    }

    // 3) Reddedilen/başarısız plan: sebebini okuyup supersedes ile yeni taslak uret.
    const reworkable = this.data.plans
      .filter(
        (p) =>
          (p.status === "rejected" || p.status === "failed") &&
          inScope(p.projectId) &&
          !this.isLocked(p.projectId)
      )
      .sort((a, b) => a.updatedAt.localeCompare(b.updatedAt));
    for (const r of reworkable) {
      const superseded = this.data.plans.some((p2) => p2.supersedesPlanId === r.id);
      if (!superseded) {
        const reason =
          r.status === "rejected"
            ? r.rejectionReason ?? "(sebep belirtilmemis)"
            : r.result?.summary ?? "(sonuc ozeti yok)";
        return {
          action: "replan",
          instruction:
            "This plan was rejected or failed; read its reason and produce a NEW draft via submit_plan using supersedesPlanId=<this plan's id>.",
          reason,
          rejectedPlan: r,
          task: this.requireTask(r.taskId),
          project: this.requireProject(r.projectId),
        };
      }
    }

    // 4) Plan bekleyen yeni gorev (oncesi: KB yoksa onboarding)
    const pendingProjects = new Set(
      this.data.tasks.filter((t) => t.status === "new" && inScope(t.projectId)).map((t) => t.projectId)
    );
    for (const pid of pendingProjects) {
      if (this.isLocked(pid)) continue;
      const project = this.requireProject(pid);
      if (project.repoPath) {
        const memDir = path.join(project.repoPath, ".relay", "memory");
        const kbDir = path.join(project.repoPath, ".relay", "kb");
        const hasMem =
          (fs.existsSync(memDir) && fs.readdirSync(memDir).some((f) => f.endsWith(".md"))) ||
          (fs.existsSync(kbDir) && fs.readdirSync(kbDir).some((f) => f.endsWith(".md")));
        if (!hasMem) {
          return {
            action: "kb_onboard",
            instruction:
              "FIRST STEP: build this project's memory. Explore the repo (folders, package.json, route definitions, key components) and fill these keys via prepare_project or kb_put: overview, stack, structure (folder map + one-line purpose per important file + entry points), screens (route->purpose table if any), flows, conventions. structure.md is the fast-reference layer; agents resolve most questions from it.",
            project,
            memoryDir: memDir,
          };
        }
      }
    }

    const fresh = this.data.tasks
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
      const relatedTasks = this.data.tasks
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
      const recentPlans = this.data.plans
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
      const project = this.requireProject(fresh.projectId);
      const memDir = project.repoPath ? path.join(project.repoPath, ".relay", "memory") : null;
      return {
        action: "plan",
        instruction:
          "Read the task, interpret it, and submit a sectioned draft via submit_plan. Never start implementation without human approval. " +
          (memDir ? `FIRST CONTEXT: if ${memDir}\\overview.md and structure.md exist, Read them. ` : "") +
          "If there are image attachments, Read them from their absolute paths. " +
          "VERIFICATION CONTRACT: Read every file listed in affectedFiles BEFORE calling submit_plan; confirm symbols in code; if the memory is missing/wrong, investigate yourself and write findings back via kb_put; include a mandatory 'Doğrulama' section listing what you read. 'Not in memory' does not mean 'not in code'.",
        task: {
          ...fresh,
          attachments: (fresh.attachments ?? []).map((a) => ({
            ...a,
            absPath: this.attachmentAbsPath(fresh.id, a.id),
          })),
        },
        project,
        context: await this.kbPackFor(fresh.projectId),
        relatedContext: { tasks: relatedTasks, recentPlans },
      };
    }

    return { action: "done", instruction: "Nothing for you to do right now." };
  }

  private attachmentAbsPath(taskId: string, attId: string): string | undefined {
    try {
      const dir = path.join(this.dataDir, "attachments", taskId);
      const file = fs.readdirSync(dir).find((f) => f.startsWith(attId));
      return file ? path.join(dir, file) : undefined;
    } catch {
      return undefined;
    }
  }

  // ================= Cihaz-akisi login handshake =================

  static HANDSHAKE_TTL_MS = 10 * 60_000;

  async createHandshake(): Promise<{ code: string }> {
    const code = randomUUID().replace(/-/g, "").slice(0, 8).toUpperCase();
    this.handshakes.set(code, { createdAt: Date.now(), status: "pending" });
    // eski kayitlari temizle
    for (const [k, v] of this.handshakes) {
      if (Date.now() - v.createdAt > Store.HANDSHAKE_TTL_MS * 2) this.handshakes.delete(k);
    }
    return { code };
  }

  async handshakeStatus(
    code: string
  ): Promise<"pending" | "completed" | "expired" | "consumed" | "notfound"> {
    const h = this.handshakes.get(code);
    if (!h) return "notfound";
    if (Date.now() - h.createdAt > Store.HANDSHAKE_TTL_MS) return "expired";
    return h.status;
  }

  async completeHandshake(code: string, accountId: string): Promise<boolean> {
    const h = this.handshakes.get(code);
    if (!h || Date.now() - h.createdAt > Store.HANDSHAKE_TTL_MS || h.status !== "pending") return false;
    h.status = "completed";
    h.accountId = accountId;
    return true;
  }

  async consumeHandshake(code: string, label: string): Promise<{ apiKey: string } | null> {
    const h = this.handshakes.get(code);
    if (!h || Date.now() - h.createdAt > Store.HANDSHAKE_TTL_MS) return null;
    if (h.status !== "completed" || !h.accountId) return null;
    this.handshakes.delete(code);
    const key = await this.createApiKey(label, h.accountId);
    return { apiKey: key.key };
  }
}
