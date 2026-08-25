import type { AgentDef } from "@relay/shared";

/**
 * Kurulum stratejisi (D-028):
 * - MCP kaydı HER ZAMAN kullanıcı-global yapılır (tüm projelerde /relay çalışır).
 * - Native OAuth destekleyen istemcilerde (Claude Code, Cursor) headersız eklenir ve
 *   istemcinin "Authenticate" akışına bırakılır — en hızlı yol, token'a dokunulmaz.
 * - Desteklemeyenlerde cihaz-akışı (auth_login/auth_poll) ile ajan kendi anahtarını alır.
 */

const GLOBAL_NOTE =
  "ÖNEMLİ: Kaydı KULLANICI (global) kapsamında yap — proje-local (.mcp.json vb.) kurma; böylece her projede /relay çalışır.";

const RELAY_RULE_MD = `\`\`\`markdown
# /relay
0. Kapsam: \`list_projects\` çağır. Çalışma dizini kayıtlı bir projenin repoPath'i ise turu o projeye sınırla (\`next_action\`'a \`projectId\` ver). Kayıtlı değilse: "Bu klasör Relay'e kayıtlı değil — /relay-prepare this ile ekleyebilirsin" de ve dur.
1. \`overview\` çağır.
2. \`next_action\` döngüsüyle işleri tüket: plan bekleyenleri planla (\`submit_plan\`),
   reddedilenleri revize et (\`supersedesPlanId\`), onaylıları uygula (\`claim_task\` → \`report_result\`).
3. Bitince kısa tablo raporu ver.
\`\`\``;

function jsonBlock(agent: AgentDef, apiKey: string): string {
  const hasKey = !!apiKey && apiKey.startsWith("rk_");
  const server: Record<string, unknown> = { url: "https://relay-mcp.com/mcp" };
  if (hasKey) server.headers = { Authorization: `Bearer ${apiKey}` };
  const wrap = { mcpServers: { relay: server } };
  return JSON.stringify(agent.id === "opencode" ? { $schema: "https://opencode.ai/config.json", mcp: { relay: { type: "remote", ...server } } } : wrap, null, 2);
}

function tomlBlock(apiKey: string): string {
  const hasKey = !!apiKey && apiKey.startsWith("rk_");
  return `[mcp_servers.relay]\nurl = "https://relay-mcp.com/mcp"\n${hasKey ? `headers = { Authorization = "Bearer ${apiKey}" }\n` : ""}`;
}

const DEVICE_FLOW = [
  "**Yedek/alternatif bağlantı (istemcin OAuth'u yoksa veya Authenticate çıkmadıysa):**",
  "- `auth_login` aracını çağır; sana tek kullanımlık bir onay URL'i verecek.",
  "- URL'yi kullanıcıya göster ve tarayıcıda açıp onaylamasını iste.",
  "- `auth_poll({code})` aracını **2-3 saniyede bir** çağır; `status=ok` gelince bekleme.",
  "- Dönen `apiKey`'i yukarıdaki config'e `\"Authorization\": \"Bearer <apiKey>\"` satırı olarak ekle.",
].join("\n");

export function generateAllInOnePrompt(agent: AgentDef, apiKey: string): string {
  const hasKey = !!apiKey && apiKey.startsWith("rk_");
  const nativeOauth = agent.id === "claude-code" || agent.id === "cursor";

  // --- adım 1: MCP kaydı (global) ---
  let step1: string;
  if (agent.id === "claude-code") {
    step1 = [
      "1. MCP kaydı (GLOBAL):",
      "   Terminalde şunu çalıştır (user scope = tüm projeler):",
      "   ```bash",
      "   claude mcp add --scope user --transport http relay https://relay-mcp.com/mcp",
      "   ```",
      hasKey
        ? `   Ardından \`.claude.json\` içindeki relay girdisine header ekle:\n   \`\`\`json\n   ${jsonBlock(agent, apiKey)}\n   \`\`\``
        : "   Anahtar YOK — doğru hali bu; kimliği adım 3'teki OAuth akışı çözecek.",
    ].join("\n");
  } else if (agent.id === "cursor") {
    step1 = [
      "1. MCP kaydı (GLOBAL):",
      `   ~/.cursor/mcp.json dosyasına ekle:`,
      "   ```json",
      jsonBlock(agent, apiKey),
      "   ```",
      hasKey ? "" : "   Anahtar YOK — doğru hali bu; kimliği adım 3'teki OAuth akışı çözecek.",
    ]
      .filter(Boolean)
      .join("\n");
  } else if (agent.id === "codex") {
    step1 = [
      "1. MCP kaydı (GLOBAL):",
      "   ~/.codex/config.toml dosyasına ekle:",
      "   ```toml",
      tomlBlock(apiKey),
      "   ```",
    ].join("\n");
  } else {
    step1 = [
      "1. MCP kaydı (GLOBAL):",
      `   ${agent.mcpConfigPath} dosyasına ekle:`,
      "   ```json",
      jsonBlock(agent, apiKey),
      "   ```",
    ].join("\n");
  }

  // --- adım 2: /relay komutu ---
  const step2 = `2. /relay komutunu GLOBAL komut dizinine kaydet (${agent.commandPath ?? "~/.config/ajan/komutlari"}):\n\n${RELAY_RULE_MD}`;

  // --- adım 3: bağlantı/kimlik ---
  let step3: string;
  if (hasKey) {
    step3 = [
      "3. Doğrulama:",
      "   - whoami aracını çağır; account-scoped dönene dek config'i düzelt.",
      "   - Sorun çıkarsa 401 mesajındaki rehbere uygula.",
    ].join("\n");
  } else if (nativeOauth) {
    step3 = [
      "3. Hesap bağlama (OAuth — en hızlı yol):",
      `   - Kullanıcıya söyle: istemcisinde "/mcp" menüsünü açıp Relay için "Authenticate"e basın.`,
      "   - Tarayıcıda Relay hesabıyla giriş yapıldığında bağlantı otomatik tamamlanır;",
      "     token istemci tarafından saklanır, config'e elle bir şey yazılmaz.",
      "   - Onay bitince whoami ile teyit et.",
      "",
      DEVICE_FLOW,
    ].join("\n");
  } else {
    step3 = ["3. Hesap bağlama (cihaz-akışı):", DEVICE_FLOW.replace("**Yedek/alternatif bağlantı (istemcin OAuth'u yoksa veya Authenticate çıkmadıysa):**\n", ""), "   - Bağlantı kurulunca whoami ile teyit et."].join("\n");
  }

  return [
    "Aşağıdaki adımları sırayla, hızlıca tamamla. Amaç: kullanıcının TÜM projelerinde çalışan global bir Relay MCP bağlantısı.",
    "",
    step1,
    "",
    step2,
    "",
    step3,
    "",
    GLOBAL_NOTE,
    "Not: Onay sonrası uzun bekleme normal değildir — auth_poll 2-3 sn aralıkla döner; kurulum 30 saniyeyi geçmemeli.",
    "",
    "---",
    "Bu kurulumun ardından kullanıcı herhangi bir proje klasöründe /relay yazabilir.",
  ].join("\n");
}
