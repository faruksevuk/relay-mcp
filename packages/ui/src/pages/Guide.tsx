import { useState, useEffect } from "react";
import { AGENT_REGISTRY } from "@relay/shared";
import { CopyButton } from "../components/Modal";
import { getSession } from "../session";
import { navigate } from "../router";
import { api } from "../api";
import type { Project } from "@relay/shared";
import { generateAllInOnePrompt } from "../utils/setupPrompts";

const COMMANDS = [
  {
    cmd: "/relay",
    desc: "Tam döngü: Plan bekleyen görevleri planlar, reddedilenleri revize eder, onaylı planları repoda uygular.",
    usage: "/relay",
    role: "Ana Orkestratör",
  },
  {
    cmd: "/relay-prepare",
    desc: "Mevcut repoyu Relay'e kaydeder ve .relay/kb proje hafızasını (overview, stack, structure) oluşturur.",
    usage: "/relay-prepare this",
    role: "Hafıza & Onboarding",
  },
  {
    cmd: "/relay-status",
    desc: "Projelerdeki açık görev, taslak plan ve onay durumlarını anlık özetler.",
    usage: "/relay-status",
    role: "Durum Raporu",
  },
  {
    cmd: "/relay-schedule",
    desc: "Zamanlanmış periyodik worker kuralları tanımlar.",
    usage: "/relay-schedule every day at 10am, 6pm",
    role: "Zamanlayıcı",
  },
  {
    cmd: "/relay-model",
    desc: "Planlama ve uygulama aşamalarına farklı modeller atar (örn: planner=opus, apply=codex).",
    usage: "/relay-model planner opus · /relay-model apply codex",
    role: "Model Yönlendirme",
  },
];

const PLAYBOOKS = [
  {
    title: "1. Müşteriden veya Ekipten Feedback Geldiğinde",
    desc: "Müşterinizin attığı hata mesajını, isteği veya ekran görüntüsünü panoya '+ Yeni Görev' olarak ekleyin (veya Müşteri Portalı linkini paylaşın).",
    action: "Panodan Görev Ekle",
    tip: "Ajan görsel ekleri otomatik olarak okur ve mimari analize dönüştürür.",
  },
  {
    title: "2. Ajanın Planını İnceleme & Onaylama",
    desc: "Ajan 'submit_plan' ile bölümlü bir plan sunar. Pano üzerinden 'İnceleme Bekleyenler' sütunundaki kartı açın. Çözüm yaklaşımını, etkilenecek dosyaları ve riskleri kontrol edin.",
    action: "Onayla (Approve) veya Reddet (+Sebep)",
    tip: "Beğenmediğinizde red gerekçesi yazın; AI bu gerekçeyi okuyup revize plan sunar.",
  },
  {
    title: "3. Onaylanan Planın Uygulanması",
    desc: "Onay verdiğiniz an, Cursor veya Claude Code 'claim_task' ile işi kilitler, repoda kod değişikliğini yapar, testlerini koşar ve 'done' olarak raporlar.",
    action: "Sonuç Raporunu İncele",
    tip: "Ajanlar aynı anda birden fazla projede paralel olarak birbirini ezmeden çalışabilir.",
  },
];

const MCP_TOOLS = [
  { name: "overview", desc: "Tüm projelerdeki açık iş, plan ve onay durumlarının kompakt sayaçlarını döner (minimum token)." },
  { name: "list_tasks", desc: "Projedeki görevleri ve gömülü repo yollarını listeler." },
  { name: "analyze_task", desc: "Ham görev açıklamalarını ve ekran görüntülerini analiz edip zenginleştirir." },
  { name: "submit_plan", desc: "Bölümlü çözüm planını insan onayına (Draft) sunar." },
  { name: "claim_task", desc: "Yalnızca insan tarafından onaylanmış planları geliştirmek üzere kilitler ve üstlenir." },
  { name: "report_result", desc: "Uygulama sonucunu, değişen dosyaları ve test çıktılarını panoya bildirir." },
  { name: "kb_onboard", desc: "Repoyu inceleyerek .relay/kb proje hafızasını sıfırdan oluşturur." },
  { name: "kb_put", desc: "Proje mimari ve teknoloji dokümanlarını günceller." },
];

export function Guide() {
  const session = getSession();
  const [activeTab, setActiveTab] = useState<"quickstart" | "playbook" | "commands" | "tools">("quickstart");
  const [selectedAgent, setSelectedAgent] = useState("antigravity");
  const [projects, setProjects] = useState<Project[]>([]);
  const [activeApiKey, setActiveApiKey] = useState<string>(() => localStorage.getItem("relay_active_key") ?? "");

  useEffect(() => {
    api.projects().then(setProjects).catch(() => {});
    if (session) {
      api.keys().then((keys) => {
        if (keys.length > 0 && !activeApiKey) {
          // Mevcut anahtarlar var ama secret görünmüyor, yeni bir tane oluşturmayı öner
        }
      }).catch(() => {});
    }
  }, [session, activeApiKey]);

  const generateQuickKey = () => {
    api.createKey("Hızlı Kurulum Anahtarı").then((res) => {
      if (!res.key) return;
      setActiveApiKey(res.key);
      localStorage.setItem("relay_active_key", res.key);
    }).catch((e) => alert("Anahtar oluşturulamadı: " + e));
  };

  const agent = AGENT_REGISTRY.find((a) => a.id === selectedAgent) ?? AGENT_REGISTRY[0];
  const allInOnePrompt = generateAllInOnePrompt(agent, activeApiKey);

  return (
    <div className="page wide">
      <div className="page-head">
        <div>
          <h1>📖 Kullanım & Kurulum Rehberi</h1>
          <p className="muted">
            Relay yaşam döngüsü, ajan kurulumları, /relay komutu ve MCP araç seti.
          </p>
        </div>
      </div>

      {/* ---- GİRİŞ YAPMIŞ KULLANICI ONBOARDING CHECKLIST ---- */}
      {session && (
        <div className="card" style={{ padding: 22, marginBottom: 28, background: "linear-gradient(135deg, rgba(99,102,241,0.12), rgba(168,85,247,0.08))", border: "1px solid rgba(99,102,241,0.3)" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 14 }}>
            <div>
              <strong style={{ fontSize: 16, color: "var(--text)" }}>🚀 Başlangıç Durumunuz</strong>
              <span className="muted small" style={{ display: "block", marginTop: 2 }}>
                Hesap: <strong>{session?.user?.email ?? "Aktif Kullanıcı"}</strong>
              </span>
            </div>
            <span className="badge b-approved">✓ Oturum Aktif</span>
          </div>

          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: 12 }}>
            <div className="card" style={{ padding: 12, background: "var(--card)", border: "1px solid var(--border)" }}>
              <span style={{ fontSize: 18, marginRight: 6 }}>1️⃣</span>
              <strong>Projeler ({projects.length})</strong>
              <p className="muted small" style={{ margin: "4px 0 8px" }}>
                {projects.length > 0 ? "Projeleriniz tanımlı." : "Henüz bir repo eklenmedi."}
              </p>
              <button className="btn small ghost" onClick={() => navigate("projects")}>
                {projects.length > 0 ? "Projeleri Yönet" : "+ Proje Ekle"}
              </button>
            </div>

            <div className="card" style={{ padding: 12, background: "var(--card)", border: "1px solid var(--border)" }}>
              <span style={{ fontSize: 18, marginRight: 6 }}>2️⃣</span>
              <strong>API Anahtarı ({activeApiKey ? "✓ Hazır" : "Gerekli"})</strong>
              <p className="muted small" style={{ margin: "4px 0 8px" }}>
                {activeApiKey ? "Ajan kurulumuna gömüldü." : "Ajanınızın bağlanması için anahtar üretin."}
              </p>
              {!activeApiKey ? (
                <button className="btn small primary" onClick={generateQuickKey}>
                  ⚡ Tek Tıkla Anahtar Üret
                </button>
              ) : (
                <button className="btn small ghost" onClick={() => navigate("settings")}>
                  Anahtarları Yönet
                </button>
              )}
            </div>

            <div className="card" style={{ padding: 12, background: "var(--card)", border: "1px solid var(--border)" }}>
              <span style={{ fontSize: 18, marginRight: 6 }}>3️⃣</span>
              <strong>Pano & Onay</strong>
              <p className="muted small" style={{ margin: "4px 0 8px" }}>
                Görevleri inceleyin, tek tıkla onaylayın.
              </p>
              <button className="btn small primary" onClick={() => navigate("board")}>
                Pano'yu Aç
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ---- SEKME BUTONLARI ---- */}
      <div style={{ display: "flex", gap: 8, marginBottom: 24, borderBottom: "1px solid var(--border)", paddingBottom: 12, flexWrap: "wrap" }}>
        <button
          className={`btn small ${activeTab === "quickstart" ? "primary" : "ghost"}`}
          onClick={() => setActiveTab("quickstart")}
        >
          ⚡ Hepsi-Bir-Arada Kurulum (MCP + /relay)
        </button>
        <button
          className={`btn small ${activeTab === "playbook" ? "primary" : "ghost"}`}
          onClick={() => setActiveTab("playbook")}
        >
          💡 Örnek Senaryolar & Akış
        </button>
        <button
          className={`btn small ${activeTab === "commands" ? "primary" : "ghost"}`}
          onClick={() => setActiveTab("commands")}
        >
          ⌨️ Komut Referansı (`/relay`)
        </button>
        <button
          className={`btn small ${activeTab === "tools" ? "primary" : "ghost"}`}
          onClick={() => setActiveTab("tools")}
        >
          🛠️ 14 MCP Aracı
        </button>
      </div>

      {/* ---- SEKME 1: HIZLI KURULUM ---- */}
      {activeTab === "quickstart" && (
        <div>
          <div className="card" style={{ padding: 24, marginBottom: 24 }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12, flexWrap: "wrap", gap: 10 }}>
              <div>
                <h2 style={{ fontSize: 20, margin: "0 0 4px" }}>Ajanını Seç, Tek Promptla Kur</h2>
                <p className="muted small" style={{ margin: 0 }}>
                  Aşağıdaki prompt hem MCP sunucusunu ekler hem de <code>/relay</code> komutunu/skill dosyasını ajanınıza otomatik kurar.
                </p>
              </div>
              {!activeApiKey && session && (
                <button className="btn primary small" onClick={generateQuickKey}>
                  ⚡ Promptu Gerçek API Anahtarınla Doldur
                </button>
              )}
            </div>

            <div className="agent-grid" style={{ marginBottom: 20 }}>
              {AGENT_REGISTRY.map((a) => (
                <button
                  key={a.id}
                  className={`agent-tile${selectedAgent === a.id ? " selected" : ""}`}
                  onClick={() => setSelectedAgent(a.id)}
                >
                  {a.logoFile && <img className="agent-logo" src={a.logoFile} alt={a.name} />}
                  <span className="agent-name">{a.name}</span>
                </button>
              ))}
            </div>

            <div className="card" style={{ padding: 20, background: "var(--panel)", border: "1px solid var(--border-strong)" }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 10 }}>
                <div>
                  <strong style={{ fontSize: 14, color: "var(--accent-light)" }}>
                    ✨ {agent.name} İçin Tek Tıkla Kurulum Promptu (MCP + /relay)
                  </strong>
                  <p className="muted small" style={{ margin: "2px 0 0" }}>
                    Ajan sohbetine yapıştırın; ajan MCP ayarını yapar, <code>/relay</code> kuralını oluşturur ve bağlantıyı doğrular:
                  </p>
                </div>
                <CopyButton text={allInOnePrompt} />
              </div>
              <pre style={{ margin: 0, maxHeight: 260, overflow: "auto", background: "var(--bg-subtle)", padding: 14, borderRadius: "var(--r-s)" }}>
                <code>{allInOnePrompt}</code>
              </pre>
            </div>
          </div>
        </div>
      )}

      {/* ---- SEKME 2: ÖRNEK SENARYOLAR ---- */}
      {activeTab === "playbook" && (
        <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
          {PLAYBOOKS.map((p, i) => (
            <div key={p.title} className="card" style={{ padding: 22 }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: 8 }}>
                <h3 style={{ margin: 0, fontSize: 16, color: "var(--text)" }}>{p.title}</h3>
                <span className="badge b-draft">{p.action}</span>
              </div>
              <p className="muted" style={{ margin: "0 0 12px", lineHeight: 1.6, fontSize: 14 }}>{p.desc}</p>
              <div style={{ padding: "8px 12px", background: "rgba(99,102,241,0.08)", borderRadius: "var(--r-s)", border: "1px solid rgba(99,102,241,0.2)", fontSize: 12.5, color: "var(--accent-light)" }}>
                💡 <strong>İpucu:</strong> {p.tip}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* ---- SEKME 3: KOMUT REFERANSI ---- */}
      {activeTab === "commands" && (
        <div className="cards">
          {COMMANDS.map((c) => (
            <div key={c.cmd} className="card" style={{ padding: 20 }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 8 }}>
                <code className="mono" style={{ fontSize: 15, fontWeight: 700, color: "var(--accent-light)" }}>{c.cmd}</code>
                <span className="badge b-new">{c.role}</span>
              </div>
              <p style={{ margin: "0 0 10px", fontSize: 14 }}>{c.desc}</p>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", background: "var(--bg-subtle)", padding: "8px 12px", borderRadius: "var(--r-s)" }}>
                <code className="mono small">{c.usage}</code>
                <CopyButton text={c.usage} />
              </div>
            </div>
          ))}
        </div>
      )}

      {/* ---- SEKME 4: 14 MCP ARACI ---- */}
      {activeTab === "tools" && (
        <div className="card" style={{ padding: 20 }}>
          <h2 style={{ fontSize: 18, margin: "0 0 12px" }}>MCP Araç Seti (14 Araç)</h2>
          <p className="muted" style={{ margin: "0 0 16px" }}>
            Ajanınız Relay'e bağlandığında aşağıdaki hafif ve optimize araçları otomatik olarak çağırır:
          </p>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(280px, 1fr))", gap: 12 }}>
            {MCP_TOOLS.map((t) => (
              <div key={t.name} style={{ padding: 14, background: "var(--bg-subtle)", border: "1px solid var(--border)", borderRadius: "var(--r-s)" }}>
                <code className="mono" style={{ fontSize: 13, color: "var(--accent-light)" }}>{t.name}</code>
                <p className="muted small" style={{ margin: "6px 0 0", lineHeight: 1.5 }}>{t.desc}</p>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
