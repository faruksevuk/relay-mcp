import { useState } from "react";
import { AGENT_REGISTRY } from "@relay/shared";
import { CopyButton } from "../components/Modal";

const COMMANDS = [
  {
    cmd: "/relay",
    what: "Tüm akışı baştan sona koşturur: plan bekleyen görevleri planlatır, reddedilenleri revize ettirir, onaylanmışları repoda uygular.",
    example: "/relay",
    note: "İşi olan her proje için ayrı worker açar (paralel). İnsan onayı olmayan hiçbir işe başlamaz.",
  },
  {
    cmd: "/relay-prepare",
    what: "Mevcut repoyu Relay'e tanıtır ve .relay/kb proje hafızasını (overview, stack, structure vb.) otomatik oluşturur.",
    example: "/relay-prepare this",
    note: "'this' = bulunduğunuz klasör. Repo'yu haritalandırarak sonraki ajanların sıcak başlamasını sağlar.",
  },
  {
    cmd: "/relay-status",
    what: "Sadece durum raporu verir; hiçbir dosya veya plan değiştirmez.",
    example: "/relay-status",
    note: "Projelerdeki açık görev, taslak plan ve onaylı iş sayaçlarını listeler.",
  },
  {
    cmd: "/relay-schedule",
    what: "Zamanlanmış periyodik çalışma kuralları tanımlar.",
    example: "/relay-schedule every day at 10am, 6pm",
    note: "Tetiklendiğinde arka planda işi olan projeler için paralel worker döngüsü başlatır.",
  },
  {
    cmd: "/relay-model",
    what: "Planlama (planner) ve uygulama (apply) aşamalarına farklı model/ajan atar.",
    example: "/relay-model planner opus · /relay-model apply codex · /relay-model clear",
    note: "Örn. Planlamayı güçlü bir akıl modeline, kodlamayı hızlı bir modele devredebilirsiniz.",
  },
];

export function Guide() {
  const [selectedAgent, setSelectedAgent] = useState("cursor");
  const agent = AGENT_REGISTRY.find((a) => a.id === selectedAgent) ?? AGENT_REGISTRY[0];

  const cloudMcpConfig = JSON.stringify(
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

  return (
    <div className="page">
      <div className="page-head">
        <div>
          <h1>📖 Relay Kullanım & Kurulum Rehberi</h1>
          <p className="muted">Geri bildirimden çalışan koda giden tam döngü, MCP kurulumu ve komut referansı.</p>
        </div>
      </div>

      {/* ---- 1. ADIM ADIM ÇALIŞMA MANTIĞI ---- */}
      <section className="settings-section">
        <h2>1. Çalışma Mantığı (4 Adımlı Yaşam Döngüsü)</h2>
        <div className="flow-grid" style={{ gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", marginTop: 12 }}>
          <div className="flow-card">
            <span className="flow-step">1</span>
            <h3>Ham Feedback</h3>
            <p>Müşteri portalından veya panodan gelen hata, öneri ve ekran görüntüleri ham görev olarak Relay'e kaydedilir.</p>
          </div>
          <div className="flow-card">
            <span className="flow-step">2</span>
            <h3>AI Planlama</h3>
            <p>Ajan proje hafızasını (.relay/kb) okur, kod tabanını inceler ve bölümlü taslak plan (submit_plan) sunar.</p>
          </div>
          <div className="flow-card">
            <span className="flow-step">3</span>
            <h3>İnsan Onayı</h3>
            <p>Yönetici panodan planı onaylar, düzenler veya red sebebi belirterek AI'dan yeni revizyon ister.</p>
          </div>
          <div className="flow-card">
            <span className="flow-step">4</span>
            <h3>Kod Uygulaması</h3>
            <p>Onaylanan planı ajan claim_task ile üstlenir, repoda kodu yazar, test eder ve sonucu panoya raporlar.</p>
          </div>
        </div>
      </section>

      {/* ---- 2. KURULUM SEÇENEKLERİ ---- */}
      <section className="settings-section">
        <h2>2. Ajanınıza Relay MCP Ekleyin</h2>
        <p className="muted">
          Ajanınızı ister <strong>Bulut MCP (relay-mcp.com)</strong> üzerinden bağlayın, ister <strong>Lokal stdio</strong> ile çalıştırın.
        </p>

        {/* Agent Picker */}
        <div className="agent-grid" style={{ margin: "16px 0" }}>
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

        {/* Config box */}
        <div className="card" style={{ padding: 18 }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 8 }}>
            <strong>{agent.name} Yapılandırma Dosyası ({agent.mcpConfigPath})</strong>
            <CopyButton text={cloudMcpConfig} />
          </div>
          <p className="muted small" style={{ margin: "0 0 10px" }}>
            Ayarlar $\rightarrow$ API Anahtarları bölümünden bir anahtar (rk_...) oluşturup aşağıdaki config'e ekleyin:
          </p>
          <pre style={{ margin: 0, overflow: "auto" }}>
            <code>{cloudMcpConfig}</code>
          </pre>
        </div>
      </section>

      {/* ---- 3. KOMUTLAR ---- */}
      <section className="settings-section">
        <h2>3. Komut Referansı</h2>
        <div className="cards" style={{ marginTop: 12 }}>
          {COMMANDS.map((c) => (
            <article key={c.cmd} className="card" style={{ padding: 16 }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                <code className="mono" style={{ fontSize: 14, fontWeight: 700, color: "var(--accent)" }}>{c.cmd}</code>
                <span className="muted small mono">{c.example}</span>
              </div>
              <p style={{ margin: "8px 0 6px", fontSize: 13.5 }}>{c.what}</p>
              <p className="hint" style={{ margin: 0 }}>{c.note}</p>
            </article>
          ))}
        </div>
      </section>

      {/* ---- 4. GÜVENLİK VE PROTOKOL KURALLARI ---- */}
      <section className="settings-section">
        <h2>4. Temel İlkeler ve Güvenlik Kuralları</h2>
        <table className="kv" style={{ marginTop: 10 }}>
          <tbody>
            <tr>
              <td style={{ width: 220, fontWeight: 600 }}>İnsan Onay Kapısı</td>
              <td>Bir plan insan tarafından onaylanmadan hiçbir ajan claim_task çağıramaz; protokol seviyesinde engellenmiştir.</td>
            </tr>
            <tr>
              <td style={{ fontWeight: 600 }}>1 Proje = 1 Ajan Kuralı</td>
              <td>Aynı projede çalışan birden fazla ajan birbirinin kodunu ezmesin diye projeler TTL'li kilit ile izole edilir.</td>
            </tr>
            <tr>
              <td style={{ fontWeight: 600 }}>Doğrulama Sözleşmesi</td>
              <td>"Hafızada yok ≠ kodda yok". Ajan plan sunmadan önce etkilenecek tüm dosyaları koddan bizzat doğrulamak zorundadır.</td>
            </tr>
            <tr>
              <td style={{ fontWeight: 600 }}>Revizyon & Red Döngüsü</td>
              <td>Reddedilen planın gerekçesi AI'a iletilir ve ajan supersedesPlanId ile bu gerekçeyi çözen yeni bir taslak sunar.</td>
            </tr>
          </tbody>
        </table>
      </section>
    </div>
  );
}
