/** Read a time out of a task like "call mom tomorrow at 5pm": returns the task text without it, and the due time. */
const DAYS = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"];
const pad = (n: number) => String(n).padStart(2, "0");
const local = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;

export function parseDue(input: string, now = new Date()): { text: string; due?: string } {
  let text = ` ${input.trim()} `;
  let day: Date | undefined;
  let time: [number, number] | undefined;
  const take = (re: RegExp) => {
    const m = re.exec(text);
    if (m) text = text.slice(0, m.index) + " " + text.slice(m.index + m[0].length);
    return m;
  };

  const rel = take(/\s(?:in)\s+(\d+)\s*(min(?:ute)?s?|h(?:ou)?rs?|days?)\b/i);
  if (rel) {
    const n = Number(rel[1]);
    const unit = rel[2].toLowerCase();
    const d = new Date(now);
    if (unit.startsWith("m")) d.setMinutes(d.getMinutes() + n);
    else if (unit.startsWith("h")) d.setHours(d.getHours() + n);
    else d.setDate(d.getDate() + n);
    return { text: text.replace(/\s+/g, " ").trim(), due: local(d) };
  }

  const at = take(/\s(?:at\s+)?(\d{1,2})(?::(\d{2}))?\s*(am|pm)\b/i) ?? take(/\sat\s+(\d{1,2}):(\d{2})\b/i);
  if (at) {
    let h = Number(at[1]) % 12;
    if (!at[3]) h = Number(at[1]);
    else if (at[3].toLowerCase() === "pm") h += 12;
    time = [h, Number(at[2] ?? 0)];
  }
  if (take(/\s(?:tonight)\b/i)) {
    day = new Date(now);
    time ??= [20, 0];
  } else if (take(/\s(?:today)\b/i)) day = new Date(now);
  else if (take(/\s(?:tomorrow|tmrw|tmr)\b/i)) {
    day = new Date(now);
    day.setDate(day.getDate() + 1);
  } else {
    const wd = take(new RegExp(`\\s(?:on\\s+|next\\s+)?(${DAYS.join("|")})\\b`, "i"));
    if (wd) {
      day = new Date(now);
      const ahead = (DAYS.indexOf(wd[1].toLowerCase()) - now.getDay() + 7) % 7 || 7;
      day.setDate(day.getDate() + ahead);
    }
  }
  if (!day && !time) return { text: input.trim() };
  const d = day ?? new Date(now);
  const [h, m] = time ?? [9, 0];
  d.setHours(h, m, 0, 0);
  // "5pm" with no day and 5pm already gone means tomorrow.
  if (!day && d.getTime() <= now.getTime()) d.setDate(d.getDate() + 1);
  return { text: text.replace(/\s+/g, " ").trim().replace(/\s+(at|on|by)$/i, ""), due: local(d) };
}
