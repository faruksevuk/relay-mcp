import { useState } from "react";
import type { ReactNode } from "react";
import { AGENT_REGISTRY } from "@relay/shared";
import { navigate } from "../router";
import { getSession } from "../session";
import { CopyButton } from "../components/Modal";
import { AgentMark } from "../components/BrandMarks";
import { toast } from "../components/Toast";
import { generateAllInOnePrompt } from "../utils/setupPrompts";
import {
  IconInbox, IconSparkle, IconCheckCircle, IconRocket, IconBolt, IconArrowRight, IconCheck,
} from "../components/icons";

const PIPELINE: [string, string, string, ReactNode][] = [
  ["01", "Feedback düş", "Müşteri sözü, ekran görüntüsü, tek cümle — ham haliyle proje altına.", <IconInbox size={15} key="a" />],
  ["02", "AI planlar", "Ajan proje hafızasını ve kodu okur; bölümlü, doğrulanmış plan üretir.", <IconSparkle size={15} key="b" />],
  ["03", "Sen onayla", "Düzenle ya da reddet (+sebep → AI revize eder). Onaysız iş kilitli.", <IconCheckCircle size={15} key="c" />],
  ["04", "AI uygular", "Onaylı plan ilgili repoda uygulanır; dosyalar ve testler panoya düşer.", <IconRocket size={15} key="d" />],
];

function DemoBoard() {
  const [approved, setApproved] = useState(false);

  return (
    <div className="demo-board">
      <div className="panel" style={{ padding: 14 }}>
        <div className="col-head"><IconInbox size={14} /><h2>Görevler</h2><span className="count">1</span></div>
        <div className="cards" style={{ marginTop: 10 }}>
          <div className="card">
            <div className="card-top"><span className="badge b-new"><span className="dot" />Yeni</span></div>
            <h3>Karanlık modda buton kontrastı zayıf</h3>
            <p className="card-body">WCAG AA standardına çekilmeli — müşteri ekran görüntüsü ekledi.</p>
          </div>
        </div>
      </div>

      <div className="panel" style={{ padding: 14 }}>
        <div className="col-head"><IconSparkle size={14} /><h2>Plan · İnceleme</h2><span className="count">{approved ? 0 : 1}</span></div>
        <div className="cards" style={{ marginTop: 10 }}>
          {approved ? (
            <p className="empty small" style={{ padding: "18px 6px" }}>Onaylandı — ajan üstlendi.</p>
          ) : (
            <div className="card">
              <div className="card-top"><span className="badge b-draft"><span className="dot" />Taslak</span><span className="chip accent">2 dosya</span></div>
              <h3>Kontrast optimizasyonu</h3>
              <p className="card-body">--accent değişkeni WCAG AA 4.5:1 oranına çekilecek; gölge metin desteği eklenecek.</p>
              <details className="sections">
                <summary>Doğrulama</summary>
                <div className="plan-section"><p>styles.css ve tokens.css okundu; mevcut oran 3.1:1 ölçüldü.</p></div>
              </details>
              <div className="tcard-actions">
                <button className="btn primary sm" onClick={() => setApproved(true)}>
                  <IconCheck size={13} /> Onayla
                </button>
                <button className="btn danger sm" onClick={() => toast("Demo: red sebebini yaz, AI revize ederdi")}>
                  Reddet
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      <div className="panel" style={{ padding: 14 }}>
        <div className="col-head"><IconRocket size={14} /><h2>Uygulama</h2><span className="count">{approved ? 1 : 0}</span></div>
        <div className="cards" style={{ marginTop: 10 }}>
          {approved && (
            <div className="card" style={{ animation: "pageIn .3s var(--e-out)" }}>
              <div className="card-top"><span className="badge b-in_progress"><span className="dot" />Sürüyor</span></div>
              <h3>Kontrast optimizasyonu</h3>
              <p className="card-body">Cursor repoda çalışıyor…</p>
            </div>
          )}
        </div>
      </div>

      <div className="panel" style={{ padding: 14 }}>
        <div className="col-head"><IconCheckCircle size={14} /><h2>Tamamlananlar</h2><span className="count">{approved ? 2 : 1}</span></div>
        <div className="cards" style={{ marginTop: 10 }}>
          {approved && (
            <div className="card" style={{ animation: "pageIn .3s var(--e-out) .1s both" }}>
              <div className="card-top"><span className="badge b-done"><span className="dot" />Bitti</span></div>
              <h3>Kontrast optimizasyonu</h3>
              <ul className="result-files"><li>src/styles/tokens.css</li></ul>
              <p className="hint">✓ build · ✓ smoke</p>
            </div>
          )}
          <div className="card" style={{ opacity: 0.75 }}>
            <div className="card-top"><span className="badge b-done"><span className="dot" />Bitti</span></div>
            <h3>Mobil menü responsive düzeltmesi</h3>
          </div>
        </div>
      </div>
    </div>
  );
}

export function Landing() {
  const session = getSession();
  const [selectedAgent, setSelectedAgent] = useState("cursor");
  const currentAgent = AGENT_REGISTRY.find((a) => a.id === selectedAgent) ?? AGENT_REGISTRY[0];
  const setupPrompt = generateAllInOnePrompt(
    currentAgent,
    localStorage.getItem("relay_active_key") ?? ""
  );

  return (
    <div className="page wide">
      {/* ---- hero ---- */}
      <section className="landing-hero">
        <h1>Ham feedback&apos;ten çalışan koda,<br />tek komut.</h1>
        <p className="sub">
          Relay, dağınık müşteri isteklerini ve hata bildirimlerini AI ajanları için hazır
          işlere çevirir. Planı sen onaylarsın, ajan uygular —{" "}
          <strong style={{ color: "var(--ink)" }}>onaysız hiçbir kod değişikliği imkânsız.</strong>
        </p>
        <div className="row">
          <button className="btn primary lg" onClick={() => document.getElementById("kurulum")?.scrollIntoView({ behavior: "smooth" })}>
            Ajanını bağla <IconArrowRight size={16} />
          </button>
          <button className="btn secondary lg" onClick={() => navigate("board")}>
            Panoyu gör
          </button>
        </div>
        <div className="hero-trust">
          <IconCheckCircle size={14} />
          Protokol seviyesinde onay kapısı · 15 MCP aracı · 7+ ajan desteği
        </div>
      </section>

      {/* ---- pipeline ---- */}
      <section className="pipeline" aria-label="Nasıl çalışır">
        {PIPELINE.map(([no, title, desc, icon]) => (
          <div className="pipe-node" key={no}>
            <div className="pipe-step row" style={{ gap: 6 }}>{icon}{no}</div>
            <h3>{title}</h3>
            <p>{desc}</p>
          </div>
        ))}
      </section>

      {/* ---- canlı demo ---- */}
      <section style={{ margin: "56px 0 0" }}>
        <div className="row" style={{ justifyContent: "space-between", marginBottom: 14 }}>
          <h2 style={{ fontSize: 19, fontWeight: 650 }}>Panoyu deneyimle</h2>
          <span className="chip">etkileşimli demo — onayla butonuna bas</span>
        </div>
        <DemoBoard />
      </section>

      {/* ---- ajan logoları ---- */}
      <section style={{ margin: "64px 0 0", textAlign: "center" }}>
        <p className="muted small" style={{ marginBottom: 14, fontWeight: 600 }}>
          Tüm popüler AI geliştirme araçlarıyla doğrudan entegre
        </p>
        <div className="logo-bar" style={{ justifyContent: "center" }}>
          {AGENT_REGISTRY.map((a) => (
            <button
              key={a.id}
              className="agent-pill-badge"
              onClick={() => {
                setSelectedAgent(a.id);
                document.getElementById("kurulum")?.scrollIntoView({ behavior: "smooth" });
              }}
            >
              <AgentMark id={a.id} size={22} />
              {a.name}
            </button>
          ))}
        </div>
      </section>

      {/* ---- kurulum ---- */}
      <section id="kurulum" style={{ margin: "72px 0 0", scrollMarginTop: 80 }}>
        <h2 style={{ fontSize: 22, fontWeight: 650, marginBottom: 4 }}>Kurulum: bir prompt, iki adım</h2>
        <p className="muted" style={{ marginBottom: 18, maxWidth: "62ch" }}>
          Ajanını seç; promptu sohbete yapıştır. Ajan MCP bağlantısını kendisi kurar,{" "}
          <code>/relay</code> kuralını yazar ve bağlantıyı <code>whoami</code> ile doğrular.
        </p>
        <div className="agent-grid" style={{ maxWidth: 720 }}>
          {AGENT_REGISTRY.map((a) => (
            <button
              key={a.id}
              className={`agent-tile${selectedAgent === a.id ? " selected" : ""}`}
              onClick={() => setSelectedAgent(a.id)}
            >
              <AgentMark id={a.id} size={36} />
              <span className="agent-name">{a.name}</span>
            </button>
          ))}
        </div>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(320px, 1fr))", gap: 16, marginTop: 18 }}>
          <div className="term">
            <div className="term-bar">
              <span className="term-dot" /><span className="term-dot" /><span className="term-dot" />
              <span className="t">{currentAgent.name} — kurulum promptu (MCP + /relay)</span>
              <CopyButton text={setupPrompt} />
            </div>
            <pre>{setupPrompt}</pre>
          </div>
          <div className="term">
            <div className="term-bar">
              <span className="term-dot" /><span className="term-dot" /><span className="term-dot" />
              <span className="t">ajan oturumunda çalıştır</span>
              <CopyButton text="/relay" />
            </div>
            <pre>{`/relay

# döngü: overview → next_action → … → done
# plan bekleyenleri planlar, reddedilenleri revize eder,
# onaylıları repoda uygular.`}</pre>
          </div>
        </div>
      </section>

      {/* ---- karşılaştırma ---- */}
      <section style={{ margin: "72px 0 8px" }}>
        <h2 style={{ fontSize: 22, fontWeight: 650, marginBottom: 16 }}>Eski Jira&apos;dan farkı</h2>
        <div className="card" style={{ padding: 0, overflow: "hidden" }}>
          <table className="compare">
            <thead>
              <tr><th style={{ width: "26%" }}></th><th>Geleneksel Jira</th><th>Relay</th></tr>
            </thead>
            <tbody>
              <tr>
                <td style={{ fontWeight: 600 }}>Görev açma</td>
                <td className="x">Hantal formlar, zorunlu alanlar</td>
                <td className="y"><IconCheck size={15} />Ham metin + ekran görüntüsü, sıfır sürtünme</td>
              </tr>
              <tr>
                <td style={{ fontWeight: 600 }}>Planlama</td>
                <td className="x">Günlerce manuel dokümantasyon</td>
                <td className="y"><IconCheck size={15} />AI proje hafızasından beslenen bölümü plan, dakikalar içinde</td>
              </tr>
              <tr>
                <td style={{ fontWeight: 600 }}>Uygulama</td>
                <td className="x">Bilet IDE&apos;de elle açılır</td>
                <td className="y"><IconCheck size={15} />Onaylı plan ajan tarafından repoda uygulanır</td>
              </tr>
              <tr>
                <td style={{ fontWeight: 600 }}>Proje hafızası</td>
                <td className="x">Bayatlayan wiki sayfaları</td>
                <td className="y"><IconCheck size={15} />Kodla yaşayan, kendini iyileştiren .relay/kb dokümanları</td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      {/* ---- kapanış CTA ---- */}
      <section
        className="panel"
        style={{ margin: "64px 0 0", textAlign: "center", padding: "44px 24px", background: "var(--accent-soft)", borderColor: "transparent" }}
      >
        <IconBolt size={22} style={{ color: "var(--accent)", marginBottom: 12 }} />
        <h2 style={{ fontSize: 21, fontWeight: 650, marginBottom: 6 }}>Kontrolü elden bırakmadan hızlan</h2>
        <p className="muted" style={{ maxWidth: "52ch", margin: "0 auto 20px" }}>
          İlk projeni ekle, ajanını bağla, ilk <code>/relay</code>&apos;i koştur.
        </p>
        <div className="row" style={{ justifyContent: "center" }}>
          {session ? (
            <button className="btn primary lg" onClick={() => navigate("board")}>Panoya git</button>
          ) : (
            <button className="btn primary lg" onClick={() => navigate("register")}>Ücretsiz başla</button>
          )}
          <button className="btn secondary lg" onClick={() => navigate("guide")}>Rehberi oku</button>
        </div>
      </section>
    </div>
  );
}
