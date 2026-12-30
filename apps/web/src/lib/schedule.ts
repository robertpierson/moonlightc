export type Schedule =
  | { kind: "daily"; time: string; weekdaysOnly?: boolean }
  | { kind: "hourly"; every: number }
  | { kind: "weekly"; day: number; time: string }
  | { kind: "monthly"; date: number; time: string }
  /** One time only, on a day like "2026-12-30". */
  | { kind: "once"; day: string; time: string };

const pad = (n: number) => String(n).padStart(2, "0");
const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

/** The day and time a moment falls on in a time zone (this computer's when none is given). */
export function inZone(at: Date, zone?: string): { day: string; time: string } {
  if (!zone) return { day: `${at.getFullYear()}-${pad(at.getMonth() + 1)}-${pad(at.getDate())}`, time: `${pad(at.getHours())}:${pad(at.getMinutes())}` };
  const p = Object.fromEntries(new Intl.DateTimeFormat("en-US", { timeZone: zone, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" }).formatToParts(at).map((x) => [x.type, x.value]));
  return { day: `${p.year}-${p.month}-${p.day}`, time: `${p.hour}:${p.minute}` };
}

/** The moment a day and time happen in a time zone. */
export function fromZone(day: string, time: string, zone?: string): Date {
  if (!zone) return new Date(`${day}T${time}`);
  const wanted = Date.parse(`${day}T${time}Z`);
  let t = wanted;
  // Twice, so a guess that lands on the other side of a clock change is put right.
  for (let i = 0; i < 2; i++) {
    const seen = inZone(new Date(t), zone);
    t += wanted - Date.parse(`${seen.day}T${seen.time}Z`);
  }
  return new Date(t);
}

/** The day `n` days after another. */
export function addDays(day: string, n: number) {
  const d = new Date(`${day}T12:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}
export const weekday = (day: string) => new Date(`${day}T12:00Z`).getUTCDay();

/** Does it run on this day? A monthly one on the 31st runs on the last day of shorter months. */
export function runsOn(s: Schedule, day: string): boolean {
  if (s.kind === "hourly") return true;
  if (s.kind === "once") return s.day === day;
  if (s.kind === "weekly") return weekday(day) === s.day;
  if (s.kind === "monthly") {
    const [y, m, d] = day.split("-").map(Number);
    return d === Math.min(s.date, new Date(Date.UTC(y, m, 0)).getUTCDate());
  }
  return !s.weekdaysOnly || (weekday(day) > 0 && weekday(day) < 6);
}

/** The next time a schedule should run, strictly after `after`. A one-time schedule gives its own time, even once past. */
export function nextRun(s: Schedule, after: Date, zone?: string): Date {
  if (s.kind === "hourly") {
    const step = Math.max(1, Math.min(24, Math.round(s.every))) * 3_600_000;
    return new Date(Math.floor(after.getTime() / step) * step + step);
  }
  if (s.kind === "once") return fromZone(s.day, s.time, zone);
  let day = inZone(after, zone).day;
  for (let i = 0; i < 62; i++, day = addDays(day, 1)) {
    const at = runsOn(s, day) && fromZone(day, s.time, zone);
    if (at && at > after) return at;
  }
  return after; // not reached: every kind above runs at least once in 62 days
}

export function describe(s: Schedule) {
  if (s.kind === "hourly") return s.every === 1 ? "Every hour" : `Every ${s.every} hours`;
  if (s.kind === "once") return `${s.day} at ${s.time}`;
  if (s.kind === "weekly") return `Every ${DAYS[s.day]} at ${s.time}`;
  if (s.kind === "monthly") return `Every month on day ${s.date} at ${s.time}`;
  return `${s.weekdaysOnly ? "Weekdays" : "Every day"} at ${s.time}`;
}
