import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import type { AgentDef } from "@relay/shared";
import { AGENT_REGISTRY } from "@relay/shared";
import type { Store } from "./store.js";
import type { ConfigStore } from "./config.js";

const DAY_MS = 24 * 60 * 60 * 1000;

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
  requestRun(reason = "trigger") {
    if (this.debounceTimer) clearTimeout(this.debounceTimer);
    this.debounceTimer = setTimeout(() => {
      void this.runCycle();
    }, 5000);
  }

  constructor(
    private store: Store,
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
      (this as unknown as { fired: Set<string> }).fired ??= new Set<string>();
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

      const projects = this.store.listProjects();
      const jobs: { project: ReturnType<Store["listProjects"]>[number]; mode: "planner" | "apply" }[] = [];

      for (const p of projects) {
        const newTasks = this.store.listTasks({ projectId: p.id, status: "new" }).length;
        const rejected = this.store.listPlans({ projectId: p.id, status: "rejected" }).length;
        const approved = this.store.listPlans({ projectId: p.id, status: "approved" }).length;
        const kbEmpty = this.kbIsEmpty(p.repoPath);
        if (!p.repoPath) continue;
        if (newTasks > 0 || rejected > 0 || (kbEmpty && newTasks > 0)) {
          jobs.push({ project: p, mode: "planner" });
        } else if (approved > 0) {
          jobs.push({ project: p, mode: "apply" });
        }
      }

      if (jobs.length === 0) return;

      const spawned: Promise<void>[] = [];
      for (const job of jobs) {
        const lock = this.store.acquireLock(job.project.id);
        if ("busy" in lock) continue;
        const role = job.mode === "planner" ? plannerRole : applyRole;
        const agentId = role?.agentId ?? "claude-code";
        const def = agentById(agentId) ?? AGENT_REGISTRY[0];
        const extraArgs = role?.extraArgs ?? [];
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
      for (const j of jobs) {
        // kilitleri serbest birak (TTL de var)
        const p = this.store.listProjects().find((x) => x.id === j.project.id);
        const lock = (p as unknown as { lock?: { token: string } } | undefined)?.lock;
        if (lock) this.store.releaseLock(j.project.id, lock.token);
      }
    } finally {
      this.running = false;
    }
  }
}
