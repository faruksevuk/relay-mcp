import { useState, useEffect } from "react";
import { AGENT_REGISTRY } from "@relay/shared";
import { navigate } from "../router";
import { getSession } from "../session";
import { CopyButton } from "../components/Modal";

const DEMO_STEPS = [
  {
    id: "feedback",
    badge: "1. Adım",
    title: "Ham Feedback & Görev Girişi",
    subtitle: "Müşteriden veya ekibinizden gelen ham istek, hata bildirimi veya ekran görüntüsü Relay'e düşer.",
    preview: {
      type: "task",
      title: "Karanlık modda buton kontrastı yetersiz kalıyor",
      body: "Kullanıcı bildirimi: Ayarlar sayfasında koyu temaya geçildiğinde birincil butonların yazısı zor okunuyor. Kontrast oranının WCAG AA standardına yükseltilmesi gerekiyor.",
      source: "Müşteri Portalı",
      meta: "1 ek yüklendi (screenshot.png)",
    },
  },
  {
    id: "plan",
    badge: "2. Adım",
    title: "AI Proje Hafızasıyla Plan Üretir",
    subtitle: "Ajan .relay/kb hafızasından bağlamı alır, ilgili dosyaları koddan teyit eder ve bölümlü taslak plan sunar.",
    preview: {
      type: "plan",
      title: "Plan: Koyu Tema Buton Kontrast Optimizasyonu",
      summary: "styles.css ve tema değişkenlerinde buton renk tonu ve metin gölgesi güncellenecektir.",
      sections: [
        { title: "Çözüm Yaklaşımı", body: "--accent rengi #7c8cff yerine karanlık modda #93a2ff kontrastına çekilecek." },
        { title: "Etkilenecek Alanlar", body: "packages/ui/src/styles.css, packages/ui/src/components/Button.tsx" },
        { title: "Doğrulama", body: "Lighthouse erişilebilirlik kontrast denetimi ve smoke test koşulacak." },
      ],
    },
  },
  {
    id: "approve",
    badge: "3. Adım",
    title: "İnsan Onay Kapısı (Pano)",
    subtitle: "Yönetici panodan planı inceler. İsterse düzenler, isterse red sebebiyle revizyon ister veya tek tıkla onaylar.",
    preview: {
      type: "approval",
      status: "İnceleme Bekliyor (Draft)",
      actions: ["✓ Onayla (Approve)", "✕ Reddet & Revize İste", "✎ Düzenle"],
      note: "Güvenlik Kuralı: İnsan onayı verilmeden hiçbir ajan projede kod değişikliği yapamaz.",
    },
  },
  {
    id: "apply",
    badge: "4. Adım",
    title: "Ajan Onaylı Planı Uygular",
    subtitle: "Onaylanan planı Cursor / Claude Code claim_task ile üstlenir, repoda kodu yazar, test eder ve sonucu bildirir.",
    preview: {
      type: "result",
      outcome: "done",
      summary: "Değişiklik uygulandı. Kontrast oranı 4.8:1 seviyesine çıkarıldı, build ve smoke test yeşil geçti.",
      changedFiles: ["packages/ui/src/styles.css"],
      testsRun: ["npm run build (passed)", "npm run smoke (passed)"],
    },
  },
];

export function Landing() {
  const session = getSession();
  const [activeStep, setActiveStep] = useState(0);
  const [selectedAgent, setSelectedAgent] = useState("cursor");

  // Demo step auto-rotation
  useEffect(() => {
    const iv = setInterval(() => {
      setActiveStep((prev) => (prev + 1) % DEMO_STEPS.length);
    }, 6000);
    return () => clearInterval(iv);
  }, []);

  const currentAgent = AGENT_REGISTRY.find((a) => a.id === selectedAgent) ?? AGENT_REGISTRY[0];

  // Quick MCP configs (Cloud endpoint & local)
  const cloudMcpJson = JSON.stringify(
    {
      mcpServers: {
        relay: {
          url: "https://relay-mcp.com/mcp",
          headers: {
            Authorization: "Bearer rk_YOUR_API_KEY",
          },
        },
      },
    },
    null,
    2
  );

  const localMcpJson = JSON.stringify(
    {
      mcpServers: {
        relay: {
          command: "node",
          args: ["/path/to/relay/packages/server/dist/index.js", "mcp", "--data", "./.data"],
        },
      },
    },
    null,
    2
  );

  const quickPrompt = `Aşağıdaki MCP sunucusunu ${currentAgent.name} kurulumuma ekle ve overview aracıyla çalıştığını doğrula:\n\nConfig:\n${cloudMcpJson}`;
  const relayRunPrompt = `Relay orkestrasyonunu başlat:\n1. overview ile işleri listele\n2. next_action döngüsüyle plan üret veya onaylı işleri uygula\n3. /relay`;

  return (
    <div className="page wide landing-page">
      {/* ---------- HERO SECTION ---------- */}
      <section className="hero" style={{ textAlign: "center", padding: "48px 0 24px" }}>
        <div style={{ display: "inline-flex", alignItems: "center", gap: 8, padding: "6px 14px", borderRadius: 99, background: "rgba(124, 140, 255, 0.12)", border: "1px solid rgba(124, 140, 255, 0.25)", marginBottom: 20 }}>
          <span style={{ fontSize: 13, fontWeight: 600, color: "var(--accent)" }}>
            ✨ AI Ajanları İçin İnsan Onaylı Orkestrasyon Platformu
          </span>
        </div>

        <h1 style={{ margin: "0 auto 16px", maxWidth: 840, fontSize: "clamp(32px, 5vw, 48px)", fontWeight: 900, lineHeight: 1.15 }}>
          Ham Feedback'i AI Planına, <br />
          <em>Onaylı Planı Canlı Koda</em> Dönüştürün.
        </h1>

        <p className="hero-sub" style={{ margin: "0 auto 28px", maxWidth: 680, fontSize: 17, lineHeight: 1.6 }}>
          Ajanların doğrudan ve kontrolsüzce kodunuzu değiştirmesine izin vermeyin. Relay ile AI görevleri yapılandırılmış planlara dönüştürür; siz panodan inceler ve tek tıkla onaylarsınız.
        </p>

        <div className="hero-cta" style={{ justifyContent: "center", gap: 12 }}>
          {!session ? (
            <>
              <button className="btn primary big" onClick={() => navigate("register")}>
                🚀 Ücretsiz Başla
              </button>
              <button className="btn ghost big" onClick={() => navigate("login")}>
                Giriş Yap
              </button>
            </>
          ) : (
            <button className="btn primary big" onClick={() => navigate("board")}>
              📋 Panoya Git
            </button>
          )}
          <button className="btn ghost big" onClick={() => navigate("guide")}>
            📖 Kurulum Rehberi
          </button>
        </div>

        {/* Supported Agent Logos Strip */}
        <div style={{ marginTop: 36 }}>
          <p className="muted small" style={{ marginBottom: 14, letterSpacing: "0.05em", textTransform: "uppercase" }}>
            Tüm Favori AI IDE ve CLI Ajanlarınızla Uyumlu
          </p>
          <div className="landing-logos" style={{ justifyContent: "center", gap: 28 }}>
            {AGENT_REGISTRY.filter((a) => a.logoFile).map((a) => (
              <div key={a.id} style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 6 }}>
                <img src={a.logoFile} alt={a.name} title={a.name} style={{ width: 32, height: 32 }} loading="lazy" />
                <span className="muted small" style={{ fontSize: 11 }}>{a.name}</span>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ---------- INTERACTIVE PRODUCT DEMO SHOWCASE ---------- */}
      <section style={{ margin: "50px 0 60px" }}>
        <div style={{ textAlign: "center", marginBottom: 28 }}>
          <h2 style={{ fontSize: 28, margin: "0 0 8px" }}>Nasıl Çalışır?</h2>
          <p className="muted">Geri bildirimden çalışan koda giden 4 adımlı güvenli yaşam döngüsü.</p>
        </div>

        {/* Step Selector Tabs */}
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: 10, marginBottom: 20 }}>
          {DEMO_STEPS.map((s, idx) => (
            <button
              key={s.id}
              onClick={() => setActiveStep(idx)}
              className="card"
              style={{
                textAlign: "left",
                cursor: "pointer",
                padding: "14px 16px",
                border: activeStep === idx ? "1px solid var(--accent)" : "1px solid var(--border)",
                background: activeStep === idx ? "rgba(124, 140, 255, 0.1)" : "var(--card)",
                transition: "all var(--t-fast) var(--ease)",
              }}
            >
              <span className="flow-step" style={{ width: 22, height: 22, fontSize: 11, marginBottom: 6 }}>
                {idx + 1}
              </span>
              <strong style={{ display: "block", fontSize: 14, marginTop: 4 }}>{s.title}</strong>
            </button>
          ))}
        </div>

        {/* Active Step Visual Showcase Mockup */}
        <div className="card" style={{ padding: 24, border: "1px solid var(--border-strong)", background: "var(--panel)", borderRadius: "var(--r-l)", boxShadow: "var(--shadow-2)" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", borderBottom: "1px solid var(--border)", paddingBottom: 12, marginBottom: 16 }}>
            <span style={{ fontSize: 13, fontWeight: 700, color: "var(--accent)" }}>
              {DEMO_STEPS[activeStep].badge} — {DEMO_STEPS[activeStep].title}
            </span>
            <span className="muted small">{DEMO_STEPS[activeStep].subtitle}</span>
          </div>

          {/* Render Active Step Mockup */}
          {activeStep === 0 && (
            <div style={{ background: "var(--card)", padding: 18, borderRadius: "var(--r-m)", border: "1px solid var(--border)" }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 10 }}>
                <span className="badge" style={{ background: "rgba(124,140,255,0.15)", color: "var(--accent)" }}>Yeni Görev</span>
                <span className="muted small">Kaynak: Müşteri Portalı</span>
              </div>
              <h3 style={{ margin: "0 0 8px", fontSize: 16 }}>{DEMO_STEPS[0].preview.title}</h3>
              <p className="muted" style={{ margin: 0, lineHeight: 1.6 }}>{DEMO_STEPS[0].preview.body}</p>
              <div style={{ marginTop: 12, padding: "6px 10px", background: "rgba(255,255,255,0.03)", borderRadius: 6, display: "inline-flex", gap: 6, fontSize: 12, color: "var(--muted)" }}>
                📎 {DEMO_STEPS[0].preview.meta}
              </div>
            </div>
          )}

          {activeStep === 1 && (
            <div style={{ background: "var(--card)", padding: 18, borderRadius: "var(--r-m)", border: "1px solid var(--border)" }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 10 }}>
                <span className="badge" style={{ background: "rgba(251,191,36,0.15)", color: "var(--warn)" }}>Taslak Plan (AI Üretti)</span>
                <span className="muted small mono">affectedFiles: 2 dosya</span>
              </div>
              <h3 style={{ margin: "0 0 6px", fontSize: 16 }}>{DEMO_STEPS[1].preview.title}</h3>
              <p className="muted small" style={{ margin: "0 0 14px" }}>{DEMO_STEPS[1].preview.summary}</p>
              <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                {DEMO_STEPS[1].preview.sections?.map((sec) => (
                  <div key={sec.title} style={{ padding: "8px 12px", background: "rgba(255,255,255,0.02)", borderRadius: 6, border: "1px solid var(--border)" }}>
                    <strong style={{ fontSize: 12.5, color: "var(--accent)" }}>{sec.title}</strong>
                    <p style={{ margin: "3px 0 0", fontSize: 12, color: "var(--text)" }}>{sec.body}</p>
                  </div>
                ))}
              </div>
            </div>
          )}

          {activeStep === 2 && (
            <div style={{ background: "var(--card)", padding: 18, borderRadius: "var(--r-m)", border: "1px solid var(--border)" }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 14 }}>
                <span className="badge" style={{ background: "rgba(124,140,255,0.15)", color: "var(--accent)" }}>İnsan Karar Noktası</span>
                <span className="badge" style={{ background: "rgba(251,191,36,0.15)", color: "var(--warn)" }}>Onay Bekliyor</span>
              </div>
              <p style={{ margin: "0 0 16px", fontSize: 14 }}>
                Ajanın ürettiği planı incelediniz. Tek tıkla kabul edebilir veya revizyon notu düşebilirsiniz:
              </p>
              <div style={{ display: "flex", gap: 10, flexWrap: "wrap", marginBottom: 14 }}>
                <button className="btn primary">✓ Onayla (Approve & Ready for AI)</button>
                <button className="btn ghost" style={{ color: "var(--err)" }}>✕ Reddet & Sebep Bildir</button>
                <button className="btn ghost">✎ Planı Düzenle</button>
              </div>
              <div className="banner info" style={{ margin: 0, fontSize: 12 }}>
                🔒 <strong>Güvenlik Sözleşmesi:</strong> Bu onay verilmeden hiçbir AI ajanı repoda kod yazamaz (`claim_task` erişimi kilitlidir).
              </div>
            </div>
          )}

          {activeStep === 3 && (
            <div style={{ background: "var(--card)", padding: 18, borderRadius: "var(--r-m)", border: "1px solid var(--border)" }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 10 }}>
                <span className="badge" style={{ background: "rgba(74,222,128,0.15)", color: "var(--ok)" }}>✓ Tamamlandı (Done)</span>
                <span className="muted small">Ajan: Cursor · 14 sn</span>
              </div>
              <h3 style={{ margin: "0 0 8px", fontSize: 15, color: "var(--ok)" }}>Uygulama Raporu</h3>
              <p className="muted" style={{ margin: "0 0 12px", fontSize: 13 }}>{DEMO_STEPS[3].preview.summary}</p>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
                <div style={{ padding: "8px 12px", background: "rgba(255,255,255,0.02)", borderRadius: 6, border: "1px solid var(--border)" }}>
                  <span className="muted small" style={{ display: "block", marginBottom: 4 }}>Değişen Dosyalar</span>
                  <code style={{ fontSize: 11 }}>packages/ui/src/styles.css</code>
                </div>
                <div style={{ padding: "8px 12px", background: "rgba(255,255,255,0.02)", borderRadius: 6, border: "1px solid var(--border)" }}>
                  <span className="muted small" style={{ display: "block", marginBottom: 4 }}>Çalıştırılan Doğrulamalar</span>
                  <code style={{ fontSize: 11 }}>npm run build ✓ | npm run smoke ✓</code>
                </div>
              </div>
            </div>
          )}
        </div>
      </section>

      {/* ---------- ZERO-CONFIG QUICKSTART (HAZIR PROMPTLAR) ---------- */}
      <section className="settings-section status-card" style={{ margin: "50px 0", padding: 28 }}>
        <div style={{ textAlign: "center", marginBottom: 20 }}>
          <h2 style={{ fontSize: 26, margin: "0 0 6px" }}>⚡ 60 Saniyede Ajanınıza Bağlayın</h2>
          <p className="muted">Aşağıdan kullandığınız ajanı seçin, tek tıkla kopyalayın ve sohbetine yapıştırın.</p>
        </div>

        {/* Agent Tab Selector */}
        <div className="agent-grid" style={{ marginBottom: 20 }}>
          {AGENT_REGISTRY.map((a) => (
            <button
              key={a.id}
              className={`agent-tile${selectedAgent === a.id ? " selected" : ""}`}
              onClick={() => setSelectedAgent(a.id)}
            >
              {a.logoFile ? (
                <img className="agent-logo" src={a.logoFile} alt={a.name} style={{ width: 22, height: 22 }} />
              ) : (
                <span className="agent-icon">{a.icon}</span>
              )}
              <span className="agent-name">{a.name}</span>
            </button>
          ))}
        </div>

        {/* Copy-Ready Prompt Box */}
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 16 }}>
          <div className="card" style={{ padding: 16 }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 8 }}>
              <strong>1. {currentAgent.name} Kurulum Promptu</strong>
              <CopyButton text={quickPrompt} />
            </div>
            <p className="muted small" style={{ margin: "0 0 10px" }}>Ajan oturumuna yapıştırın; config dosyasını kendisi ekler:</p>
            <pre style={{ margin: 0, maxHeight: 180, overflow: "auto" }}>
              <code>{quickPrompt}</code>
            </pre>
          </div>

          <div className="card" style={{ padding: 16 }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 8 }}>
              <strong>2. Çalıştırma Komutu (`/relay`)</strong>
              <CopyButton text={relayRunPrompt} />
            </div>
            <p className="muted small" style={{ margin: "0 0 10px" }}>Ajanın görevleri planlayıp onaylı işleri uygulaması için:</p>
            <pre style={{ margin: 0, maxHeight: 180, overflow: "auto" }}>
              <code>{relayRunPrompt}</code>
            </pre>
          </div>
        </div>
      </section>

      {/* ---------- FEATURES GRID ---------- */}
      <section style={{ margin: "60px 0" }}>
        <div style={{ textAlign: "center", marginBottom: 32 }}>
          <h2 style={{ fontSize: 26, margin: "0 0 6px" }}>Neden Relay?</h2>
          <p className="muted">Ajanlarınızı güvenli, öngörülebilir ve maliyetsiz bir şekilde orkestre edin.</p>
        </div>

        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(300px, 1fr))", gap: 16 }}>
          <div className="card" style={{ padding: 22 }}>
            <div style={{ fontSize: 24, marginBottom: 8 }}>🛡️</div>
            <h3 style={{ margin: "0 0 8px", fontSize: 16 }}>İnsan Onay Kapısı</h3>
            <p className="muted small" style={{ margin: 0, lineHeight: 1.6 }}>
              Ajanlar kafasına göre kod yazamaz. Her iş önce detaylı bölümlü bir plan haline gelir; insan panodan onaylayana kadar kod değişikliği kilitli kalır.
            </p>
          </div>

          <div className="card" style={{ padding: 22 }}>
            <div style={{ fontSize: 24, marginBottom: 8 }}>🧠</div>
            <h3 style={{ margin: "0 0 8px", fontSize: 16 }}>Proje Hafızası (.relay/kb)</h3>
            <p className="muted small" style={{ margin: 0, lineHeight: 1.6 }}>
              Codebase mimarisi, klasör haritası ve konvansiyonlar repodaki dokümanlarda yaşar. Ajanlar projeyi sıfırdan taramaz, sıcak başlar.
            </p>
          </div>

          <div className="card" style={{ padding: 22 }}>
            <div style={{ fontSize: 24, marginBottom: 8 }}>⚡</div>
            <h3 style={{ margin: "0 0 8px", fontSize: 16 }}>Sıfır Token İsrafı</h3>
            <p className="muted small" style={{ margin: 0, lineHeight: 1.6 }}>
              Kompakt `overview` sayaçları ve tekil `next_action` paketleri ile context şişmez. Normal bir ajanın context'i kadar optimize çalışır.
            </p>
          </div>

          <div className="card" style={{ padding: 22 }}>
            <div style={{ fontSize: 24, marginBottom: 8 }}>🌐</div>
            <h3 style={{ margin: "0 0 8px", fontSize: 16 }}>Müşteri Feedback Portalı</h3>
            <p className="muted small" style={{ margin: 0, lineHeight: 1.6 }}>
              Her proje için tek tıkla herkese açık bir geri bildirim linki oluşturun. Kullanıcılar veya ekibiniz doğrudan ekli görev düşsün.
            </p>
          </div>

          <div className="card" style={{ padding: 22 }}>
            <div style={{ fontSize: 24, marginBottom: 8 }}>🔄</div>
            <h3 style={{ margin: "0 0 8px", fontSize: 16 }}>Red & Revizyon Döngüsü</h3>
            <p className="muted small" style={{ margin: 0, lineHeight: 1.6 }}>
              Beğenmediğiniz planı red sebebiyle geri gönderin. AI bu sebebi okuyup önceki planı revize eden yepyeni bir taslak sunar.
            </p>
          </div>

          <div className="card" style={{ padding: 22 }}>
            <div style={{ fontSize: 24, marginBottom: 8 }}>🔒</div>
            <h3 style={{ margin: "0 0 8px", fontSize: 16 }}>Supabase & RLS Güvenliği</h3>
            <p className="muted small" style={{ margin: 0, lineHeight: 1.6 }}>
              Kişisel erişim anahtarları (PAT), Row Level Security (RLS) izolasyonu ve kurumsal PostgreSQL altyapısıyla verileriniz güvende.
            </p>
          </div>
        </div>
      </section>

      {/* ---------- BOTTOM CTA ---------- */}
      <section className="card" style={{ textAlign: "center", padding: "40px 20px", background: "linear-gradient(135deg, rgba(124,140,255,0.12), rgba(176,107,255,0.08))", border: "1px solid var(--border-strong)", borderRadius: "var(--r-l)", margin: "40px 0" }}>
        <h2 style={{ fontSize: 26, margin: "0 0 10px" }}>Ajanlarınızı Yönetmeye Başlayın</h2>
        <p className="muted" style={{ margin: "0 auto 20px", maxWidth: 540 }}>
          Geliştirme hızınızı katlayın, kontrolü asla elden bırakmayın.
        </p>
        <div style={{ display: "flex", justifyContent: "center", gap: 12 }}>
          {!session ? (
            <button className="btn primary big" onClick={() => navigate("register")}>
              Ücretsiz Hesap Oluştur
            </button>
          ) : (
            <button className="btn primary big" onClick={() => navigate("board")}>
              Pano'yu Aç
            </button>
          )}
        </div>
      </section>
    </div>
  );
}
