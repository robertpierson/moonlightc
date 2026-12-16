"use client";

import { RotateCw } from "lucide-react";
import { useEffect, useState } from "react";
import { TermPane } from "@/components/desktop/terminals";
import { Button } from "@/components/ui/button";
import { mergeFolder } from "@/lib/code";
import { getProject, saveProject } from "@/lib/code-store";
import { desktop } from "@/lib/desktop";

/** PC app: a real terminal in the project's own folder. Files changed there show up here, and the other way round. */
export function ProjectTerminal({ projectId, active }: { projectId: string; active: boolean }) {
  const [cwd, setCwd] = useState<string>();
  const [error, setError] = useState<string>();
  const [run, setRun] = useState(1);
  const [ended, setEnded] = useState(false);

  useEffect(() => {
    const code = desktop()!.code!;
    let base: Record<string, string> | undefined;
    let busy = false;
    const sync = async () => {
      if (busy) return;
      busy = true;
      try {
        const first = getProject(projectId);
        if (!first) return;
        const { files, skipped } = await code.collect(projectId, first.name);
        // Read again after the wait: the person or the AI may have changed something meanwhile.
        const cur = getProject(projectId);
        if (!cur) return;
        // The first time, the project is the truth (as it is when Claude Code starts).
        const m = mergeFolder(cur, base ?? files, files, skipped);
        if (m.project) await saveProject(m.project);
        const dir = m.target || !base ? await code.prepare(projectId, cur.name, m.target ?? files) : undefined;
        if (dir) setCwd(dir);
        base = m.base;
        setError(undefined);
      } catch (e) {
        setError(`Couldn't keep the project and its folder the same: ${e instanceof Error ? e.message : String(e)}`);
      } finally {
        busy = false;
      }
    };
    void sync();
    const t = setInterval(sync, 2000);
    return () => {
      clearInterval(t);
      void sync();
    };
  }, [projectId]);

  return (
    <div className={`${active ? "flex" : "hidden"} min-h-0 min-w-0 flex-1 flex-col`}>
      <p className="truncate border-b px-3 py-1.5 font-mono text-xs text-muted-foreground" title={cwd}>
        {cwd ?? "Opening the project's folder…"}
      </p>
      {error && (
        <p role="alert" className="border-b px-3 py-1.5 text-xs text-destructive">
          {error}
        </p>
      )}
      {cwd && !ended && <TermPane key={run} tab={{ key: run, title: "Terminal", cwd }} active={active} onExit={() => setEnded(true)} />}
      {ended && (
        <div className="flex flex-1 items-center justify-center">
          <Button
            onClick={() => {
              setRun((n) => n + 1);
              setEnded(false);
            }}
          >
            <RotateCw /> Open the terminal again
          </Button>
        </div>
      )}
    </div>
  );
}
