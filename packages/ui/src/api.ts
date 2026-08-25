import type { AttachmentMeta, Plan, PlanStatus, Project, Task, TaskStatus } from "@relay/shared";
import { getSession, setSession, getToken, clearSession, tokenExpiringSoon } from "./session";

let refreshInFlight: Promise<boolean> | null = null;

/** Oturum tokenini sessizce yenile (ayni anda tek istek) */
function tryRefresh(): Promise<boolean> {
  if (refreshInFlight) return refreshInFlight;
  refreshInFlight = (async () => {
    const rt = getSession()?.session.refresh_token;
    if (!rt) return false;
    const r = await fetch("/api/auth/refresh", {
      method: "POST",
      headers: { "Content-Type": "application/json; charset=utf-8" },
      body: JSON.stringify({ refresh_token: rt }),
    });
    if (!r.ok) return false;
    setSession(await r.json());
    return true;
  })();
  refreshInFlight = refreshInFlight.finally(() => {
    refreshInFlight = null;
  }) as Promise<boolean>;
  return refreshInFlight;
}

/** Token su an gecerli mi; 5 dakika icinde bitiyorsa proaktif yenile */
async function ensureFreshToken(): Promise<void> {
  if (getToken() && tokenExpiringSoon()) await tryRefresh();
}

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

export interface ApiKeyRow {
  id: string;
  label?: string;
  name?: string;
  keyPrefix?: string;
  createdAt?: string;
}

export interface RolesState {
  planner?: { agentId: string; extraArgs?: string[] };
  apply?: { agentId: string; extraArgs?: string[] };
}

export interface ScheduleRow {
  id: string;
  raw: string;
  days: number[];
  times: string[];
}

export interface AuditRow {
  id: string;
  ts: string;
  actor: string;
  action: string;
  summary: string;
}

async function req<T>(url: string, init?: RequestInit): Promise<T> {
  const isAuthPath = url.startsWith("/api/auth/");
  if (!isAuthPath) await ensureFreshToken();

  const build = (): RequestInit => {
    const token = getToken();
    const base: Record<string, string> = {
      "Content-Type": "application/json; charset=utf-8",
    };
    if (token) base.Authorization = `Bearer ${token}`;
    return { ...init, headers: { ...base, ...(init?.headers as Record<string, string>) } };
  };

  let res = await fetch(url, build());

  // token expire olduysa bir kez yenile ve tekrar dene
  if (res.status === 401 && !isAuthPath) {
    const refreshed = await tryRefresh();
    if (refreshed) {
      res = await fetch(url, build());
    } else {
      // yenilenemiyorsa oturumu temizle ve yalnizca korunan sayfalardaysa login'e yonlendir
      clearSession();
      const current = window.location.hash.replace(/^#\/?/, "").split("/")[0] ?? "";
      const protectedViews = ["projects", "board", "schedule", "settings"];
      if (protectedViews.includes(current)) {
        window.location.hash = `login?next=${encodeURIComponent(current)}`;
      }
      throw new Error("Oturum süresi doldu, lütfen tekrar giriş yapın");
    }
  }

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
  updateProject: (
    id: string,
    b: { name?: string; description?: string; repoPath?: string; portalWelcome?: string }
  ) => patch<Project>(`/api/projects/${id}`, b),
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

  kbList: (projectId: string) =>
    req<{ key: string; exists: boolean; updatedAt?: string; content?: string }[]>(
      `/api/projects/${projectId}/kb`
    ),
  kbSave: (projectId: string, key: string, content: string) =>
    req<{ key: string; bytes: number }>(`/api/projects/${projectId}/kb/${key}`, {
      method: "PUT",
      body: JSON.stringify({ content }),
    }),

  setPortal: (projectId: string, enabled: boolean) =>
    req<Project>(`/api/projects/${projectId}/portal`, {
      method: "PUT",
      body: JSON.stringify({ enabled }),
    }),

  audit: (limit = 20) => req<AuditRow[]>(`/api/audit?limit=${limit}`),
  oauthConnections: () =>
    req<{ client_id: string; client_name: string; created_at: string }[]>("/api/auth/connections"),
  revokeOauthConnection: (clientId: string) =>
    req<{ revoked: number }>(`/api/auth/connections/${clientId}`, { method: "DELETE" }),
  getConfig: () =>
    req<{ roles: RolesState; schedules: ScheduleRow[]; triggers: { feedbackAdded?: boolean } } | null>(
      "/api/config"
    ),
  setRoles: (roles: Record<string, unknown>) =>
    req<RolesState>("/api/config/roles", { method: "PUT", body: JSON.stringify(roles) }),
  setTrigger: (feedbackAdded: boolean) =>
    req<{ feedbackAdded?: boolean }>("/api/config/triggers", {
      method: "PUT",
      body: JSON.stringify({ feedbackAdded }),
    }),
  schedules: () => req<ScheduleRow[]>("/api/schedules"),
  addSchedule: (raw: string) => post<ScheduleRow>("/api/schedules", { raw }),
  removeSchedule: (id: string) => del(`/api/schedules/${id}`),

  keys: () => req<ApiKeyRow[]>("/api/keys"),
  createKey: (label: string) =>
    post<{ id?: string; key?: string; keyPrefix?: string; label?: string }>("/api/keys", { label }),
  deleteKey: (id: string) => del(`/api/keys/${id}`),
  deleteAccount: () => req<{ deleted: boolean }>("/api/auth/me", { method: "DELETE" }),

  subscribeEvents: (onEvent: (event: RelayEventPayload) => void): (() => void) => {
    let source: EventSource | null = null;
    let closed = false;

    const connect = () => {
      if (closed) return;
      source = new EventSource("/api/events");
      source.onmessage = (e) => {
        try {
          const data = JSON.parse(e.data);
          onEvent(data);
        } catch {}
      };
      source.onerror = () => {
        source?.close();
        if (!closed) {
          setTimeout(connect, 3000);
        }
      };
    };

    connect();

    return () => {
      closed = true;
      source?.close();
    };
  },
};

export interface RelayEventPayload {
  type: "change" | "ping" | "alert";
  entity?: "task" | "plan" | "project" | "kb";
  action?: "create" | "update" | "delete" | "claim" | "report";
  id?: string;
  projectId?: string;
  taskId?: string;
  planId?: string;
  summary?: string;
  ts: string;
}
