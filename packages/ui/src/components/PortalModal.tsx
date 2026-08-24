import { useEffect, useState } from "react";
import type { Project } from "@relay/shared";
import { Modal } from "./Modal";

export function PortalModal({
  project,
  onClose,
}: {
  project: Project;
  onClose: () => void;
}) {
  const [enabled, setEnabled] = useState(!!project.portalEnabled);
  const [slug, setSlug] = useState(project.portalSlug ?? "");
  const [welcome, setWelcome] = useState(project.portalWelcome ?? "");
  const [copied, setCopied] = useState(false);
  const [saved, setSaved] = useState(false);

  const refresh = () => {
    fetch(`/api/projects/${project.id}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((p) => {
        if (!p) return;
        setEnabled(!!p.portalEnabled);
        setSlug(p.portalSlug ?? "");
        setWelcome(p.portalWelcome ?? "");
      })
      .catch(() => {});
  };

  useEffect(refresh, [project.id]);

  const toggle = () => {
    const turningOn = !enabled;
    fetch(`/api/projects/${project.id}/portal`, {
      method: "PUT",
      headers: { "Content-Type": "application/json; charset=utf-8" },
      body: JSON.stringify({ enabled: turningOn }),
    })
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error("hata"))))
      .then((p) => {
        setEnabled(!!p.portalEnabled);
        setSlug(p.portalSlug ?? "");
        // kullanicinin talebi: ac dediginde portal gercekten acilsin
        if (turningOn && p.portalSlug) {
          window.open(`${window.location.origin}/#/portal/${p.portalSlug}`, "_blank");
        }
      })
      .catch(() => {});
  };

  const saveWelcome = () => {
    fetch(`/api/projects/${project.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json; charset=utf-8" },
      body: JSON.stringify({ portalWelcome: welcome }),
    })
      .then((r) => {
        if (!r.ok) throw new Error("kaydedilemedi");
        setSaved(true);
        setTimeout(() => setSaved(false), 1500);
      })
      .catch(() => {});
  };

  const link = `${window.location.origin}/#/portal/${slug}`;

  return (
    <Modal title="Feedback Portalı" onClose={onClose} wide>
      <div className="portal-setup">
        <div className="card portal-step">
          <span className="flow-step">1</span>
          <h4>Portalı aç</h4>
          <p>Müşterilerine vereceğin herkese açık bağlantı oluşur. Yazılanlar doğrudan bu projenin görevlerine düşer.</p>
          <div className="row" style={{ alignItems: "center", gap: 10 }}>
            <span className={`badge ${enabled ? "b-done" : "b-archived"}`}>
              {enabled ? "AÇIK" : "KAPALI"}
            </span>
            <button className="btn small primary" onClick={toggle}>
              {enabled ? "Portalı Kapat" : "Portalı Aç"}
            </button>
          </div>
        </div>

        <div className="card portal-step">
          <span className="flow-step">2</span>
          <h4>Portala git & paylaş</h4>
          {enabled && slug ? (
            <>
              <a
                className="btn primary block"
                style={{ marginBottom: 8 }}
                href={`#/portal/${slug}`}
                target="_blank"
                rel="noreferrer"
              >
                Portalı Aç ↗
              </a>
              <div className="row" style={{ alignItems: "center" }}>
                <input className="mono" style={{ flex: 1 }} readOnly value={link} onFocus={(e) => e.currentTarget.select()} />
                <button
                  className="btn small"
                  onClick={() => {
                    navigator.clipboard?.writeText(link).catch(() => {});
                    setCopied(true);
                    setTimeout(() => setCopied(false), 1500);
                  }}
                >
                  {copied ? "✓" : "Kopyala"}
                </button>
              </div>
              <p className="hint">Bu sayfada proje adı ve açıklaman otomatik görünür; aşağıdaki karşılama metniyle kişiselleştir.</p>
            </>
          ) : (
            <p className="muted small">Önce portalı etkinleştir.</p>
          )}
        </div>

        <div className="card portal-step">
          <span className="flow-step">3</span>
          <h4>Karşılama mesajını özelleştir</h4>
          <textarea
            rows={3}
            value={welcome}
            onChange={(e) => setWelcome(e.target.value)}
            placeholder="örn: Ürünümüzü kullandığınız için teşekkürler! Görüşünüz ekibimizle aynı gün paylaşılır."
          />
          <div className="row end">
            <button className="btn small primary" onClick={saveWelcome}>
              {saved ? "Kaydedildi ✓" : "Karşılamayı Kaydet"}
            </button>
          </div>
        </div>
      </div>
    </Modal>
  );
}
