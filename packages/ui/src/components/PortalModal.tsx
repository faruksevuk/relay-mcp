import { useEffect, useState } from "react";
import type { ReactNode } from "react";
import type { Project } from "@relay/shared";
import { Modal, CopyButton } from "./Modal";
import { IconCheck, IconExternal } from "./icons";

function Step({ n, title, children }: { n: number; title: string; children: ReactNode }) {
  return (
    <div className="pstep">
      <span className="step-n">{n}</span>
      <div className="pstep-body">
        <h4>{title}</h4>
        {children}
      </div>
    </div>
  );
}

export function PortalModal({ project, onClose }: { project: Project; onClose: () => void }) {
  const [enabled, setEnabled] = useState(!!project.portalEnabled);
  const [slug, setSlug] = useState(project.portalSlug ?? "");
  const [welcome, setWelcome] = useState(project.portalWelcome ?? "");
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    fetch(`/api/projects/${project.id}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((p) => {
        if (!p) return;
        setEnabled(!!p.portalEnabled);
        setSlug(p.portalSlug ?? "");
        setWelcome(p.portalWelcome ?? "");
      })
      .catch(() => {});
  }, [project.id]);

  const toggle = () => {
    const turningOn = !enabled;
    fetch(`/api/projects/${project.id}/portal`, {
      method: "PUT",
      headers: { "Content-Type": "application/json; charset=utf-8" },
      body: JSON.stringify({ enabled: turningOn }),
    })
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error("kaydedilemedi"))))
      .then((p) => {
        setEnabled(!!p.portalEnabled);
        setSlug(p.portalSlug ?? "");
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
        setTimeout(() => setSaved(false), 1600);
      })
      .catch(() => {});
  };

  const link = slug ? `${window.location.origin}/#/portal/${slug}` : "";

  return (
    <Modal title="Feedback Portalı" onClose={onClose} wide>
      <div className="portal-setup">
        <Step n={1} title="Portalı aç">
          <p className="hint" style={{ marginBottom: 10 }}>
            Müşterilerine vereceğin herkese açık bağlantı oluşur; yazılanlar doğrudan bu projenin görevlerine düşer.
          </p>
          <div className="row">
            <button
              className={`switch${enabled ? " on" : ""}`}
              role="switch"
              aria-checked={enabled}
              aria-label="Portal durumu"
              onClick={toggle}
            />
            <span className={`badge ${enabled ? "b-approved" : "b-archived"}`}>
              <span className="dot" />
              {enabled ? "AÇIK" : "KAPALI"}
            </span>
          </div>
        </Step>

        <Step n={2} title="Bağlantıyı paylaş">
          {enabled && slug ? (
            <>
              <div className="row nowrap" style={{ flexWrap: "nowrap", marginBottom: 8 }}>
                <input className="input mono" style={{ flex: 1, fontSize: 12.5 }} readOnly value={link} onFocus={(e) => e.currentTarget.select()} onClick={(e) => e.currentTarget.select()} />
                <CopyButton text={link} />
              </div>
              <a className="btn secondary sm" href={`#/portal/${slug}`} target="_blank" rel="noreferrer">
                Portalı yeni sekmede aç <IconExternal size={13} />
              </a>
            </>
          ) : (
            <p className="hint">Önce portalı etkinleştir.</p>
          )}
        </Step>

        <Step n={3} title="Karşılama mesajı">
          <textarea
            className="input"
            rows={3}
            value={welcome}
            onChange={(e) => setWelcome(e.target.value)}
            placeholder="örn: Ürünümüzü kullandığınız için teşekkürler! Görüşünüz ekibimizle aynı gün paylaşılır."
            style={{ marginBottom: 10 }}
          />
          <div className="row end">
            <button className="btn primary sm" disabled={!enabled} onClick={saveWelcome}>
              {saved ? <IconCheck size={13} /> : null}
              {saved ? "Kaydedildi" : "Karşılamayı kaydet"}
            </button>
          </div>
          {!enabled && <p className="hint" style={{ marginTop: 6 }}>Karşılama metni portal açıktayken görünür.</p>}
        </Step>
      </div>
    </Modal>
  );
}
