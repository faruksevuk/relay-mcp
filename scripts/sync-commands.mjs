import { readFileSync, writeFileSync, mkdirSync, copyFileSync } from "node:fs";
import path from "node:path";
import os from "node:os";

const ROOT = "D:/repos/ai-update-mcp";
const CMDS = ["relay", "relay-prepare", "relay-status", "relay-model"];

// 1) repo ici: .opencode/command + .claude/commands
for (const dir of [".opencode/command", ".claude/commands"]) {
  mkdirSync(path.join(ROOT, dir), { recursive: true });
  for (const cmd of CMDS) {
    copyFileSync(path.join(ROOT, "commands", `${cmd}.md`), path.join(ROOT, dir, `${cmd}.md`));
  }
}

// 2) codex prompts klasoru
const cdx = path.join(ROOT, "commands", "codex");
mkdirSync(cdx, { recursive: true });
for (const cmd of CMDS) {
  copyFileSync(path.join(ROOT, "commands", `${cmd}.md`), path.join(cdx, `${cmd}.md`));
}

// 3) GLOBAL ~/.config/opencode/command/
const gCmd = path.join(os.homedir(), ".config", "opencode", "command");
mkdirSync(gCmd, { recursive: true });
for (const cmd of CMDS) {
  copyFileSync(path.join(ROOT, "commands", `${cmd}.md`), path.join(gCmd, `${cmd}.md`));
}

console.log("kisa komut dosyalari tum hedeflere kopyalandi:", CMDS.join(", "));
