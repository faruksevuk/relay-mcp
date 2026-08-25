import type { AgentDef } from "@relay/shared";

/**
 * Kurulum stratejisi (D-028/D-029/D-030):
 * - Prompt SADECE MCP bağlantısını kurar; 2 ajan turu hedefler.
 * - Skill/komut dosyaları İNDİRİLİR, üretilmez. Proje kaydı/KB/tur YOK.
 * - Dil: lang="en" -> tüm prompt İngilizce; "tr" -> Türkçe.
 */

const BASE = "https://relay-mcp.com";
const GLOBAL_NOTE = {
  en: "IMPORTANT: register at USER scope (global) — never project-local, so /relay works in every project.",
  tr: "ÖNEMLİ: Kayıt KULLANICI (global) kapsamında — proje-local kurma. Her projede /relay çalışsın.",
};
const FOCUS_NOTE = {
  en: "DISCIPLINE: during setup do NOT call any other tools/fetches — no repo browsing, no listing/creating projects or tasks, no KB writes. Those start only when the user types /relay-prepare or /relay.",
  tr: "DISIPLİN: Kurulum boyunca aşağıdaki adımlar dışında HİÇBİR araç/fetch çağırma; repo gezme, task/proje listeleme veya oluşturma, KB yazma yok. Kullanıcı /relay-prepare veya /relay derse başlar.",
};
const DONE_LINE = {
  en: 'Then say exactly: "Relay connected ✅ — you can run /relay in any project." and STOP.',
  tr: 'Sonra şu cümleyi söyle ve DUR: "Relay bağlı ✅ — herhangi bir projede /relay çalıştırabilirsin."',
};

const SKILL_URL = `${BASE}/commands/skills/relay/SKILL.md`;
const CMD_URL = `${BASE}/commands/relay.md`;

function skillTarget(agent: AgentDef): { url: string; path: string } {
  switch (agent.id) {
    case "antigravity":
      return { url: SKILL_URL, path: ".agents/skills/relay/SKILL.md" };
    case "claude-code":
      return { url: SKILL_URL, path: "~/.claude/skills/relay/SKILL.md" };
    default:
      return { url: CMD_URL, path: agent.commandPath ?? "~/.config/agent/commands/relay.md" };
  }
}

function configBlock(agent: AgentDef, apiKey: string): string {
  const hasKey = !!apiKey && apiKey.startsWith("rk_");
  const server: Record<string, unknown> = { url: `${BASE}/mcp` };
  if (hasKey) server.headers = { Authorization: `Bearer ${apiKey}` };

  if (agent.id === "codex") {
    return `[mcp_servers.relay]\nurl = "${BASE}/mcp"\n${hasKey ? `headers = { Authorization = "Bearer ${apiKey}" }\n` : ""}`;
  }
  const payload =
    agent.id === "opencode"
      ? { $schema: "https://opencode.ai/config.json", mcp: { relay: { type: "remote", ...server } } }
      : { mcpServers: { relay: server } };
  return JSON.stringify(payload, null, 2);
}

function globalConfigTarget(agent: AgentDef): string {
  switch (agent.id) {
    case "claude-code":
      return "~/.claude.json (user scope)";
    case "cursor":
      return "~/.cursor/mcp.json";
    case "codex":
      return "~/.codex/config.toml";
    case "antigravity":
      return "~/.gemini/config/mcp_config.json";
    default:
      return agent.mcpConfigPath;
  }
}

export function generateAllInOnePrompt(agent: AgentDef, apiKey: string, lang: "en" | "tr" = "en"): string {
  const en = lang === "en";
  const hasKey = !!apiKey && apiKey.startsWith("rk_");
  const nativeOauth = agent.id === "claude-code" || agent.id === "cursor";
  const skill = skillTarget(agent);

  // ---- TURN 1 ----
  const turn1 = [
    en ? "TURN 1 (do both in one reply):" : "TUR 1 (tek cevapta ikisini de yap):",
    en
      ? `a) Configure the MCP connection GLOBALLY -> ${globalConfigTarget(agent)}:`
      : `a) MCP bağlantısını GLOBAL yapılandır → ${globalConfigTarget(agent)}:`,
    "   ```" + (agent.mcpFormat === "toml" ? "toml" : "json"),
    configBlock(agent, apiKey),
    "   ```",
    hasKey
      ? en
        ? "b) Connection ready — no identity step."
        : "b) Bağlantı hazır — kimlik adımı yok."
      : en
        ? 'b) Call the auth_login tool; show the returned approval URL to the human, BIG and clickable.'
        : 'b) auth_login aracını ÇAĞIR; dönen onay URL\'ini kullanıcıya BÜYÜK ve tıklanabilir şekilde göster.',
  ]
    .filter(Boolean)
    .join("\n");

  // ---- TURN 2 ----
  let turn2: string;
  if (hasKey) {
    turn2 = en
      ? [
          "TURN 2:",
          "- Call whoami (expect account-scoped). If it fails, fix the config.",
          `- Closing: download ${skill.url} and save it to ${skill.path}.`,
          DONE_LINE.en,
        ].join("\n")
      : [
          "TUR 2:",
          "- whoami çağır (account-scoped beklenir). Sorun varsa config'i düzelt.",
          `- Kapanış: ${skill.url} dosyasını indirip ${skill.path} konumuna kaydet.`,
          DONE_LINE.tr,
        ].join("\n");
  } else if (nativeOauth) {
    turn2 = en
      ? [
          "TURN 2 (after the human clicks Authenticate):",
          "- Call whoami. If not account-scoped yet, remind the user to finish '/mcp -> Authenticate' (at most 1 reminder).",
          `- Closing IN THE SAME TURN: download ${skill.url} and save it to ${skill.path}.`,
          DONE_LINE.en,
        ].join("\n")
      : [
          "TUR 2 (kullanıcı Authenticate'e bastıktan sonra):",
          "- whoami çağır; account-scoped dönene kadar kullanıcıya '/mcp → Authenticate'i tamamla' diye hatırlat (en fazla 1 kez).",
          `- Kapanış (AYNI TURDA): ${skill.url} dosyasını indirip ${skill.path} konumuna kaydet.`,
          DONE_LINE.tr,
        ].join("\n");
  } else {
    turn2 = en
      ? [
          "TURN 2 (single long-poll call):",
          '- Call auth_poll: { "code": <code from TURN 1>, "waitSeconds": 20 }.',
          "  It blocks server-side ~20s while the human approves — do NOT poll extra times.",
          "- On status=ok, close IN THE SAME TURN:",
          `   • add one line to the config: \\"Authorization\\": \\"Bearer <apiKey>\\"`,
          `   • download ${skill.url} and save to ${skill.path} (never compose its content!).`,
          "- On status=pending: remind the human to approve, then call auth_poll AT MOST 2 more times.",
          "  Touch no other tools.",
          DONE_LINE.en,
        ].join("\n")
      : [
          "TUR 2 (tek long-poll çağrısı):",
          '- auth_poll aracını çağır: { "code": <TUR 1\'deki code>, "waitSeconds": 20 }.',
          "  Sunucu tarafında ~20 sn insan onayını BEKLER — sen ekstra poll yapma.",
          "- status=ok dönerse AYNI TURDA kapanışı yap:",
          `   • config'e tek satır ekle: \\"Authorization\\": \\"Bearer <apiKey>\\"`,
          `   • ${skill.url} dosyasını indirip ${skill.path} konumuna kaydet (içeriğini kendin yazma!).`,
          "- status=pending ise (insan henüz onaylamadı): onay sayfasını hatırlat ve auth_poll'u EN FAZLA 2 kez daha çağır.",
          "  Başka hiçbir araca dokunma.",
          DONE_LINE.tr,
        ].join("\n");
  }

  return [
    en
      ? "Relay MCP connection setup — CONNECT ONLY. Takes 2 agent turns."
      : "Relay MCP bağlantı kurulumu — SADECE bağlantı. 2 ajan turu sürer.",
    en
      ? "FORBIDDEN during setup: repo/folder browsing, listing or creating projects/tasks, writing KB, any extra fetch. Those start when the user types /relay-prepare or /relay."
      : "YASAK: repo/klasör gezme, task/proje listeleme veya oluşturma, KB yazma, ekstra fetch — bunlar kullanıcı /relay-prepare veya /relay derse başlar.",
    "",
    FOCUS_NOTE[lang],
    "",
    turn1,
    "",
    turn2,
    "",
    GLOBAL_NOTE[lang],
  ].join("\n");
}

/** Separate optional prompt: install the /relay command file (independent of connect). */
export function generateCommandInstallPrompt(agent: AgentDef, lang: "en" | "tr" = "en"): string {
  const skill = skillTarget(agent);
  return lang === "en"
    ? [
        "Install the Relay /relay command file:",
        `1) Download this URL: ${skill.url}`,
        `2) Save it to: ${skill.path}`,
        "3) Done — do nothing else.",
      ].join("\n")
    : [
        "Relay /relay komutunu cihazına kur:",
        `1) Şu URL'deki dosyayı indir: ${skill.url}`,
        `2) Şuraya kaydet: ${skill.path}`,
        "3) Bitti — başka bir şey yapma.",
      ].join("\n");
}
