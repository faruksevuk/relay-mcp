import { useEffect, useState } from "react";
import { CopyButton } from "../components/Modal";
import { useT } from "../i18n";

export function Schedule() {
  const [t] = useT();
  const [schedules, setSchedules] = useState<{ id: string; raw: string; days: number[]; times: string[] }[]>([]);
  const [triggers, setTriggers] = useState<{ feedbackAdded?: boolean }>({});
  const [schedErr, setSchedErr] = useState<string | null>(null);
  const [schedDays, setSchedDays] = useState<number[]>([1, 2, 3, 4, 5]);
  const [schedTimes, setSchedTimes] = useState<string[]>(["09:00", "18:00"]);
  const [scheduleRaw, setScheduleRaw] = useState("");
  const normTime = (h: number) => `${String(h).padStart(2, "0")}:00`;

  const load = () => {
    fetch("/api/config")
      .then((r) => (r.ok ? r.json() : null))
      .then((cfg) => {
        if (!cfg) return;
        setSchedules(cfg.schedules ?? []);
        setTriggers(cfg.triggers ?? {});
      })
      .catch(() => {});
  };

  useEffect(() => {
    load();
  }, []);

  const addSchedule = (rawString?: string) => {
    const dayNames = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"];
    const raw = rawString || `${schedDays.map((d) => dayNames[d]).join(",")} at ${schedTimes.join(", ")}`;
    fetch("/api/schedules", {
      method: "POST",
      headers: { "Content-Type": "application/json; charset=utf-8" },
      body: JSON.stringify({ raw }),
    })
      .then(async (r) => {
        if (!r.ok) throw new Error(await r.text());
        setSchedErr(null);
        setScheduleRaw("");
        load();
      })
      .catch((e) => setSchedErr(String(e)));
  };

  const applyPreset = (preset: "weekdays" | "hourly" | "daily") => {
    if (preset === "weekdays") {
      setSchedDays([1, 2, 3, 4, 5]);
      setSchedTimes(["09:00", "18:00"]);
    } else if (preset === "daily") {
      setSchedDays([0, 1, 2, 3, 4, 5, 6]);
      setSchedTimes(["10:00", "14:00", "18:00"]);
    } else if (preset === "hourly") {
      setSchedDays([0, 1, 2, 3, 4, 5, 6]);
      setSchedTimes(["09:00", "11:00", "13:00", "15:00", "17:00", "19:00"]);
    }
  };

  return (
    <div className="page">
      <div className="page-head">
        <div>
          <h1>⏱️ Zamanlanmış Çalışma & Otomasyon</h1>
          <p className="muted">
            Relay arka planda belirli aralıklarla veya yeni feedback düştüğünde bağımsız worker'lar başlatır.
          </p>
        </div>
      </div>

      {/* ---- ANLIK TETİKLEYİCİLER ---- */}
      <section className="settings-section">
        <h2>Olay Bazlı Tetikleyiciler (Triggers)</h2>
        <div
          className="card"
          style={{
            marginTop: 12,
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            cursor: "pointer",
            background: triggers.feedbackAdded ? "rgba(16, 185, 129, 0.08)" : "var(--card)",
            border: triggers.feedbackAdded ? "1px solid rgba(16, 185, 129, 0.35)" : "1px solid var(--border)",
          }}
          onClick={() => {
            const next = !(triggers.feedbackAdded ?? false);
            setTriggers({ feedbackAdded: next });
            fetch("/api/config/triggers", {
              method: "PUT",
              headers: { "Content-Type": "application/json; charset=utf-8" },
              body: JSON.stringify({ feedbackAdded: next }),
            });
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
            <span className={`badge ${triggers.feedbackAdded ? "b-done" : "b-draft"}`} style={{ fontSize: 12 }}>
              {triggers.feedbackAdded ? "✓ AKTİF" : "KAPALI"}
            </span>
            <div>
              <strong style={{ fontSize: 14 }}>Feedback gelir gelmez otomatik planla</strong>
              <p className="muted small" style={{ margin: "2px 0 0" }}>
                Yeni bir görev veya müşteri geri bildirimi düştüğünde 5 saniye içinde planlama dalgası tetiklenir.
              </p>
            </div>
          </div>
          <button className="btn small ghost">{triggers.feedbackAdded ? "Kapat" : "Aç"}</button>
        </div>
      </section>

      {/* ---- ZAMANLAMA OLUŞTURUCU ---- */}
      <section className="settings-section">
        <h2>Periyodik Zamanlayıcı Oluştur</h2>
        <p className="muted">Aşağıdaki görsel seçici veya hızlı şablonlarla çalışma takviminizi belirleyin.</p>

        {/* Hızlı Şablonlar */}
        <div style={{ display: "flex", gap: 8, margin: "14px 0", flexWrap: "wrap" }}>
          <span className="muted small" style={{ alignSelf: "center", marginRight: 4 }}>Hızlı Şablonlar:</span>
          <button className="btn small ghost" onClick={() => applyPreset("weekdays")}>
            📅 Hafta İçi (09:00 & 18:00)
          </button>
          <button className="btn small ghost" onClick={() => applyPreset("daily")}>
            ☀️ Her Gün (10:00, 14:00, 18:00)
          </button>
          <button className="btn small ghost" onClick={() => applyPreset("hourly")}>
            ⏰ 2 Saatte Bir
          </button>
        </div>

        {/* Günler */}
        <div className="card" style={{ padding: 20 }}>
          <strong style={{ display: "block", fontSize: 13, marginBottom: 8, color: "var(--text)" }}>1. Günleri Seçin</strong>
          <div className="sched-days" style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 16 }}>
            {["Paz", "Pzt", "Sal", "Çar", "Per", "Cum", "Cmt"].map((label, day) => {
              const on = schedDays.includes(day);
              return (
                <button
                  key={day}
                  type="button"
                  className={`btn small ${on ? "primary" : "ghost"}`}
                  style={{ minWidth: 50 }}
                  onClick={() =>
                    setSchedDays(on ? schedDays.filter((d) => d !== day) : [...schedDays, day])
                  }
                >
                  {label}
                </button>
              );
            })}
            <button
              type="button"
              className="btn small ghost"
              onClick={() => setSchedDays(schedDays.length === 7 ? [] : [0, 1, 2, 3, 4, 5, 6])}
            >
              {schedDays.length === 7 ? "Seçimi Temizle" : "Her Gün"}
            </button>
          </div>

          {/* Saatler */}
          <strong style={{ display: "block", fontSize: 13, marginBottom: 8, color: "var(--text)" }}>2. Saatleri Seçin</strong>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(68px, 1fr))", gap: 6, marginBottom: 18 }}>
            {Array.from({ length: 24 }, (_, h) => normTime(h)).map((tm) => {
              const on = schedTimes.includes(tm);
              return (
                <button
                  key={tm}
                  type="button"
                  className={`btn small ${on ? "primary" : "ghost"}`}
                  onClick={() =>
                    setSchedTimes(on ? schedTimes.filter((x) => x !== tm) : [...schedTimes, tm].sort())
                  }
                >
                  {tm}
                </button>
              );
            })}
          </div>

          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", borderTop: "1px solid var(--border)", paddingTop: 14 }}>
            <span className="muted small">
              Seçilen: <strong>{schedDays.length} gün</strong> · <strong>{schedTimes.length} saat</strong>
            </span>
            <button
              className="btn primary"
              disabled={schedDays.length === 0 || schedTimes.length === 0}
              onClick={() => addSchedule()}
            >
              + Zamanlamayı Kaydet & Başlat
            </button>
          </div>
        </div>

        {/* Serbest Cron / CLI */}
        <details style={{ marginTop: 14 }}>
          <summary className="muted small" style={{ cursor: "pointer" }}>İleri Düzey: Serbest Metin / Cron Girişi</summary>
          <div style={{ display: "flex", gap: 8, marginTop: 10 }}>
            <input
              style={{ flex: 1 }}
              value={scheduleRaw}
              onChange={(e) => setScheduleRaw(e.target.value)}
              placeholder="örn: every day at 10am, 6pm"
            />
            <button
              className="btn primary small"
              disabled={!scheduleRaw}
              onClick={() => addSchedule(scheduleRaw)}
            >
              Ekle
            </button>
          </div>
        </details>

        {schedErr && <div className="error-banner" style={{ marginTop: 12 }}>{schedErr}</div>}
      </section>

      {/* ---- AKTİF ZAMANLAMALAR LİSTESİ ---- */}
      <section className="settings-section">
        <h2>Aktif Zamanlama Kuralları ({schedules.length})</h2>
        {schedules.length === 0 ? (
          <div className="card" style={{ padding: 24, textAlign: "center" }}>
            <p className="muted" style={{ margin: 0 }}>Henüz tanımlı bir zamanlama kuralı yok.</p>
          </div>
        ) : (
          <div className="cards" style={{ marginTop: 12 }}>
            {schedules.map((s) => (
              <div key={s.id} className="card" style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                <div>
                  <span className="mono" style={{ fontSize: 14, fontWeight: 700, color: "var(--accent-light)" }}>
                    {s.raw}
                  </span>
                  <p className="muted small mono" style={{ margin: "4px 0 0" }}>
                    Günler: {s.days.join(", ")} · Saatler: {s.times.join(", ")}
                  </p>
                </div>
                <button
                  className="btn small danger"
                  onClick={() =>
                    void fetch(`/api/schedules/${s.id}`, { method: "DELETE" }).then(() =>
                      setSchedules((prev) => prev.filter((x) => x.id !== s.id))
                    )
                  }
                >
                  Kaldır
                </button>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
