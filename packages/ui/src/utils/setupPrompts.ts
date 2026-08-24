import type { AgentDef } from "@relay/shared";

export function generateAllInOnePrompt(agent: AgentDef, apiKey: string): string {
  const token = apiKey || "rk_YOUR_API_KEY";

  let mcpConfig = "";
  let commandInstruction = "";

  if (agent.id === "antigravity") {
    mcpConfig = JSON.stringify(
      {
        mcpServers: {
          relay: {
            url: "https://relay-mcp.com/mcp",
            headers: {
              Authorization: `Bearer ${token}`,
            },
          },
        },
      },
      null,
      2
    );

    commandInstruction = `2. /relay Komutunu (Skill) Oluştur:
Aşağıdaki içeriği projenin \`.agents/skills/relay/SKILL.md\` veya global \`~/.gemini/antigravity/builtin/skills/relay/SKILL.md\` dosyası olarak kaydet:

\`\`\`markdown
---
name: relay
description: Orchestrates Relay MCP feedback-to-code cycle (/relay)
---

# /relay — Orkestrasyon Turu

1. \`overview\` aracını çağır. Yapılacak iş yoksa özetle ve dur.
2. Açık görevleri olan projeler için \`next_action\` döngüsünü koştur:
   - \`plan\`: Görevi ve ekleri analiz et, \`submit_plan\` ile taslak plan sun.
   - \`replan\`: Reddedilen planın gerekçesini oku, \`supersedesPlanId\` ile revize plan sun.
   - \`apply\`: İnsan onayı verilmiş planı \`claim_task\` ile üstlen, repoda kodu uygula ve \`report_result\` ile sonucu bildir.
3. Sonuç tablosunu özetle.
\`\`\``;
  } else if (agent.id === "cursor") {
    mcpConfig = JSON.stringify(
      {
        mcpServers: {
          relay: {
            url: "https://relay-mcp.com/mcp",
            headers: {
              Authorization: `Bearer ${token}`,
            },
          },
        },
      },
      null,
      2
    );

    commandInstruction = `2. /relay Komutunu (.cursorrules) Ekle:
Proje köküne \`.cursorrules\` veya \`.cursor/rules/relay.mdc\` dosyasını ekle:

\`\`\`markdown
# /relay Orkestrasyon Kuralı
Kullanıcı \`/relay\` yazdığında:
1. \`overview\` aracını çağır.
2. İşi olan projeler için \`next_action\` döngüsüyle plan üret (\`submit_plan\`) veya onaylanmış işleri repoda uygula (\`claim_task\` -> \`report_result\`).
\`\`\``;
  } else if (agent.id === "claude-code") {
    mcpConfig = JSON.stringify(
      {
        mcpServers: {
          relay: {
            url: "https://relay-mcp.com/mcp",
            headers: {
              Authorization: `Bearer ${token}`,
            },
          },
        },
      },
      null,
      2
    );

    commandInstruction = `2. /relay Komutunu Ekle:
\`~/.claude/commands/relay.md\` veya projedeki \`.claude/commands/relay.md\` dosyasını oluştur:

\`\`\`markdown
# /relay
1. \`overview\` çağır.
2. \`next_action\` döngüsüyle planla veya onaylı işleri uygula.
\`\`\``;
  } else if (agent.id === "opencode") {
    mcpConfig = JSON.stringify(
      {
        $schema: "https://opencode.ai/config.json",
        mcp: {
          relay: {
            type: "remote",
            url: "https://relay-mcp.com/mcp",
            headers: {
              Authorization: `Bearer ${token}`,
            },
          },
        },
      },
      null,
      2
    );

    commandInstruction = `2. /relay Komutunu Ekle:
\`~/.config/opencode/command/relay.md\` dosyasına /relay orkestrasyon promptunu kaydet.`;
  } else if (agent.id === "codex") {
    mcpConfig = `[mcp_servers.relay]\nurl = "https://relay-mcp.com/mcp"\nheaders = { Authorization = "Bearer ${token}" }`;

    commandInstruction = `2. /relay Promptunu Ekle:
\`~/.codex/prompts/relay.md\` dosyasına /relay orkestrasyon promptunu kaydet.`;
  } else {
    mcpConfig = JSON.stringify(
      {
        mcpServers: {
          relay: {
            url: "https://relay-mcp.com/mcp",
            headers: {
              Authorization: `Bearer ${token}`,
            },
          },
        },
      },
      null,
      2
    );

    commandInstruction = `2. /relay Komutunu Ekle:
Ajan kural dosyana \`/relay\` komutunda \`overview\` ve \`next_action\` döngüsünü koşturma kuralı tanımla.`;
  }

  return `Aşağıdaki 2 adımı tamamla ve ardından overview aracını çağırarak kurulumu doğrula:

1. MCP Sunucusu Yapılandırması:
${agent.name} MCP ayar dosyana (${agent.mcpConfigPath}) aşağıdaki sunucuyu ekle:
\`\`\`${agent.mcpFormat === "toml" ? "toml" : "json"}
${mcpConfig}
\`\`\`

${commandInstruction}`;
}
