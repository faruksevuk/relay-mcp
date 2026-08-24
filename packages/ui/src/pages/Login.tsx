import { useEffect, useState } from "react";
import type { FormEvent } from "react";
import { api } from "../api";
import type { Meta } from "../api";

export function LoginPage({ mode, onAuthed }: { mode: "signin" | "signup"; onAuthed: () => void }) {
  const [meta, setMeta] = useState<Meta | null>(null);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [passwordConfirm, setPasswordConfirm] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    api.meta().then(setMeta).catch((e) => setErr(String(e)));
  }, []);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setErr(null);

    if (mode === "signup" && password !== passwordConfirm) {
      setErr("Girdiğiniz şifreler birbiriyle uyuşmuyor.");
      setBusy(false);
      return;
    }

    try {
      const endpoint = mode === "signup" ? "/api/auth/register" : "/api/auth/login";
      if (mode === "signup") {
        const regRes = await fetch(endpoint, {
          method: "POST",
          headers: { "Content-Type": "application/json; charset=utf-8" },
          body: JSON.stringify({ email, password }),
        });
        if (!regRes.ok) {
          const body = await regRes.text();
          let msg = body;
          try {
            const parsed = JSON.parse(body);
            if (parsed.error) msg = parsed.error;
          } catch {}
          throw new Error(msg);
        }
      }

      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json; charset=utf-8" },
        body: JSON.stringify({ email, password }),
      });
      if (!res.ok) {
        const body = await res.text();
        let msg = body;
        try {
          const parsed = JSON.parse(body);
          if (parsed.error) msg = parsed.error;
        } catch {}
        throw new Error(msg);
      }

      localStorage.setItem("relay-session", JSON.stringify(await res.json()));
      onAuthed();

      // ?next= parametresi varsa oraya don, yoksa panoya
      const q = new URLSearchParams(window.location.hash.split("?")[1] ?? "");
      const next = q.get("next");
      window.location.hash = next ? decodeURIComponent(next) : "board";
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
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 20 }}>
          <a href="#/" className="muted small" style={{ textDecoration: "none", display: "inline-flex", alignItems: "center", gap: 5, fontWeight: 600 }}>
            ← Ana Sayfaya Dön
          </a>
        </div>

        <div style={{ textAlign: "center", marginBottom: 24 }}>
          <a href="#/" className="brand" style={{ justifyContent: "center", marginBottom: 12, textDecoration: "none" }}>
            <span className="brand-dot" />
            <span className="brand-name" style={{ fontSize: 22 }}>Relay</span>
          </a>
          <h1 style={{ margin: "0 0 6px", fontSize: 22, fontWeight: 800 }}>
            {mode === "signup" ? "Hesap Oluştur" : "Giriş Yap"}
          </h1>
          <p className="muted small" style={{ margin: 0 }}>
            {mode === "signup"
              ? "Projelerinizi ve onay panonuzu yönetmek için kaydolun"
              : "Yönetim paneline erişmek için oturum açın"}
          </p>
        </div>

        {meta && !meta.authRequired && (
          <div className="banner info" style={{ fontSize: 12.5, margin: "0 0 16px" }}>
            💡 <strong>Not:</strong> Sunucuda <code>AUTH_REQUIRED=true</code> yapılandırılmadığında kayıt olma pasiftir.
          </div>
        )}

        {err && <div className="error-banner">{err}</div>}

        <form onSubmit={submit} className="form">
          <div className="field">
            <span>E-posta Adresi</span>
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="sen@sirket.com"
              autoFocus
              required
            />
          </div>

          <div className="field">
            <span>Şifre</span>
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="en az 8 karakter"
              minLength={8}
              required
            />
          </div>

          {mode === "signup" && (
            <div className="field">
              <span>Şifre (Tekrar)</span>
              <input
                type="password"
                value={passwordConfirm}
                onChange={(e) => setPasswordConfirm(e.target.value)}
                placeholder="şifrenizi tekrar girin"
                minLength={8}
                required
              />
            </div>
          )}

          <button
            className="btn primary block big"
            style={{ marginTop: 8 }}
            disabled={
              busy ||
              !email ||
              password.length < 8 ||
              (mode === "signup" && passwordConfirm.length < 8)
            }
          >
            {busy ? "Lütfen bekleyin…" : mode === "signup" ? "Hesap Oluştur & Başla" : "Giriş Yap"}
          </button>
        </form>

        <p className="muted small" style={{ textAlign: "center", marginTop: 20, marginBottom: 0 }}>
          {mode === "signup" ? (
            <>
              Zaten bir hesabın var mı?{" "}
              <a href="#/login" style={{ color: "var(--accent-light)", fontWeight: 700, textDecoration: "none" }}>
                Giriş yap
              </a>
            </>
          ) : (
            <>
              Henüz bir hesabın yok mu?{" "}
              <a href="#/register" style={{ color: "var(--accent-light)", fontWeight: 700, textDecoration: "none" }}>
                Ücretsiz kayıt ol
              </a>
            </>
          )}
        </p>
      </div>
    </div>
  );
}
