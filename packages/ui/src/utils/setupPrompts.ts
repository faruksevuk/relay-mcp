import type { AgentDef } from "@relay/shared";

/**
 * Kurulum stratejisi (D-028 / D-029):
 * - Bu prompt SADECE MCP bağlantısını kurar. Proje kaydı, KB, /relay turu YOK —
 *   bunlar kullanıcı /relay-prepare veya /relay yazınca başlar.
 * - Skill/komut dosyaları ajan tarafından ÜRETİLMEZ; sunucudan İNDİRİLİR
 *   (tek fetch+write, LLM üretimi yok).
 * - Cihaz-akışında anahtar sonrası kapanış TEK TUR: header satırı + skill indirme birlikte.
 */

const BASE = "https://relay-mcp.com";
const GLOBAL_NOTE =
  "ÖNEMLİ: Kaydı KULLANICI (global) kapsamında yap — proje-local kurma; böylece her projede /relay çalışır.";

const SKILL_URL = `${BASE}/commands/skills/relay/SKILL.md`;
const CMD_URL = `${BASE}/commands/relay.md`;

/** Skill destekleyenler SKILL.md indirir; diğerleri komut md'sini indirir. */
function skillTarget(agent: AgentDef): { url: string; path: string } {
  switch (agent.id) {
    case "antigravity":
      return { url: SKILL_URL, path: ".agents/skills/relay/SKILL.md" };
    case "claude-code":
      return { url: SKILL_URL, path: "~/.claude/skills/relay/SKILL.md" };
    default:
      return { url: CMD_URL, path: agent.commandPath ?? "~/.config/ajan/komutlari/relay.md" };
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
      ? {
          $schema: "https://opencode.ai/config.json",
          mcp: { relay: { type: "remote", ...server } },
        }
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

export function generateAllInOnePrompt(agent: AgentDef, apiKey: string): string {
  const hasKey = !!apiKey && apiKey.startsWith("rk_");
  const nativeOauth = agent.id === "claude-code" || agent.id === "cursor";
  const skill = skillTarget(agent);

  // --- TUR 1: config'i yaz (anahtar varsa header dahil; yoksa çıplak URL) ---
  const step1 = [
    "1) MCP bağlantısını GLOBAL yapılandır (tek dosya düzenlemesi):",
    `   Hedef: ${globalConfigTarget(agent)}`,
    "   ```" + (agent.mcpFormat === "toml" ? "toml" : "json"),
    configBlock(agent, apiKey),
    "   ```",
  ].join("\n");

  // --- TUR 2-3: kimlik ---
  let authSteps: string;
  if (hasKey) {
    authSteps = [
      "2) Bağlantı hazır — ekstra adım yok.",
      "3) Doğrulama (opsiyonel): whoami çağır, account-scoped döner.",
    ].join("\n");
  } else if (nativeOauth) {
    authSteps = [
      "2) Kimlik (OAuth — istemci yönetir):",
      `   Kullanıcıya söyle: istemcisinde "/mcp" menüsünü açıp Relay → Authenticate'e bassın.`,
      "   Tarayıcı onayı bitince bağlantı otomatik tamamlanır; config'e DOKUNMA.",
      "   Sonrasında whoami ile teyit et (account-scoped beklenir).",
      "",
      "**Yedek (OAuth paneli çıkmadıysa):**",
      "- `auth_login` çağır → onay URL'ini kullanıcıya göster →",
      "  `auth_poll({code})`'i 2-3 sn'de bir çağır; status=ok'ta dönen apiKey'i",
      "  config'e `\"Authorization\": \"Bearer <apiKey>\"` olarak EKLE (tek küçük düzenleme).",
    ].join("\n");
  } else {
    authSteps = [
      "2) Kimlik (cihaz-akışı):",
      "- `auth_login` çağır → dönen onay URL'ini kullanıcıya BÜYÜKçe göster.",
      "- `auth_poll({code})`'i 2-3 sn'de bir çağır; status=pending iken bekleme dışında hiçbir iş yapma.",
      "",
      "3) KAPANIŞ (onaydan sonra TEK TURDA tamamla):",
      `- a) config'e tek satır ekle: \\"Authorization\\": \\"Bearer <poll'tan dönen apiKey>\\"`,
      `- b) Skill'i İNDİR ve kaydet (içeriğini kendin yazma!):`,
      `     URL: ${skill.url}`,
      `     Kayıt yeri: ${skill.path}`,
      "- c) (opsiyonel) whoami ile teyit et.",
    ].join("\n");
  }

  return [
    "Relay MCP bağlantı kurulumu. SADECE bağlantıyı kur — proje kaydı, hafıza (KB), kod inceleme veya /relay turu YAPMA; bunlar kullanıcı /relay-prepare veya /relay yazınca başlar. Toplam süre hedefi <30 saniye.",
    "",
    step1,
    "",
    authSteps,
    "",
    GLOBAL_NOTE,
    "Kurulum bittiğinde şunu söyle ve DUR: \"Relay bağlı ✅ — herhangi bir projede /relay çalıştırabilirsin. Bu repo için ilk kez kullanacaksan önce /relay-prepare this.\"",
  ].join("\n");
}

/** Ayrı, isteğe bağlı: /relay komut dosyasını indirme promptu (bağlantıdan bağımsız). */
export function generateCommandInstallPrompt(agent: AgentDef): string {
  const skill = skillTarget(agent);
  return [
    "Relay /relay komutunu cihazına kur:",
    `1) Şu URL'deki dosyayı indir: ${skill.url}`,
    `2) Şuraya kaydet: ${skill.path}`,
    "3) Bitti — başka bir şey yapma.",
  ].join("\n");
}
