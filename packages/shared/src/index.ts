import { z } from "zod";

// ---------- Project ----------

export const LockSchema = z.object({
  token: z.string(),
  expiresAt: z.number(),
});
export type Lock = z.infer<typeof LockSchema>;

export const MEMORY_DOC_KEYS = [
  "overview",
  "stack",
  "structure",
  "screens",
  "flows",
  "conventions",
  "glossary",
] as const;

export type MemoryDocKey = (typeof MEMORY_DOC_KEYS)[number];

export const MEMORY_DOC_LABELS: Record<MemoryDocKey, { title: string; desc: string }> = {
  overview: { title: "Genel Bakış", desc: "Projenin vizyonu, temel amacı ve mimari özeti" },
  stack: { title: "Teknoloji Yığını", desc: "Kullanılan diller, framework'ler, DB ve test komutları" },
  structure: { title: "Klasör & Modül Haritası", desc: "Dizin hiyerarşisi, giriş noktaları ve kritik dosyalar" },
  screens: { title: "Ekranlar & Rotalar", desc: "Kullanıcı arayüzü sayfaları, rotalar ve bileşenler" },
  flows: { title: "Ana Akışlar", desc: "Kritik kullanıcı ve veri akışları (auth, CRUD, sync)" },
  conventions: { title: "Mimari Kurallar", desc: "Kodlama standartları, durum makineleri, değişmez kurallar" },
  glossary: { title: "Domain Sözlüğü", desc: "Projeye ve sektöre özel terimler, kavramlar" },
};

export const ProjectSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  description: z.string(),
  repoPath: z.string(),
  portalSlug: z.string().optional(),
  portalEnabled: z.boolean().optional(),
  portalWelcome: z.string().optional(),
  ownerId: z.string().optional(),
  lock: LockSchema.optional(),
  createdAt: z.string(),
  updatedAt: z.string(),
});
export type Project = z.infer<typeof ProjectSchema>;

export const AuditEntry = z.object({
  id: z.string(),
  ts: z.string(),
  actor: z.enum(["human", "agent", "system"]),
  action: z.string(),
  entity: z.enum(["project", "task", "plan"]),
  entityId: z.string().optional(),
  summary: z.string(),
});
export type AuditEntry = z.infer<typeof AuditEntry>;

/**
 * Istek sahibi baglami. Bulutta (AUTH_REQUIRED=true) her istek bir hesaba/PAT'a
 * baglanir; store katmani veriyi bu sahiplige gore damgalar ve filtreler.
 * Yerel tek-kullanim modunda actorId tanimsizdir ve tum veri gorunur kalir.
 */
export interface ActorCtx {
  actorId?: string;
}

export const ApiKeyEntry = z.object({
  id: z.string(),
  label: z.string(),
  key: z.string().optional(),
  keyPrefix: z.string().optional(),
  ownerId: z.string().optional(),
  createdAt: z.string(),
});
export type ApiKeyEntry = z.infer<typeof ApiKeyEntry>;

export const CreateProjectInput = z.object({
  name: z.string().min(1),
  description: z.string().optional(),
  repoPath: z.string().optional(),
});
export type CreateProjectInput = z.infer<typeof CreateProjectInput>;

export const UpdateProjectInput = z.object({
  name: z.string().min(1).optional(),
  description: z.string().optional(),
  repoPath: z.string().optional(),
  portalWelcome: z.string().optional(),
});
export type UpdateProjectInput = z.infer<typeof UpdateProjectInput>;

// ---------- Task (ham feedback / istek) ----------

export const TaskStatus = z.enum(["new", "planned", "done", "archived"]);
export type TaskStatus = z.infer<typeof TaskStatus>;
export const TASK_STATUSES = TaskStatus.options;

export const AttachmentMeta = z.object({
  id: z.string().min(1),
  name: z.string(),
  mime: z.string(),
  size: z.number().int().nonnegative(),
});
export type AttachmentMeta = z.infer<typeof AttachmentMeta>;

export const TaskSchema = z.object({
  id: z.string().min(1),
  projectId: z.string().min(1),
  title: z.string().min(1),
  body: z.string(),
  source: z.string(),
  status: TaskStatus,
  analysis: z.string().optional(),
  attachments: z.array(AttachmentMeta).optional(),
  ownerId: z.string().optional(),
  createdAt: z.string(),
  updatedAt: z.string(),
});
export type Task = z.infer<typeof TaskSchema>;

/** KB doküman sabit anahtarları (structure.md hız referans katmanıdır) */
export const KB_KEYS = [
  "overview",
  "stack",
  "structure",
  "screens",
  "flows",
  "conventions",
  "glossary",
] as const;
export type KbKey = (typeof KB_KEYS)[number];

export const CreateTaskInput = z.object({
  projectId: z.string().min(1),
  title: z.string().min(1),
  body: z.string().optional(),
  source: z.string().optional(),
});
export type CreateTaskInput = z.infer<typeof CreateTaskInput>;

export const UpdateTaskInput = z.object({
  title: z.string().min(1).optional(),
  body: z.string().optional(),
  status: TaskStatus.optional(),
});
export type UpdateTaskInput = z.infer<typeof UpdateTaskInput>;

export const TASK_LABELS: Record<TaskStatus, string> = {
  new: "Yeni",
  planned: "Planlandı",
  done: "Tamamlandı",
  archived: "Arşiv",
};

// ---------- Plan (esnek bölümlü) ----------

export const PlanStatus = z.enum([
  "draft",
  "approved",
  "rejected",
  "in_progress",
  "done",
  "failed",
]);
export type PlanStatus = z.infer<typeof PlanStatus>;
export const PLAN_STATUSES = PlanStatus.options;

export const SectionSchema = z.object({
  title: z.string().min(1),
  body: z.string(),
});
export type Section = z.infer<typeof SectionSchema>;

export const PLAN_LABELS: Record<PlanStatus, string> = {
  draft: "Taslak",
  approved: "Onaylı",
  rejected: "Reddedildi",
  in_progress: "Sürüyor",
  done: "Bitti",
  failed: "Başarısız",
};

export const TaskResultSchema = z.object({
  outcome: z.enum(["done", "failed"]),
  summary: z.string(),
  changedFiles: z.array(z.string()),
  testsRun: z.array(z.string()),
});
export type TaskResult = z.infer<typeof TaskResultSchema>;

const planFields = {
  taskId: z.string().min(1),
  projectId: z.string().min(1),
  title: z.string().min(1),
  summary: z.string(),
  sections: z.array(SectionSchema).min(1),
  affectedFiles: z.array(z.string()),
};

export const PlanInputSchema = z.object({
  taskId: z.string().min(1),
  title: z.string().min(1),
  summary: z.string(),
  sections: z.array(SectionSchema).min(1),
  affectedFiles: z.array(z.string()).optional(),
  supersedesPlanId: z.string().optional(),
  mergedTaskIds: z
    .array(z.string())
    .optional()
    .describe("Duplicate tasks merged into this plan; they get archived automatically"),
});
export type PlanInput = z.infer<typeof PlanInputSchema>;

export const PlanSchema = z.object({
  ...planFields,
  id: z.string().min(1),
  affectedFiles: z.array(z.string()),
  supersedesPlanId: z.string().optional(),
  mergedTaskIds: z.array(z.string()).optional(),
  status: PlanStatus,
  rejectionReason: z.string().optional(),
  result: TaskResultSchema.optional(),
  ownerId: z.string().optional(),
  createdAt: z.string(),
  updatedAt: z.string(),
});
export type Plan = z.infer<typeof PlanSchema>;

export const UpdatePlanInput = z.object({
  title: z.string().min(1).optional(),
  summary: z.string().optional(),
  sections: z.array(SectionSchema).min(1).optional(),
  affectedFiles: z.array(z.string()).optional(),
});
export type UpdatePlanInput = z.infer<typeof UpdatePlanInput>;

export const TransitionInput = z.object({
  to: PlanStatus,
  reason: z.string().optional(),
});
export type TransitionInput = z.infer<typeof TransitionInput>;

export const PLAN_TRANSITIONS: Record<PlanStatus, PlanStatus[]> = {
  draft: ["approved", "rejected"],
  rejected: ["draft", "approved"],
  approved: ["in_progress", "draft"],
  in_progress: ["done", "failed"],
  done: [],
  failed: ["draft", "approved"],
};

export function canTransition(from: PlanStatus, to: PlanStatus): boolean {
  return (PLAN_TRANSITIONS[from] ?? []).includes(to);
}

/**
 * Repo yollarını çapraz-CLI karşılaştırılabilir forma indirger:
 * ters bölü çizgileri düzleştirir, sondaki ayraçları kırpır, Windows yollarını
 * küçük harfe çevirir (NTFS büyük/küçük harf duyarsız). Posix yolu olduğu gibi bırakır.
 */
export function canonicalRepoPath(p: string): string {
  let s = p.trim().replace(/\\/g, "/");
  s = s.replace(/\/+$/, "");
  if (/^[a-z]:\//i.test(s)) s = s.toLowerCase();
  return s;
}

export interface IStore {
  readonly dataDir: string;
  onTaskCreated?: (task: { id: string; projectId: string }) => void;
  listProjects(ctx?: ActorCtx): Promise<Project[]>;
  getProject(id: string): Promise<Project | undefined>;
  createProject(input: CreateProjectInput, ctx?: ActorCtx): Promise<Project>;
  updateProject(id: string, patch: UpdateProjectInput): Promise<Project>;
  deleteProject(id: string): Promise<boolean>;

  listTasks(filter?: { projectId?: string; status?: TaskStatus }, ctx?: ActorCtx): Promise<Task[]>;
  getTask(id: string): Promise<Task | undefined>;
  createTask(input: CreateTaskInput, ctx?: ActorCtx): Promise<Task>;
  updateTask(id: string, patch: z.infer<typeof UpdateTaskInput>): Promise<Task>;
  deleteTask(id: string): Promise<boolean>;
  setAnalysis(taskId: string, analysis: string): Promise<Task>;

  listPlans(filter?: { projectId?: string; status?: PlanStatus }, ctx?: ActorCtx): Promise<Plan[]>;
  getPlan(id: string): Promise<Plan | undefined>;
  createPlan(input: PlanInput, ctx?: ActorCtx): Promise<Plan>;
  updatePlan(id: string, patch: z.infer<typeof UpdatePlanInput>): Promise<Plan>;
  transitionPlan(id: string, to: PlanStatus, reason?: string): Promise<Plan>;
  claimTask(id: string): Promise<{ plan: Plan; task: Task; project: Project }>;
  reportResult(
    id: string,
    result: { outcome: "done" | "failed"; summary: string; changedFiles: string[]; testsRun: string[] }
  ): Promise<Plan>;
  deletePlan(id: string): Promise<boolean>;

  listApiKeys(): Promise<Array<{ id: string; label: string; keyPrefix?: string; createdAt: string }>>;
  createApiKey(label: string, ownerId?: string): Promise<{ id: string; label: string; keyPrefix: string; key: string; createdAt: string }>;
  deleteApiKey(id: string): Promise<boolean>;
  deleteApiKeysByOwner(ownerId: string): Promise<number>;
  findByApiKey(key: string): Promise<{ id: string; label: string; ownerId?: string } | null>;

  listAudit(limit?: number): Promise<AuditEntry[]>;
  setPortal(projectId: string, enabled: boolean): Promise<Project | undefined>;
  findProjectBySlug(slug: string): Promise<Project | undefined>;
  createPortalTask(slug: string, input: { title: string; detail: string; email?: string }): Promise<Task>;

  addAttachment(
    taskId: string,
    input: { name: string; mime: string; dataBase64: string }
  ): Promise<AttachmentMeta & { absPath?: string }>;
  removeAttachment(taskId: string, attId: string): Promise<Task | undefined>;
  /** Dosyayi okunabilir formda dondurur: yerel depoda `file` (yol), DB deposunda `bytes`. */
  getAttachmentFile(taskId: string, attId: string): Promise<{ mime: string; file?: string; bytes?: Buffer }>;

  acquireLock(projectId: string, minutes?: number): Promise<{ token: string } | { busy: true; until?: string }>;
  releaseLock(projectId: string, token: string): Promise<boolean>;

  kbList(projectId: string): Promise<Array<{ key: string; exists: boolean; updatedAt?: string; content?: string }>>;
  kbRead(projectId: string, key: string): Promise<string | null>;
  kbWrite(projectId: string, key: string, content: string): Promise<{ key: string; path: string; bytes: number }>;

  overview(projectId?: string, ctx?: ActorCtx): Promise<Array<{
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
  }>>;
  nextAction(projectId?: string, ctx?: ActorCtx): Promise<Record<string, unknown>>;

  /** Cihaz-akisi login (Faz A): ajan handshake açar, insan tarayıcıda onaylar, ajan PAT alır. */
  createHandshake(): Promise<{ code: string }>;
  handshakeStatus(
    code: string
  ): Promise<"pending" | "completed" | "expired" | "consumed" | "notfound">;
  completeHandshake(code: string, accountId: string): Promise<boolean>;
  consumeHandshake(code: string, label: string): Promise<{ apiKey: string } | null>;
}

export * from "./agentRegistry.js";
export * from "./database.types.js";
