import { useEffect, useState } from "react";
import type { FormEvent } from "react";
import { RelayLogo } from "../components/BrandMarks";
import { IconAlert, IconBolt, IconCheckCircle } from "../components/icons";

/**
 * Path-tabanlı OAuth /authorize sayfası: istemciler tarayıcıyı
 * https://relay-mcp.com/oauth/authorize?... adresine açar; SPA burada devralır.
 */

/** Bağımsız sayfalar (navbar'sız) için dil — localStorage'dan okunur. */
function useLocalLang(): "en" | "tr" {
  const [l] = useState<string>(() => (localStorage.getItem("relay-lang") === "en" ? "en" : "tr"));
  return l as "en" | "tr";
}

const OT = {
  en: {
    title: "Authorization request", checking: "Checking…",
    invalid: "Invalid authorization request. Check the client setup.", home: "Home",
    fullAccess: ["wants", "full access to your Relay account: reading/creating tasks, planning, and applying approved plans in your repos. You can revoke anytime in Settings."],
    approve: "Approve", approving: "Approving…",
    needLogin: "Sign in to continue.", email: "Email", pass: "Password",
    signupCta: "Register & approve", signinCta: "Sign in & approve",
    switchSignin: "Sign in", switchSignup: "Register",
    haveAccPrefix: "Already have an account?", noAccPrefix: "No account yet?",
    doneT: "Approved — redirecting", doneFallback: "If automatic redirection didn't start, click here",
    unknownApp: "Unknown application",
  },
  tr: {
    title: "Yetkilendirme isteği", checking: "Kontrol ediliyor…",
    invalid: "Geçersiz yetkilendirme isteği. İstemcinin kurulumunu kontrol et.", home: "Ana sayfa",
    fullAccess: ["", "Relay hesabına tam erişim istiyor: görevleri okuma/ekleme, planlama ve onaylı planları repolarında uygulama dahil. Onaylarsan Ayarlar'dan tek tıkla iptal edebilirsin."],
    approve: "Onayla", approving: "Onaylanıyor…",
    needLogin: "Devam etmek için giriş yap.", email: "E-posta", pass: "Şifre",
    signupCta: "Kaydol ve onayla", signinCta: "Giriş yap ve onayla",
    switchSignin: "Giriş yap", switchSignup: "Kaydol",
    haveAccPrefix: "Hesabın var mı?", noAccPrefix: "Hesabın yok mu?",
    doneT: "Onaylandı — yönlendiriliyorsun", doneFallback: "Otomatik yönlendirme çalışmadıysa tıkla",
    unknownApp: "Bilinmeyen uygulama",
  },
} as const;

export function OauthAuthorizePage() {
  const lang = useLocalLang();
  const T = OT[lang];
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
          <h1 style={{ fontSize: 18, fontWeight: 650 }}>{T.title}</h1>
        </div>

        {phase === "loading" && <p className="empty">{T.checking}</p>}

        {phase === "invalid" && (
          <>
            <div className="banner error">
              <IconAlert size={15} />
              <span>{T.invalid}</span>
            </div>
            <a className="btn secondary block" href="#/">{T.home}</a>
          </>
        )}

        {phase === "done" && (
          <div className="empty-state" style={{ padding: "16px 4px" }}>
            <IconCheckCircle size={30} style={{ color: "var(--ok)" }} />
            <p className="t">{T.doneT}</p>
            {redirectTarget && (
              <a className="btn secondary sm" href={redirectTarget}>
                {T.doneFallback}
              </a>
            )}
          </div>
        )}

        {(phase === "ready" || phase === "needlogin") && (
          <>
            <div className="card" style={{ background: "var(--bg-raised)", marginBottom: 16 }}>
              <div className="row" style={{ gap: 10 }}>
                <IconBolt size={18} style={{ color: "var(--accent)", flex: "none" }} />
                <strong style={{ fontSize: 14.5 }}>{clientName ?? T.unknownApp}</strong>
              </div>
              <p className="hint" style={{ margin: "8px 0 0" }}>
                <strong>{clientName ?? T.unknownApp}</strong> {T.fullAccess[0]}<strong>{T.fullAccess[1]}</strong>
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
                {busy ? T.approving : T.approve}
              </button>
            )}
          </>
        )}

        {phase === "needlogin" && (
          <>
            <p className="muted small" style={{ marginBottom: 12, textAlign: "center" }}>{T.needLogin}</p>
            <form onSubmit={(e) => void submitAuth(e)} className="form">
              <label className="field">
                {T.email}
                <input type="email" value={email} onChange={(e2) => setEmail(e2.target.value)} required autoFocus />
              </label>
              <label className="field">
                {T.pass}
                <input type="password" value={password} onChange={(e2) => setPassword(e2.target.value)} minLength={8} required />
              </label>
              <button className="btn primary lg block" disabled={busy || !email || password.length < 8}>
                {busy ? "…" : signup ? T.signupCta : T.signinCta}
              </button>
            </form>
            <p className="muted small" style={{ textAlign: "center", marginTop: 14 }}>
              {signup ? T.haveAccPrefix + " " : T.noAccPrefix + " "}
              <button
                className="btn ghost sm"
                onClick={() => setSignup(!signup)}
                style={{ padding: "2px 6px", color: "var(--accent)", fontWeight: 600 }}
              >
                {signup ? T.switchSignin : T.switchSignup}
              </button>
            </p>
          </>
        )}
      </div>
    </div>
  );
}
