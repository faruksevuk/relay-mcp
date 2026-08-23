#!/usr/bin/env node
import path from "node:path";
import { parseArgs } from "node:util";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { Store } from "./store.js";
import { PgStore } from "./store.pg.js";
import { buildMcpServer } from "./mcp.js";
import { createApp } from "./http.js";
import { ConfigStore } from "./config.js";
import { Scheduler } from "./scheduler.js";
import { attachConfig } from "./mcp.js";
const USAGE = `Relay — proje -> gorev -> plan -> onay -> ajan orkestrasyon sunucusu

Kullanim:
  relay serve [--port 3777] [--data <dizin>]   REST API + web UI + HTTP MCP
  relay mcp    [--data <dizin>]                stdio MCP (ajanlar icin)
`;

function resolveOptions() {
  const [command] = process.argv.slice(2);
  const { values } = parseArgs({
    args: process.argv.slice(3),
    options: {
      port: { type: "string" },
      data: { type: "string" },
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
  return { command, dataDir, port };
}

async function main() {
  const { command, dataDir, port } = resolveOptions();
  // packages/server/dist -> repo koku (UI ve meta icin): dist -> server -> packages -> kok
  const serverRoot = path.resolve(import.meta.dirname, "..", "..", "..");

  if (command === "serve") {
    // AUTH_REQUIRED=true + Supabase env varsa /api yazmalari Bearer token korur
    const authRequired =
      process.env.AUTH_REQUIRED === "true" &&
      !!process.env.SUPABASE_URL &&
      !!process.env.SUPABASE_PUBLISHABLE_KEY;
    // STORE=db + DATABASE_URL varsa Postgres (Supabase), aksi halde JSON dosya deposu
    const useDb = process.env.STORE === "db" && !!process.env.DATABASE_URL;
    const store = (
      useDb ? new PgStore(dataDir) : new Store(dataDir)
    ) as unknown as Store;
    const configStore = new ConfigStore(dataDir);
    attachConfig(configStore);
    const scheduler = new Scheduler(store, configStore);
    scheduler.start();
    const app = createApp(store, { dataDir, serverRoot, port, authRequired }, configStore);
    // feedback tetikleyici: yeni gorev dustugunde (ayar aciksa) donguyu yak
    store.onTaskCreated = () => {
      if (configStore.get().triggers?.feedbackAdded) {
        console.log("[trigger] feedback geldi -> cycle planlaniyor");
        scheduler.requestRun("feedback");
      }
    };
    app.listen(port, () => {
      console.log("relay serve");
      console.log(`  Web UI + API : http://localhost:${port}`);
      console.log(`  HTTP MCP     : http://localhost:${port}/mcp (stateless POST)`);
      console.log(`  Veri dizini  : ${dataDir}`);
    });
    return;
  }

  if (command === "mcp") {
    // stdio modu: stdout protokol icindir, log YOK.
    console.error(`relay mcp: data dir=${dataDir}`);
    const store = new Store(dataDir);
    const server = buildMcpServer(store);
    await server.connect(new StdioServerTransport());
    return;
  }

  process.stderr.write(USAGE);
  process.exitCode = command ? 1 : 0;
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
