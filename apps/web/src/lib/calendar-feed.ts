import ical, { type ParameterValue, type VEvent } from "node-ical";
import type { CalendarEvent } from "./calendar-links";
import { isPublicURL } from "./server-guard";

const MAX = 12_000_000;
const text = (v?: ParameterValue) => (typeof v === "string" ? v : v && typeof v === "object" && "val" in v ? String(v.val) : "");
const day = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const CALLS = ["meet.google.com", "zoom.us", "teams.microsoft.com", "teams.live.com", "webex.com", "whereby.com"];
/** The first link to a video call. Only the real services get a Join button, not a look-alike address. */
const callIn = (words: string) =>
  words.match(/https:\/\/[^\s"<>\\]+/gi)?.find((raw) => {
    const u = URL.canParse(raw) ? new URL(raw) : undefined;
    return !!u && !u.username && u.pathname.length > 1 && CALLS.some((h) => u.hostname === h || u.hostname.endsWith(`.${h}`));
  });
/** Enough for a full calendar. A broken or hostile one stops here instead of filling the memory. */
const MOST = 1500;
/** A rule that repeats within one day isn't an appointment, and writing it out could take forever. Such an event shows once. */
const oncePerDay = (ics: string) => ics.replace(/\r?\n[ \t]/g, "").replace(/^RRULE[^\r\n]*(?:FREQ=(?:HOURLY|MINUTELY|SECONDLY)|BY(?:HOUR|MINUTE|SECOND)=\d+,)[^\r\n]*(?:\r?\n|$)/gim, "");

/** The events in a calendar file, repeats written out, around `now`. */
export function readCalendar(ics: string, now = new Date()): { name?: string; events: CalendarEvent[] } {
  if (!/^\uFEFF?\s*BEGIN:VCALENDAR/i.test(ics)) throw new Error("That link doesn't lead to a calendar. Copy the private one that ends in .ics.");
  const all = ical.sync.parseICS(oncePerDay(ics));
  const from = new Date(now.getTime() - 62 * 86_400_000);
  const to = new Date(now.getTime() + 200 * 86_400_000);
  const events: CalendarEvent[] = [];
  for (const e of Object.values(all)) {
    if (e?.type !== "VEVENT") continue;
    const v = e as VEvent;
    if (events.length >= MOST * 4) break;
    try {
      for (const i of ical.expandRecurringEvent(v, { from, to, expandOngoing: true })) {
        const at = i.event ?? v;
        if (at.status === "CANCELLED") continue;
        const end = i.end ?? i.start;
        const where = text(at.location).slice(0, 200);
        events.push({
          id: `${v.uid}:${i.start.toISOString()}`,
          title: text(i.summary).slice(0, 200) || "Busy",
          start: i.isFullDay ? day(i.start) : i.start.toISOString(),
          end: i.isFullDay ? day(end) : end.toISOString(),
          allDay: i.isFullDay || undefined,
          where: where || undefined,
          join: callIn([where, String((at as unknown as Record<string, unknown>)["GOOGLE-CONFERENCE"] ?? ""), text(at.description), at.url ?? ""].join(" ")),
        });
      }
    } catch {
      // One odd event doesn't hide the rest of the calendar.
    }
  }
  const name = (all.vcalendar as { "WR-CALNAME"?: string } | undefined)?.["WR-CALNAME"] ?? Object.values(all).map((x) => (x as { "WR-CALNAME"?: string })?.["WR-CALNAME"]).find(Boolean);
  return { name, events: events.sort((a, b) => a.start.localeCompare(b.start)).slice(0, MOST) };
}

/** Gets a calendar by its link. Every hop has to be a public https address, so a link can't reach into a private network. */
export async function fetchCalendar(raw: string) {
  let url = raw.trim().replace(/^webcals?:\/\//i, "https://");
  for (let hop = 0; hop < 5; hop++) {
    if (!isPublicURL(url)) throw new Error("Paste the calendar's private link. It starts with https:// or webcal://.");
    const res = await fetch(url, { redirect: "manual", signal: AbortSignal.timeout(20_000), headers: { accept: "text/calendar, */*;q=0.5" } });
    const next = res.status >= 300 && res.status < 400 && res.headers.get("location");
    if (next) {
      url = new URL(next, url).toString();
      continue;
    }
    if (!res.ok) throw new Error(res.status === 404 || res.status === 403 ? "That link doesn't work anymore. Copy the private link again." : `That calendar answered with an error (${res.status}).`);
    let size = 0;
    const parts: Uint8Array[] = [];
    for await (const part of res.body as unknown as AsyncIterable<Uint8Array>) {
      size += part.length;
      if (size > MAX) throw new Error("That calendar is too big to show.");
      parts.push(part);
    }
    return readCalendar(Buffer.concat(parts).toString("utf8"));
  }
  throw new Error("That link keeps sending us somewhere else.");
}
