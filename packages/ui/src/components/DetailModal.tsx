import type { Plan, Task } from "@relay/shared";
import { PLAN_LABELS } from "@relay/shared";
import { Modal } from "./Modal";

export function DetailModal({
  task,
  plans,
  projectName,
  onClose,
}: {
  task: Task | null;
  plans: Plan[];
  projectName: string;
  onClose: () => void;
}) {
  if (!task) return null;

  const chain = [...plans].sort((a, b) => a.createdAt.localeCompare(b.createdAt));

  return (
    <Modal title={`${projectName} · ${task.title}`} onClose={onClose} wide>
      {task.analysis && (
        <div className="reject-box ok-box" style={{ marginBottom: 14 }}>
          <strong>Analiz önbelleği:</strong> {task.analysis}
        </div>
      )}

      {!!task.attachments?.length && (
        <section style={{ marginBottom: 16 }}>
          <h4 className="section-title">Ekler ({task.attachments.length})</h4>
          <div className="attach-gallery">
            {task.attachments.map((a) => {
              const url = `/api/tasks/${task.id}/attachments/${a.id}`;
              const isImage = a.mime.startsWith("image/");
              return (
                <a
                  key={a.id}
                  className="attach-item"
                  href={url}
                  target="_blank"
                  rel="noreferrer"
                  title={`${a.name} — yeni sekmede aç`}
                >
                  {isImage ? (
                    <img src={url} alt={a.name} loading="lazy" />
                  ) : (
                    <span className="attach-file">📄 {a.name}</span>
                  )}
                </a>
              );
            })}
          </div>
        </section>
      )}

      <section style={{ marginBottom: 16 }}>
        <h4 className="section-title">Ham feedback</h4>
        <p className="drawer-text">{task.body || "—"}</p>
      </section>

      <section>
        <h4 className="section-title">
          Plan zinciri ({chain.length})
        </h4>
        {chain.length > 2 && (
          <div className="kb-row" style={{ marginBottom: 10 }}>
            <span className="muted small" style={{ marginRight: 4 }}>atla:</span>
            {chain.map((p, i) => (
              <button
                key={"toc-" + p.id}
                className="kb-doc-btn"
                onClick={() =>
                  document.getElementById(`plan-${p.id}`)?.scrollIntoView({ behavior: "smooth", block: "start" })
                }
              >
                #{i + 1} · {PLAN_LABELS[p.status]}
              </button>
            ))}
          </div>
        )}
        {chain.length === 0 && (
          <p className="muted small">Bu görev için henüz plan üretilmedi.</p>
        )}
        <div className="cards" style={{ marginTop: 8 }}>
          {chain.map((p) => (
            <article key={p.id} id={`plan-${p.id}`} className="card plan-anchor">
              <div className="card-top">
                <span className={`badge b-${p.status}`}>{PLAN_LABELS[p.status]}</span>
                {p.supersedesPlanId && <span className="chip">revizyon</span>}
                {p.mergedTaskIds?.length ? (
                  <span className="chip">⧉ {p.mergedTaskIds.length} görev birleştirildi</span>
                ) : null}
              </div>
              <h3 className="card-title">{p.title}</h3>
              {p.summary && <p className="plan-summary">{p.summary}</p>}
              {p.sections.map((s, i) => (
                <div key={i} className="plan-section">
                  <h5>{s.title}</h5>
                  <p>{s.body}</p>
                </div>
              ))}
              {p.rejectionReason && (
                <div className="reject-box">
                  <strong>Red sebebi:</strong> {p.rejectionReason}
                </div>
              )}
              {p.result && (
                <div className="reject-box ok-box">
                  <strong>Sonuç ({p.result.outcome}):</strong> {p.result.summary}
                  {p.result.changedFiles.length > 0 && (
                    <>
                      {" "}
                      — dosyalar:{" "}
                      {p.result.changedFiles.map((f) => (
                        <code key={f}>{f} </code>
                      ))}
                    </>
                  )}
                </div>
              )}
            </article>
          ))}
        </div>
      </section>
    </Modal>
  );
}
