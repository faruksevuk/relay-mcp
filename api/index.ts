import type { Request, Response } from "express";
import { createApp } from "../packages/server/dist/http.js";
import { PgStore } from "../packages/server/dist/store.pg.js";
import { Store } from "../packages/server/dist/store.js";
import type { IStore } from "@relay/shared";

const dataDir = process.env.RELAY_DATA_DIR ?? "/tmp/.data";
const useDb = (process.env.STORE === "db" || !!process.env.DATABASE_URL) && !!process.env.DATABASE_URL;
const store: IStore = useDb ? new PgStore(dataDir) : new Store(dataDir);

const authRequired =
  process.env.AUTH_REQUIRED === "true" &&
  !!process.env.SUPABASE_URL &&
  !!(process.env.SUPABASE_PUBLISHABLE_KEY || process.env.SUPABASE_ANON_KEY);

const app = createApp(
  store,
  {
    dataDir,
    serverRoot: process.cwd(),
    port: 3000,
    authRequired,
    supabaseUrl: process.env.SUPABASE_URL,
    supabaseAnonKey: process.env.SUPABASE_PUBLISHABLE_KEY ?? process.env.SUPABASE_ANON_KEY,
    supabaseServiceKey: process.env.SUPABASE_SERVICE_ROLE_KEY,
  }
);

export default function handler(req: Request, res: Response) {
  return app(req, res);
}
