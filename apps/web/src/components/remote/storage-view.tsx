"use client";

import { Download, HardDrive, Lock, Monitor } from "lucide-react";
import { useEffect, useState } from "react";
import { TwoStepGate } from "@/components/account/two-step-gate";
import { Button } from "@/components/ui/button";
import { desktop } from "@/lib/desktop";
import { isOnline } from "@/lib/remote";
import { PcStorage } from "./pc-storage";
import { StorageSettings } from "./storage-settings";
import { useDevices } from "./your-computers";

/** Cowork > Storage: your PC as your own cloud drive, on every device. */
export function StorageView({ onSetup }: { onSetup: () => void }) {
  const b = desktop();
  const devices = useDevices();
  const [myId, setMyId] = useState<string>();
  const [pick, setPick] = useState<string>();
  useEffect(() => {
    b?.device.info().then((d) => setMyId(d.id)).catch(() => {});
  }, [b]);
  // PCs sharing storage, other than the one this is running on (that one is just a folder here).
  const pcs = devices.filter((d) => d.storage_on && d.id !== myId);
  const device = pcs.find((d) => d.id === pick) ?? pcs.find(isOnline) ?? pcs[0];

  return (
    <div className="min-h-0 flex-1 overflow-y-auto">
      <div className="mx-auto grid max-w-5xl gap-6 px-4 py-6">
        <header className="grid gap-1">
          <h2 className="flex items-center gap-2 text-lg font-semibold">
            <HardDrive className="size-5" /> Storage
          </h2>
          <p className="flex items-start gap-1.5 text-sm text-muted-foreground">
            <Lock className="mt-0.5 size-3.5 shrink-0" />
            Your own cloud drive on your PC. Files go straight between your devices, encrypted end to end with post-quantum keys, so nobody in between (us included) can read them.
          </p>
        </header>

        {b?.storage && (
          <section aria-labelledby="this-pc" className="grid gap-3">
            <h3 id="this-pc" className="font-medium">
              This PC
            </h3>
            <StorageSettings onSetup={onSetup} />
          </section>
        )}

        {pcs.length > 1 && (
          <div role="radiogroup" aria-label="Which PC" className="flex flex-wrap gap-2">
            {pcs.map((d) => (
              <Button key={d.id} role="radio" aria-checked={d.id === device?.id} size="sm" variant={d.id === device?.id ? "secondary" : "outline"} onClick={() => setPick(d.id)}>
                <Monitor /> {d.name}
                <span className={`size-2 rounded-full ${isOnline(d) ? "bg-emerald-500" : "bg-muted-foreground/40"}`} aria-label={isOnline(d) ? "Online" : "Offline"} />
              </Button>
            ))}
          </div>
        )}

        {device ? (
          <TwoStepGate onSetup={onSetup} what="Storage" quick>
            {!isOnline(device) && (
              <p role="status" className="rounded-lg border border-amber-500/40 bg-amber-500/10 p-3 text-sm">
                {device.name} is off, asleep or offline (last seen {new Date(device.last_seen).toLocaleString()}). Your files are safe on it; they open again when it&apos;s back on.
              </p>
            )}
            <PcStorage key={device.id} device={device} auto />
          </TwoStepGate>
        ) : (
          !b?.storage && (
            <section className="grid justify-items-start gap-3 rounded-xl border p-5">
              <p className="font-medium">No PC is sharing storage yet</p>
              <ol className="grid list-decimal gap-1 pl-5 text-sm text-muted-foreground">
                <li>On your PC, install MoonlightC and sign in with this account.</li>
                <li>
                  Open <span className="text-foreground">Cowork &gt; Storage</span> there and switch on <span className="text-foreground">Let my other devices store files on this PC</span>.
                </li>
                <li>Come back here: your PC shows up and you can upload right away.</li>
              </ol>
              <Button asChild>
                <a href="/download">
                  <Download /> Get MoonlightC for your PC
                </a>
              </Button>
            </section>
          )
        )}
      </div>
    </div>
  );
}
