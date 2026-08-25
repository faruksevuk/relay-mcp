import { useEffect, useRef, useState } from "react";
import { RelayLogo } from "../components/BrandMarks";
import type { FormEvent, DragEvent, ClipboardEvent } from "react";
import { IconPaperclip, IconCheckCircle, IconX } from "../components/icons";

const CATEGORIES = [
  { id: "bug", label: "Hata / Bug", prefix: "[Hata]" },
  { id: "feature", label: "Yeni istek", prefix: "[İstek]" },
  { id: "ui", label: "Tasarım", prefix: "[Tasarım]" },
  { id: "other", label: "Genel", prefix: "" },
];

export function PortalPage({ slug }: { slug: string }) {
  const [category, setCategory] = useState("bug");
  const [title, setTitle] = useState("");
  const [detail, setDetail] = useState("");
  const [files, setFiles] = useState<File[]>([]);
  const [sent, setSent] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [projectName, setProjectName] = useState<string | null>(null);
  const [projectDesc, setProjectDesc] = useState("");
  const [welcome, setWelcome] = useState("");
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setLoading(true);
    fetch(`/api/portal/${slug}/meta`)
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error("bulunamadı"))))
      .then((m) => {
        setProjectName(m.name);
        setProjectDesc(m.description ?? "");
        if (m.portalWelcome) setWelcome(m.portalWelcome);
        setError(null);
      })
      .catch(() => {
        setProjectName(null);
        setError("Portal bulunamadı veya kapatılmış.");
      })
      .finally(() => setLoading(false));
  }, [slug]);

  const handlePaste = (e: ClipboardEvent<HTMLTextAreaElement>) => {
    if (e.clipboardData?.files?.length) {
      setFiles((prev) => [...prev, ...Array.from(e.clipboardData.files)]);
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
      const cat = CATEGORIES.find((c) => c.id === category);
      const formattedTitle = cat?.prefix ? `${cat.prefix} ${title.trim()}` : title.trim();
      const res = await fetch(`/api/portal/${slug}`, {
        method: "POST",
        headers: { "Content-Type": "application/json; charset=utf-8" },
        body: JSON.stringify({ title: formattedTitle, detail }),
      });
      if (!res.ok) throw new Error("Gönderilemedi");
      const data = await res.json();
      for (const f of files) {
        await fetch(
          `/api/portal/${slug}/tasks/${data.taskId}/attachments?name=${encodeURIComponent(f.name)}`,
          { method: "POST", headers: { "Content-Type": f.type || "application/octet-stream" }, body: f }
        );
      }
      setSent(true);
      setTitle("");
      setDetail("");
      setFiles([]);
    } catch (e2) {
      setError(e2 instanceof Error ? e2.message : String(e2));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="portal-shell">
      <div className="portal-page">
        <div className="portal-brand">
          <RelayLogo size={20} />
          Relay · Geri Bildirim Portalı
        </div>

        {loading ? (
          <div className="portal-project" style={{ opacity: 0.6 }}>
            <strong>Yükleniyor…</strong>
          </div>
        ) : projectName ? (
          <div className="portal-project">
            <strong>{projectName}</strong>
            {projectDesc && <p className="muted small" style={{ marginTop: 3 }}>{projectDesc}</p>}
          </div>
        ) : (
          <div className="banner error"><IconX size={15} /><span>{error || "Portal bulunamadı."}</span></div>
        )}

        {welcome && <div className="portal-welcome">{welcome}</div>}

        {sent ? (
          <div className="card empty-state" style={{ padding: "40px 20px" }}>
            <IconCheckCircle size={30} style={{ color: "var(--ok)" }} />
            <p className="t">Teşekkürler!</p>
            <p className="d">Talebin ekiple AI planlama panosuna iletildi; en kısa sürede incelenecek.</p>
            <button className="btn secondary sm" onClick={() => setSent(false)}>Yeni bildirim gönder</button>
          </div>
        ) : (
          <form onSubmit={submit} className="card form" style={{ padding: 22 }}>
            <label className="field">
              Kategori
              <div className="segmented" role="group">
                {CATEGORIES.map((c) => (
                  <button key={c.id} type="button" className={category === c.id ? "on" : ""} onClick={() => setCategory(c.id)}>
                    {c.label}
                  </button>
                ))}
              </div>
            </label>

            <label className="field">
              Başlık
              <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="örn: Mobil menüde butonlar üst üste biniyor" autoFocus required />
            </label>

            <label className="field">
              Detay
              <textarea
                rows={4}
                value={detail}
                onChange={(e) => setDetail(e.target.value)}
                onPaste={handlePaste}
                placeholder="Ne oldu, ne bekliyordun? Ekran görüntüsünü Ctrl+V ile yapıştırabilirsin."
              />
            </label>

            <div
              className={`dropzone${files.length ? "" : ""}`}
              onDragOver={(e) => e.preventDefault()}
              onDrop={handleDrop}
              onClick={() => fileInputRef.current?.click()}
            >
              <input
                ref={fileInputRef}
                type="file"
                multiple
                accept="image/*,.pdf,.log,.txt"
                style={{ display: "none" }}
                onChange={(e) => e.target.files && setFiles((prev) => [...prev, ...Array.from(e.target.files!)])}
              />
              <IconPaperclip size={17} style={{ display: "block", margin: "0 auto 6px" }} />
              Ekran görüntüsü veya dosya ekle — tıkla, sürükle ya da yapıştır
            </div>

            {files.length > 0 && (
              <div className="attach-grid">
                {files.map((f, idx) => (
                  <span key={`${f.name}-${idx}`} className="chip attach-chip">
                    {f.name.length > 26 ? `${f.name.slice(0, 24)}…` : f.name}
                    <button type="button" className="attach-x" onClick={() => setFiles(files.filter((_, i) => i !== idx))}>
                      <IconX size={11} />
                    </button>
                  </span>
                ))}
              </div>
            )}

            {error && <div className="banner error">{error}</div>}

            <button type="submit" className="btn primary lg block" disabled={!title.trim() || submitting}>
              {submitting ? "Gönderiliyor…" : "Geri bildirimi gönder"}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
