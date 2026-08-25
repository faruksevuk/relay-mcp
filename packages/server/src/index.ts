#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import { parseArgs } from "node:util";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import type { IStore } from "@relay/shared";
import { Store } from "./store.js";
import { PgStore } from "./store.pg.js";
import { buildMcpServer } from "./mcp.js";
import { createApp } from "./http.js";
import { ConfigStore } from "./config.js";
import { Scheduler } from "./scheduler.js";
import { attachConfig } from "./mcp.js";
import { runConnect } from "./connect.js";

function loadEnvFiles(serverRoot: string) {
  const candidates = [
    path.join(serverRoot, ".env.local"),
    path.join(serverRoot, ".env"),
    path.join(process.cwd(), ".env.local"),
    path.join(process.cwd(), ".env"),
  ];
  for (const envPath of candidates) {
    if (fs.existsSync(envPath)) {
      try {
        if (typeof (process as unknown as { loadEnvFile?: (p: string) => void }).loadEnvFile === "function") {
          (process as unknown as { loadEnvFile: (p: string) => void }).loadEnvFile(envPath);
        }
      } catch {}
    }
  }
}

const USAGE = `Relay — proje -> gorev -> plan -> onay -> ajan orkestrasyon sunucusu

Kullanim:
  relay serve [--port 3777] [--data <dizin>]   REST API + web UI + HTTP MCP
  relay mcp    [--data <dizin>]                stdio MCP (ajanlar icin)
  relay connect [agent] [--remote <url>] [--key <key>] [--key-env <VAR>]
                                              Ajan MCP ve global skill kurulumu
`;

function resolveOptions() {
  const [command] = process.argv.slice(2);
  const { values, positionals } = parseArgs({
    args: process.argv.slice(3),
    options: {
      port: { type: "string" },
      data: { type: "string" },
      remote: { type: "string" },
      key: { type: "string" },
      "key-env": { type: "string" },
      "dry-run": { type: "boolean" },
    },
    strict: false,
    allowPositionals: true,
  });
  const dataDir = path.resolve(
    (values.data as string | undefined) ??
      process.env.RELAY_DATA_DIR ??
      path.join(process.cwd(), ".data")
  );
  const port = Number(values.port ?? process.env.RELAY_PORT ?? 3777);
  const targetAgent = positionals[0];
  const remoteUrl = (values.remote as string | undefined) ?? process.env.RELAY_PUBLIC_ORIGIN ?? "https://relay-mcp.com";
  const key = (values.key as string | undefined) ?? process.env.RELAY_API_KEY;
  const keyEnv = values["key-env"] as string | undefined;
  const dryRun = Boolean(values["dry-run"]);
  return { command, dataDir, port, targetAgent, remoteUrl, key, keyEnv, dryRun };
}

async function main() {
  const serverRoot = path.resolve(import.meta.dirname, "..", "..", "..");
  loadEnvFiles(serverRoot);

  const { command, dataDir, port } = resolveOptions();

  if (command === "serve") {
    // AUTH_REQUIRED=true + Supabase env varsa /api yazmalari Bearer token korur
    const authRequired =
      process.env.AUTH_REQUIRED === "true" &&
      !!process.env.SUPABASE_URL &&
      !!(process.env.SUPABASE_PUBLISHABLE_KEY || process.env.SUPABASE_ANON_KEY);

    // STORE=db + DATABASE_URL varsa Postgres (Supabase), aksi halde JSON dosya deposu
    const useDb = process.env.STORE === "db" && !!process.env.DATABASE_URL;
    const store: IStore = useDb ? new PgStore(dataDir) : new Store(dataDir);
    const configStore = new ConfigStore(dataDir);
    attachConfig(configStore);

    const app = createApp(
      store,
      {
        dataDir,
        serverRoot,
        port,
        authRequired,
        supabaseUrl: process.env.SUPABASE_URL,
        supabaseAnonKey: process.env.SUPABASE_PUBLISHABLE_KEY ?? process.env.SUPABASE_ANON_KEY,
        supabaseServiceKey: process.env.RELAY_SUPABASE_SERVICE_ROLE_KEY ?? process.env.SUPABASE_SERVICE_ROLE_KEY,
      },
      configStore
    );

    // D-024: Relay uretimde saf MCP sunucusudur; CLI spawn ETMEZ.
    // Yerel deneysel orkestrasyon icin acikca RELAY_ENABLE_WORKERS=1 gerekir.
    if (process.env.RELAY_ENABLE_WORKERS === "1") {
      const scheduler = new Scheduler(store, configStore);
      scheduler.start();
      // feedback tetikleyici: yeni gorev dustugunde (ayar aciksa) donguyu yak
      store.onTaskCreated = () => {
        if (configStore.get().triggers?.feedbackAdded) {
          console.log("[trigger] feedback geldi -> cycle planlaniyor");
          scheduler.requestRun("feedback");
        }
      };
      process.once("SIGINT", () => scheduler.stop());
      process.once("SIGTERM", () => scheduler.stop());
    }

    const server = app.listen(port, () => {
      console.log("relay serve");
      console.log(`  Web UI + API : http://localhost:${port}`);
      console.log(`  HTTP MCP     : http://localhost:${port}/mcp (stateless POST)`);
      console.log(`  Veri dizini  : ${dataDir}`);
      console.log(`  Depo tipi    : ${useDb ? "Postgres (Supabase)" : "JSON dosyasi"}`);
      console.log(
        `  Kimlik dogr. : ${authRequired ? "Aktif (Auth Required)" : "Pasif (Lokal mod)"}`
      );
      console.log(`  Worker modu  : ${process.env.RELAY_ENABLE_WORKERS === "1" ? "Acik (deneysel)" : "Kapali (D-024: Relay CLI spawn etmez)"}`);
    });

    const shutdown = async () => {
      console.log("\nKapatiliyor...");
      if (typeof (store as unknown as { close?: () => Promise<void> }).close === "function") {
        await (store as unknown as { close: () => Promise<void> }).close();
      }
      server.close(() => {
        process.exit(0);
      });
    };

    process.on("SIGINT", () => void shutdown());
    process.on("SIGTERM", () => void shutdown());
    return;
  }

  if (command === "mcp") {
    // stdio modu: stdout protokol icindir, log YOK.
    console.error(`relay mcp: data dir=${dataDir}`);
    const useDb = process.env.STORE === "db" && !!process.env.DATABASE_URL;
    const store: IStore = useDb ? new PgStore(dataDir) : new Store(dataDir);
    const server = buildMcpServer(store);
    await server.connect(new StdioServerTransport());
    return;
  }

  if (command === "connect") {
    const { targetAgent, remoteUrl, key, keyEnv, dryRun } = resolveOptions();
    await runConnect({
      agentId: targetAgent,
      remoteUrl,
      key,
      keyEnv,
      dryRun,
    });
    return;
  }

  process.stderr.write(USAGE);
  process.exitCode = command ? 1 : 0;
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
