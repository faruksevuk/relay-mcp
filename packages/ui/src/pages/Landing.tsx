import { useState } from "react";
import { AGENT_REGISTRY } from "@relay/shared";
import { navigate } from "../router";
import { getSession } from "../session";
import { CopyButton } from "../components/Modal";

const JIRA_VS_RELAY = [
  {
    feature: "Görev / İstek Toplama",
    jira: "Hantal formlar, onlarca doldurulması zorunlu alan",
    relay: "Müşteri veya ekipten ham metin + ekran görüntüsü (sıfır sürtünme)",
  },
  {
    feature: "Planlama & Çözüm Üretimi",
    jira: "Geliştirici veya ürün yöneticisi saatlerce plan yazar",
    relay: "AI proje hafızasını (.relay/kb) okur, koddan teyit edip bölümlü plan üretir",
  },
  {
    feature: "İnsan Onay & Karar Mekanizması",
    jira: "Slack/Toplantı onayları, kaybolan kararlar",
    relay: "Pano üzerinde tek tıkla onay/red (onaysız kod yazımı kilitlidir)",
  },
  {
    feature: "Kodu Uygulama & Geliştirme",
    jira: "Bileti geliştirici manuel olarak repoda açar ve yazar",
    relay: "Ajan (Cursor/Claude Code) onaylı planı MCP ile çeker ve repoda uygular",
  },
  {
    feature: "Proje Hafızası & RAG",
    jira: "Dağınık wiki ve Confluence sayfaları (güncelliğini yitirir)",
    relay: "Kendini iyileştiren .relay/kb dokümanları repoda kodla birlikte yaşar",
  },
];

export function Landing() {
  const session = getSession();
  const [selectedAgent, setSelectedAgent] = useState("cursor");
  const [interactiveTab, setInteractiveTab] = useState<"board" | "plan" | "diff">("board");
  const [demoApproved, setDemoApproved] = useState(false);

  const currentAgent = AGENT_REGISTRY.find((a) => a.id === selectedAgent) ?? AGENT_REGISTRY[0];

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

  const quickPrompt = `Aşağıdaki MCP sunucusunu ${currentAgent.name} kurulumuma ekle ve overview aracıyla çalıştığını doğrula:\n\nConfig:\n${cloudMcpJson}`;
  const relayRunPrompt = `Relay orkestrasyonunu başlat:\n1. overview ile işleri listele\n2. next_action döngüsüyle plan üret veya onaylı işleri uygula\n3. /relay`;

  return (
    <div className="page wide landing-page">
      {/* ---------- HERO SECTION ---------- */}
      <section className="hero" style={{ textAlign: "center", padding: "40px 0 20px" }}>
        <div style={{ display: "inline-flex", alignItems: "center", gap: 8, padding: "7px 16px", borderRadius: 99, background: "rgba(99, 102, 241, 0.15)", border: "1px solid rgba(99, 102, 241, 0.35)", marginBottom: 20 }}>
          <span style={{ fontSize: 13, fontWeight: 700, color: "var(--accent-light)" }}>
            ⚡ AI Ajanları İçin İnsan Onaylı "Next-Gen Jira" Platformu
          </span>
        </div>

        <h1 style={{ margin: "0 auto 18px", maxWidth: 900, fontWeight: 900, lineHeight: 1.1 }}>
          AI Ajanlarınızla Birlikte Çalışın. <br />
          <em>Kontrolü Asla Elden Bırakmayın.</em>
        </h1>

        <p className="hero-sub" style={{ margin: "0 auto 28px", maxWidth: 740, fontSize: 18, lineHeight: 1.6 }}>
          Ajanların doğrudan ve kontrolsüzce kodunuzu değiştirmesine izin vermeyin. Relay; ham geri bildirimleri yapılandırılmış AI planlarına dönüştürür. Siz panodan inceler ve tek tıkla onaylarsınız; ajan onaylı planı reponuzda güvenle uygular.
        </p>

        <div className="hero-cta" style={{ justifyContent: "center", gap: 14 }}>
          {!session ? (
            <>
              <button className="btn primary big" onClick={() => navigate("register")}>
                🚀 Ücretsiz Hesap Oluştur
              </button>
              <button className="btn ghost big" onClick={() => navigate("login")}>
                Giriş Yap
              </button>
            </>
          ) : (
            <button className="btn primary big" onClick={() => navigate("board")}>
              📋 Pano'ya Git
            </button>
          )}
          <button className="btn ghost big" onClick={() => navigate("guide")}>
            📖 Kurulum Rehberi
          </button>
        </div>

        {/* Live Metrics Strip */}
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", gap: 12, maxWidth: 880, margin: "40px auto 0" }}>
          <div className="card" style={{ padding: "14px", textAlign: "center" }}>
            <span style={{ fontSize: 24, fontWeight: 900, color: "var(--accent-light)", display: "block" }}>0</span>
            <span className="muted small" style={{ fontWeight: 600 }}>Yetkisiz Kod Değişikliği</span>
          </div>
          <div className="card" style={{ padding: "14px", textAlign: "center" }}>
            <span style={{ fontSize: 24, fontWeight: 900, color: "var(--ok)", display: "block" }}>14+</span>
            <span className="muted small" style={{ fontWeight: 600 }}>MCP Orkestrasyon Aracı</span>
          </div>
          <div className="card" style={{ padding: "14px", textAlign: "center" }}>
            <span style={{ fontSize: 24, fontWeight: 900, color: "var(--warn)", display: "block" }}>7+</span>
            <span className="muted small" style={{ fontWeight: 600 }}>AI IDE / CLI Desteği</span>
          </div>
          <div className="card" style={{ padding: "14px", textAlign: "center" }}>
            <span style={{ fontSize: 24, fontWeight: 900, color: "var(--accent-2)", display: "block" }}>100%</span>
            <span className="muted small" style={{ fontWeight: 600 }}>İnsan Onay Güvencesi</span>
          </div>
        </div>

        {/* Supported Agent Logos Strip */}
        <div style={{ marginTop: 44 }}>
          <p className="muted small" style={{ marginBottom: 14, letterSpacing: "0.05em", textTransform: "uppercase", fontWeight: 700 }}>
            Tüm Popüler AI Geliştirme Araçlarıyla Doğrudan Entegre
          </p>
          <div className="landing-logos" style={{ justifyContent: "center", gap: 32 }}>
            {AGENT_REGISTRY.filter((a) => a.logoFile).map((a) => (
              <div key={a.id} style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 6 }}>
                <img src={a.logoFile} alt={a.name} title={a.name} style={{ width: 34, height: 34 }} loading="lazy" />
                <span className="muted small" style={{ fontSize: 11.5, fontWeight: 600 }}>{a.name}</span>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ---------- INTERACTIVE "NEXT-GEN JIRA" KANBAN SHOWCASE ---------- */}
      <section style={{ margin: "60px 0" }}>
        <div style={{ textAlign: "center", marginBottom: 24 }}>
          <h2 style={{ fontSize: 30, fontWeight: 900, margin: "0 0 8px" }}>
            İşte Yeni Nesil AI-Native Pano Deneyimi
          </h2>
          <p className="muted" style={{ fontSize: 16 }}>
            Aşağıdaki interaktif panoda sekmeleri değiştirin veya onay butonuna basarak canlı akışı deneyimleyin.
          </p>
        </div>

        {/* Showcase Mode Switcher */}
        <div style={{ display: "flex", justifyContent: "center", gap: 8, marginBottom: 20 }}>
          <button
            className={`btn small ${interactiveTab === "board" ? "primary" : "ghost"}`}
            onClick={() => setInteractiveTab("board")}
          >
            📋 Canlı Pano Görünümü
          </button>
          <button
            className={`btn small ${interactiveTab === "plan" ? "primary" : "ghost"}`}
            onClick={() => setInteractiveTab("plan")}
          >
            🧠 AI Plan Stüdyosu
          </button>
          <button
            className={`btn small ${interactiveTab === "diff" ? "primary" : "ghost"}`}
            onClick={() => setInteractiveTab("diff")}
          >
            🚀 Kod Değişikliği & Rapor
          </button>
        </div>

        {/* Live Kanban Mockup Window */}
        <div className="card" style={{ padding: 20, background: "var(--panel)", border: "1px solid var(--border-strong)", borderRadius: "var(--r-l)", boxShadow: "var(--shadow-2)" }}>
          {interactiveTab === "board" && (
            <div className="board" style={{ margin: 0 }}>
              {/* Kolon 1: Ham Görevler */}
              <div className="column">
                <div className="col-head">
                  <h2>Ham Geri Bildirim</h2>
                  <span className="count">1</span>
                </div>
                <p className="col-hint">Müşteri veya ekibin girdiği istekler</p>
                <div className="cards">
                  <div className="card" style={{ borderLeft: "3px solid var(--accent-light)" }}>
                    <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 6 }}>
                      <span className="badge b-new">Yeni</span>
                      <span className="muted small">Müşteri Portalı</span>
                    </div>
                    <strong style={{ display: "block", fontSize: 13, marginBottom: 4 }}>
                      Karanlık mod buton kontrastı
                    </strong>
                    <p className="muted small" style={{ margin: 0 }}>
                      Karanlık modda buton metinleri zor okunuyor; WCAG AA kontrast standardına çekilmeli.
                    </p>
                  </div>
                </div>
              </div>

              {/* Kolon 2: Planlama Bekleyenler */}
              <div className="column">
                <div className="col-head">
                  <h2>AI Planlama</h2>
                  <span className="count">1</span>
                </div>
                <p className="col-hint">Hafızadan (.relay/kb) beslenen analiz</p>
                <div className="cards">
                  <div className="card" style={{ borderLeft: "3px solid var(--warn)" }}>
                    <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 6 }}>
                      <span className="badge b-planned">Plan Hazırlandı</span>
                      <span className="muted small">Claude Code</span>
                    </div>
                    <strong style={{ display: "block", fontSize: 13, marginBottom: 4 }}>
                      Plan: Buton Renk Paleti & Kontrast
                    </strong>
                    <p className="muted small" style={{ margin: 0 }}>
                      styles.css içinde --accent değişkeni #93a2ff seviyesine çekilecek.
                    </p>
                  </div>
                </div>
              </div>

              {/* Kolon 3: İnceleme & Onay Kapısı */}
              <div className="column" style={{ background: "rgba(99, 102, 241, 0.08)", border: "1px solid rgba(99, 102, 241, 0.35)" }}>
                <div className="col-head">
                  <h2 style={{ color: "var(--accent-light)" }}>🛡️ İnsan Onay Kapısı</h2>
                  <span className="count">{demoApproved ? "0" : "1"}</span>
                </div>
                <p className="col-hint">Onaysız hiçbir ajan kod yazamaz</p>
                <div className="cards">
                  {!demoApproved ? (
                    <div className="card" style={{ borderLeft: "3px solid var(--accent)" }}>
                      <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 6 }}>
                        <span className="badge b-draft">Onayınızı Bekliyor</span>
                        <span className="muted small">2 Dosya</span>
                      </div>
                      <strong style={{ display: "block", fontSize: 13, marginBottom: 6 }}>
                        Kontrast Optimizasyonu
                      </strong>
                      <p className="muted small" style={{ margin: "0 0 10px" }}>
                        İnceleyin ve onaylayın; onaylanan iş anında Cursor'a devredilsin:
                      </p>
                      <div style={{ display: "flex", gap: 6 }}>
                        <button className="btn primary small" onClick={() => setDemoApproved(true)}>
                          ✓ Onayla
                        </button>
                        <button className="btn ghost small" style={{ color: "var(--err)" }}>
                          ✕ Reddet
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="empty" style={{ color: "var(--ok)", fontWeight: 600 }}>
                      ✓ Tebrikler! Plan onaylandı ve Cursor tarafından üstlenildi.
                    </div>
                  )}
                </div>
              </div>

              {/* Kolon 4: Tamamlananlar */}
              <div className="column">
                <div className="col-head">
                  <h2>Tamamlananlar</h2>
                  <span className="count">{demoApproved ? "2" : "1"}</span>
                </div>
                <p className="col-hint">Ajan uyguladı ve test etti</p>
                <div className="cards">
                  {demoApproved && (
                    <div className="card" style={{ borderLeft: "3px solid var(--ok)", animation: "pageIn 280ms ease" }}>
                      <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 6 }}>
                        <span className="badge b-done">✓ Şimdi Tamamlandı</span>
                        <span className="muted small">Cursor</span>
                      </div>
                      <strong style={{ display: "block", fontSize: 13, marginBottom: 4 }}>
                        Kontrast Optimizasyonu
                      </strong>
                      <p className="muted small" style={{ margin: 0 }}>
                        Build & smoke test başarılı geçti. 1 dosya güncellendi.
                      </p>
                    </div>
                  )}
                  <div className="card" style={{ borderLeft: "3px solid var(--ok)" }}>
                    <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 6 }}>
                      <span className="badge b-done">Tamamlandı</span>
                      <span className="muted small">1 saat önce</span>
                    </div>
                    <strong style={{ display: "block", fontSize: 13, marginBottom: 4 }}>
                      Navbar responsive mobil menü
                    </strong>
                    <p className="muted small" style={{ margin: 0 }}>
                      Mobil ekranlarda menü kırılma problemi çözüldü.
                    </p>
                  </div>
                </div>
              </div>
            </div>
          )}

          {interactiveTab === "plan" && (
            <div style={{ padding: 12 }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 14 }}>
                <div>
                  <h3 style={{ margin: 0, fontSize: 17 }}>Plan: Koyu Tema Buton Kontrastı & Erişilebilirlik</h3>
                  <span className="muted small">Ajan: Claude Code · Görev: #8f92a · .relay/kb/stack.md doğrulaması yapıldı</span>
                </div>
                <span className="badge b-draft">Taslak Plan (Draft)</span>
              </div>

              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 14 }}>
                <div className="card" style={{ padding: 14 }}>
                  <strong style={{ color: "var(--accent-light)", fontSize: 13 }}>📋 Gelen İstek & Anlamlandırma</strong>
                  <p className="muted small" style={{ margin: "6px 0 0", lineHeight: 1.6 }}>
                    Ayarlar ve Giriş sayfalarında karanlık mod açıkken buton yazı rengi (#eef1f8) ile buton arka planı (#7c8cff) arasındaki kontrast oranı 3.1:1 seviyesindedir. Hedef WCAG AA standardı olan en az 4.5:1 kontrast oranına ulaşmaktır.
                  </p>
                </div>
                <div className="card" style={{ padding: 14 }}>
                  <strong style={{ color: "var(--accent-light)", fontSize: 13 }}>💡 Çözüm Yaklaşımı & Etkilenecek Alanlar</strong>
                  <p className="muted small" style={{ margin: "6px 0 0", lineHeight: 1.6 }}>
                    <code>styles.css</code> içerisindeki <code>--accent</code> ve <code>--accent-grad</code> değerleri güncellenecek, metin gölgesi kontrastı destekleyecek şekilde 0 1px 2px rgba(0,0,0,0.5) olarak revize edilecektir.
                  </p>
                </div>
              </div>
            </div>
          )}

          {interactiveTab === "diff" && (
            <div style={{ padding: 12 }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12 }}>
                <div>
                  <h3 style={{ margin: 0, fontSize: 17 }}>Sonuç Raporu: report_result(outcome=done)</h3>
                  <span className="muted small">Uygulayan Ajan: Cursor (claim_task → build → smoke)</span>
                </div>
                <span className="badge b-done">✓ Başarılı</span>
              </div>
              <pre style={{ margin: 0, background: "var(--bg-subtle)", padding: 16, borderRadius: "var(--r-s)", border: "1px solid var(--border)", overflow: "auto" }}>
                <code>{`// packages/ui/src/styles.css
- --accent: #7c8cff;
+ --accent: #6366f1; /* WCAG AA 4.8:1 Contrast Ratio */
- --accent-grad: linear-gradient(120deg, #7c8cff, #b06bff);
+ --accent-grad: linear-gradient(135deg, #6366f1 0%, #8b5cf6 50%, #d946ef 100%);

✓ Automated Verification: npm run build (0 errors)
✓ Smoke Test Verification: npm run smoke (passed)`}</code>
              </pre>
            </div>
          )}
        </div>
      </section>

      {/* ---------- "KLASİK JIRA VS RELAY" KARŞILAŞTIRMA MATRİSİ ---------- */}
      <section style={{ margin: "70px 0" }}>
        <div style={{ textAlign: "center", marginBottom: 32 }}>
          <h2 style={{ fontSize: 28, fontWeight: 900, margin: "0 0 8px" }}>
            Eski Jira vs. Yeni Nesil Relay
          </h2>
          <p className="muted" style={{ fontSize: 16 }}>
            Neden klasik proje yönetim araçları AI çağında yetersiz kalıyor?
          </p>
        </div>

        <div className="card" style={{ padding: 0, overflow: "hidden", border: "1px solid var(--border-strong)" }}>
          <table className="kv" style={{ margin: 0 }}>
            <thead>
              <tr style={{ background: "rgba(255,255,255,0.03)" }}>
                <th style={{ padding: "14px 18px", textAlign: "left", fontSize: 14, color: "var(--muted)", width: "25%" }}>Özellik</th>
                <th style={{ padding: "14px 18px", textAlign: "left", fontSize: 14, color: "var(--err)", width: "37.5%" }}>✕ Geleneksel Jira</th>
                <th style={{ padding: "14px 18px", textAlign: "left", fontSize: 14, color: "var(--ok)", width: "37.5%" }}>✓ Relay Platformu</th>
              </tr>
            </thead>
            <tbody>
              {JIRA_VS_RELAY.map((row) => (
                <tr key={row.feature}>
                  <td style={{ padding: "14px 18px", fontWeight: 700, color: "var(--text)" }}>{row.feature}</td>
                  <td style={{ padding: "14px 18px", color: "var(--muted)" }}>{row.jira}</td>
                  <td style={{ padding: "14px 18px", color: "var(--text-secondary)", fontWeight: 600, background: "rgba(99, 102, 241, 0.04)" }}>{row.relay}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* ---------- ZERO-CONFIG QUICKSTART PROMPT GENERATOR ---------- */}
      <section className="settings-section status-card" style={{ margin: "60px 0", padding: 30 }}>
        <div style={{ textAlign: "center", marginBottom: 24 }}>
          <h2 style={{ fontSize: 28, fontWeight: 900, margin: "0 0 8px" }}>⚡ 60 Saniyede Ajanınıza Bağlayın</h2>
          <p className="muted" style={{ fontSize: 15 }}>Kullandığınız ajanı seçin, tek tıkla kopyalayın ve sohbetine yapıştırın.</p>
        </div>

        {/* Agent Tab Selector */}
        <div className="agent-grid" style={{ marginBottom: 24 }}>
          {AGENT_REGISTRY.map((a) => (
            <button
              key={a.id}
              className={`agent-tile${selectedAgent === a.id ? " selected" : ""}`}
              onClick={() => setSelectedAgent(a.id)}
            >
              {a.logoFile ? (
                <img className="agent-logo" src={a.logoFile} alt={a.name} />
              ) : (
                <span className="agent-icon">{a.icon}</span>
              )}
              <span className="agent-name">{a.name}</span>
            </button>
          ))}
        </div>

        {/* Copy-Ready Prompt Box */}
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(320px, 1fr))", gap: 16 }}>
          <div className="card" style={{ padding: 18 }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 8 }}>
              <strong style={{ fontSize: 14, color: "var(--text)" }}>1. {currentAgent.name} Kurulum Promptu</strong>
              <CopyButton text={quickPrompt} />
            </div>
            <p className="muted small" style={{ margin: "0 0 10px" }}>Ajan oturumuna yapıştırın; config dosyasını kendisi ekler:</p>
            <pre style={{ margin: 0, maxHeight: 180, overflow: "auto", background: "var(--bg-subtle)", padding: 12, borderRadius: "var(--r-s)" }}>
              <code>{quickPrompt}</code>
            </pre>
          </div>

          <div className="card" style={{ padding: 18 }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 8 }}>
              <strong style={{ fontSize: 14, color: "var(--text)" }}>2. Çalıştırma Komutu (`/relay`)</strong>
              <CopyButton text={relayRunPrompt} />
            </div>
            <p className="muted small" style={{ margin: "0 0 10px" }}>Ajanın görevleri planlayıp onaylı işleri uygulaması için:</p>
            <pre style={{ margin: 0, maxHeight: 180, overflow: "auto", background: "var(--bg-subtle)", padding: 12, borderRadius: "var(--r-s)" }}>
              <code>{relayRunPrompt}</code>
            </pre>
          </div>
        </div>
      </section>

      {/* ---------- FEATURES GRID ---------- */}
      <section style={{ margin: "70px 0" }}>
        <div style={{ textAlign: "center", marginBottom: 36 }}>
          <h2 style={{ fontSize: 28, fontWeight: 900, margin: "0 0 8px" }}>Neden Relay?</h2>
          <p className="muted" style={{ fontSize: 16 }}>Ajanlarınızı güvenli, öngörülebilir ve maliyetsiz bir şekilde orkestre edin.</p>
        </div>

        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(320px, 1fr))", gap: 18 }}>
          <div className="card" style={{ padding: 24 }}>
            <div style={{ fontSize: 28, marginBottom: 10 }}>🛡️</div>
            <h3 style={{ margin: "0 0 8px", fontSize: 17 }}>İnsan Onay Kapısı (Human-in-the-Loop)</h3>
            <p className="muted" style={{ margin: 0, fontSize: 13.5, lineHeight: 1.6 }}>
              Ajanlar kafasına göre kod yazamaz. Her iş önce detaylı bölümlü bir plan haline gelir; insan panodan onaylayana kadar kod değişikliği kilitli kalır.
            </p>
          </div>

          <div className="card" style={{ padding: 24 }}>
            <div style={{ fontSize: 28, marginBottom: 10 }}>🧠</div>
            <h3 style={{ margin: "0 0 8px", fontSize: 17 }}>Proje Hafızası (.relay/kb)</h3>
            <p className="muted" style={{ margin: 0, fontSize: 13.5, lineHeight: 1.6 }}>
              Codebase mimarisi, klasör haritası ve konvansiyonlar repodaki dokümanlarda yaşar. Ajanlar projeyi sıfırdan taramaz, sıcak başlar.
            </p>
          </div>

          <div className="card" style={{ padding: 24 }}>
            <div style={{ fontSize: 28, marginBottom: 10 }}>⚡</div>
            <h3 style={{ margin: "0 0 8px", fontSize: 17 }}>Sıfır Token İsrafı</h3>
            <p className="muted" style={{ margin: 0, fontSize: 13.5, lineHeight: 1.6 }}>
              Kompakt `overview` sayaçları ve tekil `next_action` paketleri ile context şişmez. Normal bir ajanın context'i kadar optimize çalışır.
            </p>
          </div>

          <div className="card" style={{ padding: 24 }}>
            <div style={{ fontSize: 28, marginBottom: 10 }}>🌐</div>
            <h3 style={{ margin: "0 0 8px", fontSize: 17 }}>Müşteri Feedback Portalı</h3>
            <p className="muted" style={{ margin: 0, fontSize: 13.5, lineHeight: 1.6 }}>
              Her proje için tek tıkla herkese açık bir geri bildirim linki oluşturun. Kullanıcılar veya ekibiniz doğrudan ekli görev düşsün.
            </p>
          </div>

          <div className="card" style={{ padding: 24 }}>
            <div style={{ fontSize: 28, marginBottom: 10 }}>🔄</div>
            <h3 style={{ margin: "0 0 8px", fontSize: 17 }}>Red & Revizyon Döngüsü</h3>
            <p className="muted" style={{ margin: 0, fontSize: 13.5, lineHeight: 1.6 }}>
              Beğenmediğiniz planı red sebebiyle geri gönderin. AI bu sebebi okuyup önceki planı revize eden yepyeni bir taslak sunar.
            </p>
          </div>

          <div className="card" style={{ padding: 24 }}>
            <div style={{ fontSize: 28, marginBottom: 10 }}>🔒</div>
            <h3 style={{ margin: "0 0 8px", fontSize: 17 }}>Supabase & RLS Güvenliği</h3>
            <p className="muted" style={{ margin: 0, fontSize: 13.5, lineHeight: 1.6 }}>
              Kişisel erişim anahtarları (PAT), Row Level Security (RLS) izolasyonu ve kurumsal PostgreSQL altyapısıyla verileriniz güvende.
            </p>
          </div>
        </div>
      </section>

      {/* ---------- BOTTOM CTA ---------- */}
      <section className="card" style={{ textAlign: "center", padding: "50px 24px", background: "linear-gradient(135deg, rgba(99,102,241,0.18), rgba(168,85,247,0.12))", border: "1px solid rgba(99,102,241,0.35)", borderRadius: "var(--r-l)", margin: "50px 0" }}>
        <h2 style={{ fontSize: 32, fontWeight: 900, margin: "0 0 12px" }}>Ajanlarınızı Yönetmeye Bugün Başlayın</h2>
        <p className="muted" style={{ margin: "0 auto 24px", maxWidth: 580, fontSize: 16 }}>
          Geliştirme hızınızı katlayın, kontrolü ve kod kalitesini asla elden bırakmayın.
        </p>
        <div style={{ display: "flex", justifyContent: "center", gap: 14 }}>
          {!session ? (
            <button className="btn primary big" onClick={() => navigate("register")}>
              🚀 Ücretsiz Hesap Oluştur
            </button>
          ) : (
            <button className="btn primary big" onClick={() => navigate("board")}>
              📋 Pano'yu Aç
            </button>
          )}
        </div>
      </section>
    </div>
  );
}
