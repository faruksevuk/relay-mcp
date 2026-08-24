import { useState } from "react";
import type { FormEvent } from "react";
import { RelayLogo } from "../components/BrandMarks";
import { IconAlert } from "../components/icons";

export function LoginPage({ mode, onAuthed }: { mode: "signin" | "signup"; onAuthed: () => void }) {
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
      setErr("Şifreler birbiriyle uyuşmuyor.");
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
            {mode === "signup" ? "Hesap oluştur" : "Giriş yap"}
          </h1>
          <p className="muted small" style={{ marginTop: 4 }}>
            {mode === "signup"
              ? "Projelerini ve onay panonu yönetmek için kaydol."
              : "Panona erişmek için oturum aç."}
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
            E-posta
            <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="sen@sirket.com" autoFocus required />
          </label>
          <label className="field">
            Şifre
            <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="en az 8 karakter" minLength={8} required />
          </label>
          {mode === "signup" && (
            <label className="field">
              Şifre (tekrar)
              <input type="password" value={passwordConfirm} onChange={(e) => setPasswordConfirm(e.target.value)} placeholder="şifreni tekrar gir" minLength={8} required />
            </label>
          )}
          <button
            className="btn primary lg block"
            disabled={busy || !email || password.length < 8 || (mode === "signup" && passwordConfirm.length < 8)}
          >
            {busy ? "Bekle…" : mode === "signup" ? "Hesap oluştur ve başla" : "Giriş yap"}
          </button>
        </form>

        <p className="muted small" style={{ textAlign: "center", marginTop: 18 }}>
          {mode === "signup" ? (
            <>Hesabın var mı? <a href="#/login" style={{ color: "var(--accent)", fontWeight: 600 }}>Giriş yap</a></>
          ) : (
            <>Hesabın yok mu? <a href="#/register" style={{ color: "var(--accent)", fontWeight: 600 }}>Ücretsiz kaydol</a></>
          )}
        </p>
      </div>
    </div>
  );
}
