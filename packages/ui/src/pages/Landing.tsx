import { useEffect, useState } from "react";
import { AGENT_REGISTRY } from "@relay/shared";
import { api } from "../api";
import type { Meta } from "../api";
import { navigate } from "../router";
import { getSession } from "../session";
import { useT } from "../i18n";

const FLOW = [
  ["flow.feedback", "flow.feedback.d"],
  ["flow.plan", "flow.plan.d"],
  ["flow.approve", "flow.approve.d"],
  ["flow.apply", "flow.apply.d"],
] as const;

export function Landing({ hasProjects }: { hasProjects: boolean | null }) {
  const [meta, setMeta] = useState<Meta | null>(null);
  const [up, setUp] = useState<boolean | null>(null);
  const [t] = useT();

  useEffect(() => {
    api.health().then(() => setUp(true)).catch(() => setUp(false));
    api.meta().then(setMeta).catch(() => {});
  }, []);

  return (
    <div className="page">
      <section className="hero">
        <h1>
          {t("landing.title1")} <em>{t("landing.title2")}</em>
        </h1>
        <p className="hero-sub">{t("landing.sub")}</p>
        <div className="hero-cta">
          {!getSession() && (
            <>
              <button className="btn primary big" onClick={() => navigate("register")}>
                Ücretsiz Başla
              </button>
              <button className="btn ghost big" onClick={() => navigate("login")}>
                Giriş Yap
              </button>
            </>
          )}
          {getSession() && (
            <button className="btn primary big" onClick={() => navigate("board")}>
              {t("landing.board")}
            </button>
          )}
          <button className="btn ghost big" onClick={() => navigate("projects")}>
            {t("landing.projects")}
          </button>
          <button className="btn ghost big" onClick={() => navigate("guide")}>
            {t("landing.guide")}
          </button>
        </div>
        <div className="landing-logos" title={t("landing.agents")}>
          {AGENT_REGISTRY.filter((a) => a.logoFile).map((a) => (
            <img key={a.id} src={a.logoFile} alt={a.name} title={a.name} loading="lazy" />
          ))}
        </div>
        <p className="muted small" style={{ marginTop: 14 }}>
          {t("landing.commands")} <code>/relay</code> · <code>/relay-prepare</code> ·{" "}
          <code>/relay-status</code> · <code>/relay-schedule</code> · <code>/relay-model</code>
        </p>
      </section>

      <section className="flow-grid">
        {FLOW.map(([k, d], i) => (
          <div key={k} className="flow-card">
            <span className="flow-step">{i + 1}</span>
            <h3>{t(k)}</h3>
            <p>{t(d)}</p>
          </div>
        ))}
      </section>

      <section className="status-card">
        <h3>{t("landing.serverStatus")}</h3>
        {up === null && <p className="muted">{t("common.loading")}</p>}
        {up === false && <p className="muted">{t("landing.offline")}</p>}
        {meta && up && (
          <table className="kv">
            <tbody>
              <tr><td>{t("landing.version")}</td><td>v{meta.version}</td></tr>
              <tr><td>{t("landing.webui")}</td><td><code>http://localhost:{meta.port}</code></td></tr>
              <tr><td>{t("landing.mcpHttp")}</td><td><code>{meta.httpMcpUrl}</code></td></tr>
              <tr><td>{t("landing.dataDir")}</td><td><code>{meta.dataDir}</code></td></tr>
            </tbody>
          </table>
        )}
      </section>

      {hasProjects === false && up && (
        <div className="banner info">{t("landing.firstProject")}</div>
      )}
    </div>
  );
}
