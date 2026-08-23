import { z } from "zod";

// ---------- Project ----------

export const ProjectSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  description: z.string(),
  repoPath: z.string(),
  portalSlug: z.string().optional(),
  portalEnabled: z.boolean().optional(),
  portalWelcome: z.string().optional(),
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
});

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

export const TransitionInput = z.object({
  to: PlanStatus,
  reason: z.string().optional(),
});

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

export * from "./agentRegistry.js";
