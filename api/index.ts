import type { Request, Response } from "express";
import { createApp } from "../packages/server/src/http.js";
import { PgStore } from "../packages/server/src/store.pg.js";
import { Store } from "../packages/server/src/store.js";
import type { IStore } from "@relay/shared";

const dataDir = process.env.RELAY_DATA_DIR ?? "/tmp/.data";
const useDb = (process.env.STORE === "db" || !!process.env.DATABASE_URL) && !!process.env.DATABASE_URL;
const store: IStore = useDb ? new PgStore(dataDir) : new Store(dataDir);

// Tum kimlik bilgileri yalnizca ortam degiskenlerinden gelir (I-007: kodda sifir gizli deger).
const supabaseUrl = process.env.SUPABASE_URL;
const supabaseAnonKey =
  process.env.SUPABASE_PUBLISHABLE_KEY || process.env.SUPABASE_ANON_KEY;
const supabaseServiceKey =
  process.env.RELAY_SUPABASE_SERVICE_ROLE_KEY ?? process.env.SUPABASE_SERVICE_ROLE_KEY;

// Canli dagitimda auth varsayilan olarak aciktir
const authRequired = process.env.AUTH_REQUIRED !== "false";

const app = createApp(
  store,
  {
    dataDir,
    serverRoot: process.cwd(),
    port: 3000,
    authRequired,
    supabaseUrl,
    supabaseAnonKey,
    supabaseServiceKey,
  }
);

export default function handler(req: Request, res: Response) {
  return app(req, res);
}
