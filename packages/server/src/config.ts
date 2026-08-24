import fs from "node:fs";
import path from "node:path";
import { randomUUID } from "node:crypto";

export interface ScheduleEntry {
  id: string;
  raw: string;
  days: number[];
  times: string[];
  /** Bu zamanlamada yalnizca belirli rol calissin (planner|apply) */
  role?: "planner" | "apply";
}

export interface RelayConfig {
  schedules: ScheduleEntry[];
  triggers?: { feedbackAdded?: boolean };
  roles: {
    planner?: { agentId: string; extraArgs?: string[] };
    apply?: { agentId: string; extraArgs?: string[] };
  };
}

const DEFAULT_CONFIG: RelayConfig = {
  schedules: [],
  triggers: {},
  roles: {},
};

export class ConfigStore {
  readonly filePath: string;
  private data: RelayConfig;

  constructor(dataDir: string) {
    this.filePath = path.join(dataDir, "config.json");
    this.data = this.load();
  }

  private load(): RelayConfig {
    if (!fs.existsSync(this.filePath)) return structuredClone(DEFAULT_CONFIG);
    try {
      const raw = JSON.parse(fs.readFileSync(this.filePath, "utf8"));
      return {
        schedules: Array.isArray(raw.schedules) ? raw.schedules : [],
        roles: raw.roles ?? {},
        triggers: raw.triggers ?? {},
      };
    } catch {
      return structuredClone(DEFAULT_CONFIG);
    }
  }

  private save() {
    const tmp = `${this.filePath}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(this.data, null, 2), "utf8");
    fs.renameSync(tmp, this.filePath);
  }

  setTriggers(t: RelayConfig["triggers"]) {
    this.data.triggers = { ...this.data.triggers, ...t };
    this.save();
    return this.data.triggers;
  }

  get(): RelayConfig {
    return this.data;
  }

  setRoles(roles: RelayConfig["roles"]) {
    this.data.roles = roles;
    this.save();
    return this.data.roles;
  }

  addSchedule(raw: string, days: number[], times: string[]): ScheduleEntry {
    const entry: ScheduleEntry = { id: randomUUID(), raw, days, times };
    this.data.schedules.push(entry);
    this.save();
    return entry;
  }

  removeSchedule(id: string): boolean {
    const before = this.data.schedules.length;
    this.data.schedules = this.data.schedules.filter((s) => s.id !== id);
    if (this.data.schedules.length === before) return false;
    this.save();
    return true;
  }

  listSchedules(): ScheduleEntry[] {
    return [...this.data.schedules];
  }
}
