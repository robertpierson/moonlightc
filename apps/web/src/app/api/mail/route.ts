import { connection } from "next/server";
import { checkLogin, listMail, mailError, mailFile, mailHere, markMail, moveMail, readLogin, readMail, sendMail } from "@/lib/mail-server";
import type { Draft, MailBox } from "@/lib/mail-services";

export const maxDuration = 60;

const BOXES: MailBox[] = ["inbox", "sent", "archive", "trash"];
const boxOf = (v: unknown): MailBox => (BOXES.includes(v as MailBox) ? (v as MailBox) : "inbox");

export async function GET() {
  await connection();
  return Response.json({ here: mailHere() }, { status: mailHere() ? 200 : 404 });
}

export async function POST(req: Request) {
  if (!mailHere()) return Response.json({ error: "Email works in the Stjarna app for your computer." }, { status: 404 });
  try {
    const b = (await req.json()) as Record<string, unknown>;
    const login = readLogin(b.login);
    const box = boxOf(b.box);
    const uid = Number(b.uid);
    const needsOne = ["read", "file", "mark", "move"].includes(String(b.do));
    if (needsOne && !(Number.isSafeInteger(uid) && uid > 0)) throw new Error("That email isn't there anymore.");
    switch (b.do) {
      case "check":
        await checkLogin(login);
        return Response.json({ ok: true });
      case "list":
        return Response.json(await listMail(login, { box, search: typeof b.search === "string" ? b.search : undefined, unread: b.unread === true, before: Number(b.before) || undefined }));
      case "read":
        return Response.json(await readMail(login, box, uid, { seen: true }));
      case "file": {
        const f = await mailFile(login, box, uid, Number(b.index) || 0);
        // Always handed over as a download, never opened as a page of the app.
        return new Response(f.bytes, { headers: { "content-type": "application/octet-stream", "content-disposition": "attachment", "x-content-type-options": "nosniff" } });
      }
      case "mark":
        await markMail(login, box, uid, b.unread === true);
        return Response.json({ ok: true });
      case "move":
        return Response.json(await moveMail(login, box, uid, boxOf(b.to)));
      case "send": {
        const d = (b.draft ?? {}) as Partial<Draft>;
        const str = (v: unknown) => (typeof v === "string" ? v : "");
        return Response.json(
          await sendMail(
            login,
            {
              to: str(d.to),
              cc: str(d.cc),
              subject: str(d.subject).replace(/[\r\n]+/g, " "),
              text: str(d.text),
              inReplyTo: str(d.inReplyTo) || undefined,
              references: str(d.references) || undefined,
              files: Array.isArray(d.files) ? d.files.slice(0, 20).map((f) => ({ name: str(f?.name) || "file", type: str(f?.type), data: str(f?.data) })) : undefined,
            },
            str(b.name) || undefined,
          ),
        );
      }
      default:
        throw new Error("Unknown mail request.");
    }
  } catch (e) {
    return Response.json({ error: mailError(e) }, { status: 400 });
  }
}
