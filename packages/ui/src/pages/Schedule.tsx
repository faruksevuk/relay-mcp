import { useEffect, useState } from "react";
import { useT } from "../i18n";
import { toast } from "../components/Toast";
import { IconClock, IconPlus, IconTrash } from "../components/icons";

interface ScheduleRow { id: string; raw: string; days: number[]; times: string[] }
const DAY_LABELS = ["Pzt", "Sal", "Çar", "Per", "Cum", "Cmt", "Paz"];

export function Schedule() {
  const [t] = useT();
  const [schedules, setSchedules] = useState<ScheduleRow[]>([]);
  const [triggers, setTriggers] = useState<{ feedbackAdded?: boolean }>({});
  const [days, setDays] = useState<number[]>([1, 2, 3, 4, 5]);
  const [times, setTimes] = useState<string[]>(["09:00", "18:00"]);
  const [raw, setRaw] = useState("");

  useEffect(() => {
    fetch("/api/config")
      .then((r) => (r.ok ? r.json() : null))
      .then((cfg) => {
        if (!cfg) return;
        setSchedules(cfg.schedules ?? []);
        setTriggers(cfg.triggers ?? {});
      })
      .catch(() => {});
  }, []);

  const addSchedule = async (rawString?: string) => {
    const dayNames = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"];
    const text = rawString || `${days.map((d) => dayNames[d === 0 ? 6 : d - 1]).join(",")} at ${times.join(", ")}`;
    try {
      const r = await fetch("/api/schedules", {
        method: "POST",
        headers: { "Content-Type": "application/json; charset=utf-8" },
        body: JSON.stringify({ raw: text }),
      });
      if (!r.ok) throw new Error(await r.text());
      setRaw("");
      toast("Zamanlama eklendi", "ok");
      const cfg = await fetch("/api/config").then((x) => x.json());
      setSchedules(cfg.schedules ?? []);
    } catch (e) {
      toast(String(e), "err");
    }
  };

  const removeSchedule = async (id: string) => {
    await fetch(`/api/schedules/${id}`, { method: "DELETE" });
    setSchedules((prev) => prev.filter((x) => x.id !== id));
    toast("Zamanlama kaldırıldı", "ok");
  };

  const toggleTrigger = () => {
    const next = !triggers.feedbackAdded;
    setTriggers({ feedbackAdded: next });
    void fetch("/api/config/triggers", {
      method: "PUT",
      headers: { "Content-Type": "application/json; charset=utf-8" },
      body: JSON.stringify({ feedbackAdded: next }),
    });
  };

  // pazartesi-başlangıçlı gösterim: JS day 0=paz → dizide sona
  const orderedDays = [1, 2, 3, 4, 5, 6, 0];

  return (
    <div className="page">
      <header className="page-head">
        <div>
          <h1>{t("schedule.title")}</h1>
          <p className="sub">{t("schedule.sub")} (<code>RELAY_ENABLE_WORKERS=1</code>)</p>
        </div>
      </header>

      {/* tetikleyici */}
      <section className="settings-section">
        <h2>{t("schedule.triggerTitle")}</h2>
        <div className="card row" style={{ justifyContent: "space-between" }}>
          <div style={{ maxWidth: 520 }}>
            <strong style={{ fontSize: 13.5 }}>{t("schedule.autoPlan")}</strong>
            <p className="hint" style={{ marginTop: 2 }}>{t("schedule.autoPlanD")}</p>
          </div>
          <button
            className={`switch${triggers.feedbackAdded ? " on" : ""}`}
            role="switch"
            aria-checked={!!triggers.feedbackAdded}
            aria-label="Otomatik planlama"
            onClick={toggleTrigger}
          />
        </div>
      </section>

      {/* oluşturucu */}
      <section className="settings-section">
        <h2>{t("schedule.newTitle")}</h2>
        <p className="sec-sub">{t("schedule.newSub")}</p>

        <div className="card" style={{ display: "grid", gap: 18 }}>
          <div>
            <strong style={{ fontSize: 12.5, color: "var(--ink-2)", display: "block", marginBottom: 8 }}>{t("schedule.daysLabel")}</strong>
            <div className="filterbar">
              {orderedDays.map((d) => (
                <button
                  key={d}
                  type="button"
                  className={`fpill${days.includes(d) ? " on" : ""}`}
                  onClick={() => setDays(days.includes(d) ? days.filter((x) => x !== d) : [...days, d])}
                >
                  {DAY_LABELS[(d + 6) % 7]}
                </button>
              ))}
              <button type="button" className="fpill" onClick={() => setDays(days.length === 7 ? [] : [0, 1, 2, 3, 4, 5, 6])}>
                {days.length === 7 ? t("schedule.clear") : t("schedule.allDays")}
              </button>
            </div>
          </div>

          <div>
            <strong style={{ fontSize: 12.5, color: "var(--ink-2)", display: "block", marginBottom: 8 }}>{t("schedule.timesLabel")}</strong>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(64px, 1fr))", gap: 6 }}>
              {Array.from({ length: 24 }, (_, h) => `${String(h).padStart(2, "0")}:00`).map((tm) => {
                const on = times.includes(tm);
                return (
                  <button
                    key={tm}
                    type="button"
                    className={`btn sm ${on ? "primary" : "ghost"}`}
                    onClick={() => setTimes(on ? times.filter((x) => x !== tm) : [...times, tm].sort())}
                  >
                    {tm}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="row end" style={{ borderTop: "1px solid var(--border)", paddingTop: 14 }}>
            <span className="hint">{days.length} {t("lbl.daysShort").toLowerCase()} · {times.length} {t("lbl.timesShort").toLowerCase()}</span>
            <button className="btn primary" disabled={days.length === 0 || times.length === 0} onClick={() => void addSchedule()}>
              <IconPlus size={14} /> {t("schedule.save")}
            </button>
          </div>
        </div>

        <details style={{ marginTop: 12 }}>
          <summary className="hint" style={{ cursor: "pointer" }}>{t("schedule.freeText")}</summary>
          <div className="row" style={{ marginTop: 10 }}>
            <input className="input mono" style={{ flex: 1 }} value={raw} onChange={(e) => setRaw(e.target.value)} placeholder='örn: every day at 10am, 6pm' />
            <button className="btn secondary" disabled={!raw.trim()} onClick={() => void addSchedule(raw)}>{t("schedule.add")}</button>
          </div>
        </details>
      </section>

      {/* liste */}
      <section className="settings-section">
        <h2>{t("schedule.rules")} ({schedules.length})</h2>
        {schedules.length === 0 ? (
          <div className="empty-state card">
            <IconClock size={24} />
            <p className="t">{t("schedule.emptyT")}</p>
            <p className="d">{t("schedule.emptyD")}</p>
          </div>
        ) : (
          <div className="cards">
            {schedules.map((s) => (
              <div className="card row" key={s.id} style={{ justifyContent: "space-between" }}>
                <div>
                  <code>{s.raw}</code>
                  <p className="hint mono small" style={{ marginTop: 4 }}>
                    {t("lbl.daysShort")}: {s.days.join(",")} · {t("lbl.timesShort")}: {s.times.join(", ")}
                  </p>
                </div>
                <button className="icon-btn" aria-label="Kaldır" onClick={() => void removeSchedule(s.id)}>
                  <IconTrash size={15} />
                </button>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
