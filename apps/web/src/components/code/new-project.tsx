"use client";

import { FolderOpen } from "lucide-react";
import { useRef, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { projectFromFiles, TEMPLATES, type CodeProject, type Template } from "@/lib/code";
import { saveProject } from "@/lib/code-store";

/** The "new code project" dialog (used by the Code sidebar and the empty Code screen). */
export function NewProject({ open, onOpenChange, onCreate, folder }: { open: boolean; onOpenChange: (o: boolean) => void; onCreate: (p: CodeProject) => void; folder?: string }) {
  const [name, setName] = useState("");
  const [template, setTemplate] = useState<Template>("react");
  const picker = useRef<HTMLInputElement>(null);
  // A project from a folder already on this computer (a site or game made elsewhere, by hand or by Claude Code).
  const fromFolder = async (list: FileList | null) => {
    if (!list?.length) return;
    const picked = await Promise.all(
      [...list].filter((f) => f.size <= 1_000_000 && !/(^|\/)(node_modules|\.git)\//.test(f.webkitRelativePath)).map(async (f) => ({ path: f.webkitRelativePath || f.name, text: await f.text() })),
    );
    const r = projectFromFiles(picked);
    if (!Object.keys(r.files).length) return toast.error("That folder has no code or text files to bring in.");
    const p: CodeProject = { id: crypto.randomUUID(), name: name.trim() || r.name.slice(0, 60) || "My app", template: r.template, files: r.files, history: [], updatedAt: Date.now(), folder };
    await saveProject(p);
    onCreate(p);
    onOpenChange(false);
    setName("");
    toast.success(`${p.name} is ready${r.skipped.length ? ` (${r.skipped.length} big files left out)` : ""}.`);
  };
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>New code project</DialogTitle>
          <DialogDescription>Describe what you want afterwards; the AI writes the code and you see it run.</DialogDescription>
        </DialogHeader>
        <form
          className="grid gap-3"
          onSubmit={(e) => {
            e.preventDefault();
            const p: CodeProject = { id: crypto.randomUUID(), name: name.trim() || "My app", template, files: { ...TEMPLATES[template].files }, history: [], updatedAt: Date.now(), folder };
            saveProject(p);
            onCreate(p);
            onOpenChange(false);
            setName("");
          }}
        >
          <div className="grid gap-1.5">
            <Label htmlFor="code-name">Name</Label>
            <Input id="code-name" maxLength={60} value={name} onChange={(e) => setName(e.target.value)} placeholder="Recipe finder" />
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="code-template">Kind</Label>
            <Select value={template} onValueChange={(v) => setTemplate(v as Template)}>
              <SelectTrigger id="code-template" className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {(Object.keys(TEMPLATES) as Template[]).map((t) => (
                  <SelectItem key={t} value={t}>
                    {TEMPLATES[t].label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <Button type="submit">Create project</Button>
        </form>
        <div className="grid gap-2 border-t pt-3">
          <span className="text-sm text-muted-foreground">Already have it on this computer?</span>
          <Button type="button" variant="outline" onClick={() => picker.current?.click()}>
            <FolderOpen /> Start from a folder
          </Button>
          <input
            ref={picker}
            type="file"
            className="hidden"
            aria-label="Folder to start from"
            // eslint-disable-next-line @typescript-eslint/no-explicit-any -- not in React's types yet
            {...({ webkitdirectory: "", directory: "" } as any)}
            multiple
            onChange={(e) => {
              void fromFolder(e.target.files);
              e.target.value = "";
            }}
          />
        </div>
      </DialogContent>
    </Dialog>
  );
}
