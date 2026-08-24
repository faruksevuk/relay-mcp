import { useEffect, useState, useRef } from "react";
import type { FormEvent, DragEvent, ClipboardEvent } from "react";

const CATEGORIES = [
  { id: "bug", label: "🐛 Hata / Bug", prefix: "[Hata]" },
  { id: "feature", label: "✨ Yeni İstek / Feature", prefix: "[İstek]" },
  { id: "ui", label: "🎨 Görsel / Tasarım", prefix: "[Tasarım]" },
  { id: "other", label: "💬 Genel Geri Bildirim", prefix: "" },
];

export function PortalPage({ slug }: { slug: string }) {
  const [category, setCategory] = useState("bug");
  const [title, setTitle] = useState("");
  const [detail, setDetail] = useState("");
  const [files, setFiles] = useState<File[]>([]);
  const [sent, setSent] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [projectName, setProjectName] = useState<string | null>(null);
  const [projectDesc, setProjectDesc] = useState<string>("");
  const [welcome, setWelcome] = useState<string>("");
  const fileInputRef = useRef<HTMLInputElement>(null);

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

  const handlePaste = (e: ClipboardEvent<HTMLTextAreaElement>) => {
    if (e.clipboardData?.files?.length) {
      const pastedFiles = Array.from(e.clipboardData.files);
      setFiles((prev) => [...prev, ...pastedFiles]);
    }
  };

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    if (e.dataTransfer?.files?.length) {
      setFiles((prev) => [...prev, ...Array.from(e.dataTransfer.files)]);
    }
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!title.trim() || submitting) return;
    setSubmitting(true);
    setError(null);

    try {
      const selectedCat = CATEGORIES.find((c) => c.id === category);
      const formattedTitle = selectedCat?.prefix
        ? `${selectedCat.prefix} ${title.trim()}`
        : title.trim();

      const res = await fetch(`/api/portal/${slug}`, {
        method: "POST",
        headers: { "Content-Type": "application/json; charset=utf-8" },
        body: JSON.stringify({ title: formattedTitle, detail }),
      });

      if (!res.ok) throw new Error("Geri bildirim gönderilemedi");
      const data = await res.json();

      // Ekran görüntülerini yükle
      if (files.length > 0 && data.taskId) {
        for (const f of files) {
          await fetch(
            `/api/portal/${slug}/tasks/${data.taskId}/attachments?name=${encodeURIComponent(f.name)}`,
            {
              method: "POST",
              headers: { "Content-Type": f.type || "application/octet-stream" },
              body: f,
            }
          );
        }
      }

      setSent(true);
      setTitle("");
      setDetail("");
      setFiles([]);
    } catch (e2) {
      setError(String(e2));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="portal-page">
      <div className="portal-brand">⚡ Relay Müşteri & Ekip Portalı</div>

      {projectName && (
        <div className="portal-project">
          <span className="muted small">Proje:</span>
          <strong>{projectName}</strong>
          {projectDesc && <p className="muted small" style={{ margin: "2px 0 0" }}>{projectDesc}</p>}
        </div>
      )}

      {welcome && (
        <div className="portal-welcome">
          {welcome}
        </div>
      )}

      <h1 style={{ fontSize: 24, fontWeight: 900, margin: "16px 0 6px" }}>Geri Bildirim Bırakın</h1>
      <p className="muted" style={{ margin: "0 0 20px" }}>
        İlettiğiniz istek veya ekran görüntüsü doğrudan yapay zeka planlama panosuna iletilir.
      </p>

      {sent ? (
        <div className="card portal-thanks" style={{ textAlign: "center", padding: 30 }}>
          <span style={{ fontSize: 36, display: "block", marginBottom: 10 }}>🎉</span>
          <h3 style={{ margin: "0 0 8px" }}>Geri Bildiriminiz Alındı!</h3>
          <p className="muted small" style={{ margin: "0 0 18px", lineHeight: 1.6 }}>
            Ekibimiz ve AI ajanlarımız talebinizi inceleyip çözüm planı oluşturacak.
          </p>
          <button className="btn primary" onClick={() => setSent(false)}>
            + Yeni Geri Bildirim Gönder
          </button>
        </div>
      ) : (
        <form onSubmit={submit} className="card portal-form" style={{ padding: 22 }}>
          {error && <div className="error-banner">{error}</div>}

          {/* Kategori Seçimi */}
          <div style={{ marginBottom: 14 }}>
            <label className="muted small" style={{ display: "block", marginBottom: 6, fontWeight: 600 }}>
              Kategori
            </label>
            <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
              {CATEGORIES.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  className={`btn small ${category === c.id ? "primary" : "ghost"}`}
                  onClick={() => setCategory(c.id)}
                >
                  {c.label}
                </button>
              ))}
            </div>
          </div>

          <label className="field">
            Başlık
            <input
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Örn: Mobil menüde butonlar üst üste biniyor"
              autoFocus
              required
            />
          </label>

          <label className="field">
            Açıklama & Detaylar
            <textarea
              rows={4}
              value={detail}
              onChange={(e) => setDetail(e.target.value)}
              onPaste={handlePaste}
              placeholder="Sorun nerede oluştu, ne bekliyordunuz? (Ekran görüntüsünü buraya Ctrl+V ile yapıştırabilirsiniz)"
            />
          </label>

          {/* Görsel / Ek Yükleme Alanı */}
          <div
            onDragOver={(e) => e.preventDefault()}
            onDrop={handleDrop}
            style={{
              border: "1px dashed var(--border-strong)",
              borderRadius: "var(--r-m)",
              padding: "16px",
              textAlign: "center",
              marginBottom: 16,
              background: "rgba(255,255,255,0.02)",
              cursor: "pointer",
            }}
            onClick={() => fileInputRef.current?.click()}
          >
            <input
              ref={fileInputRef}
              type="file"
              multiple
              accept="image/*,.pdf,.log,.txt"
              style={{ display: "none" }}
              onChange={(e) => {
                if (e.target.files?.length) {
                  setFiles((prev) => [...prev, ...Array.from(e.target.files!)]);
                }
              }}
            />
            <span style={{ fontSize: 20, display: "block", marginBottom: 4 }}>📎</span>
            <strong style={{ fontSize: 13, color: "var(--text)" }}>Ekran Görüntüsü / Dosya Ekle</strong>
            <p className="muted small" style={{ margin: "2px 0 0" }}>
              Tıklayarak seçin, sürükleyip bırakın veya metin kutusuna <code>Ctrl+V</code> ile yapıştırın.
            </p>
          </div>

          {/* Eklenen Dosyalar */}
          {files.length > 0 && (
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 16 }}>
              {files.map((f, idx) => (
                <div key={idx} className="chip" style={{ display: "flex", alignItems: "center", gap: 6 }}>
                  <span>🖼️ {f.name}</span>
                  <button
                    type="button"
                    style={{ background: "none", border: "none", color: "var(--err)", cursor: "pointer", padding: 0 }}
                    onClick={(ev) => {
                      ev.stopPropagation();
                      setFiles(files.filter((_, i) => i !== idx));
                    }}
                  >
                    ✕
                  </button>
                </div>
              ))}
            </div>
          )}

          <button
            type="submit"
            className="btn primary block big"
            disabled={!title.trim() || submitting}
            style={{ width: "100%", justifyContent: "center" }}
          >
            {submitting ? "Gönderiliyor…" : "🚀 Geri Bildirimi Gönder"}
          </button>
        </form>
      )}

      <a href="#/" className="muted small portal-home" style={{ marginTop: 24, display: "inline-block" }}>
        ← Relay Ana Sayfasına Dön
      </a>
    </div>
  );
}
