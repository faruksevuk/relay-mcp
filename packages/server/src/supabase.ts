// Supabase istemci iskeleti — calisma zamani gecisi icin hazir.
// .env.local (repoya GIRMEZ):
//   SUPABASE_URL=https://wrohrvjwtdtjalfigsdr.supabase.co
//   SUPABASE_PUBLISHABLE_KEY=sb_publishable_...
//   DATABASE_URL=postgresql://postgres:...@aws-0-eu-central-1.pooler.supabase.com:6543/postgres
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@relay/shared";

let client: SupabaseClient<Database> | null = null;

export function getSupabase(): SupabaseClient<Database> {
  if (client) return client;
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_PUBLISHABLE_KEY || process.env.SUPABASE_ANON_KEY;
  if (!url || !key) {
    throw new Error("SUPABASE_URL / SUPABASE_PUBLISHABLE_KEY tanimli degil (.env.local)");
  }
  client = createClient<Database>(url, key);
  return client;
}
