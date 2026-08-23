// Oturum durumu: tek yerden yonetilir
export interface RelaySession {
  session: { access_token: string; refresh_token?: string; expires_at?: number };
  user: { id?: string; email?: string };
}

export function getSession(): RelaySession | null {
  try {
    const raw = localStorage.getItem("relay-session");
    return raw ? JSON.parse(raw) : null;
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
