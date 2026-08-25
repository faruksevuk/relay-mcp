import { useEffect, useState } from "react";
import type { FormEvent } from "react";
import { RelayLogo } from "../components/BrandMarks";
import { IconAlert, IconBolt, IconCheckCircle } from "../components/icons";

/**
 * Path-tabanlı OAuth /authorize sayfası: istemciler tarayıcıyı
 * https://relay-mcp.com/oauth/authorize?... adresine açar; SPA burada devralır.
 */
export function OauthAuthorizePage() {
  const [params] = useState(() => new URLSearchParams(window.location.search));
  const clientId = params.get("client_id") ?? "";
  const redirectUri = params.get("redirect_uri") ?? "";
  const challenge = params.get("code_challenge") ?? "";
  const state = params.get("state") ?? "";
  const responseType = params.get("response_type") ?? "";

  const valid =
    responseType === "code" && !!clientId && !!redirectUri && /^[A-Za-z0-9_-]{43}$/.test(challenge);

  const [phase, setPhase] = useState<"loading" | "invalid" | "needlogin" | "ready" | "done">("loading");
  const [clientName, setClientName] = useState<string | null>(null);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [signup, setSignup] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [redirectTarget, setRedirectTarget] = useState<string | null>(null);

  useEffect(() => {
    if (!valid) {
      setPhase("invalid");
      return;
    }
    fetch(`/api/oauth/client?client_id=${encodeURIComponent(clientId)}`)
      .then((r) => r.json())
      .then(({ client_name }) => setClientName(client_name))
      .catch(() => setClientName(null));
    const hasSession = !!localStorage.getItem("relay-session");
    setPhase(hasSession ? "ready" : "needlogin");
  }, [valid, clientId]);

  const approve = async () => {
    setErr(null);
    let token = "";
    try {
      token = JSON.parse(localStorage.getItem("relay-session") ?? "{}")?.session?.access_token ?? "";
    } catch {}
    if (!token) {
      setPhase("needlogin");
      return;
    }
    setBusy(true);
    try {
      const r = await fetch("/api/oauth/authorize/approve", {
        method: "POST",
        headers: { "Content-Type": "application/json; charset=utf-8", Authorization: `Bearer ${token}` },
        body: JSON.stringify({ client_id: clientId, redirect_uri: redirectUri, code_challenge: challenge, state }),
      });
      const body = await r.json().catch(() => ({}) as { redirect?: string; error?: string });
      if (!r.ok || !body.redirect) throw new Error(body.error ?? "Onaylanamadı");
      setPhase("done");
      setRedirectTarget(body.redirect);
      setTimeout(() => window.location.replace(body.redirect!), 1200);
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  const submitAuth = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setErr(null);
    try {
      if (signup) {
        const reg = await fetch("/api/auth/register", {
          method: "POST",
          headers: { "Content-Type": "application/json; charset=utf-8" },
          body: JSON.stringify({ email, password }),
        });
        if (!reg.ok) throw new Error(((await reg.json().catch(() => ({}))) as { error?: string }).error ?? "Kayıt başarısız");
      }
      const login = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json; charset=utf-8" },
        body: JSON.stringify({ email, password }),
      });
      if (!login.ok) throw new Error(((await login.json().catch(() => ({}))) as { error?: string }).error ?? "Giriş başarısız");
      localStorage.setItem("relay-session", JSON.stringify(await login.json()));
      await approve();
    } catch (e2) {
      setErr(e2 instanceof Error ? e2.message : String(e2));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="login-shell">
      <div className="card login-card" style={{ width: "min(460px,100%)" }}>
        <div style={{ textAlign: "center", marginBottom: 20 }}>
          <a href="#/" className="brand" style={{ justifyContent: "center", marginBottom: 12 }}>
            <RelayLogo size={26} />
            <span>Relay</span>
          </a>
          <h1 style={{ fontSize: 18, fontWeight: 650 }}>Yetkilendirme isteği</h1>
        </div>

        {phase === "loading" && <p className="empty">Kontrol ediliyor…</p>}

        {phase === "invalid" && (
          <>
            <div className="banner error">
              <IconAlert size={15} />
              <span>Geçersiz yetkilendirme isteği. İstemcinin kurulumunu kontrol et.</span>
            </div>
            <a className="btn secondary block" href="#/">Ana sayfa</a>
          </>
        )}

        {phase === "done" && (
          <div className="empty-state" style={{ padding: "16px 4px" }}>
            <IconCheckCircle size={30} style={{ color: "var(--ok)" }} />
            <p className="t">Onaylandı — yönlendiriliyorsun</p>
            {redirectTarget && (
              <a className="btn secondary sm" href={redirectTarget}>
                Otomatik yönlendirme çalışmadıysa tıkla
              </a>
            )}
          </div>
        )}

        {(phase === "ready" || phase === "needlogin") && (
          <>
            <div className="card" style={{ background: "var(--bg-raised)", marginBottom: 16 }}>
              <div className="row" style={{ gap: 10 }}>
                <IconBolt size={18} style={{ color: "var(--accent)", flex: "none" }} />
                <strong style={{ fontSize: 14.5 }}>{clientName ?? "Bilinmeyen uygulama"}</strong>
              </div>
              <p className="hint" style={{ margin: "8px 0 0" }}>
                Relay hesabına <strong>tam erişim</strong> istiyor: görevleri okuma/ekleme, plan üretme ve
                onaylı planları repolarında uygulama dahil. Onaylarsan tek tıkla Ayarlar&apos;dan iptal edebilirsin.
              </p>
            </div>
            {err && (
              <div className="banner error" role="alert">
                <IconAlert size={15} />
                <span>{err}</span>
              </div>
            )}
            {phase === "ready" && (
              <button className="btn primary lg block" disabled={busy} onClick={() => void approve()}>
                {busy ? "Onaylanıyor…" : "Onayla"}
              </button>
            )}
          </>
        )}

        {phase === "needlogin" && (
          <>
            <p className="muted small" style={{ marginBottom: 12, textAlign: "center" }}>
              Devam etmek için giriş yap.
            </p>
            <form onSubmit={(e) => void submitAuth(e)} className="form">
              <label className="field">
                E-posta
                <input type="email" value={email} onChange={(e2) => setEmail(e2.target.value)} required autoFocus />
              </label>
              <label className="field">
                Şifre
                <input type="password" value={password} onChange={(e2) => setPassword(e2.target.value)} minLength={8} required />
              </label>
              <button className="btn primary lg block" disabled={busy || !email || password.length < 8}>
                {busy ? "…" : signup ? "Kaydol ve onayla" : "Giriş yap ve onayla"}
              </button>
            </form>
            <p className="muted small" style={{ textAlign: "center", marginTop: 14 }}>
              {signup ? "Hesabın var mı? " : "Hesabın yok mu? "}
              <button
                className="btn ghost sm"
                onClick={() => setSignup(!signup)}
                style={{ padding: "2px 6px", color: "var(--accent)", fontWeight: 600 }}
              >
                {signup ? "Giriş yap" : "Kaydol"}
              </button>
            </p>
          </>
        )}
      </div>
    </div>
  );
}
