"use client";

import { AppWindow, ArrowRight, KeyRound, MessageSquare, Moon, Plus, SunMoon, Settings } from "lucide-react";
import { useTheme } from "next-themes";
import { useEffect, useState, useMemo } from "react";
import { Command, CommandDialog, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList, CommandShortcut } from "@/components/ui/command";
import { currentLook, fadeTheme } from "@/components/customize/look";
import { matchShortcut } from "@/lib/customize";
import { desktop } from "@/lib/desktop";
import { visible } from "@/lib/chat-lock";
import { useStore, type ModelRef } from "@/lib/store";

/** Fired by the search button in the sidebar to open the palette without the keyboard. */
export const OPEN_PALETTE = "moonc:open-palette";

export interface PaletteActions {
  newChat: () => void;
  openChat: (id: string) => void;
  pickModel: (r: ModelRef) => void;
  openKeys: () => void;
  openModes: () => void;
  openSettings: () => void;
  /** Jump to a mode or section, like clicking it in the sidebar. */
  goTo: (id: string) => void;
}

export function CommandPalette({ actions, sections = [] }: { actions: PaletteActions; sections?: { id: string; label: string }[] }) {
  const [open, setOpen] = useState(false);
  const all = useStore((s) => s.chats);
  // Newest first, so the chats you just used come up top; enough of them that an older chat can still be found by name.
  const chats = useMemo(() => [...visible(all)].sort((a, b) => b.updatedAt - a.updatedAt).slice(0, 500), [all]);
  const connections = useStore((s) => s.connections);
  const { resolvedTheme, setTheme } = useTheme();

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (matchShortcut(e, currentLook().shortcuts.palette)) {
        e.preventDefault();
        setOpen((o) => !o);
      }
    };
    const onOpen = () => setOpen(true);
    window.addEventListener("keydown", onKey);
    window.addEventListener(OPEN_PALETTE, onOpen);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener(OPEN_PALETTE, onOpen);
    };
  }, []);

  const run = (fn: () => void) => () => {
    setOpen(false);
    fn();
  };

  return (
    <CommandDialog open={open} onOpenChange={setOpen} title="Command palette" description="Search chats, models and actions">
      <Command>
      <CommandInput placeholder="Type a command, chat or model…" />
      <CommandList>
        <CommandEmpty>Nothing matches.</CommandEmpty>
        <CommandGroup heading="Actions">
          <CommandItem onSelect={run(actions.newChat)}>
            <Plus /> New session
          </CommandItem>
          {desktop()?.newWindow && (
            <CommandItem onSelect={run(() => void desktop()?.newWindow?.())}>
              <AppWindow /> New window
            </CommandItem>
          )}
          <CommandItem onSelect={run(actions.openSettings)}>
            <Settings /> Settings
          </CommandItem>
          <CommandItem onSelect={run(actions.openKeys)}>
            <KeyRound /> Models and keys
          </CommandItem>
          <CommandItem onSelect={run(actions.openModes)}>
            Create or edit modes
          </CommandItem>
          <CommandItem onSelect={run(() => fadeTheme(() => setTheme(resolvedTheme === "dark" ? "light" : "dark")))}>
            {resolvedTheme === "dark" ? <SunMoon /> : <Moon />} Switch to {resolvedTheme === "dark" ? "light" : "dark"} mode
          </CommandItem>
        </CommandGroup>
        {sections.length > 0 && (
          <CommandGroup heading="Go to">
            {sections.map((sec) => (
              <CommandItem key={sec.id} value={`go to ${sec.label}`} onSelect={run(() => actions.goTo(sec.id))}>
                <ArrowRight /> {sec.label}
              </CommandItem>
            ))}
          </CommandGroup>
        )}
        {chats.length > 0 && (
          <CommandGroup heading="Chats">
            {chats.map((c) => (
              <CommandItem key={c.id} value={`chat ${c.title} ${c.id}`} onSelect={run(() => actions.openChat(c.id))}>
                <MessageSquare /> <span className="truncate">{c.title || "New session"}</span>
              </CommandItem>
            ))}
          </CommandGroup>
        )}
        {connections.filter((c) => c.models.length).map((conn) => (
          <CommandGroup key={conn.id} heading={`Models · ${conn.label}`}>
            {conn.models.map((m) => (
              <CommandItem key={m.id} value={`model ${conn.label} ${m.name} ${m.id}`} onSelect={run(() => actions.pickModel({ connectionId: conn.id, modelId: m.id }))}>
                {m.name}
                <CommandShortcut>{conn.label}</CommandShortcut>
              </CommandItem>
            ))}
          </CommandGroup>
        ))}
      </CommandList>
      </Command>
    </CommandDialog>
  );
}
