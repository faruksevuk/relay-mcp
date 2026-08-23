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
  audit: z.array(z.object({id:z.string(),ts:z.string(),actor:z.string(),action:z.string(),entity:z.string(),entityId:z.string().optional(),summary:z.string()})).default([]),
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
  return { projects, tasks, plans };
}

export class Store {
  onTaskCreated?: (task: { id: string; projectId: string }) => void;
  readonly dbPath: string;
  readonly dataDir: string;
  private data: DbShape;
  private lastMtime = 0;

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
    if (!fs.existsSync(this.dbPath)) return { projects: [], tasks: [], plans: [], audit: [] };
    let raw: any;
    try {
      raw = JSON.parse(fs.readFileSync(this.dbPath, "utf8"));
    } catch (err) {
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

  listProjects() {
    this.ensureFresh();
    return [...this.data.projects];
  }

  getProject(id: string) {
    this.ensureFresh();
    return this.data.projects.find((p) => p.id === id);
  }

  private requireProject(id: string) {
    const p = this.getProject(id);
    if (!p) throw new StoreError(`Proje bulunamadi: ${id}`, 404);
    return p;
  }

  createProject(input: CreateProjectInput) {
    this.ensureFresh();
    const ts = nowIso();
    const project = {
      id: randomUUID(),
      name: input.name.trim(),
      description: input.description ?? "",
      repoPath: input.repoPath ?? "",
      createdAt: ts,
      updatedAt: ts,
    };
    this.data.projects.push(project);
    this.log("human", "project.created", "project", project.id, project.name);
    this.save();
    return project;
  }

  updateProject(id: string, patch: UpdateProjectInput) {
    this.ensureFresh();
    const project = this.requireProject(id);
    if (patch.name !== undefined) project.name = patch.name.trim();
    if (patch.description !== undefined) project.description = patch.description;
    if (patch.repoPath !== undefined) project.repoPath = patch.repoPath;
    project.updatedAt = nowIso();
    this.save();
    return project;
  }

  deleteProject(id: string): boolean {
    this.ensureFresh();
    const idx = this.data.projects.findIndex((p) => p.id === id);
    if (idx === -1) throw new StoreError(`Proje bulunamadi: ${id}`, 404);
    const name = this.data.projects[idx].name;
    this.data.projects.splice(idx, 1);
    const taskIds = new Set(this.data.tasks.filter((t) => t.projectId === id).map((t) => t.id));
    for (const tid of taskIds) this.purgeAttachments(tid);
    this.data.tasks = this.data.tasks.filter((t) => !taskIds.has(t.id));
    this.data.plans = this.data.plans.filter((p) => p.projectId !== id);
    this.save();
    return true;
  }

  // ================= Tasks =================

  listTasks(filter?: { projectId?: string; status?: TaskStatus }) {
    this.ensureFresh();
    let tasks = this.data.tasks;
    if (filter?.projectId) tasks = tasks.filter((t) => t.projectId === filter.projectId);
    if (filter?.status) tasks = tasks.filter((t) => t.status === filter.status);
    return [...tasks];
  }

  getTask(id: string) {
    this.ensureFresh();
    return this.data.tasks.find((t) => t.id === id);
  }

  private requireTask(id: string) {
    const t = this.getTask(id);
    if (!t) throw new StoreError(`Gorev bulunamadi: ${id}`, 404);
    return t;
  }

  createTask(input: CreateTaskInput) {
    this.ensureFresh();
    this.requireProject(input.projectId);
    const ts = nowIso();
    const task = {
      id: randomUUID(),
      projectId: input.projectId,
      title: input.title.trim(),
      body: input.body ?? "",
      source: input.source ?? "manual",
      status: "new" as TaskStatus,
      createdAt: ts,
      updatedAt: ts,
    };
    this.data.tasks.push(task);
    this.log("human", "task.created", "task", task.id, task.title);
    this.save();
    if (this.onTaskCreated) this.onTaskCreated(task);
    return task;
  }

  updateTask(id: string, patch: UpdateTaskInput) {
    this.ensureFresh();
    const task = this.requireTask(id);
    if (patch.title !== undefined) task.title = patch.title.trim();
    if (patch.body !== undefined) task.body = patch.body;
    if (patch.status !== undefined) task.status = patch.status;
    task.updatedAt = nowIso();
    this.save();
    return task;
  }

  deleteTask(id: string): boolean {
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

  listPlans(filter?: { projectId?: string; status?: PlanStatus }) {
    this.ensureFresh();
    let plans = this.data.plans;
    if (filter?.projectId) plans = plans.filter((p) => p.projectId === filter.projectId);
    if (filter?.status) plans = plans.filter((p) => p.status === filter.status);
    return [...plans].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  getPlan(id: string) {
    this.ensureFresh();
    return this.data.plans.find((p) => p.id === id);
  }

  private requirePlan(id: string) {
    const p = this.getPlan(id);
    if (!p) throw new StoreError(`Plan bulunamadi: ${id}`, 404);
    return p;
  }

  createPlan(input: CreatePlanInput) {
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
    const plan = {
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

  updatePlan(id: string, patch: UpdatePlanInput) {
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

  transitionPlan(id: string, to: PlanStatus, reason?: string) {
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

  claimTask(id: string) {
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

  reportResult(id: string, result: { outcome: "done" | "failed"; summary: string; changedFiles: string[]; testsRun: string[] }) {
    this.ensureFresh();
    const plan = this.requirePlan(id);
    if (plan.status !== "in_progress") {
      throw new StoreError(
        `Sonuc bildirilemedi: plan durumu 'in_progress' olmali (mevcut: ${plan.status})`
      );
    }
    plan.result = result;
    this.log(result.outcome === "done" ? "agent" : "system", `plan.${result.outcome}`, "plan", plan.id, `${plan.title}: ${result.summary.slice(0, 120)}`);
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

  deletePlan(id: string): boolean {
    this.ensureFresh();
    const idx = this.data.plans.findIndex((p) => p.id === id);
    if (idx === -1) throw new StoreError(`Plan bulunamadi: ${id}`, 404);
    this.data.plans.splice(idx, 1);
    this.save();
    return true;
  }

  // ================= Audit + Portal =================

  private log(actor: "human" | "agent" | "system", action: string, entity: "project" | "task" | "plan", entityId: string, summary: string) {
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

  listAudit(limit = 50) {
    this.ensureFresh();
    return this.data.audit.slice(0, limit);
  }

  setPortal(projectId: string, enabled: boolean) {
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

  findProjectBySlug(slug: string) {
    this.ensureFresh();
    return this.data.projects.find((p) => p.portalSlug === slug && p.portalEnabled);
  }

  /** Herkese acik portal feedback'i — rate limit HTTP katmaninda */
  createPortalTask(slug: string, input: { title: string; detail: string; email?: string }) {
    const project = this.findProjectBySlug(slug);
    if (!project) throw new StoreError("Portal bulunamadi veya kapali", 404);
    const task = this.createTask({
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

  addAttachment(
    taskId: string,
    input: { name: string; mime: string; dataBase64: string }
  ) {
    this.ensureFresh();
    const task = this.requireTask(taskId);
    const buf = Buffer.from(input.dataBase64, "base64");
    if (buf.length === 0) throw new StoreError("Bos ek");
    if (buf.length > 5 * 1024 * 1024) throw new StoreError("Dosya 5MB siniri asiyor");
    const total =
      (task.attachments ?? []).reduce((s, a) => s + a.size, 0) + buf.length;
    if (total > 20 * 1024 * 1024)
      throw new StoreError("Gorev basina ek toplami 20MB siniri asiyor");
    const safe = input.name.replace(/[^a-zA-Z0-9._-]/g, "_").slice(-80) || "dosya";
    const id = randomUUID();
    const dir = this.attachmentsDir(taskId);
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, `${id}-${safe}`), buf);
    const meta = { id, name: safe, mime: input.mime || "application/octet-stream", size: buf.length };
    task.attachments = [...(task.attachments ?? []), meta];
    task.updatedAt = nowIso();
    this.save();
    return { ...meta, absPath: path.join(dir, `${id}-${safe}`) };
  }

  removeAttachment(taskId: string, attId: string) {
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

  getAttachmentFile(taskId: string, attId: string): { absPath: string; mime: string } {
    this.ensureFresh();
    const task = this.requireTask(taskId);
    const att = (task.attachments ?? []).find((a) => a.id === attId);
    if (!att) throw new StoreError(`Ek bulunamadi: ${attId}`, 404);
    const dir = this.attachmentsDir(taskId);
    const file = fs.readdirSync(dir).find((f) => f.startsWith(attId));
    if (!file) throw new StoreError(`Ek dosyasi diskte yok: ${attId}`, 404);
    return { absPath: path.join(dir, file), mime: att.mime };
  }

  setAnalysis(taskId: string, analysis: string) {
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

  acquireLock(projectId: string, minutes = 90): { token: string } | { busy: true; until?: string } {
    this.ensureFresh();
    const project = this.requireProject(projectId);
    const now = Date.now();
    const lock = (project as unknown as { lock?: { token: string; expiresAt: number } }).lock;
    if (lock && lock.expiresAt > now) {
      return { busy: true, until: new Date(lock.expiresAt).toISOString() };
    }
    const token = randomUUID();
    (project as unknown as { lock: { token: string; expiresAt: number } }).lock = {
      token,
      expiresAt: now + minutes * 60_000,
    };
    project.updatedAt = nowIso();
    this.save();
    return { token };
  }

  releaseLock(projectId: string, token: string): boolean {
    this.ensureFresh();
    const project = this.requireProject(projectId);
    const p = project as unknown as { lock?: { token: string; expiresAt: number } };
    if (!p.lock || p.lock.token !== token) return false;
    delete p.lock;
    project.updatedAt = nowIso();
    this.save();
    return true;
  }

  private isLocked(projectId: string): boolean {
    const project = this.getProject(projectId);
    const lock = project ? (project as unknown as { lock?: { expiresAt: number } }).lock : undefined;
    return !!lock && lock.expiresAt > Date.now();
  }

  // ================= Proje Bilgi Tabani (.relay/kb) =================

  kbList(projectId: string): { key: string; exists: boolean; updatedAt?: string; content?: string }[] {
    const project = this.requireProject(projectId);
    if (!project.repoPath) throw new StoreError("Projenin repo yolu tanimli degil; KB kullanilamaz");
    const dir = path.join(project.repoPath, ".relay", "kb");
    const out: { key: string; exists: boolean; updatedAt?: string; content?: string }[] = [];
    for (const key of ["overview","stack","structure","screens","flows","conventions","glossary"]) {
      const file = path.join(dir, `${key}.md`);
      if (fs.existsSync(file)) {
        const st = fs.statSync(file);
        out.push({ key, exists: true, updatedAt: st.mtime.toISOString(), content: fs.readFileSync(file, "utf8").slice(0, 50000) });
      } else {
        out.push({ key, exists: false });
      }
    }
    return out;
  }

  kbRead(projectId: string, key: string): string | null {
    const project = this.requireProject(projectId);
    if (!project.repoPath) return null;
    const file = path.join(project.repoPath, ".relay", "kb", `${key}.md`);
    return fs.existsSync(file) ? fs.readFileSync(file, "utf8") : null;
  }

  kbWrite(projectId: string, key: string, content: string) {
    const project = this.requireProject(projectId);
    if (!project.repoPath) throw new StoreError("repoPath tanimsiz; KB yazilamaz");
    const allowed = ["overview","stack","structure","screens","flows","conventions","glossary"];
    if (!allowed.includes(key)) throw new StoreError(`Gecersiz KB anahtari: ${key}`);
    const dir = path.join(project.repoPath, ".relay", "kb");
    fs.mkdirSync(dir, { recursive: true });
    const file = path.join(dir, `${key}.md`);
    const stamped = `<!-- updatedAt: ${nowIso()} -->\n${content}`;
    fs.writeFileSync(file, stamped, "utf8");
    return { key, path: file, bytes: Buffer.byteLength(stamped, "utf8") };
  }

  // ================= Orkestrasyon =================

  /** Proje basina kompakt sayilar — orchestrator context'in şişmemesi için içerik yüklemez. */
  overview(projectId?: string) {
    this.ensureFresh();
    return this.data.projects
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
  nextAction(projectId?: string): Record<string, unknown> {
    this.ensureFresh();
    const inScope = (id: string) => !projectId || id === projectId;

    // 1) Yarım kalan is: once tamamlansin
    const busy = this.data.plans.find((p) => p.status === "in_progress" && inScope(p.projectId) && !this.isLocked(p.projectId));
    if (busy) {
      return {
        action: "continue_work",
        instruction:
          "Bu plan daha once claim edildi ama tamamlanmamis. Kaldigin yerden surdur; bitirirse report_result(outcome=done), tikanirsan report_result(outcome=failed) cagir.",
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
          "claim_task(planId) cagir, ardindan plani project.repoPath icinde uygula; bitince report_result gonder.",
        planId: approved.id,
        planTitle: approved.title,
        project: this.requireProject(approved.projectId),
      };
    }

    // 3) Reddedilen/başarısız plan: sebebini okuyup supersedes ile yeni taslak uret.
    //    Bir kez ustlenilen (superseded) plan, zincir ilerledigi icin acik is degildir.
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
            "Bu plan reddedildi veya basarisiz oldu; sebebini oku ve submit_plan ile supersedesPlanId=<bu planın id> gonderecek sekilde YENI taslak uret.",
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
        const kbDir = path.join(project.repoPath, ".relay", "kb");
        const hasKb = fs.existsSync(kbDir) && fs.readdirSync(kbDir).some((f) => f.endsWith(".md"));
        if (!hasKb) {
          return {
            action: "kb_onboard",
            instruction:
              "ILK ADIM: projenin bilgi tabanini olustur. Repo'yu gez (klasorler, package.json, route tanimlari, ana bilesenler) ve kb_put ile su anahtarlari doldur: overview, stack, structure (klasor haritasi + her onemli dosya icin tek satir amac + entry point'ler), screens (varsa route->amac tablosu), flows, conventions. structure.md hizli referans katmanidir; agent'lar cogu soruyu buradan cozer.",
            project,
            kbDir,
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
      const kbDir = project.repoPath ? path.join(project.repoPath, ".relay", "kb") : null;
      return {
        action: "plan",
        instruction:
          "Gorevi oku, anlamlandir ve submit_plan ile bolumlu taslak uret. Insan onayi olmadan uygulamaya girisme. " +
          (kbDir ? `ONCE BAGLAM: ${kbDir}\\overview.md ve structure.md varsa Read ile oku. ` : "") +
          "Gorsel ekleri varsa mutlak yollardan Read ile incele. " +
          "DOGURLAMA SOZLESMESI: affectedFiles'taki her dosyayi submit_plan'dan once Read et; sembolleri kodda teyit et; KB eksik/yanlissa kendi incele ve bulgunu kb_put ile yaz; plana zorunlu 'Doğrulama' bolumu ekle (hangi dosyalar okundu). 'KB'de yok' != 'kodda yok'.",
        task: { ...fresh, attachments: (fresh.attachments ?? []).map((a) => ({ ...a, absPath: this.attachmentAbsPath(fresh.id, a.id) })) },
        project,
        relatedContext: { tasks: relatedTasks, recentPlans },
      };
    }

    return { action: "done", instruction: "Su anda senin yapacagin bir is yok." };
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
}
