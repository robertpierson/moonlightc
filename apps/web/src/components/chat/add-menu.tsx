"use client";

import { Blocks, Check, FolderOpen, Globe, Microscope, Paperclip, Plus, Slash, SlidersHorizontal, X } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { openSettingsAt } from "@/lib/open-settings";
import { useStore, type Mode } from "@/lib/store";
import { ModesDialog, useModes } from "./modes";

/** What the + menu can change in a chat. Left out where a chat can't be changed (the Chrome side panel). */
export interface ChatSetup {
  projectId?: string;
  onProject: (id?: string) => void;
  onMode: (id: string) => void;
  /** Saved or started: a private chat stays private, and the other way around. */
  started: boolean;
}

/** The + in the message box: files, the project, tools and how the AI should work. What's on shows next to it as a chip. */
export function AddMenu({ mode, setup, tools, onFiles, onCommands }: { mode: Mode; setup?: ChatSetup; tools?: { on: boolean; toggle: () => void }; onFiles: () => void; onCommands: () => void }) {
  const projects = useStore((s) => s.projects) ?? [];
  const [manage, setManage] = useState(false);
  // Only modes someone made or installed. The old built-in presets are gone from the menus.
  const own = useModes().filter((m) => !m.builtIn || /^(mod|plugin):/.test(m.id));
  const project = projects.find((p) => p.id === setup?.projectId);
  const free = (m: Pick<Mode, "private">) => !setup?.started || !!m.private === !!mode.private;
  const toggle = (id: string) => setup?.onMode(mode.id === id ? "general" : id);
  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button type="button" variant="ghost" size="icon-sm" aria-label="Add files and more" title="Add files and more">
            <Plus />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent side="top" align="start" className="w-max min-w-60">
          <DropdownMenuItem onSelect={onFiles}>
            <Paperclip /> Add photos and files
          </DropdownMenuItem>
          {setup && projects.length > 0 && (
            <DropdownMenuSub>
              <DropdownMenuSubTrigger className="gap-2">
                <FolderOpen /> Add to a project
              </DropdownMenuSubTrigger>
              <DropdownMenuSubContent className="max-w-72">
                {projects.map((p) => (
                  <DropdownMenuCheckboxItem key={p.id} checked={p.id === project?.id} onCheckedChange={(on) => setup.onProject(on ? p.id : undefined)}>
                    <span className="truncate">{p.name}</span>
                  </DropdownMenuCheckboxItem>
                ))}
              </DropdownMenuSubContent>
            </DropdownMenuSub>
          )}
          <DropdownMenuItem onSelect={onCommands}>
            <Slash /> Commands
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          {tools && (
            <DropdownMenuItem role="menuitemcheckbox" aria-checked={tools.on} onSelect={tools.toggle}>
              <Globe /> Web search and tools {tools.on && <Check className="ml-auto" />}
            </DropdownMenuItem>
          )}
          {setup && (
            <DropdownMenuItem role="menuitemcheckbox" aria-checked={mode.id === "research"} disabled={!free({})} onSelect={() => toggle("research")}>
              <Microscope /> Deep Research {mode.id === "research" && <Check className="ml-auto" />}
            </DropdownMenuItem>
          )}
          {setup && (
            <DropdownMenuSub>
              <DropdownMenuSubTrigger className="gap-2">
                <SlidersHorizontal /> Your modes
              </DropdownMenuSubTrigger>
              <DropdownMenuSubContent className="max-w-72">
                {own.map((m) => (
                  <DropdownMenuCheckboxItem key={m.id} checked={m.id === mode.id} disabled={!free(m)} onCheckedChange={() => toggle(m.id)}>
                    <span className="truncate">{m.name}</span>
                  </DropdownMenuCheckboxItem>
                ))}
                {own.length > 0 && <DropdownMenuSeparator />}
                <DropdownMenuItem onSelect={() => setManage(true)}>{own.length ? "Create or edit…" : "Make a mode…"}</DropdownMenuItem>
              </DropdownMenuSubContent>
            </DropdownMenuSub>
          )}
          {setup && (
            <DropdownMenuItem onSelect={() => openSettingsAt("connectors")}>
              <Blocks /> Connectors
            </DropdownMenuItem>
          )}
        </DropdownMenuContent>
      </DropdownMenu>
      {project && setup && <Chip label="Project" name={project.name} onRemove={() => setup.onProject(undefined)} />}
      {mode.id !== "general" && <Chip label="Mode" name={mode.id === "private" ? "Private" : mode.name} onRemove={setup && free({}) ? () => setup.onMode("general") : undefined} />}
      <ModesDialog open={manage} onOpenChange={setManage} />
    </>
  );
}

function Chip({ label, name, onRemove }: { label: string; name: string; onRemove?: () => void }) {
  if (!onRemove)
    return (
      <span aria-label={`${label}: ${name}`} role="note" className="px-2 text-[0.8125rem] text-muted-foreground">
        {name}
      </span>
    );
  return (
    <Button type="button" variant="ghost" size="sm" className="h-8 max-w-44 gap-1 px-2.5" aria-label={`${label}: ${name}. Remove`} title={`Remove ${name}`} onClick={onRemove}>
      <span className="truncate">{name}</span> <X className="size-3.5 opacity-60" />
    </Button>
  );
}
