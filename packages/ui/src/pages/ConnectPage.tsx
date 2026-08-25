import { useEffect, useState } from "react";
import type { FormEvent } from "react";
import { RelayLogo } from "../components/BrandMarks";
import { IconAlert, IconCheckCircle, IconBolt } from "../components/icons";

type Phase = "checking" | "invalid" | "needlogin" | "ready" | "done";


/** Bağımsız sayfalar (navbar'sız) için dil — localStorage'dan okunur. */
function useLocalLang(): "en" | "tr" {
  const [l] = useState<string>(() => (localStorage.getItem("relay-lang") === "en" ? "en" : "tr"));
  return l as "en" | "tr";
}

const CT = {
  en: {
    title: "Agent connection approval", checking: "Checking…",
    invalid: "This link is invalid or expired. Ask your agent to run auth_login again.", home: "Home",
    doneT: "Approved!", doneD: "Your agent will pick up the key automatically within seconds. You can close this tab.",
    readyBanner: "An agent wants to connect to your Relay account. Approving issues a single-use access token (revoke anytime in Settings).",
    approve: "Approve & connect", approving: "Approving…", needLogin: "Sign in to your Relay account to continue.",
    email: "Email", pass: "Password", signupCta: "Register & approve", signinCta: "Sign in & approve",
    switchSignin: "Sign in", switchSignup: "Register",
    haveAccPrefix: "Already have an account?", noAccPrefix: "No account yet?",
  },
  tr: {
    title: "Ajan bağlantı onayı", checking: "Kontrol ediliyor…",
    invalid: "Bu bağlantı geçersiz veya süresi doldu. Ajanında auth_login'i yeniden çalıştır.", home: "Ana sayfa",
    doneT: "Onaylandı!", doneD: "Ajanın birkaç saniye içinde anahtarı otomatik alacak. Bu sekmeyi kapatabilirsin.",
    readyBanner: "Ajanın Relay hesabına bağlanmak istiyor. Onaylarsan tek kullanımlık bir erişim anahtarı üretilir (Ayarlar'dan iptal edebilirsin).",
    approve: "Onayla ve bağla", approving: "Onaylanıyor…", needLogin: "Devam etmek için Relay hesabına giriş yap.",
    email: "E-posta", pass: "Şifre", signupCta: "Kaydol ve onayla", signinCta: "Giriş yap ve onayla",
    switchSignin: "Giriş yap", switchSignup: "Kaydol",
    haveAccPrefix: "Hesabın var mı?", noAccPrefix: "Hesabın yok mu?",
  },
} as const;

export function ConnectPage({ code }: { code: string }) {
  const lang = useLocalLang();
  const T = CT[lang];
  const [phase, setPhase] = useState<Phase>("checking");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [signup, setSignup] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    fetch(`/api/auth/handshake/${code}`)
      .then((r) => r.json())
      .then(({ status }) => {
        if (status === "pending") {
          setPhase(localStorage.getItem("relay-session") ? "ready" : "needlogin");
        } else setPhase("invalid");
      })
      .catch(() => setPhase("invalid"));
  }, [code]);

  const approve = async () => {
    setErr(null);
    const sessionRaw = localStorage.getItem("relay-session");
    let token = "";
    try {
      token = JSON.parse(sessionRaw ?? "{}")?.session?.access_token ?? "";
    } catch {}
    if (!token) {
      setPhase("needlogin");
      return;
    }
    setBusy(true);
    try {
      const r = await fetch(`/api/auth/handshake/${code}/approve`, {
        method: "POST",
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!r.ok) throw new Error((await r.json().catch(() => ({})))?.error ?? "Onaylanamadı");
      setPhase("done");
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
      <div className="card login-card" style={{ width: "min(440px,100%)" }}>
        <div style={{ textAlign: "center", marginBottom: 22 }}>
          <a href="#/" className="brand" style={{ justifyContent: "center", marginBottom: 12 }}>
            <RelayLogo size={26} />
            <span>Relay</span>
          </a>
          <h1 style={{ fontSize: 18, fontWeight: 650 }}>{T.title}</h1>
          <p className="muted small mono" style={{ marginTop: 4 }}>
            kod: {code}
          </p>
        </div>

        {phase === "checking" && <p className="empty">{T.checking}</p>}

        {phase === "invalid" && (
          <>
            <div className="banner error">
              <IconAlert size={15} />
              <span>{T.invalid}</span>
            </div>
            <a className="btn secondary block" href="#/">${T.home}</a>
          </>
        )}

        {phase === "done" && (
          <div className="empty-state" style={{ padding: "18px 4px" }}>
            <IconCheckCircle size={30} style={{ color: "var(--ok)" }} />
            <p className="t">{T.doneT}</p>
            <p className="d">{T.doneD}</p>
          </div>
        )}

        {phase === "ready" && (
          <>
            <div className="banner info">
              <IconBolt size={15} />
              <span>{T.readyBanner}</span>
            </div>
            {err && (
              <div className="banner error" role="alert">
                <IconAlert size={15} />
                <span>{err}</span>
              </div>
            )}
            <button className="btn primary lg block" disabled={busy} onClick={() => void approve()}>
              {busy ? T.approving : T.approve}
            </button>
          </>
        )}

        {phase === "needlogin" && (
          <>
            <p className="muted small" style={{ marginBottom: 14, textAlign: "center" }}>{T.needLogin}</p>
            {err && (
              <div className="banner error" role="alert">
                <IconAlert size={15} />
                <span>{err}</span>
              </div>
            )}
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
              {signup ? T.haveAccPrefix ?? "" : T.noAccPrefix ?? ""}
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
