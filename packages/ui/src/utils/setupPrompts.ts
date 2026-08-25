import type { AgentDef } from "@relay/shared";

/**
 * Kurulum stratejisi (D-028):
 * - Prompt SADECE MCP bağlantısını kurar; en fazla 2 ajan turu hedefler.
 * - Kapanış turunda KATI BEYAZ LİSTE: Yalnızca (1) header ekleme, (2) skill dosyasını indirme.
 * - Test koşma, script (`node -e`/shell) yazma, endpoint/whoami yoklama KESİNLİKLE YASAK.
 * - Skill/komut dosyaları İNDİRİLİR, üretilmez. Proje kaydı/KB/tur YOK.
 * - Dil: lang="en" -> tüm prompt İngilizce; "tr" -> Türkçe.
 */

const BASE = "https://relay-mcp.com";

const FORBIDDEN_RULES = {
  en: [
    "CRITICAL RULES & FORBIDDEN ACTIONS (STRICT DISCIPLINE):",
    "- NO running test commands or test suites.",
    "- NO writing or executing helper scripts (NO `node -e`, python, or shell mutation scripts). Directly edit/save files.",
    "- NO calling `whoami`, endpoint health checks, or extra MCP tools.",
    "- NO repo/folder browsing, no listing/creating projects or tasks, no KB writes.",
    "- NO touching any files outside the specified config and skill paths.",
    "- STRICT WHITELIST: Only perform the exact steps specified below.",
  ].join("\n"),
  tr: [
    "KRİTİK KURALLAR VE YASAKLAR (KATI DİSİPLİN):",
    "- Test komutları veya test suitleri çalıştırmak KESİNLİKLE YASAKTIR.",
    "- Yardımcı veya mutasyon script'i yazmak/çalıştırmak YASAKTIR (`node -e`, python, shell script yok). Dosyaları doğrudan düzenle/kaydet.",
    "- `whoami` çağırmak, endpoint kontrolü yapmak veya ekstra MCP aracı çağırmak YASAKTIR.",
    "- Repo/klasör gezmek, proje/görev listelemek veya oluşturmak, KB yazmak YASAKTIR.",
    "- Belirtilen config ve skill yolları dışında hiçbir dosyaya DOKUNULMAZ.",
    "- KATI BEYAZ LİSTE: Yalnızca aşağıda açıkça belirtilen adımları uygula.",
  ].join("\n"),
};

const GLOBAL_NOTE = {
  en: "IMPORTANT: register at USER scope (global) — never project-local, so /relay works in every project.",
  tr: "ÖNEMLİ: Kayıt KULLANICI (global) kapsamında — proje-local kurma. Her projede /relay çalışsın.",
};

const DONE_LINE = {
  en: 'When finished, say EXACTLY: "Relay connected ✅" and STOP.',
  tr: 'Bittiğinde YALNIZCA şunu söyle ve DUR: "Relay bağlı ✅"',
};

const SKILL_URL = `${BASE}/commands/skills/relay/SKILL.md`;
const CMD_URL = `${BASE}/commands/relay.md`;

function skillTarget(agent: AgentDef): { url: string; path: string } {
  switch (agent.id) {
    case "antigravity":
      return { url: SKILL_URL, path: "~/.gemini/config/skills/relay/SKILL.md" };
    case "claude-code":
      return { url: SKILL_URL, path: "~/.claude/skills/relay/SKILL.md" };
    default:
      return { url: CMD_URL, path: agent.commandPath ?? "~/.config/agent/commands/relay.md" };
  }
}

export function getAgentConfigContent(agent: AgentDef, apiKey: string, baseUrl?: string): string {
  const origin = baseUrl || (typeof window !== "undefined" ? window.location.origin : BASE);
  const hasKey = !!apiKey && apiKey.startsWith("rk_");
  const server: Record<string, unknown> = { url: `${origin}/mcp` };
  if (hasKey) server.headers = { Authorization: `Bearer ${apiKey}` };

  if (agent.id === "codex") {
    return `[mcp_servers.relay]\nurl = "${origin}/mcp"\n${hasKey ? `headers = { Authorization = "Bearer ${apiKey}" }\n` : ""}`;
  }
  const payload =
    agent.id === "opencode"
      ? { $schema: "https://opencode.ai/config.json", mcp: { relay: { type: "remote", ...server } } }
      : { mcpServers: { relay: server } };
  return JSON.stringify(payload, null, 2);
}

export function getAgentDeepLink(
  agent: AgentDef,
  apiKey: string,
  baseUrl?: string
): { url: string; label: string; appName: string } | null {
  const origin = baseUrl || (typeof window !== "undefined" ? window.location.origin : BASE);
  const hasKey = !!apiKey && apiKey.startsWith("rk_");

  const serverConfig: Record<string, unknown> = { url: `${origin}/mcp` };
  if (hasKey) serverConfig.headers = { Authorization: `Bearer ${apiKey}` };

  if (agent.id === "cursor") {
    const rawJson = JSON.stringify(serverConfig);
    const b64 = typeof btoa !== "undefined" ? btoa(rawJson) : Buffer.from(rawJson).toString("base64");
    return {
      url: `cursor://anysphere.cursor-deeplink/mcp/install?name=relay&config=${b64}`,
      label: "Cursor'a Tek Tıkla Ekle",
      appName: "Cursor",
    };
  }

  if (agent.id === "windsurf") {
    const rawJson = JSON.stringify(serverConfig);
    const b64 = typeof btoa !== "undefined" ? btoa(rawJson) : Buffer.from(rawJson).toString("base64");
    return {
      url: `windsurf://mcp/install?name=relay&config=${b64}`,
      label: "Windsurf'e Tek Tıkla Ekle",
      appName: "Windsurf",
    };
  }

  return null;
}

export function downloadAgentConfigFile(agent: AgentDef, apiKey: string, baseUrl?: string): void {
  if (typeof window === "undefined" || typeof document === "undefined") return;
  const content = getAgentConfigContent(agent, apiKey, baseUrl);
  const filename = agent.mcpFormat === "toml" ? "config.toml" : "mcp.json";
  const blob = new Blob([content], { type: "text/plain;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

function configBlock(agent: AgentDef, apiKey: string): string {
  return getAgentConfigContent(agent, apiKey);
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
        ? "b) Connection ready — proceed to closing."
        : "b) Bağlantı hazır — kapanışa geç."
      : en
        ? 'b) Call the auth_login tool; show the returned approval URL to the human, BIG and clickable.'
        : 'b) auth_login aracını ÇAĞIR; dönen onay URL\'ini kullanıcıya BÜYÜK ve tıklanabilir şekilde göster.',
  ]
    .filter(Boolean)
    .join("\n");

  // ---- TURN 2 (Strict Whitelist Closing) ----
  let turn2: string;
  if (hasKey) {
    turn2 = en
      ? [
          "TURN 2 (CLOSING — STRICT WHITELIST: ONLY 1 ACTION ALLOWED):",
          `1) Download ${skill.url} and save it directly to ${skill.path}.`,
          "FORBIDDEN: Do NOT run tests, do NOT write/run scripts, do NOT call endpoints/tools (no whoami), do NOT touch other files.",
          DONE_LINE.en,
        ].join("\n")
      : [
          "TUR 2 (KAPANIŞ — KATI BEYAZ LİSTE: YALNIZCA 1 İŞLEM SERBEST):",
          `1) ${skill.url} dosyasını indirip doğrudan ${skill.path} konumuna kaydet.`,
          "YASAK: Test koşma, script yazma/çalıştırma, endpoint'e istek atma, whoami çağırma, başka dosyaya dokunma.",
          DONE_LINE.tr,
        ].join("\n");
  } else if (nativeOauth) {
    turn2 = en
      ? [
          "TURN 2 (CLOSING — STRICT WHITELIST: ONLY 1 ACTION ALLOWED):",
          "(After the human finishes the browser Authenticate step):",
          `1) Download ${skill.url} and save it directly to ${skill.path}.`,
          "FORBIDDEN: Do NOT run tests, do NOT write/run scripts, do NOT call endpoints/tools (no whoami), do NOT touch other files.",
          DONE_LINE.en,
        ].join("\n")
      : [
          "TUR 2 (KAPANIŞ — KATI BEYAZ LİSTE: YALNIZCA 1 İŞLEM SERBEST):",
          "(Kullanıcı tarayıcıda Authenticate onayını tamamladıktan sonra):",
          `1) ${skill.url} dosyasını indirip doğrudan ${skill.path} konumuna kaydet.`,
          "YASAK: Test koşma, script yazma/çalıştırma, endpoint'e istek atma, whoami çağırma, başka dosyaya dokunma.",
          DONE_LINE.tr,
        ].join("\n");
  } else {
    const headerLine =
      agent.mcpFormat === "toml"
        ? 'headers = { Authorization = "Bearer <apiKey>" }'
        : '"headers": { "Authorization": "Bearer <apiKey>" }';

    turn2 = en
      ? [
          "TURN 2 (single long-poll call + STRICT WHITELIST CLOSING):",
          '- Call auth_poll: { "code": <code from TURN 1>, "waitSeconds": 20 }.',
          "  It blocks server-side ~20s while the human approves — do NOT poll extra times.",
          "- On status=ok, perform ONLY these 2 actions in the same turn (STRICT WHITELIST):",
          `   1) Add this header to ${globalConfigTarget(agent)}: ${headerLine}`,
          `   2) Download ${skill.url} and save to ${skill.path}.`,
          "  FORBIDDEN: Do NOT run tests, do NOT write/run scripts (no `node -e` or shell scripts), do NOT call endpoints/tools (no whoami), do NOT touch other files.",
          `  ${DONE_LINE.en}`,
          "- On status=pending: Remind the human to approve, then call auth_poll AT MOST 2 more times. Touch no other tools or scripts.",
        ].join("\n")
      : [
          "TUR 2 (tek long-poll çağrısı + KATI BEYAZ LİSTE KAPANIŞ):",
          '- auth_poll aracını çağır: { "code": <TUR 1\'deki code>, "waitSeconds": 20 }.',
          "  Sunucu tarafında ~20 sn insan onayını BEKLER — sen ekstra poll yapma.",
          "- status=ok dönerse AYNI TURDA KAPANIS İÇİN YALNIZCA ŞU 2 İŞLEM SERBEST (BEYAZ LİSTE):",
          `   1) ${globalConfigTarget(agent)} dosyasına şu header satırını ekle: ${headerLine}`,
          `   2) ${skill.url} dosyasını indirip ${skill.path} konumuna kaydet.`,
          "  YASAK: Test koşma, script yazma/çalıştırma (`node -e` veya shell script yok), endpoint'e istek atma, whoami çağırma, başka dosyaya dokunma.",
          `  ${DONE_LINE.tr}`,
          "- status=pending ise: İnsana onay URL'ini hatırlat ve auth_poll'u EN FAZLA 2 kez daha çağır. Başka hiçbir araç veya script çalıştırma.",
        ].join("\n");
  }

  return [
    en
      ? "Relay MCP connection setup — STRICT CONNECT ONLY (2 turns max)."
      : "Relay MCP bağlantı kurulumu — KESİNLİKLE SADECE BAĞLANTI (en fazla 2 tur).",
    "",
    FORBIDDEN_RULES[lang],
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
        "Install the Relay /relay command file (STRICT WHITELIST — 1 STEP ONLY):",
        `1) Download ${skill.url} and save directly to ${skill.path}.`,
        "FORBIDDEN: Do NOT run tests, do NOT write/run scripts, do NOT touch other files.",
        DONE_LINE.en,
      ].join("\n")
    : [
        "Relay /relay komutunu kur (KATI BEYAZ LİSTE — YALNIZCA 1 İŞLEM):",
        `1) ${skill.url} dosyasını indirip doğrudan ${skill.path} konumuna kaydet.`,
        "YASAK: Test koşma, script yazma/çalıştırma, başka dosyaya dokunma.",
        DONE_LINE.tr,
      ].join("\n");
}

