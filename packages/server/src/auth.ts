// Supabase Auth dogrulama — AUTH_REQUIRED=true iken /api mutasyonlari korur
import { getSupabase } from "./supabase.js";

export interface AuthUser {
  id: string;
  email?: string;
}

/** Bearer token -> Supabase kullanici; yoksa null */
export async function getUserFromRequest(req: {
  headers: Record<string, unknown>;
}): Promise<AuthUser | null> {
  const header = String(req.headers["authorization"] ?? "");
  const token = header.startsWith("Bearer ") ? header.slice(7) : "";
  if (!token) return null;
  try {
    const {
      data: { user },
    } = await getSupabase().auth.getUser(token);
    return user ? { id: user.id, email: user.email } : null;
  } catch {
    return null;
  }
}
