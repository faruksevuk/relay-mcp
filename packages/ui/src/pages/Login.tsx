import { useEffect, useState } from "react";
import type { FormEvent } from "react";
import { api } from "../api";
import type { Meta } from "../api";

export function LoginPage({ mode, onAuthed }: { mode: "signin" | "signup"; onAuthed: () => void }) {
  const [meta, setMeta] = useState<Meta | null>(null);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    api.meta().then(setMeta).catch((e) => setErr(String(e)));
  }, []);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setErr(null);
    try {
      const endpoint = mode === "signup" ? "/api/auth/register" : "/api/auth/login";
      if (mode === "signup") {
        await fetch(endpoint, {
          method: "POST",
          headers: { "Content-Type": "application/json; charset=utf-8" },
          body: JSON.stringify({ email, password }),
        }).then(async (r) => {
          if (!r.ok && r.status !== 409) throw new Error(await r.text());
        });
      }
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json; charset=utf-8" },
        body: JSON.stringify({ email, password }),
      });
      if (!res.ok) throw new Error(await res.text());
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
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 16 }}>
          <a href="#/" className="muted small" style={{ textDecoration: "none", display: "inline-flex", alignItems: "center", gap: 4 }}>
            ← Ana Sayfaya Dön
          </a>
        </div>
        <a href="#/" className="brand" style={{ justifyContent: "center", marginBottom: 18, textDecoration: "none" }}>
          <span className="brand-dot" />
          <span className="brand-name" style={{ fontSize: 20 }}>Relay</span>
        </a>
        <h1 style={{ textAlign: "center", margin: "0 0 16px", fontSize: 22 }}>
          {mode === "signup" ? "Hesap Oluştur" : "Giriş Yap"}
        </h1>

        {meta && !meta.authRequired && (
          <div className="banner info">
            Bu kurulumda auth kapalı (lokal mod). Yine de formu doldurabilirsin — sunucu
            auth'u yapılandırmadıysa kayıt/giriş 503 döner.
          </div>
        )}
        {err && <div className="error-banner">{err}</div>}
        {!meta && <p className="muted">Yükleniyor...</p>}

        <form onSubmit={submit} className="form">
          <label className="field">
            E-posta
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="sen@ornek.com"
              autoFocus
              required
            />
          </label>
          <label className="field">
            Şifre
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="en az 8 karakter"
              minLength={8}
              required
            />
          </label>
          <button className="btn primary block big" disabled={busy || !email || password.length < 8}>
            {busy ? "…" : mode === "signup" ? "Hesap Oluştur" : "Giriş Yap"}
          </button>
        </form>

        <p className="muted small" style={{ textAlign: "center", marginTop: 14 }}>
          {mode === "signup" ? (
            <>
              Hesabın var mı?{" "}
              <a href="#/login">Giriş yap</a>
            </>
          ) : (
            <>
              Hesabın yok mu?{" "}
              <a href="#/register">Kayıt ol</a>
            </>
          )}
        </p>
      </div>
    </div>
  );
}
