/**
 * /relay-schedule parser'i: serbest metinden {days, times} uretir.
 * Ornekler:
 *   "every day at 10am"
 *   "mon-fri at 9:00, 13:00"
 *   "monday-tuesday 10am-1pm-4pm"   (saat listesi)
 *   "her gun 09:00-17:00"           (saat araligi -> her tam saat)
 *   "weekends at 11am"
 */
const DAY_TOKENS: Record<string, number> = {
  sun: 0, sunday: 0, paz: 0, pazar: 0,
  mon: 1, monday: 1, pzt: 1, pazartesi: 1,
  tue: 2, tues: 2, tuesday: 2, sal: 2, sali: 2,
  wed: 3, wednesday: 3, çar: 3, car: 3, çarşamba: 3, carsamba: 3,
  thu: 4, thur: 4, thurs: 4, thursday: 4, per: 4, perş: 4, persembe: 4, perşembe: 4,
  fri: 5, friday: 5, cum: 5, cuma: 5,
  sat: 6, saturday: 6, cmt: 6, cumartesi: 6,
};

export interface ParsedSchedule {
  days: number[];
  times: string[];
}

function normTime(h: number, m = 0): string {
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}

function to24(h: number, mer?: string): number {
  if (!mer) return h;
  const lower = mer.toLowerCase();
  if (lower === "pm" && h < 12) return h + 12;
  if (lower === "am" && h === 12) return 0;
  return h;
}

export function parseSchedule(raw: string): ParsedSchedule {
  const text = raw.toLowerCase().replace(/gün/g, "gun").replace(/ş/g, "s").replace(/ı/g, "i").replace(/ç/g, "c").replace(/ü/g, "u").replace(/ö/g, "o");
  const days = new Set<number>();

  if (/(every ?day|daily|her ?gun|hergun)/.test(text)) {
    for (let i = 0; i < 7; i++) days.add(i);
  } else if (/(weekday|hafta ici|haftaici)/.test(text)) {
    [1, 2, 3, 4, 5].forEach((d) => days.add(d));
  } else if (/(weekend|hafta sonu|haftasonu)/.test(text)) {
    days.add(0);
    days.add(6);
  }

  // gun araliklari: mon-fri / pzt-cuma
  const rangeRe = /\b([a-z]{3,9})\s*[-–]\s*([a-z]{3,9})\b/g;
  let m: RegExpExecArray | null;
  while ((m = rangeRe.exec(text))) {
    const a = DAY_TOKENS[m[1]];
    const b = DAY_TOKENS[m[2]];
    if (a !== undefined && b !== undefined) {
      let d = a;
      for (let i = 0; i < 7; i++) {
        days.add(d);
        d = (d + 1) % 7;
        if (d === b) {
          days.add(d);
          break;
        }
      }
    }
  }
  // tekil gunler
  const singleRe = /\b([a-z]{3,9})\b/g;
  while ((m = singleRe.exec(text))) {
    const d = DAY_TOKENS[m[1]];
    if (d !== undefined) days.add(d);
  }

  // saatler
  const times = new Set<string>();
  // aralik: 9am-5pm / 09:00-17:00 -> her tam saat
  const rangeTimeRe = /\b(\d{1,2})(?::(\d{2}))?\s*(am|pm)?\s*[-–]\s*(\d{1,2})(?::(\d{2}))?\s*(am|pm)?\b/g;
  let consumedRanges: [number, number][] = [];
  while ((m = rangeTimeRe.exec(text))) {
    const h1 = to24(parseInt(m[1], 10), m[3]);
    const h2 = to24(parseInt(m[4], 10), m[6]);
    if (h1 <= 23 && h2 <= 23 && h2 > h1) {
      for (let h = h1; h <= h2; h++) times.add(normTime(h));
      consumedRanges.push([m.index ?? 0, (m.index ?? 0) + m[0].length]);
    }
  }
  // tekil saatler (araliklarin disinda kalan)
  const timeRe = /(\d{1,2})(?::(\d{2}))?\s*(am|pm)?/g;
  while ((m = timeRe.exec(text))) {
    const idx = m.index ?? 0;
    if (consumedRanges.some(([a, b]) => idx >= a && idx < b)) continue;
    const h = to24(parseInt(m[1], 10), m[3]);
    const min = m[2] ? parseInt(m[2], 10) : 0;
    if (h >= 0 && h <= 23 && min >= 0 && min <= 59) times.add(normTime(h, min));
  }

  if (days.size === 0) throw new Error("Gun bulunamadi: 'every day', 'mon-fri', 'pzt' gibi bir ifade kullanin");
  if (times.size === 0) throw new Error("Saat bulunamadi: 'at 10am' veya '09:00-17:00' gibi bir ifade kullanin");

  return { days: [...days].sort((a, b) => a - b), times: [...times].sort() };
}
