import type { AttachmentMeta, Plan, PlanStatus, Project, Task, TaskStatus } from "@relay/shared";
import { getToken } from "./session";

export interface Meta {
  name: string;
  version: string;
  dataDir: string;
  serverRoot: string;
  port: number;
  httpMcpUrl: string;
  authRequired?: boolean;
  supabaseUrl?: string | null;
  supabaseAnonKey?: string | null;
}

async function req<T>(url: string, init?: RequestInit): Promise<T> {
  const token = getToken();
  const headers: Record<string, string> = {
    "Content-Type": "application/json; charset=utf-8",
  };
  if (token) headers.Authorization = `Bearer ${token}`;
  const res = await fetch(url, { headers, ...init });
  if (res.status === 401) localStorage.removeItem("relay-session");
  if (res.status === 204) return undefined as T;
  if (!res.ok) throw new Error(`${res.status}: ${await res.text()}`);
  return (await res.json()) as T;
}

const post = <T,>(url: string, body: unknown) =>
  req<T>(url, { method: "POST", body: JSON.stringify(body) });
const patch = <T,>(url: string, body: unknown) =>
  req<T>(url, { method: "PATCH", body: JSON.stringify(body) });
const del = (url: string) => req<void>(url, { method: "DELETE" });

export const api = {
  meta: () => req<Meta>("/api/meta"),
  health: () => req<{ ok: boolean }>("/api/health"),

  projects: () => req<Project[]>("/api/projects"),
  createProject: (b: { name: string; description?: string; repoPath?: string }) =>
    post<Project>("/api/projects", b),
  updateProject: (id: string, b: { name?: string; description?: string; repoPath?: string }) =>
    patch<Project>(`/api/projects/${id}`, b),
  deleteProject: (id: string) => del(`/api/projects/${id}`),

  tasks: (params?: { projectId?: string; status?: TaskStatus }) => {
    const q = new URLSearchParams();
    if (params?.projectId) q.set("projectId", params.projectId);
    if (params?.status) q.set("status", params.status);
    const qs = q.toString();
    return req<Task[]>(`/api/tasks${qs ? `?${qs}` : ""}`);
  },
  createTask: (b: { projectId: string; title: string; body?: string; source?: string }) =>
    post<Task>("/api/tasks", b),
  updateTask: (
    id: string,
    b: { title?: string; body?: string; status?: TaskStatus }
  ) => patch<Task>(`/api/tasks/${id}`, b),
  deleteTask: (id: string) => del(`/api/tasks/${id}`),

  addAttachment: async (taskId: string, file: File): Promise<AttachmentMeta> => {
    const res = await fetch(
      `/api/tasks/${taskId}/attachments?name=${encodeURIComponent(file.name)}`,
      {
        method: "POST",
        headers: { "Content-Type": file.type || "application/octet-stream" },
        body: file,
      }
    );
    if (!res.ok) throw new Error(`${res.status}: ${await res.text()}`);
    return res.json();
  },
  deleteAttachment: (taskId: string, aid: string) =>
    del(`/api/tasks/${taskId}/attachments/${aid}`),

  kbList: (projectId: string) => req<{ key: string; exists: boolean; updatedAt?: string; content?: string }[]>(`/api/projects/${projectId}/kb`),
  kbSave: (projectId: string, key: string, content: string) =>
    req<{ key: string; bytes: number }>(`/api/projects/${projectId}/kb/${key}`, {
      method: "PUT",
      body: JSON.stringify({ content }),
    }),

  plans: (params?: { projectId?: string; status?: PlanStatus }) => {
    const q = new URLSearchParams();
    if (params?.projectId) q.set("projectId", params.projectId);
    if (params?.status) q.set("status", params.status);
    const qs = q.toString();
    return req<Plan[]>(`/api/plans${qs ? `?${qs}` : ""}`);
  },
  createPlan: (b: {
    taskId: string;
    title: string;
    summary?: string;
    sections: { title: string; body: string }[];
    affectedFiles?: string[];
  }) => post<Plan>("/api/plans", b),
  updatePlan: (
    id: string,
    b: {
      title?: string;
      summary?: string;
      sections?: { title: string; body: string }[];
      affectedFiles?: string[];
    }
  ) => patch<Plan>(`/api/plans/${id}`, b),
  approvePlan: (id: string) => post<Plan>(`/api/plans/${id}/transition`, { to: "approved" }),
  rejectPlan: (id: string, reason: string) =>
    post<Plan>(`/api/plans/${id}/transition`, { to: "rejected", reason }),
  backToDraft: (id: string) => post<Plan>(`/api/plans/${id}/transition`, { to: "draft" }),
  deletePlan: (id: string) => del(`/api/plans/${id}`),

  keys: () => req<{ id: string; label: string; keyPrefix: string; createdAt: string }[]>("/api/keys"),
  createKey: (label?: string) =>
    post<{ id: string; label: string; key: string; createdAt: string }>("/api/keys", { label }),
  deleteKey: (id: string) => del(`/api/keys/${id}`),
};
