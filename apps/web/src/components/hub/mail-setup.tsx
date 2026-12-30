"use client";

import { ExternalLink } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { addMailAccount, type MailAccount } from "@/lib/mail";
import { isMicrosoft, MAIL_SERVICES, serviceFor } from "@/lib/mail-services";
import { useStore } from "@/lib/store";

const OTHER = "other";
const label = "grid gap-1.5 text-sm font-medium";

/** Adding a mailbox: the address, whose mail it is, and an app password made on that service's own page. */
export function MailSetup({ onDone, onCancel }: { onDone: (a: MailAccount) => void; onCancel?: () => void }) {
  const known = useStore((s) => s.profile?.name) ?? "";
  const [address, setAddress] = useState("");
  const [name, setName] = useState(known);
  const [password, setPassword] = useState("");
  const [chosen, setChosen] = useState<string>();
  const [imap, setImap] = useState("");
  const [smtp, setSmtp] = useState("");
  const [port, setPort] = useState("465");
  const [busy, setBusy] = useState(false);
  const [wrong, setWrong] = useState("");

  const domain = address.trim().toLowerCase().split("@")[1] ?? "";
  const found = serviceFor(address);
  const pick = chosen ?? found?.id ?? (domain.includes(".") ? OTHER : MAIL_SERVICES[0].id);
  const service = MAIL_SERVICES.find((s) => s.id === pick);
  const microsoft = isMicrosoft(address);

  const add = async () => {
    setBusy(true);
    setWrong("");
    try {
      const servers = service ? { imap: service.imap, smtp: service.smtp, smtpPort: service.smtpPort } : { imap: imap.trim() || `imap.${domain}`, smtp: smtp.trim() || `smtp.${domain}`, smtpPort: Number(port) };
      const a = await addMailAccount({ address: address.trim(), name: name.trim() || undefined, ...servers }, password);
      toast.success(`${a.address} is in Orbit.`);
      onDone(a);
    } catch (e) {
      setWrong(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <form
      aria-label="Add a mailbox"
      className="mx-auto grid w-full max-w-md content-start gap-4 px-4 py-8"
      onSubmit={(e) => {
        e.preventDefault();
        void add();
      }}
    >
      <div className="grid gap-1">
        <h3 className="text-lg font-medium">Bring your email in</h3>
        <p className="text-sm text-muted-foreground">Read, answer and search it here, and ask Orbit about it. Nothing goes out until you press Send.</p>
      </div>
      <label className={label}>
        Email address
        <Input type="email" required autoComplete="email" value={address} onChange={(e) => setAddress(e.target.value)} placeholder="you@yourbusiness.com" />
      </label>
      <div className={label}>
        <span id="mail-service">Who runs this mailbox</span>
        <Select value={pick} onValueChange={setChosen}>
          <SelectTrigger aria-labelledby="mail-service" className="w-full">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {MAIL_SERVICES.map((s) => (
              <SelectItem key={s.id} value={s.id}>
                {s.id === "gmail" ? "Google (Gmail or Workspace)" : s.name}
              </SelectItem>
            ))}
            <SelectItem value={OTHER}>Someone else</SelectItem>
          </SelectContent>
        </Select>
      </div>
      {microsoft ? (
        <p role="status" className="rounded-lg border px-3 py-2 text-sm">
          Outlook and Hotmail addresses can&apos;t be added yet. Microsoft stopped letting mail apps in with a password. You can turn on forwarding in Outlook&apos;s settings and add the mailbox it forwards to.
        </p>
      ) : (
        <>
          {!service && (
            <div className="grid grid-cols-[1fr_1fr_auto] gap-2">
              <label className={label}>
                Reading (IMAP)
                <Input value={imap} onChange={(e) => setImap(e.target.value)} placeholder={`imap.${domain || "example.com"}`} />
              </label>
              <label className={label}>
                Sending (SMTP)
                <Input value={smtp} onChange={(e) => setSmtp(e.target.value)} placeholder={`smtp.${domain || "example.com"}`} />
              </label>
              <label className={label}>
                Port
                <Input value={port} onChange={(e) => setPort(e.target.value.replace(/\D/g, ""))} inputMode="numeric" className="w-18" />
              </label>
            </div>
          )}
          <div className="grid gap-1.5">
            <label className={label}>
              App password
              <Input type="password" required autoComplete="off" value={password} onChange={(e) => setPassword(e.target.value)} />
            </label>
            <p className="text-sm text-muted-foreground">{service ? `A password made just for Stjarna, not your normal one. ${service.steps}` : "Your mail provider's settings say which password other mail apps use."}</p>
            {service && (
              <a href={service.passwordPage} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 justify-self-start text-sm text-link underline underline-offset-4">
                Make one at {service.name} <ExternalLink aria-hidden className="size-3.5" />
              </a>
            )}
          </div>
          <label className={label}>
            Your name, as people see it
            <Input value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" />
          </label>
        </>
      )}
      {wrong && (
        <p role="alert" className="text-sm text-destructive">
          {wrong}
        </p>
      )}
      <div className="flex gap-2">
        <Button type="submit" disabled={busy || microsoft}>
          {busy ? "Signing in…" : "Add mailbox"}
        </Button>
        {onCancel && (
          <Button type="button" variant="ghost" onClick={onCancel}>
            Cancel
          </Button>
        )}
      </div>
      <p className="text-xs text-muted-foreground">Your PC talks to your mail service directly. The password is locked in this PC&apos;s own keychain. When you ask AI about an email, that email goes to the AI you picked.</p>
    </form>
  );
}
