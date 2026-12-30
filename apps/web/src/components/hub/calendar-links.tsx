"use client";

import { ExternalLink } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { addCalendarLink, removeCalendarLink, useCalendarLinks } from "@/lib/calendar-links";

const WHERE = [
  { name: "Google", page: "https://calendar.google.com/calendar/r/settings", how: "Pick your calendar under Settings for my calendars, then copy Secret address in iCal format." },
  { name: "Outlook", page: "https://outlook.live.com/calendar/0/options/calendar/SharedCalendars", how: "Under Publish a calendar pick yours and Can view all details, press Publish, then copy the ICS link." },
  { name: "Apple", page: "https://www.icloud.com/calendar", how: "Press the share button beside your calendar, turn on Public Calendar, then copy the link." },
];

/** The calendars shown in Orbit's own, each by its private link. */
export function CalendarLinks({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const links = useCalendarLinks();
  const [url, setUrl] = useState("");
  const [busy, setBusy] = useState(false);
  const [wrong, setWrong] = useState("");
  const add = async () => {
    setBusy(true);
    setWrong("");
    try {
      await addCalendarLink(url);
      setUrl("");
      toast.success("Your events are in Orbit.");
      onOpenChange(false);
    } catch (e) {
      setWrong(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Your calendars</DialogTitle>
          <DialogDescription>Paste a calendar&apos;s private link and its events show up here. Orbit knows about them too. New events can take a few hours to arrive, because calendar services update these links slowly.</DialogDescription>
        </DialogHeader>
        {links.length > 0 && (
          <ul aria-label="Linked calendars" className="divide-y rounded-lg border">
            {links.map((l) => (
              <li key={l.id} className="flex items-center gap-2 py-1 pr-1 pl-3 text-sm">
                <span className="min-w-0 flex-1 truncate">{l.name}</span>
                <Button size="sm" variant="ghost" aria-label={`Remove ${l.name}`} onClick={() => void removeCalendarLink(l.id)}>
                  Remove
                </Button>
              </li>
            ))}
          </ul>
        )}
        <form
          className="grid gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            void add();
          }}
        >
          <div className="flex gap-2">
            <Input aria-label="Calendar link" required placeholder="https://… .ics" value={url} onChange={(e) => setUrl(e.target.value)} autoComplete="off" />
            <Button type="submit" disabled={busy}>
              {busy ? "Reading it…" : "Add"}
            </Button>
          </div>
          {wrong && (
            <p role="alert" className="text-sm text-destructive">
              {wrong}
            </p>
          )}
        </form>
        <dl className="grid gap-3 text-sm">
          {WHERE.map((w) => (
            <div key={w.name}>
              <dt>
                <a href={w.page} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 font-medium underline underline-offset-4">
                  {w.name} <ExternalLink aria-hidden className="size-3.5" />
                </a>
              </dt>
              <dd className="text-muted-foreground">{w.how}</dd>
            </div>
          ))}
        </dl>
        <p className="text-xs text-muted-foreground">Anyone with that link can see the calendar, so Stjarna keeps it in this PC&apos;s keychain and shows it to nobody.</p>
      </DialogContent>
    </Dialog>
  );
}
