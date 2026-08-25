import type { Plan, Task } from "@relay/shared";
import { PLAN_LABELS } from "@relay/shared";
import { Modal } from "./Modal";
import { Badge } from "./Badge";
import { FormattedContent } from "./FormattedContent";
import { IconPaperclip, IconSparkle, IconInfo } from "./icons";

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
        <div className="banner info" style={{ marginBottom: 16 }}>
          <IconSparkle size={15} />
          <span><strong>AI yorumu:</strong> {task.analysis}</span>
        </div>
      )}

      {!!task.attachments?.length && (
        <section style={{ marginBottom: 18 }}>
          <h4 className="section-title" style={{ margin: "0 0 8px" }}>
            <IconPaperclip size={13} /> Ekler ({task.attachments.length})
          </h4>
          <div className="attach-gallery">
            {task.attachments.map((a) => (
              <a
                key={a.id}
                className="attach-item"
                href={`/api/tasks/${task.id}/attachments/${a.id}`}
                target="_blank"
                rel="noreferrer"
                title={`${a.name} — yeni sekmede aç`}
              >
                {a.mime.startsWith("image/") ? (
                  <img src={`/api/tasks/${task.id}/attachments/${a.id}`} alt={a.name} loading="lazy" width={160} height={120} style={{ objectFit: "cover", aspectRatio: "4/3" }} />
                ) : (
                  <span className="attach-file">{a.name}</span>
                )}
              </a>
            ))}
          </div>
        </section>
      )}

      <section>
        <h4 className="section-title" style={{ margin: "0 0 8px" }}>Ham feedback</h4>
        <div style={{ color: "var(--ink-2)", fontSize: 13.5 }}>
          <FormattedContent content={task.body || "—"} />
        </div>
      </section>

      <section>
        <h4 className="section-title">Plan zinciri ({chain.length})</h4>
        {chain.length === 0 && (
          <p className="muted small">Bu görev için henüz plan üretilmedi.</p>
        )}
        {chain.length > 2 && (
          <div className="chain-toc">
            {chain.map((p, i) => (
              <button
                key={`toc-${p.id}`}
                className="kb-doc-btn"
                onClick={() => document.getElementById(`plan-${p.id}`)?.scrollIntoView({ behavior: "smooth", block: "start" })}
              >
                #{i + 1} · {PLAN_LABELS[p.status]}
              </button>
            ))}
          </div>
        )}
        {chain.map((p) => (
          <article key={p.id} id={`plan-${p.id}`} className="card chain-item">
            <div className="card-top">
              <Badge status={p.status} labels={{ ...PLAN_LABELS }} />
              {p.supersedesPlanId && <span className="chip">revizyon</span>}
              {!!p.mergedTaskIds?.length && <span className="chip">{p.mergedTaskIds.length} görev birleştirildi</span>}
            </div>
            <h3 style={{ fontSize: 14.5, fontWeight: 650, margin: "2px 0 0" }}>{p.title}</h3>
            {p.summary && <p className="plan-summary">{p.summary}</p>}
            {p.sections.map((s, i) => (
              <div className="plan-section" key={i}>
                <h5>{s.title}</h5>
                <FormattedContent content={s.body} />
              </div>
            ))}
            {p.rejectionReason && (
              <div className="reject-box"><strong>Red sebebi:</strong> {p.rejectionReason}</div>
            )}
            {p.result && (
              <div className="reject-box ok-box" style={{ background: "var(--ok-soft)", padding: "10px 12px" }}>
                <strong>Sonuç ({p.result.outcome}):</strong>
                <div style={{ marginTop: 4 }}>
                  <FormattedContent content={p.result.summary} />
                </div>
                {p.result.changedFiles.length > 0 && (
                  <div style={{ marginTop: 6 }}>
                    <span style={{ fontSize: 12, fontWeight: 600, color: "var(--ink-3)" }}>Değişen Dosyalar: </span>
                    {p.result.changedFiles.map((f) => <code key={f} style={{ marginRight: 4 }}>{f}</code>)}
                  </div>
                )}
              </div>
            )}
          </article>
        ))}
        {chain.length > 1 && (
          <p className="hint row" style={{ gap: 6, marginTop: 12 }}>
            <IconInfo size={12} /> Zincir sırayla: her revizyon önceki planın yerine geçer (supersedes).
          </p>
        )}
      </section>
    </Modal>
  );
}
