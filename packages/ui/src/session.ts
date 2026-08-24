// Oturum durumu: tek yerden yonetilir
export interface RelaySession {
  session: { access_token: string; refresh_token?: string; expires_at?: number };
  user: { id?: string; email?: string };
}

export function getSession(): RelaySession | null {
  try {
    const raw = localStorage.getItem("relay-session");
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object") return null;
    return {
      session: parsed.session ?? { access_token: "" },
      user: {
        id: parsed.user?.id ?? "",
        email:
          typeof parsed.user?.email === "string"
            ? parsed.user.email
            : typeof parsed.user === "string"
            ? parsed.user
            : undefined,
      },
    };
  } catch {
    return null;
  }
}

export function setSession(s: RelaySession) {
  localStorage.setItem("relay-session", JSON.stringify(s));
}

export function clearSession() {
  localStorage.removeItem("relay-session");
}

export function getToken(): string | null {
  return getSession()?.session.access_token ?? null;
}

/** expires_at unix SANIYE cinsinden gelir; milisaniyeye cevirip kontrol et */
export function tokenExpiringSoon(withinMs = 5 * 60 * 1000): boolean {
  const s = getSession();
  const exp = s?.session.expires_at;
  if (!exp) return false;
  const expiresAtMs = exp * 1000;
  return expiresAtMs - Date.now() < withinMs;
}
