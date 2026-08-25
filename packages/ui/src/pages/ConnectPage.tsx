import { useEffect, useState } from "react";
import type { FormEvent } from "react";
import { RelayLogo } from "../components/BrandMarks";
import { IconAlert, IconCheckCircle, IconBolt } from "../components/icons";

type Phase = "checking" | "invalid" | "needlogin" | "ready" | "done";

export function ConnectPage({ code }: { code: string }) {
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
          <h1 style={{ fontSize: 18, fontWeight: 650 }}>Ajan bağlantı onayı</h1>
          <p className="muted small mono" style={{ marginTop: 4 }}>
            kod: {code}
          </p>
        </div>

        {phase === "checking" && <p className="empty">Kontrol ediliyor…</p>}

        {phase === "invalid" && (
          <>
            <div className="banner error">
              <IconAlert size={15} />
              <span>Bu bağlantı geçersiz veya süresi doldu. Ajanında auth_login&apos;i yeniden çalıştır.</span>
            </div>
            <a className="btn secondary block" href="#/">Ana sayfa</a>
          </>
        )}

        {phase === "done" && (
          <div className="empty-state" style={{ padding: "18px 4px" }}>
            <IconCheckCircle size={30} style={{ color: "var(--ok)" }} />
            <p className="t">Onaylandı!</p>
            <p className="d">
              Ajanın birkaç saniye içinde anahtarı otomatik alacak ve kendini yapılandıracak.
              Bu sekmeyi kapatabilirsin.
            </p>
          </div>
        )}

        {phase === "ready" && (
          <>
            <div className="banner info">
              <IconBolt size={15} />
              <span>
                Ajanın Relay hesabına bağlanmak istiyor. Onaylarsan tek kullanımlık bir erişim
                anahtarı üretilir (Ayarlar → anahtarlar altından iptal edebilirsin).
              </span>
            </div>
            {err && (
              <div className="banner error" role="alert">
                <IconAlert size={15} />
                <span>{err}</span>
              </div>
            )}
            <button className="btn primary lg block" disabled={busy} onClick={() => void approve()}>
              {busy ? "Onaylanıyor…" : "Onayla ve bağla"}
            </button>
          </>
        )}

        {phase === "needlogin" && (
          <>
            <p className="muted small" style={{ marginBottom: 14, textAlign: "center" }}>
              Devam etmek için Relay hesabına giriş yap.
            </p>
            {err && (
              <div className="banner error" role="alert">
                <IconAlert size={15} />
                <span>{err}</span>
              </div>
            )}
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
