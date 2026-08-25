import { useState } from "react";
import type { FormEvent } from "react";
import { RelayLogo } from "../components/BrandMarks";
import { IconAlert } from "../components/icons";

const L = {
  tr: {
    signupTitle: "Hesap oluştur", signinTitle: "Giriş yap",
    signupSub: "Projelerini ve onay panonu yönetmek için kaydol.", signinSub: "Panona erişmek için oturum aç.",
    email: "E-posta", pass: "Şifre", passPh: "en az 8 karakter", pass2: "Şifre (tekrar)", pass2Ph: "şifreni tekrar gir",
    mismatch: "Şifreler birbiriyle uyuşmuyor.", createCta: "Hesap oluştur ve başla", signinCta: "Giriş yap",
    busy: "Bekle…", haveAcc: "Hesabın var mı?", noAcc: "Hesabın yok mu?", goSignin: "Giriş yap", goSignup: "Ücretsiz kaydol",
  },
  en: {
    signupTitle: "Create account", signinTitle: "Sign in",
    signupSub: "Sign up to manage your projects and approval board.", signinSub: "Sign in to access your board.",
    email: "Email", pass: "Password", passPh: "at least 8 characters", pass2: "Password (again)", pass2Ph: "repeat your password",
    mismatch: "Passwords do not match.", createCta: "Create account & start", signinCta: "Sign in",
    busy: "Working…", haveAcc: "Already have an account?", noAcc: "No account yet?", goSignin: "Sign in", goSignup: "Register free",
  },
} as const;

export function LoginPage({ mode, onAuthed }: { mode: "signin" | "signup"; onAuthed: () => void }) {
  const L_ = localStorage.getItem("relay-lang") === "en" ? L.en : L.tr;
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [passwordConfirm, setPasswordConfirm] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const parseErr = async (res: Response): Promise<Error> => {
    const body = await res.text();
    try {
      const parsed = JSON.parse(body);
      if (parsed.error) return new Error(parsed.error);
    } catch { /* düz metin */ }
    return new Error(body);
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setErr(null);
    if (mode === "signup" && password !== passwordConfirm) {
      setErr(L_.mismatch);
      setBusy(false);
      return;
    }
    try {
      if (mode === "signup") {
        const reg = await fetch("/api/auth/register", {
          method: "POST",
          headers: { "Content-Type": "application/json; charset=utf-8" },
          body: JSON.stringify({ email, password }),
        });
        if (!reg.ok) throw await parseErr(reg);
      }
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json; charset=utf-8" },
        body: JSON.stringify({ email, password }),
      });
      if (!res.ok) throw await parseErr(res);
      localStorage.setItem("relay-session", JSON.stringify(await res.json()));
      onAuthed();
      const q = new URLSearchParams(window.location.hash.split("?")[1] ?? "");
      window.location.hash = q.get("next") ? decodeURIComponent(q.get("next")!) : "board";
      window.location.reload();
    } catch (e2) {
      setErr(e2 instanceof Error ? e2.message : String(e2));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="login-shell">
      <div className="card login-card">
        <div style={{ textAlign: "center", marginBottom: 24 }}>
          <a href="#/" className="brand" style={{ justifyContent: "center", marginBottom: 14 }}>
            <RelayLogo size={26} />
            <span>Relay</span>
          </a>
          <h1 style={{ fontSize: 19, fontWeight: 650 }}>
            {mode === "signup" ? L_.signupTitle : L_.signinTitle}
          </h1>
          <p className="muted small" style={{ marginTop: 4 }}>
            {mode === "signup" ? L_.signupSub : L_.signinSub}
          </p>
        </div>

        {err && (
          <div className="banner error" role="alert">
            <IconAlert size={15} />
            <span>{err}</span>
          </div>
        )}

        <form onSubmit={submit} className="form">
          <label className="field">
            {L_.email}
            <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="sen@sirket.com" autoFocus required />
          </label>
          <label className="field">
            {L_.pass}
            <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder={L_.passPh} minLength={8} required />
          </label>
          {mode === "signup" && (
            <label className="field">
              {L_.pass2}
              <input type="password" value={passwordConfirm} onChange={(e) => setPasswordConfirm(e.target.value)} placeholder={L_.pass2Ph} minLength={8} required />
            </label>
          )}
          <button
            className="btn primary lg block"
            disabled={busy || !email || password.length < 8 || (mode === "signup" && passwordConfirm.length < 8)}
          >
            {busy ? L_.busy : mode === "signup" ? L_.createCta : L_.signinCta}
          </button>
        </form>

        <p className="muted small" style={{ textAlign: "center", marginTop: 18 }}>
          {mode === "signup" ? (
            <>{L_.haveAcc} <a href="#/login" style={{ color: "var(--accent)", fontWeight: 600 }}>{L_.goSignin}</a></>
          ) : (
            <>{L_.noAcc} <a href="#/register" style={{ color: "var(--accent)", fontWeight: 600 }}>{L_.goSignup}</a></>
          )}
        </p>
      </div>
    </div>
  );
}
