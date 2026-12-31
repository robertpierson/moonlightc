"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { count } from "@/lib/count";
import { update, useStore } from "@/lib/store";
import { Kept } from "@/lib/keep-going";
import { EngineModels } from "./engine-models";

function OtherServers() {
  const connections = useStore((s) => s.connections);
  const [servers, setServers] = useState<{ id: string; name: string; baseURL: string }[]>([]);
  useEffect(() => {
    fetch("/api/local-servers")
      .then((r) => r.json())
      .then((d) => setServers(d.servers ?? []))
      .catch(() => {});
  }, []);
  const connect = async (s: { name: string; baseURL: string }) => {
    const res = await fetch("/api/models", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ providerId: "custom", apiKey: "", baseURL: s.baseURL }) });
    const d = (await res.json()) as { models?: { id: string; name: string }[]; error?: string };
    if (!res.ok || !d.models?.length) return toast.error(d.error ?? `${s.name} has no models loaded. Load one in ${s.name}, then try again.`);
    update((st) => ({ ...st, connections: [...st.connections, { id: crypto.randomUUID(), providerId: "custom", apiKey: "", baseURL: s.baseURL, label: s.name, models: d.models!, addedAt: Date.now() }] }));
    toast.success(`${s.name} connected: ${count(d.models.length, "model")}.`);
  };
  const fresh = servers.filter((s) => !connections.some((c) => c.baseURL === s.baseURL));
  if (!fresh.length) return null;
  return (
    <section aria-label="Other local servers" className="flex flex-wrap items-center gap-3 rounded-xl border p-4 text-sm">
      {fresh.map((s) => (
        <div key={s.id} className="flex items-center gap-2">
          <span>{s.name} is running on this computer.</span>
          <Button size="sm" variant="outline" onClick={() => connect(s)}>
            Use its models
          </Button>
        </div>
      ))}
    </section>
  );
}

export function LocalModels({ onChat }: { onChat: () => void }) {
  return (
    <div className="min-h-0 flex-1 overflow-y-auto">
      <div className="mx-auto grid max-w-5xl gap-8 px-4 py-6">
        {/* A download still shows how far it is when you come back. */}
        <Kept id="engine">
          <EngineModels onChat={onChat} />
        </Kept>
        <OtherServers />
      </div>
    </div>
  );
}
