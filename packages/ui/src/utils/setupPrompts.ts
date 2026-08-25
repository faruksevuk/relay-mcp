import type { AgentDef } from "@relay/shared";

/**
 * Kurulum stratejisi (D-028/D-029/D-030):
 * - Bu prompt SADECE MCP bağlantısını kurar; 2 ajan turu hedefler.
 *   TUR-1: config yaz + auth_login çağır + URL'yi göster.
 *   TUR-2: auth_poll (long-poll, ~20 sn sunucuda bekler) → ok ise kapanış işlemleri AYNI TURDA.
 * - Skill/komut dosyaları İNDİRİLİR, üretilmez. Proje kaydı/KB/tur YOK — kullanıcı komutu verirse başlar.
 * - Kurulum sırasında başka HİÇBİR araç/fetch çağrısı yasaktır (repo gezme, list_tasks vb.).
 */

const BASE = "https://relay-mcp.com";
const GLOBAL_NOTE =
  "ÖNEMLİ: Kayıt KULLANICI (global) kapsamında — proje-local kurma. Her projede /relay çalışsın.";
const FOCUS_NOTE =
  "DISIPLİN: Kurulum boyunca aşağıdaki adımlar dışında HİÇBİR araç/fetch çağırma; repo/klasör gezme, task listeleme, proje oluşturma, KB yazma yok.";

const SKILL_URL = `${BASE}/commands/skills/relay/SKILL.md`;
const CMD_URL = `${BASE}/commands/relay.md`;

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

export function generateAllInOnePrompt(agent: AgentDef, apiKey: string): string {
  const hasKey = !!apiKey && apiKey.startsWith("rk_");
  const nativeOauth = agent.id === "claude-code" || agent.id === "cursor";
  const skill = skillTarget(agent);

  // ---- TUR 1 ----
  const turn1 = [
    "TUR 1 (tek cevapta ikisini de yap):",
    `a) MCP bağlantısını GLOBAL yapılandır → ${globalConfigTarget(agent)}:`,
    "   ```" + (agent.mcpFormat === "toml" ? "toml" : "json"),
    configBlock(agent, apiKey),
    "   ```",
    hasKey
      ? "b) Bağlantı tamam — kimlik adımı yok."
      : "b) auth_login aracını ÇAĞIR; dönen onay URL'ini kullanıcıya BÜYÜK ve tıklanabilir şekilde göster",
      hasKey ? "" : "   ('Tarayıcıda açıp onaylayın' diye).",
  ]
    .filter(Boolean)
    .join("\n");

  // ---- TUR 2 ----
  let turn2: string;
  if (hasKey) {
    turn2 = [
      "TUR 2:",
      "- whoami çağır (account-scoped beklenir). Sorun varsa config'i düzelt.",
      `- Kapanış: ${skill.url} adresindeki dosyayı indirip ${skill.path} konumuna kaydet.`,
      'Sonra şu cümleyi söyle ve DUR: "Relay bağlı ✅ — herhangi bir projede /relay çalıştırabilirsin."',
    ].join("\n");
  } else if (nativeOauth) {
    turn2 = [
      "TUR 2 (kullanıcı Authenticate'e bastıktan sonra):",
      "- whoami çağır; account-scoped dönene kadar bekleme yoksa kullanıcıya /mcp menüsünü hatırlat (max 1 tekrar).",
      `- Kapanış (AYNI TURDA): ${skill.url} dosyasını indirip ${skill.path} konumuna kaydet.`,
      'Sonra şu cümleyi söyle ve DUR: "Relay bağlı ✅ — herhangi bir projede /relay çalıştırabilirsin."',
    ].join("\n");
  } else {
    turn2 = [
      "TUR 2 (onayı takip — TEK çağrı bekler):",
      "- auth_poll aracını çağır: { \"code\": <TUR 1'deki code>, \"waitSeconds\": 20 }.",
      "  Bu çağrı sunucu tarafında ~20 sn insan onayını BEKLER (sen ekstra poll yapma).",
      "- status=ok dönerse AYNI TURDA kapanışı yap:",
      `   • config'e tek satır ekle: \\"Authorization\\": \\"Bearer <apiKey>\\"`,
      `   • ${skill.url} dosyasını indirip ${skill.path} konumuna kaydet (içeriğini üretme!).`,
      "- status=pending dönerse (insan henüz onaylamadı): kullanıcıya onay sayfasını hatırlat",
      "  ve auth_poll'u EN FAZLA 2 kez daha çağır. Başka hiçbir araca dokunma.",
      'Kapanış cümlesi: "Relay bağlı ✅ — herhangi bir projede /relay çalıştırabilirsin."',
    ].join("\n");
  }

  return [
    "Relay MCP bağlantı kurulumu — SADECE bağlantı. 2 ajan turu sürer.",
    "YASAK: repo/klasör gezme, task/proje listeleme veya oluşturma, KB yazma, ekstra fetch — bunlar kullanıcı /relay-prepare veya /relay derse başlar.",
    "",
    FOCUS_NOTE,
    "",
    turn1,
    "",
    turn2,
    "",
    GLOBAL_NOTE,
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
