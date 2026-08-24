import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import type { AgentDef, IStore, Project } from "@relay/shared";
import { AGENT_REGISTRY } from "@relay/shared";
import type { ConfigStore } from "./config.js";

function agentById(id: string): AgentDef | undefined {
  return AGENT_REGISTRY.find((a) => a.id === id);
}

function workerPrompt(projectName: string, projectId: string, repoPath: string): string {
  return [
    `Sen Relay WORKER'sın. YALNIZCA "${projectName}" projesiyle ilgilen (repo: ${repoPath}, projectId: ${projectId}).`,
    `İLK ADIM (varsa): ${repoPath}/.relay/kb/ altındaki overview.md, structure.md ve ilgili dokümanları Read ile oku — bağlam buradan gelir; codebase'i sıfırdan tarama.`,
    `Döngü: MCP aracı next_action'ı { "projectId": "${projectId}" } ile çağır; action'a göre hareket et; tekrar çağır; done olana dek sürdür.`,
    `- kb_onboard: repo'yu gez, kb_put ile overview/stack/structure/screens/flows/conventions doldur.`,
    `- plan/replan: submit_plan (Doğrulama bölümü zorunlu; ekleri absPath'ten Read et).`,
    `- apply/continue_work: claim_task → doğrula → uygula → report_result.`,
    `Kurallar: başka projeye dokunma; insan onayı olmadan uygulama yok.`,
  ].join("\n");
}

export class Scheduler {
  private timer?: NodeJS.Timeout;
  private running = false;
  private fired = new Set<string>();
  private debounceTimer?: NodeJS.Timeout;

  /** feedback tetikleyici: yeni gorev dustugunde kisa gecikmeyle dongu baslatir */
  requestRun(_reason = "trigger") {
    if (this.debounceTimer) clearTimeout(this.debounceTimer);
    this.debounceTimer = setTimeout(() => {
      void this.runCycle();
    }, 5000);
  }

  constructor(
    private store: IStore,
    private config: ConfigStore
  ) {}

  start(intervalMs = 30_000) {
    this.timer = setInterval(() => {
      void this.tick();
    }, intervalMs);
    console.log(`scheduler aktif (${this.config.get().schedules.length} kayit)`);
  }

  stop() {
    if (this.timer) clearInterval(this.timer);
    if (this.debounceTimer) clearTimeout(this.debounceTimer);
  }

  private async tick() {
    if (this.running) return;
    const now = new Date();
    const day = now.getDay();
    const hhmm = `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`;
    for (const s of this.config.get().schedules) {
      if (!s.days.includes(day) || !s.times.includes(hhmm)) continue;
      // ayni dakikada iki kez tetiklemeyi engelle
      const key = `${s.id}-${now.toISOString().slice(0, 16)}`;
      if (this.fired.has(key)) continue;
      this.fired.add(key);
      console.log(`[schedule] tetiklendi: "${s.raw}"`);
      await this.runCycle(s.role ?? undefined);
    }
  }

  /** Iki dalga: once planner'lar (plan/kb), bitince applier'lar (apply). Paralel, proje basina 1. */
  private kbIsEmpty(repoPath: string): boolean {
    try {
      return !fs
        .readdirSync(path.join(repoPath, ".relay", "kb"))
        .some((x) => x.endsWith(".md"));
    } catch {
      return true;
    }
  }

  async runCycle(roleFilter?: "planner" | "apply"): Promise<void> {
    if (this.running) {
      console.log("[cycle] onceki dongu hala calisiyor, atlandi");
      return;
    }
    this.running = true;
    try {
      const roles = this.config.get().roles;
      const plannerRole = roles.planner;
      const applyRole = roles.apply;

      const projects = await this.store.listProjects();
      const jobs: { project: Project; mode: "planner" | "apply"; lockToken?: string }[] = [];

      for (const p of projects) {
        if (!p.repoPath || !fs.existsSync(p.repoPath)) continue;
        const newTasks = (await this.store.listTasks({ projectId: p.id, status: "new" })).length;
        const rejected = (await this.store.listPlans({ projectId: p.id, status: "rejected" })).length;
        const approved = (await this.store.listPlans({ projectId: p.id, status: "approved" })).length;
        const kbEmpty = this.kbIsEmpty(p.repoPath);

        const shouldPlan = newTasks > 0 || rejected > 0 || (kbEmpty && newTasks > 0);
        const shouldApply = approved > 0;

        if (roleFilter === "planner" && shouldPlan) {
          jobs.push({ project: p, mode: "planner" });
        } else if (roleFilter === "apply" && shouldApply) {
          jobs.push({ project: p, mode: "apply" });
        } else if (!roleFilter) {
          if (shouldPlan) {
            jobs.push({ project: p, mode: "planner" });
          } else if (shouldApply) {
            jobs.push({ project: p, mode: "apply" });
          }
        }
      }

      if (jobs.length === 0) return;

      const spawned: Promise<void>[] = [];
      const acquiredJobs: { project: Project; lockToken: string }[] = [];

      for (const job of jobs) {
        const lock = await this.store.acquireLock(job.project.id);
        if ("busy" in lock || !("token" in lock)) continue;
        job.lockToken = lock.token;
        acquiredJobs.push({ project: job.project, lockToken: lock.token });

        const role = job.mode === "planner" ? plannerRole : applyRole;
        const agentId = role?.agentId ?? "claude-code";
        const def = agentById(agentId) ?? AGENT_REGISTRY[0];
        const extraArgs = (role?.extraArgs ?? []).filter((arg) => typeof arg === "string" && !arg.includes("\n"));
        const prompt = workerPrompt(job.project.name, job.project.id, job.project.repoPath);
        const args = [...(def.headless?.args ?? []), ...extraArgs, prompt];

        spawned.push(
          new Promise<void>((resolve) => {
            console.log(`[spawn] ${job.project.name} (${job.mode}) -> ${def.headless?.bin ?? agentId}`);
            const child = spawn(def.headless?.bin ?? "claude", args, {
              cwd: job.project.repoPath,
              stdio: "ignore",
              shell: process.platform === "win32",
            });
            child.on("exit", () => resolve());
            child.on("error", () => resolve());
          })
        );
      }
      await Promise.all(spawned);
      for (const j of acquiredJobs) {
        await this.store.releaseLock(j.project.id, j.lockToken);
      }
    } finally {
      this.running = false;
    }
  }
}
