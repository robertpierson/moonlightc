// A small mailbox for the end-to-end tests: IMAP on 4051, SMTP on 4052, and on 4050 a calendar file, what was sent, and a reset.
// It speaks just the parts of the mail protocols the app uses. The password is "app-pass", and every address has a mailbox of
// its own, so tests can run side by side.
import { createServer as http } from "node:http";
import { createServer as tcp } from "node:net";

const text = (from, subject, date, body, extra = "") => `From: ${from}\r\nTo: Shawn <me@shop.example>\r\nSubject: ${subject}\r\nDate: ${date}\r\nMessage-ID: <${subject.replace(/\W/g, "")}@shop.example>\r\n${extra}${body}`;
const hours = (n) => new Date(Date.now() - n * 3_600_000).toUTCString().replace("GMT", "+0000");
const fresh = (who) => ({
  INBOX: [
    { uid: 1, flags: new Set(["\\Seen"]), from: ["Pat Lee", "pat", "paper.example"], subject: "Invoice 204", raw: text("Pat Lee <pat@paper.example>", "Invoice 204", hours(50), "--b\r\nContent-Type: text/plain\r\n\r\nThe invoice is attached.\r\n--b\r\nContent-Type: application/pdf; name=invoice-204.pdf\r\nContent-Disposition: attachment; filename=invoice-204.pdf\r\nContent-Transfer-Encoding: base64\r\n\r\nJVBERi0xLjQK\r\n--b--\r\n", "MIME-Version: 1.0\r\nContent-Type: multipart/mixed; boundary=b\r\n\r\n"), file: true, hours: 50 },
    { uid: 2, flags: new Set(), from: ["News Weekly", "news", "weekly.example"], subject: "This week in paper", raw: text("News Weekly <news@weekly.example>", "This week in paper", hours(20), `<h1>Paper is back</h1><img src="http://127.0.0.1:4050/track.png?who=${encodeURIComponent(who)}"><script>parent.document.title="broken in"</script><p>Read all about it.</p>`, "Content-Type: text/html\r\n\r\n"), hours: 20 },
    { uid: 3, flags: new Set(), from: ["Ann Ray", "ann", "bakery.example"], subject: "Order for Friday", raw: text("Ann Ray <ann@bakery.example>", "Order for Friday", hours(1), "Hi Shawn,\r\n\r\nCan you do 40 boxes by Friday at noon?\r\n\r\nAnn\r\n", "Content-Type: text/plain\r\n\r\n"), hours: 1 },
  ],
  Sent: [],
  Archive: [],
  Trash: [],
});
const people = new Map();
const mailbox = (who) => people.get(who) ?? people.set(who, { boxes: fresh(who), sent: [], tracked: 0 }).get(who);
let next = 100;
const USES = { Sent: "\\Sent", Archive: "\\Archive", Trash: "\\Trash" };

const q = (s) => (s == null ? "NIL" : `"${String(s).replace(/(["\\])/g, "\\$1")}"`);
const addr = ([name, user, host]) => `((${q(name)} NIL ${q(user)} ${q(host)}))`;
const plain = (m) => `("TEXT" "PLAIN" NIL NIL NIL "7BIT" ${m.raw.length} 1 NIL NIL NIL NIL)`;
const shape = (m) => (m.file ? `(${plain(m)}("APPLICATION" "PDF" ("NAME" "invoice-204.pdf") NIL NIL "BASE64" 12 NIL ("ATTACHMENT" ("FILENAME" "invoice-204.pdf")) NIL NIL) "MIXED" NIL NIL NIL NIL)` : plain(m));
const envelope = (m) => {
  const f = addr(m.from);
  return `(${q(new Date(Date.now() - m.hours * 3_600_000).toUTCString())} ${q(m.subject)} ${f} ${f} ${f} ((${q("Shawn")} NIL "me" "shop.example")) NIL NIL NIL ${q(`<${m.subject.replace(/\W/g, "")}@shop.example>`)})`;
};
const inside = (d) => {
  const [, day, mon, year, time] = /\w+, (\d+) (\w+) (\d+) ([\d:]+)/.exec(new Date(Date.now() - d * 3_600_000).toUTCString());
  return `"${day}-${mon}-${year} ${time} +0000"`;
};
const uids = (set, list) => {
  const top = Math.max(0, ...list.map((m) => m.uid));
  const parts = set.split(",").map((p) => p.split(":").map((n) => (n === "*" ? top : Number(n))));
  return list.filter((m) => parts.some(([a, b = a]) => m.uid >= Math.min(a, b) && m.uid <= Math.max(a, b)));
};

tcp((s) => {
  let box;
  let who;
  let buffer = "";
  let literal; // an APPEND waiting for its message
  s.on("error", () => {});
  s.write("* OK ready\r\n");
  s.on("data", (d) => {
    buffer += d.toString("latin1");
    for (;;) {
      if (literal) {
        if (buffer.length < literal.size + 2) return;
        const raw = buffer.slice(0, literal.size);
        buffer = buffer.slice(literal.size + 2);
        mailbox(who).boxes[literal.box].push({ uid: ++next, flags: new Set(["\\Seen"]), from: ["Shawn", "me", "shop.example"], subject: /^Subject: (.*)$/im.exec(raw)?.[1].trim() ?? "", raw, hours: 0 });
        s.write(`${literal.tag} OK [APPENDUID 1 ${next}] done\r\n`);
        literal = undefined;
        continue;
      }
      const end = buffer.indexOf("\r\n");
      if (end < 0) return;
      const line = buffer.slice(0, end);
      buffer = buffer.slice(end + 2);
      run(line);
    }
  });
  const run = (line) => {
    if (process.env.MAIL_LOG) console.log("C:", line.replace(/app-pass/, "***"));
    const [, tag, rest] = /^(\S+) (.*)$/.exec(line) ?? [];
    if (!tag) return;
    const { boxes } = mailbox(who);
    const ok = (more = "done") => s.write(`${tag} OK ${more}\r\n`);
    const name = (n) => n?.replace(/^"|"$/g, "");
    const cmd = rest.toUpperCase();
    if (cmd === "CAPABILITY") return s.write("* CAPABILITY IMAP4rev1 UIDPLUS MOVE SPECIAL-USE UNSELECT\r\n"), ok();
    if (cmd.startsWith("LOGIN")) return /app-pass/.test(rest) ? ((who = rest.split(" ")[1].replace(/"/g, "")), ok("[CAPABILITY IMAP4rev1 UIDPLUS MOVE SPECIAL-USE UNSELECT] in")) : s.write(`${tag} NO [AUTHENTICATIONFAILED] Invalid credentials\r\n`);
    if (/^(X?LIST|LSUB)/.test(cmd)) {
      if (/^LIST "" ""/.test(cmd)) return s.write('* LIST (\\Noselect) "/" ""\r\n'), ok();
      for (const b of Object.keys(boxes)) s.write(`* ${cmd.startsWith("LSUB") ? "LSUB" : "LIST"} (\\HasNoChildren${USES[b] ? ` ${USES[b]}` : ""}) "/" "${b}"\r\n`);
      return ok();
    }
    if (/^(SELECT|EXAMINE)/.test(cmd)) {
      box = name(rest.split(" ")[1]);
      s.write(`* ${boxes[box].length} EXISTS\r\n* 0 RECENT\r\n* FLAGS (\\Seen \\Deleted)\r\n* OK [PERMANENTFLAGS (\\Seen \\Deleted \\*)] ok\r\n* OK [UIDVALIDITY 1] ok\r\n* OK [UIDNEXT ${next + 1}] ok\r\n`);
      return ok("[READ-WRITE] in");
    }
    if (cmd.startsWith("STATUS")) {
      const b = name(rest.split(" ")[1]);
      s.write(`* STATUS "${b}" (UNSEEN ${boxes[b].filter((m) => !m.flags.has("\\Seen")).length})\r\n`);
      return ok();
    }
    if (cmd.startsWith("UID SEARCH")) {
      const words = [...rest.matchAll(/(?:SUBJECT|FROM|BODY) (?:"([^"]*)"|(\S+))/gi)].map((m) => (m[1] ?? m[2]).toLowerCase());
      const hits = boxes[box].filter((m) => (!/UNSEEN/.test(cmd) || !m.flags.has("\\Seen")) && (!words.length || words.some((w) => m.raw.toLowerCase().includes(w))));
      s.write(`* SEARCH ${hits.map((m) => m.uid).join(" ")}\r\n`);
      return ok();
    }
    if (cmd.startsWith("UID FETCH")) {
      const list = boxes[box];
      for (const m of uids(rest.split(" ")[2], list)) {
        const bits = [`UID ${m.uid}`, `FLAGS (${[...m.flags].join(" ")})`];
        if (cmd.includes("ENVELOPE")) bits.push(`ENVELOPE ${envelope(m)}`);
        if (cmd.includes("INTERNALDATE")) bits.push(`INTERNALDATE ${inside(m.hours)}`);
        if (cmd.includes("BODYSTRUCTURE")) bits.push(`BODYSTRUCTURE ${shape(m)}`);
        if (cmd.includes("RFC822.SIZE")) bits.push(`RFC822.SIZE ${m.raw.length}`);
        if (/BODY\.PEEK\[\]/.test(cmd)) bits.push(`BODY[]${/\]<0\./.test(cmd) ? "<0>" : ""} {${Buffer.byteLength(m.raw)}}\r\n${m.raw}`);
        s.write(`* ${list.indexOf(m) + 1} FETCH (${bits.join(" ")})\r\n`);
      }
      return ok();
    }
    if (cmd.startsWith("UID STORE")) {
      const [, , set, how] = rest.split(" ");
      for (const m of uids(set, boxes[box])) for (const f of rest.match(/\\\w+/g) ?? []) m.flags[how.startsWith("+") ? "add" : "delete"](f);
      return ok();
    }
    if (cmd.startsWith("UID MOVE")) {
      const [, , set, to] = rest.split(" ");
      for (const m of uids(set, boxes[box])) {
        const was = m.uid;
        const at = boxes[box].indexOf(m);
        boxes[box].splice(at, 1);
        boxes[name(to)].push({ ...m, uid: ++next });
        s.write(`* OK [COPYUID 1 ${was} ${next}] moved\r\n* ${at + 1} EXPUNGE\r\n`);
      }
      return ok();
    }
    if (cmd.startsWith("APPEND")) {
      literal = { tag, box: name(rest.split(" ")[1]), size: Number(/\{(\d+)\+?\}$/.exec(rest)[1]) };
      return s.write("+ go on\r\n");
    }
    if (cmd === "LOGOUT") return s.write("* BYE\r\n"), ok(), s.end();
    if (/^(NOOP|UNSELECT|CLOSE|IDLE|DONE|CHECK)/.test(cmd)) return ok();
    s.write(`${tag} BAD ${rest.split(" ")[0]} isn't in this mailbox\r\n`);
  };
}).listen(4051, "127.0.0.1");

tcp((s) => {
  let data;
  let who;
  let to = [];
  let buffer = "";
  s.on("error", () => {});
  s.write("220 mail ready\r\n");
  s.on("data", (d) => {
    buffer += d;
    if (data) {
      const end = buffer.indexOf("\r\n.\r\n");
      if (end < 0) return;
      mailbox(who).sent.push({ to, raw: buffer.slice(0, end) });
      buffer = buffer.slice(end + 5);
      data = false;
      to = [];
      return s.write("250 sent\r\n");
    }
    let end;
    while ((end = buffer.indexOf("\r\n")) >= 0) {
      const line = buffer.slice(0, end);
      buffer = buffer.slice(end + 2);
      if (/^EHLO/i.test(line)) s.write("250-hi\r\n250 AUTH PLAIN\r\n");
      else if (/^AUTH PLAIN/i.test(line)) {
        const [, user, pass] = Buffer.from(line.split(" ")[2], "base64").toString().split("\0");
        who = user;
        s.write(pass === "app-pass" ? "235 in\r\n" : "535 no\r\n");
      }
      else if (/^RCPT/i.test(line)) (to.push(/<(.+)>/.exec(line)[1]), s.write("250 ok\r\n"));
      else if (/^DATA/i.test(line)) ((data = true), s.write("354 go\r\n"));
      else if (/^QUIT/i.test(line)) s.end("221 bye\r\n");
      else s.write("250 ok\r\n");
    }
  });
}).listen(4052, "127.0.0.1");

const stamp = (d) => d.toISOString().replace(/[-:]|\.\d{3}/g, "");
http((req, res) => {
  const url = new URL(req.url, "http://127.0.0.1");
  const who = url.searchParams.get("who");
  if (url.pathname === "/reset") people.delete(who);
  if (url.pathname === "/track.png") mailbox(who).tracked++;
  if (url.pathname === "/calendar.ics") {
    const at = new Date();
    at.setHours(15, 0, 0, 0);
    res.setHeader("content-type", "text/calendar");
    return res.end(`BEGIN:VCALENDAR\r\nVERSION:2.0\r\nX-WR-CALNAME:Shop\r\nBEGIN:VEVENT\r\nUID:1\r\nDTSTART:${stamp(at)}\r\nDTEND:${stamp(new Date(at.getTime() + 1_800_000))}\r\nRRULE:FREQ=DAILY;COUNT=3\r\nSUMMARY:Supplier call\r\nDESCRIPTION:Join at https://meet.google.com/abc-defg-hij\r\nEND:VEVENT\r\nEND:VCALENDAR\r\n`);
  }
  res.setHeader("content-type", "application/json");
  const { boxes, sent, tracked } = mailbox(who);
  res.end(JSON.stringify({ sent, tracked, boxes: Object.fromEntries(Object.entries(boxes).map(([k, v]) => [k, v.map((m) => ({ uid: m.uid, subject: m.subject, seen: m.flags.has("\\Seen") }))])) }));
}).listen(4050, "127.0.0.1");
