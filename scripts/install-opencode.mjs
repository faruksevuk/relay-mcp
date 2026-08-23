import { readFileSync, writeFileSync, mkdirSync, rmSync, existsSync } from "node:fs";
import path from "node:path";
import os from "node:os";

const ROOT = "D:/repos/ai-update-mcp";

// 1) eski alias dosyalarini kaldir
for (const f of [
  "commands/myupdates.md",
  ".opencode/command/myupdates.md",
  ".claude/commands/myupdates.md",
]) {
  const p = path.join(ROOT, f);
  if (existsSync(p)) {
    rmSync(p);
    console.log("alias silindi:", f);
  }
}

// 2) repo opencode.json — relay (lokal) + supabase (remote)
const repoCfg = {
  $schema: "https://opencode.ai/config.json",
  mcp: {
    relay: {
      type: "local",
      command: [
        "node",
        "D:/repos/ai-update-mcp/packages/server/dist/index.js",
        "mcp",
        "--data",
        "D:/repos/ai-update-mcp/.data",
      ],
      enabled: true,
    },
    supabase: {
      type: "remote",
      url: "https://mcp.supabase.com/mcp?project_ref=wrohrvjwtdtjalfigsdr&features=docs%2Caccount%2Cdatabase%2Cdebugging%2Cdevelopment%2Cfunctions%2Cbranching",
      enabled: true,
    },
  },
};
mkdirSync(ROOT, { recursive: true });
writeFileSync(path.join(ROOT, "opencode.json"), JSON.stringify(repoCfg, null, 2), "utf8");
console.log("repo opencode.json yazildi");

// 3) GLOBAL kurulum: ~/.config/opencode/
const gDir = path.join(os.homedir(), ".config", "opencode");
const gCmd = path.join(gDir, "command");
mkdirSync(gCmd, { recursive: true });

const globalCfgPath = path.join(gDir, "opencode.json");
let globalCfg = {};
if (existsSync(globalCfgPath)) {
  try {
    globalCfg = JSON.parse(readFileSync(globalCfgPath, "utf8"));
  } catch {}
}
globalCfg.$schema = "https://opencode.ai/config.json";
globalCfg.mcp = { ...(globalCfg.mcp ?? {}), ...repoCfg.mcp };
writeFileSync(globalCfgPath, JSON.stringify(globalCfg, null, 2), "utf8");
console.log("global opencode.json guncellendi:", globalCfgPath);

// 4) komut dosyalari -> global command klasoru
for (const cmd of ["relay", "relay-prepare", "relay-status", "relay-model"]) {
  const src = path.join(ROOT, "commands", `${cmd}.md`);
  if (!existsSync(src)) {
    console.log("kaynak yok:", src);
    continue;
  }
  let content = readFileSync(src, "utf8");
  // yol referanslarini mutlaga cevir (her yerden calissin)
  content = content.split("commands/").join("D:/repos/ai-update-mcp/commands/");
  writeFileSync(path.join(gCmd, `${cmd}.md`), content, "utf8");
  console.log("global komut:", cmd);
}
console.log("\nTAMAM — opencode'u yeniden baslatinca /relay her yerde gorunecek.");
