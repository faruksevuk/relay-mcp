import type { Request, Response } from "express";
import { createApp } from "../packages/server/src/http.js";
import { PgStore } from "../packages/server/src/store.pg.js";
import { Store } from "../packages/server/src/store.js";
import type { IStore } from "@relay/shared";

const dataDir = process.env.RELAY_DATA_DIR ?? "/tmp/.data";
const useDb = (process.env.STORE === "db" || !!process.env.DATABASE_URL) && !!process.env.DATABASE_URL;
const store: IStore = useDb ? new PgStore(dataDir) : new Store(dataDir);

// Supabase varsayilan proje baglantisi (Vercel env girilmemisse bile otomatik calisir)
const DEFAULT_SUPABASE_URL = "https://mdijdvajvojpcunulwof.supabase.co";
const DEFAULT_SUPABASE_ANON =
  "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Im1kaWpkdmFqdm9qcGN1bnVsd29mIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODc1MDcwNjUsImV4cCI6MjEwMzA4MzA2NX0.OtYJsb9S--FxbvF66W8FiW726zFhPdtBzOubYMA5N6U";

const supabaseUrl = process.env.SUPABASE_URL || DEFAULT_SUPABASE_URL;
const supabaseAnonKey =
  process.env.SUPABASE_PUBLISHABLE_KEY ||
  process.env.SUPABASE_ANON_KEY ||
  DEFAULT_SUPABASE_ANON;
const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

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
