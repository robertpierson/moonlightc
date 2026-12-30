import { createHash } from "node:crypto";
import { ImapFlow, type FetchMessageObject, type MessageStructureObject, type SearchObject } from "imapflow";
import nodemailer from "nodemailer";
import MailComposer from "nodemailer/lib/mail-composer";
import PostalMime from "postal-mime";
import { MAIL_SERVICES, readAddresses, type Draft, type MailBox, type MailMessage, type MailSummary } from "./mail-services";

// Reads and sends mail from the PC app's own server, straight to the mail service. Nothing passes through Stjarna.

/** Local fake mail servers, for the end-to-end tests only. */
const TEST = process.env.MOONC_ALLOW_PRIVATE_URLS === "1" && !process.env.VERCEL;

export interface MailLogin {
  address: string;
  password: string;
  imap: string;
  smtp: string;
  smtpPort: number;
}

/** Mail runs on the person's own PC only: a website must never hold someone's mail password. */
export const mailHere = () => process.env.MOONC_DESKTOP === "1" || TEST;

const PAGE = 40;
/** Bigger messages than this (huge attachments) are opened without their files. */
const MAX_BYTES = 30_000_000;

const HOST = /^(?=.{4,253}$)[a-z0-9-]+(\.[a-z0-9-]+)+$/i;
export function readLogin(raw: unknown): MailLogin {
  const l = (raw ?? {}) as Partial<MailLogin>;
  const [address] = readAddresses(String(l.address ?? ""));
  if (!address) throw new Error("Type your email address.");
  if (typeof l.password !== "string" || !l.password) throw new Error("This mailbox needs its app password again.");
  const imap = String(l.imap ?? "").trim();
  const smtp = String(l.smtp ?? "").trim();
  if (!HOST.test(imap) || !HOST.test(smtp)) throw new Error("Type the mail servers like imap.example.com and smtp.example.com.");
  // Google shows its app passwords in groups of four. The spaces are only for reading.
  const google = imap === "imap.gmail.com";
  return { address, password: google ? l.password.replace(/\s+/g, "") : l.password.trim(), imap, smtp, smtpPort: Number(l.smtpPort) === 587 ? 587 : 465 };
}

const [testImap, testSmtp] = (process.env.MOONC_TEST_MAIL_PORTS ?? "").split(",").map(Number);
const testing = (host: string) => TEST && host === "127.0.0.1" && !!testImap;

// One open line per mailbox, closed after a quiet while, so going from one message to the next is quick.
const open = new Map<string, { client: Promise<ImapFlow>; timer?: NodeJS.Timeout }>();
const idOf = (l: MailLogin) => createHash("sha256").update(JSON.stringify([l.imap, l.address, l.password])).digest("hex");

async function connect(l: MailLogin): Promise<ImapFlow> {
  const id = idOf(l);
  const had = open.get(id);
  if (had) {
    const client = await had.client.catch(() => undefined);
    if (client?.usable) return client;
    open.delete(id);
  }
  const client = new ImapFlow({
    host: l.imap,
    ...(testing(l.imap) ? { port: testImap, secure: false, doSTARTTLS: false } : { port: 993, secure: true }),
    auth: { user: l.address, pass: l.password },
    logger: false,
    connectionTimeout: 15_000,
    greetingTimeout: 10_000,
    socketTimeout: 60_000,
  });
  // A line that drops while nobody is using it is opened again next time.
  client.on("error", () => open.delete(id));
  client.on("close", () => open.delete(id));
  const ready = client.connect().then(() => client);
  open.set(id, { client: ready });
  try {
    return await ready;
  } catch (e) {
    open.delete(id);
    client.close();
    throw e;
  }
}

function rest(l: MailLogin) {
  const line = open.get(idOf(l));
  if (!line) return;
  clearTimeout(line.timer);
  line.timer = setTimeout(() => void line.client.then((c) => c.logout()).catch(() => {}), 45_000);
  line.timer.unref();
}

/** What went wrong, in words that say what to do. */
export function mailError(e: unknown): string {
  const x = e as { authenticationFailed?: boolean; code?: string; responseCode?: number; response?: string; responseText?: string; message?: string };
  if (x.authenticationFailed || x.code === "EAUTH" || x.responseCode === 535) return "Your mail service didn't accept that password. Make a new app password and paste it here. Your normal password won't work.";
  if (["ENOTFOUND", "EAI_AGAIN"].includes(x.code ?? "")) return "That mail server wasn't found. Check its name and your internet.";
  if (["ECONNREFUSED", "ETIMEDOUT", "ECONNRESET", "ESOCKET", "ETLS", "CONNECT_TIMEOUT", "GREETING_TIMEOUT", "NoConnection", "EConnectionClosed"].includes(x.code ?? "")) return "Your mail service didn't answer. Try again in a moment.";
  if (x.code === "EENVELOPE") return `Your mail service refused an address: ${x.response ?? x.message}`;
  return x.responseText || x.message || "Your mail service returned an error.";
}

const USE: Record<Exclude<MailBox, "inbox">, string[]> = { sent: ["\\Sent"], archive: ["\\Archive", "\\All"], trash: ["\\Trash"] };
async function pathOf(c: ImapFlow, box: MailBox): Promise<string> {
  if (box === "inbox") return "INBOX";
  const all = await c.list();
  for (const use of USE[box]) {
    const hit = all.find((m) => m.specialUse === use);
    if (hit) return hit.path;
  }
  throw new Error(`This mailbox has no ${box} folder.`);
}

async function inBox<T>(l: MailLogin, box: MailBox, work: (c: ImapFlow) => Promise<T>): Promise<T> {
  const c = await connect(l);
  const lock = await c.getMailboxLock(await pathOf(c, box));
  try {
    return await work(c);
  } finally {
    lock.release();
    rest(l);
  }
}

const hasFiles = (s?: MessageStructureObject): boolean => !!s && (s.disposition === "attachment" || !!s.childNodes?.some(hasFiles));
/** Senders choose their own name, so it loses every sign that could end it early and pass for one more address. */
export const people = (list?: { name?: string; address?: string }[]) =>
  (list ?? [])
    .map(({ name, address = "" }) => {
      const plain = name?.replace(/["\\<>]/g, "").trim();
      return plain && plain !== address ? `${/[,;]/.test(plain) ? `"${plain}"` : plain} <${address}>` : address;
    })
    .join(", ");
const summary = (m: FetchMessageObject): MailSummary => ({
  uid: m.uid,
  from: { name: m.envelope?.from?.[0]?.name || m.envelope?.from?.[0]?.address || "Unknown", address: m.envelope?.from?.[0]?.address ?? "" },
  to: people(m.envelope?.to),
  subject: m.envelope?.subject || "(no subject)",
  date: new Date(m.internalDate ?? m.envelope?.date ?? 0).toISOString(),
  unread: !m.flags?.has("\\Seen"),
  files: hasFiles(m.bodyStructure),
});

export async function listMail(l: MailLogin, { box = "inbox", search, unread, before }: { box?: MailBox; search?: string; unread?: boolean; before?: number } = {}) {
  return inBox(l, box, async (c) => {
    const words = search?.trim().slice(0, 200);
    const q: SearchObject = {
      ...(unread ? { seen: false } : {}),
      ...(words ? (c.capabilities.has("X-GM-EXT-1") ? { gmraw: words } : { or: [{ subject: words }, { from: words }, { body: words }] }) : {}),
    };
    // Newest first. The numbers grow with time, so a page is the highest ones below where the last page ended.
    const all = ((await c.search(Object.keys(q).length ? q : { all: true }, { uid: true })) || []).filter((u) => !before || u < before).sort((a, b) => b - a);
    const page = all.slice(0, PAGE);
    const found: MailSummary[] = [];
    if (page.length) for await (const m of c.fetch(page, { uid: true, envelope: true, flags: true, internalDate: true, bodyStructure: true }, { uid: true })) found.push(summary(m));
    const count = box === "inbox" ? await c.status("INBOX", { unseen: true }) : undefined;
    return { messages: found.sort((a, b) => b.uid - a.uid), more: all.length > page.length, unseen: (count || undefined)?.unseen };
  });
}

async function parsed(c: ImapFlow, uid: number) {
  const m = await c.fetchOne(String(uid), { uid: true, envelope: true, flags: true, internalDate: true, bodyStructure: true, size: true, source: { maxLength: MAX_BYTES } }, { uid: true });
  if (!m || !m.source) throw new Error("That email isn't there anymore.");
  return { m, mail: await PostalMime.parse(m.source) };
}

/** Words of an email that only came as a web page. */
export const htmlToText = (html: string) =>
  html
    .replace(/<(style|script|head|title)\b[\s\S]*?<\/\1\s*>/gi, " ")
    .replace(/<br\s*\/?>|<\/(p|div|tr|li|h[1-6]|blockquote)\s*>/gi, "\n")
    .replace(/<[^>]+>/g, " ")
    .replace(/&(nbsp|zwnj|#8199|#847|#173|shy);/gi, " ")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&(#39|apos|rsquo|#8217);/gi, "'")
    .replace(/&amp;/gi, "&")
    .replace(/[^\S\n]+/g, " ")
    .replace(/ *\n */g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();

/** Pictures that came inside the email go where its page points at them ("cid:"), up to 12 MB in all, however often it points. */
const withPictures = (html: string | undefined, files: { contentId?: string; mimeType: string; content: unknown }[]) => {
  let left = 12_000_000;
  return html?.replace(/cid:([^"'\s)>]+)/gi, (all, id: string) => {
    const f = files.find((x) => x.contentId?.replace(/^<|>$/g, "") === decodeURIComponent(id) && /^image\/(?:png|jpe?g|gif|webp)$/i.test(x.mimeType));
    const bytes = f?.content as ArrayBuffer | undefined;
    if (!f || !bytes || bytes.byteLength > Math.min(left, 4_000_000)) return all;
    left -= bytes.byteLength;
    return `data:${f.mimeType};base64,${Buffer.from(bytes).toString("base64")}`;
  });
};

export async function readMail(l: MailLogin, box: MailBox, uid: number, { seen = false } = {}): Promise<MailMessage> {
  return inBox(l, box, async (c) => {
    const { m, mail } = await parsed(c, uid);
    if (seen && !m.flags?.has("\\Seen")) await c.messageFlagsAdd(String(uid), ["\\Seen"], { uid: true });
    return {
      ...summary(m),
      unread: seen ? false : !m.flags?.has("\\Seen"),
      cc: people(m.envelope?.cc),
      replyTo: people(m.envelope?.replyTo) || undefined,
      text: mail.text?.trim() || htmlToText(mail.html ?? ""),
      html: withPictures(mail.html, mail.attachments),
      attachments: mail.attachments.flatMap((a, index) => (a.disposition === "inline" && a.contentId ? [] : [{ index, name: a.filename || "file", type: a.mimeType, size: (a.content as ArrayBuffer).byteLength }])),
      messageId: mail.messageId,
      references: mail.references,
    };
  });
}

export async function mailFile(l: MailLogin, box: MailBox, uid: number, index: number) {
  return inBox(l, box, async (c) => {
    const file = (await parsed(c, uid)).mail.attachments[index];
    if (!file) throw new Error("That file isn't there anymore.");
    return { name: file.filename || "file", bytes: file.content as ArrayBuffer };
  });
}

export const markMail = (l: MailLogin, box: MailBox, uid: number, unread: boolean) =>
  inBox(l, box, (c) => (unread ? c.messageFlagsRemove(String(uid), ["\\Seen"], { uid: true }) : c.messageFlagsAdd(String(uid), ["\\Seen"], { uid: true })));

/** Archive, delete (into the mail service's own trash) or put back. Resolves with its number in the new folder, for Undo. */
export async function moveMail(l: MailLogin, box: MailBox, uid: number, to: MailBox) {
  return inBox(l, box, async (c) => {
    const moved = await c.messageMove(String(uid), await pathOf(c, to), { uid: true });
    if (!moved) throw new Error("Your mail service didn't move that email.");
    return { uid: moved.uidMap?.get(uid) };
  });
}

/** The way out. The line is always secured before the password goes over it. */
const outgoing = (l: MailLogin) =>
  nodemailer.createTransport({
    host: l.smtp,
    ...(testing(l.smtp) ? { port: testSmtp, secure: false, ignoreTLS: true } : { port: l.smtpPort, secure: l.smtpPort === 465, requireTLS: true }),
    auth: { user: l.address, pass: l.password },
    connectionTimeout: 15_000,
    greetingTimeout: 10_000,
    socketTimeout: 60_000,
  });

export async function sendMail(l: MailLogin, d: Draft, name?: string) {
  const to = readAddresses(d.to);
  const cc = readAddresses(d.cc ?? "");
  if (!to.length) throw new Error("Say who it goes to.");
  const mail = {
    from: name ? { name: name.slice(0, 100), address: l.address } : l.address,
    to,
    cc: cc.length ? cc : undefined,
    subject: d.subject.slice(0, 500),
    text: d.text.slice(0, 500_000),
    attachments: d.files?.map((f) => ({ filename: f.name, contentType: f.type || undefined, content: Buffer.from(f.data, "base64") })),
    inReplyTo: d.inReplyTo,
    references: d.references,
  };
  // Written once, so the copy in Sent is the very same message.
  const raw = await new MailComposer(mail).compile().build();
  await outgoing(l).sendMail({ envelope: { from: l.address, to: [...to, ...cc] }, raw });
  if (MAIL_SERVICES.some((s) => s.keepsSent && s.smtp === l.smtp)) return { filed: true };
  // It has gone out. A copy that can't be filed must not look like a failed send, or people send twice.
  try {
    const c = await connect(l);
    await c.append(await pathOf(c, "sent"), raw, ["\\Seen"]);
    rest(l);
    return { filed: true };
  } catch {
    return { filed: false };
  }
}

/** Checks both ways in: reading and sending. */
export async function checkLogin(l: MailLogin) {
  await connect(l);
  rest(l);
  await outgoing(l).verify();
}
