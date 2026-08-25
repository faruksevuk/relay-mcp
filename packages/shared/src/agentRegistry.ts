export interface AgentDef {
  id: string;
  name: string;
  icon: string;
  /** /logos/ altindaki marka svg'si (varsa) */
  logoFile?: string;
  /** MCP config dosya biçimi */
  mcpFormat: "json" | "toml";
  /** Kullanici seviyesi MCP config yolu (ipucu metni) */
  mcpConfigPath: string;
  /** /relay komut dosyasinin gidecegi yer (desteklemiyorsa yok) */
  commandFormat?: "md" | "toml" | "prompts";
  commandPath?: string;
  /** Headless calistirma sablonu (dokuman) */
  headlessCmd?: string;
  /** Headless spawn: bin + prompt'tan ONCE gelen sabit argumanlar */
  headless?: { bin: string; args: string[] };
}

function H(bin: string, args: string[]) {
  return { bin, args };
}

export const AGENT_REGISTRY: AgentDef[] = [
  {
    id: "claude-code",
    name: "Claude Code",
    icon: "◆",
    logoFile: "/logos/claude-code.svg",
    mcpFormat: "json",
    mcpConfigPath: "~/.claude.json (user scope — tüm projeler)",
    commandFormat: "md",
    commandPath: "~/.claude/commands/relay.md",
    headlessCmd: 'claude -p "<prompt>"',
    headless: H("claude", ["-p"]),
  },
  {
    id: "opencode",
    name: "OpenCode",
    icon: "◈",
    logoFile: "/logos/opencode.svg",
    mcpFormat: "json",
    mcpConfigPath: "~/.config/opencode/opencode.json (global)",
    commandFormat: "md",
    commandPath: "~/.config/opencode/command/relay.md",
    headlessCmd: 'opencode run "<prompt>"',
    headless: H("opencode", ["run"]),
  },
  {
    id: "cursor",
    name: "Cursor",
    icon: "▲",
    logoFile: "/logos/cursor.svg",
    mcpFormat: "json",
    mcpConfigPath: "~/.cursor/mcp.json",
    commandFormat: "md",
    commandPath: "~/.cursor/commands/relay.md",
    headlessCmd: 'cursor-agent -p "<prompt>"',
    headless: H("cursor-agent", ["-p"]),
  },
  {
    id: "codex",
    name: "ChatGPT",
    icon: "◉",
    logoFile: "/logos/codex.svg",
    mcpFormat: "toml",
    mcpConfigPath: "~/.codex/config.toml",
    commandFormat: "prompts",
    commandPath: "~/.codex/prompts/relay.md",
    headlessCmd: 'codex exec "<prompt>"',
    headless: H("codex", ["exec"]),
  },
  {
    id: "antigravity",
    name: "Antigravity",
    icon: "✦",
    logoFile: "/logos/antigravity.svg",
    mcpFormat: "json",
    mcpConfigPath: "~/.gemini/config/mcp_config.json",
    commandFormat: "md",
    commandPath: "~/.gemini/config/skills/relay/SKILL.md",
    headlessCmd: 'agy -p "<prompt>"',
    headless: H("agy", ["-p"]),
  },
  {
    id: "windsurf",
    name: "Windsurf",
    icon: "≈",
    logoFile: "/logos/windsurf.svg",
    mcpFormat: "json",
    mcpConfigPath: "~/.codeium/windsurf/mcp_config.json",
  },
  {
    id: "copilot-cli",
    name: "Copilot CLI",
    icon: "⬡",
    logoFile: "/logos/copilot-cli.svg",
    mcpFormat: "json",
    mcpConfigPath: "~/.copilot/mcp-config.json",
    headlessCmd: 'copilot -p "<prompt>"',
    headless: H("copilot", ["-p"]),
  },
];
