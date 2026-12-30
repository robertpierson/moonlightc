"use client";

import { CalendarPlus, ChevronLeft, ChevronRight, X } from "lucide-react";
import { useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { openInAgent } from "@/lib/agent-channels";
import { googleEventLink, useCalendarEvents, useCalendarLinks, type CalendarEvent } from "@/lib/calendar-links";
import { describeRepeat, planRepeat, removeRepeat, useBrief, useRepeats, useZone, writeBrief, writeZone } from "@/lib/agent-schedule";
import { readHubTasks, useHubTasks, writeHubTasks } from "@/lib/hub-tasks";
import { addDays, fromZone, inZone, runsOn, weekday, type Schedule } from "@/lib/schedule";
import { CalendarLinks } from "./calendar-links";

const THIS_PC = "pc";
const cityOf = (zone: string) => zone.split("/").pop()!.replace(/_/g, " ");
const clock = (time: string) => new Date(`2026-01-01T${time}`).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
const long = (day: string) => new Date(`${day}T12:00`).toLocaleDateString([], { weekday: "long", month: "long", day: "numeric" });
const field = "h-9 w-full";

interface Item {
  id: string;
  time: string;
  text: string;
  note?: string;
  done?: boolean;
  open?: () => void;
  remove?: () => void;
  /** Its video call. */
  join?: string;
  /** From a calendar you linked. */
  linked?: boolean;
}

/** Everything with a time: your to-dos, jobs that run by themselves, and the morning brief. Press a day to add to it. */
export function Calendar({ onBack }: { onBack: () => void }) {
  const zone = useZone();
  const tasks = useHubTasks();
  const repeats = useRepeats();
  const brief = useBrief();
  const links = useCalendarLinks();
  const events = useCalendarEvents();
  const [linking, setLinking] = useState(false);
  // Which days each event touches, worked out once per look at the calendars and not once per square.
  const byDay = useMemo(() => {
    const days = new Map<string, CalendarEvent[]>();
    for (const e of events) {
      const first = e.allDay ? e.start : inZone(new Date(e.start), zone).day;
      // The end isn't part of it: a whole-day event ends on the next morning, and a party until midnight isn't on the next day.
      const last = e.allDay ? addDays(e.end, -1) : inZone(new Date(Math.max(new Date(e.start).getTime(), new Date(e.end).getTime() - 1)), zone).day;
      for (let d = first, n = 0; (d <= last || d === first) && n < 60; d = addDays(d, 1), n++) days.set(d, [...(days.get(d) ?? []), e]);
    }
    return days;
  }, [events, zone]);
  const today = inZone(new Date(), zone).day;
  const [picked, setPicked] = useState(today);
  const [month, setMonth] = useState(today.slice(0, 7));
  const zones = useMemo(() => Intl.supportedValuesOf("timeZone"), []);
  const first = `${month}-01`;
  const start = addDays(first, -weekday(first));
  const weeks = Math.ceil((weekday(first) + new Date(Number(month.slice(0, 4)), Number(month.slice(5)), 0).getDate()) / 7);
  const days = Array.from({ length: weeks * 7 }, (_, i) => addDays(start, i));
  const turn = (by: number) => setMonth(addDays(by > 0 ? addDays(first, 31) : addDays(first, -1), 0).slice(0, 7));

  const itemsOn = (day: string): Item[] => {
    const items: Item[] = tasks.flatMap((t) => {
      const at = t.due && inZone(new Date(t.due), zone);
      if (!at || at.day !== day) return [];
      return [{ id: t.id, time: at.time, text: t.text, done: t.done, open: () => openInAgent({ task: t.id, pane: "tasks" }), remove: () => writeHubTasks(readHubTasks().filter((x) => x.id !== t.id)) }];
    });
    if (day >= today) {
      for (const r of repeats)
        if (runsOn(r.schedule, day))
          items.push({
            id: r.id,
            time: r.schedule.kind === "hourly" ? "" : r.schedule.time,
            text: r.title,
            note: `${r.remind ? "Reminds you" : "Orbit does it"}${r.schedule.kind === "once" ? "" : `, ${describeRepeat(r).replace(/^./, (c) => c.toLowerCase()).replace(/ at .*/, "")}`}`,
            remove: () => removeRepeat(r.id),
          });
      if (brief.on) items.push({ id: "brief", time: brief.time, text: "Morning brief", note: "What's ready and what's due, every day", remove: () => writeBrief({ on: false }) });
    }
    for (const e of byDay.get(day) ?? []) {
      const at = e.allDay ? undefined : inZone(new Date(e.start), zone);
      items.push({
        id: `${e.from}:${e.id}:${day}`,
        time: at?.day === day ? at.time : "",
        text: e.title,
        note: [links.length > 1 ? e.from : "", e.where && e.where !== e.join ? e.where : ""].filter(Boolean).join(", ") || undefined,
        join: e.join,
        linked: true,
      });
    }
    return items.sort((a, b) => a.time.localeCompare(b.time));
  };

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-y-auto">
      <div className="flex flex-wrap items-center gap-2 px-4 pt-4 pb-3">
        <span className="-ml-2 flex">
          <Button size="icon-sm" variant="ghost" aria-label="Month before" onClick={() => turn(-1)}>
            <ChevronLeft />
          </Button>
          <Button size="icon-sm" variant="ghost" aria-label="Month after" onClick={() => turn(1)}>
            <ChevronRight />
          </Button>
        </span>
        <h2 className="mr-auto text-lg font-medium">{new Date(`${first}T12:00`).toLocaleDateString([], { month: "long", year: "numeric" })}</h2>
        <Select value={zone ?? THIS_PC} onValueChange={(z) => writeZone(z === THIS_PC ? undefined : z)}>
          <SelectTrigger size="sm" aria-label="Time zone" className="max-w-32 md:max-w-52">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={THIS_PC}>This PC&apos;s time zone</SelectItem>
            {zones.map((z) => (
              <SelectItem key={z} value={z}>
                {cityOf(z)} <span className="text-muted-foreground">{z.split("/")[0]}</span>
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Button size="sm" variant="outline" onClick={() => setLinking(true)}>
          {links.length ? "Calendars" : "Add your calendar"}
        </Button>
        <Button size="sm" variant="outline" asChild>
          <a href="https://meet.google.com/new" target="_blank" rel="noreferrer" title="Opens a new Google Meet call in your browser">
            Start a Meet
          </a>
        </Button>
        <Button
          size="sm"
          variant="outline"
          onClick={() => {
            setMonth(today.slice(0, 7));
            setPicked(today);
          }}
        >
          Today
        </Button>
        <Button size="icon-sm" variant="ghost" aria-label="Close the calendar" onClick={onBack} className="hidden md:inline-flex">
          <X />
        </Button>
      </div>

      <div className="flex flex-col gap-5 px-4 pb-6 lg:flex-row lg:items-start">
        <div className="min-w-0 lg:flex-1">
          <div aria-hidden className="grid grid-cols-7 pb-1 text-xs text-muted-foreground">
            {days.slice(0, 7).map((d) => (
              <span key={d} className="px-2">
                {new Date(`${d}T12:00`).toLocaleDateString([], { weekday: "short" })}
              </span>
            ))}
          </div>
          <div role="group" aria-label="Days" className="grid grid-cols-7 overflow-hidden rounded-xl border bg-card">
            {days.map((d, i) => {
              const items = itemsOn(d);
              return (
                <button
                  key={d}
                  aria-pressed={d === picked}
                  aria-label={`${long(d)}, ${items.length === 1 ? "1 thing" : `${items.length} things`}`}
                  onClick={() => setPicked(d)}
                  className={`flex min-h-14 min-w-0 flex-col items-stretch gap-0.5 p-1.5 text-left text-xs outline-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset aria-pressed:bg-accent md:min-h-24 ${i % 7 ? "border-l" : ""} ${i > 6 ? "border-t" : ""}`}
                >
                  <span className={`grid size-6 place-items-center rounded-full tabular-nums ${d === today ? "bg-primary font-medium text-primary-foreground" : d.startsWith(month) ? "" : "text-muted-foreground"}`}>{Number(d.slice(8))}</span>
                  {items.slice(0, 3).map((x) => (
                    <span key={x.id} className={`hidden truncate md:block ${x.done ? "text-muted-foreground line-through" : ""}`}>
                      {x.time && <span className="text-muted-foreground tabular-nums">{x.time} </span>}
                      {x.text}
                    </span>
                  ))}
                  {items.length > 3 && <span className="hidden text-muted-foreground md:block">{items.length - 3} more</span>}
                  {items.length > 0 && <span aria-hidden className="ml-2 size-1.5 rounded-full agent-dot md:hidden" />}
                </button>
              );
            })}
          </div>
        </div>
        <Day key={picked} day={picked} items={itemsOn(picked)} zone={zone} briefOff={!brief.on} />
      </div>
      <CalendarLinks open={linking} onOpenChange={setLinking} />
    </div>
  );
}

/** One day: what's on it, and a small form to add something once or again and again. */
function Day({ day, items, zone, briefOff }: { day: string; items: Item[]; zone?: string; briefOff: boolean }) {
  const brief = useBrief();
  const [what, setWhat] = useState("");
  const [time, setTime] = useState("09:00");
  const [often, setOften] = useState("once");
  const [who, setWho] = useState("orbit");
  const past = often === "once" && fromZone(day, time, zone) <= new Date();
  const add = () => {
    const title = what.trim();
    if (!title || past) return;
    if (often === "once" && who === "me") {
      // A plain to-do with a time, on this computer's clock like the rest of the list.
      const at = inZone(fromZone(day, time, zone));
      writeHubTasks([...readHubTasks(), { id: crypto.randomUUID(), text: title, due: `${at.day}T${at.time}`, createdAt: Date.now() }]);
    } else {
      const schedule: Schedule =
        often === "once"
          ? { kind: "once", day, time }
          : often === "weekly"
            ? { kind: "weekly", day: weekday(day), time }
            : often === "monthly"
              ? { kind: "monthly", date: Number(day.slice(8)), time }
              : { kind: "daily", time, weekdaysOnly: often === "weekdays" || undefined };
      planRepeat({ title, brief: title, schedule, remind: who === "me" || undefined });
    }
    setWhat("");
  };
  return (
    <section aria-label={long(day)} className="grid gap-3 lg:w-72 lg:shrink-0">
      <h3 className="text-sm font-medium">{long(day)}</h3>
      {items.length > 0 && (
        <ul className="grid gap-1">
          {items.map((x) => (
            <li key={x.id} className="flex items-start gap-2 text-sm">
              {x.id === "brief" ? (
                <input type="time" aria-label="Morning brief time" value={brief.time} onChange={(e) => e.target.value && writeBrief({ time: e.target.value, last: undefined })} className="w-24 shrink-0 rounded border bg-transparent px-1 text-xs" />
              ) : (
                <span className="w-16 shrink-0 text-muted-foreground tabular-nums">{x.time ? clock(x.time) : "All day"}</span>
              )}
              <span className="grid min-w-0 flex-1">
                {x.open ? (
                  <button onClick={x.open} className={`truncate text-left hover:underline ${x.done ? "text-muted-foreground line-through" : ""}`}>
                    {x.text}
                  </button>
                ) : (
                  <span className="truncate">{x.text}</span>
                )}
                {x.note && <span className="text-xs break-words text-muted-foreground">{x.note}</span>}
              </span>
              {x.join && (
                <Button size="xs" variant="outline" asChild>
                  <a href={x.join} target="_blank" rel="noreferrer" aria-label={`Join ${x.text}`}>
                    Join
                  </a>
                </Button>
              )}
              {!x.linked && x.id !== "brief" && x.time && !x.done && (
                <Button size="icon-sm" variant="ghost" className="size-6" asChild>
                  <a href={googleEventLink(x.text, fromZone(day, x.time, zone))} target="_blank" rel="noreferrer" aria-label={`Put ${x.text} in Google Calendar`} title="Put it in Google Calendar">
                    <CalendarPlus />
                  </a>
                </Button>
              )}
              {x.remove && (
                <Button size="icon-sm" variant="ghost" aria-label={`Remove ${x.text}`} onClick={x.remove} className="size-6">
                  <X />
                </Button>
              )}
            </li>
          ))}
        </ul>
      )}
      <form
        className="grid grid-cols-2 gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          add();
        }}
      >
        <Input aria-label="What" placeholder="Add something to this day" value={what} onChange={(e) => setWhat(e.target.value)} className="col-span-2 h-9" />
        <Input type="time" aria-label="Time" required value={time} onChange={(e) => setTime(e.target.value)} className="h-9" />
        <Select value={often} onValueChange={setOften}>
          <SelectTrigger aria-label="How often" className={field}>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="once">Once</SelectItem>
            <SelectItem value="daily">Every day</SelectItem>
            <SelectItem value="weekdays">Weekdays</SelectItem>
            <SelectItem value="weekly">Every week</SelectItem>
            <SelectItem value="monthly">Every month</SelectItem>
          </SelectContent>
        </Select>
        <Select value={who} onValueChange={setWho}>
          <SelectTrigger aria-label="Who does it" className={field}>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="orbit">Orbit does it</SelectItem>
            <SelectItem value="me">Remind me</SelectItem>
          </SelectContent>
        </Select>
        <Button type="submit" disabled={!what.trim() || past} title={past ? "That time has passed" : undefined}>
          Add
        </Button>
      </form>
      {briefOff && (
        <Button size="sm" variant="ghost" className="justify-self-start text-muted-foreground" onClick={() => writeBrief({ on: true })}>
          Turn the morning brief back on
        </Button>
      )}
      <p className="text-xs text-muted-foreground">Runs while Stjarna is open, or as soon as you open it.</p>
    </section>
  );
}
