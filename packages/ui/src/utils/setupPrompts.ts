import type { AgentDef } from "@relay/shared";

/** JSON/TOML config bloğu — anahtar varsa Bearer başlığıyla, yoksa headersız (ajan auth_login ile bağlanır). */
function mcpConfigBlock(agent: AgentDef, apiKey: string): string {
  const hasKey = !!apiKey && apiKey.startsWith("rk_");
  const headersJson = hasKey ? `\n              "Authorization": "Bearer ${apiKey}"` : "";
  const headersToml = hasKey
    ? `headers = { Authorization = "Bearer ${apiKey}" }\n`
    : "";

  switch (agent.id) {
    case "opencode":
      return JSON.stringify(
        {
          $schema: "https://opencode.ai/config.json",
          mcp: {
            relay: {
              type: "remote",
              url: "https://relay-mcp.com/mcp",
              ...(hasKey ? { headers: { Authorization: `Bearer ${apiKey}` } } : {}),
            },
          },
        },
        null,
        2
      );
    case "codex":
      return `[mcp_servers.relay]\nurl = "https://relay-mcp.com/mcp"\n${headersToml}`;
    default:
      return JSON.stringify(
        {
          mcpServers: {
            relay: {
              url: "https://relay-mcp.com/mcp",
              ...(hasKey ? { headers: { Authorization: `Bearer ${apiKey}` } } : {}),
            },
          },
        },
        null,
        2
      );
  }
}

export function generateAllInOnePrompt(agent: AgentDef, apiKey: string): string {
  const hasKey = !!apiKey && apiKey.startsWith("rk_");
  const config = mcpConfigBlock(agent, apiKey);

  let connectStep: string;
  if (hasKey) {
    connectStep =
      "3. Doğrulama: overview aracını çağır. Bağlantı kurulduysa kurulum tamam.\n";
  } else {
    connectStep = [
      "3. Hesap bağlama (anahtar yok):",
      '   - auth_login aracını çağır; sana bir onay URL\'i verecek.',
      "   - Bu URL'yi kullanıcıya AÇIKÇA göster ve tarayıcıda açıp onaylamasını iste.",
      "   - auth_poll({code}) aracını ~5 sn arayla çağır; status=ok olana dek bekle.",
      "   - Dönen apiKey'i yukarıdaki config'e \"Authorization\": \"Bearer <apiKey>\" olarak ekle.",
      "   - whoami ile bağlantıyı doğrula.",
      "",
    ].join("\n");
  }

  const relayNote = agent.id === "antigravity"
    ? `2. /relay Komutunu (Skill) Oluştur:
Projenin \`.agents/skills/relay/SKILL.md\` dosyasına aşağıdaki içeriği kaydet:

\`\`\`markdown
---
name: relay
description: Orchestrates Relay MCP feedback-to-code cycle (/relay)
---

# /relay — Orkestrasyon Turu

1. \`overview\` aracını çağır. Yapılacak iş yoksa özetle ve dur.
2. Açık görevler olan projeler için \`next_action\` döngüsünü koştur:
   - \`plan\`: Görevi ve ekleri analiz et, \`submit_plan\` ile taslak plan sun.
   - \`replan\`: Reddedilen planın gerekçesini oku, \`supersedesPlanId\` ile revize plan sun.
   - \`apply\`: İnsan onaylı planı \`claim_task\` ile üstlen, repoda kodu uygula ve \`report_result\` ile sonucu bildir.
3. Sonuç tablosunu özetle.
\`\`\``
    : `2. /relay Komutunu Ekle:
Ajan kural dosyana (\`${agent.commandPath ?? "~/.config/ajan/komutlari"}\`) şu kuralı kaydet:

\`\`\`markdown
# /relay
1. \`overview\` çağır.
2. \`next_action\` döngüsüyle işleri tüket: plan bekleyenleri planla (\`submit_plan\`),
   reddedilenleri revize et (\`supersedesPlanId\`), onaylıları uygula (\`claim_task\` → \`report_result\`).
3. Bitince kısa tablo raporu ver.
\`\`\``;

  return `Aşağıdaki adımları sırayla tamamla:

1. MCP Sunucu Yapılandırması:
${agent.name} ayar dosyana (${agent.mcpConfigPath}) aşağıdaki sunucuyu ekle:
\`\`\`${agent.mcpFormat === "toml" ? "toml" : "json"}
${config}
\`\`\`

${relayNote}

${connectStep}${hasKey ? "" : "Not: Henüz API anahtarımız yok — hesap bağlama adımı (3) bunu çözecek.\n"}`;
}
