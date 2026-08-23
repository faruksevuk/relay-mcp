import { useEffect, useState } from "react";
import type { FormEvent } from "react";

export function PortalPage({ slug }: { slug: string }) {
  const [title, setTitle] = useState("");
  const [detail, setDetail] = useState("");
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [projectName, setProjectName] = useState<string | null>(null);
  const [projectDesc, setProjectDesc] = useState<string>("");
  const [welcome, setWelcome] = useState<string>("");

  useEffect(() => {
    fetch(`/api/portal/${slug}/meta`)
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error("bulunamadi"))))
      .then((m) => {
        setProjectName(m.name);
        setProjectDesc(m.description ?? "");
        if (m.portalWelcome) setWelcome(m.portalWelcome);
      })
      .catch(() => setProjectName(null));
  }, [slug]);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    fetch(`/api/portal/${slug}`, {
      method: "POST",
      headers: { "Content-Type": "application/json; charset=utf-8" },
      body: JSON.stringify({ title: title.trim(), detail }),
    })
      .then((r) => {
        if (!r.ok) throw new Error("gönderilemedi");
        setSent(true);
        setTitle("");
        setDetail("");
      })
      .catch((e2) => setError(String(e2)));
  };

  return (
    <div className="portal-page">
      <div className="portal-brand">⚡ Relay Portal</div>
      {projectName && (
        <div className="portal-project">
          <span className="muted small">proje:</span>
          <strong>{projectName}</strong>
          {projectDesc && <p className="muted small" style={{ margin: 0 }}>{projectDesc}</p>}
        </div>
      )}
      {welcome && (
        <div className="portal-welcome">
          {welcome}
        </div>
      )}
      <h1>Feedback bırak</h1>
      <p className="muted">
        Görüşün doğrudan geliştirme ekibinin panosuna düşer.
      </p>

      {sent ? (
        <div className="card portal-thanks">
          <h3>Teşekkürler! 🎉</h3>
          <p>Görüşün ekibe iletildi.</p>
          <button className="btn ghost small" onClick={() => setSent(false)}>
            Yeni feedback gönder
          </button>
        </div>
      ) : (
        <form onSubmit={submit} className="card portal-form">
          {error && <div className="error-banner">{error}</div>}
          <label className="field">
            Başlık
            <input
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Kısaca sorun / ne istiyorsun?"
              autoFocus
            />
          </label>
          <label className="field">
            Detay
            <textarea
              rows={5}
              value={detail}
              onChange={(e) => setDetail(e.target.value)}
              placeholder="Ne oldu, ne bekliyordun…"
            />
          </label>
          <button type="submit" className="btn primary block" disabled={!title.trim()}>
            Gönder
          </button>
        </form>
      )}

      <a href="#/" className="muted small portal-home">
        ← ana sayfa
      </a>
    </div>
  );
}
