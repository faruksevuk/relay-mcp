import { AGENT_REGISTRY } from "@relay/shared";

const COMMANDS = [
  {
    cmd: "/relay",
    what: "Tüm akışı koşturur: plan bekleyen görevleri planlatır, reddedilenleri yeniden planlar, onaylıları uygular.",
    example: "/relay",
    note: "İşi olan her proje için ayrı worker açar (paralel). Onaysız işe asla başlamaz.",
  },
  {
    cmd: "/relay-prepare",
    what: "Projeyi Relay'e kaydeder ve hafızasını (.relay/kb) oluşturur.",
    example: "/relay-prepare this",
    note: "'this' = bulunduğun klasör. Argümansız: hafızası boş tüm projeleri hazırlar.",
  },
  {
    cmd: "/relay-status",
    what: "Sadece durum raporu verir; hiçbir işlem yapmaz.",
    example: "/relay-status",
    note: "Proje başına görev/plan sayaçları + rol atamaları.",
  },
  {
    cmd: "/relay-schedule",
    what: "/relay'i zamanlar; tetiklenince işi olan projeler için paralel worker'lar başlar.",
    example: "/relay-schedule every day at 10am, 6pm",
    note: "Yönetim paneli: Ayarlar → Zamanlama. Sunucu açık olduğu sürece çalışır.",
  },
  {
    cmd: "/relay-model",
    what: "Planner ve apply dalgalarına farklı ajan/model atar.",
    example: "/relay-model planner opus · /relay-model apply codex gpt-5-mini · /relay-model clear",
    note: "Atama yoksa /relay'i yazdığın CLI ve model her şeyi yapar.",
  },
];

const STEPS = [
  { n: 1, t: "Projeyi tanıt", d: "Projeler sayfasından ad + lokal repo yolu gir. Ya da CLI'da: /relay-prepare this" },
  { n: 2, t: "Hafızayı oluştur", d: "/relay-prepare ile ajan repo'yu gezsin: overview, stack, structure (klasör haritası), screens, flows dokümanları yazılsın." },
  { n: 3, t: "Ajanını bağla", d: "Ayarlar → ajanını seç → MCP config'i kopyala. Artık o oturumda /relay çalışır." },
  { n: 4, t: "Feedback düş", d: "Panodan '+ Yeni Görev': müşterinin dediği olduğu gibi. Ekran görüntüsü/PDF de ekleyebilirsin." },
  { n: 5, t: "Planlat", d: "Ajana '/relay' veya 'yeni görevleri planla'. Taslak İnceleme sütununa düşer." },
  { n: 6, t: "Karar ver", d: "Düzenle · Onayla · Reddet(+sebep → AI yeni taslak üretir)." },
  { n: 7, t: "Uygula", d: "Onaylı planı agent claim eder, repoPath'te uygular; sonuç + değişen dosyalar Tamamlananlar'a düşer." },
];

const RULES = [
  ["Onay kapısı", "Plan insan tarafından onaylanmadan claim edilemez — bu protokol seviyesinde zorunlu, istisna yok."],
  ["1 proje = 1 agent", "Paralel worker'lar proje bazında açılır; aynı projede iki agent birden koşmaz (TTL'li kilit var)."],
  ["KB = hız, kod = gerçek", ".relay/kb klasörü klasör haritası ve bağlam taşır; ama ajan plan öncesi etkilenen her dosyayı koddan teyit eder (Doğrulama bölümü zorunlu)."],
  ["Ekler nasıl yorumlanır?", "Görseller diske yazılır; ajan mutlak yoldan Read ile doğrudan açar. Çıkarımı bir kez analyze_task'e yazar — sonraki aşamalar görseli yeniden açmaz."],
  ["Red döngüsü", "Red sebebini ajan okur, supersedesPlanId ile YENİ taslak üretir; eski sürüm arşivde kalır."],
];

export function Guide() {
  return (
    <div className="page">
      <div className="page-head">
        <div>
          <h1>Rehber</h1>
          <p className="muted">Feedback'ten uygulamaya giden yol — kavramlar, komutlar, kurallar.</p>
        </div>
      </div>

      {/* ---- akış ---- */}
      <section className="settings-section">
        <h2>Nasıl çalışır?</h2>
        <div className="flow-grid" style={{ gridTemplateColumns: "repeat(3, 1fr)" }}>
          {[
            ["Feedback", "Müşteri/memur ne dediyse ham haliyle görev olur (+ ekler)"],
            ["AI Planı", "Ajan projenin hafızasından beslenip bölümlü plan üretir"],
            ["Senin Onayın", "Düzenle / Reddet(+sebep) / Onayla — kapı burada"],
            ["AI Uygulaması", "Onaylı plan ilgili repoda uygulanır, sonuç panoya düşer"],
          ].map(([t, d]) => (
            <div key={t} className="flow-card">
              <h3 style={{ margin: "0 0 6px" }}>{t}</h3>
              <p>{d}</p>
            </div>
          ))}
        </div>
      </section>

      {/* ---- adim adim ---- */}
      <section className="settings-section">
        <h2>İlk kurulum — sırayla</h2>
        <div className="cards" style={{ marginTop: 10 }}>
          {STEPS.map((s) => (
            <div key={s.n} className="card">
              <span className="flow-step">{s.n}</span>{" "}
              <strong>{s.t}</strong>
              <p className="muted small" style={{ margin: "4px 0 0" }}>{s.d}</p>
            </div>
          ))}
        </div>
      </section>

      {/* ---- komutlar ---- */}
      <section className="settings-section">
        <h2>Komut referansı</h2>
        <div className="cards" style={{ marginTop: 10 }}>
          {COMMANDS.map((c) => (
            <article key={c.cmd} className="card">
              <code className="mono" style={{ fontSize: 14 }}>{c.cmd}</code>
              <p style={{ margin: "6px 0" }}>{c.what}</p>
              <p className="muted small mono">örn: {c.example}</p>
              <p className="hint">{c.note}</p>
            </article>
          ))}
        </div>
        <p className="hint" style={{ marginTop: 10 }}>
          Komut dosyaları <code>commands/</code> altında; hangi ajana nasıl kopyalanacağı{" "}
          <a href="#/settings">Ayarlar → ajan detayı</a>'nda.
        </p>
      </section>

      {/* ---- kurallar ---- */}
      <section className="settings-section">
        <h2>Bilmen gereken kurallar</h2>
        <table className="kv" style={{ marginTop: 8 }}>
          <tbody>
            {RULES.map(([k, v]) => (
              <tr key={k}>
                <td style={{ width: 180 }}>{k}</td>
                <td>{v}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      {/* ---- ajanlar ---- */}
      <section className="settings-section">
        <h2>Desteklenen ajanlar</h2>
        <div className="landing-logos" style={{ marginTop: 8 }}>
          {AGENT_REGISTRY.filter((a) => a.logoFile).map((a) => (
            <img key={a.id} src={a.logoFile} alt={a.name} title={a.name} />
          ))}
        </div>
        <p className="hint" style={{ marginTop: 8 }}>
          Kurulumları için <a href="#/settings">Ayarlar</a>.
        </p>
      </section>
    </div>
  );
}
