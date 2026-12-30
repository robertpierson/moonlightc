import { describe, expect, it } from "vitest";
import { comingUp, googleEventLink } from "./calendar-links";
import { readCalendar } from "./calendar-feed";
import { aboutMail, takeEmail } from "./mail";
import { htmlToText, readLogin } from "./mail-server";
import { isMicrosoft, readAddresses, replyTo, serviceFor, type MailMessage } from "./mail-services";

describe("addresses", () => {
  it("reads names, commas in names and plain addresses", () => {
    expect(readAddresses('"Doe, Ann" <ann@x.com>, bob@y.co.uk; ')).toEqual(["ann@x.com", "bob@y.co.uk"]);
  });
  it("refuses anything that isn't an address, so nothing goes to a wrong place", () => {
    for (const bad of ["ann", "ann@x", "ann@x.com bob@y.com", "a@x.com\r\nBcc: c@z.com"]) expect(() => readAddresses(bad)).toThrow(/isn't an email address/);
  });
  it("knows whose mailbox it is", () => {
    expect(serviceFor("Me@Gmail.com ")?.id).toBe("gmail");
    expect(serviceFor("me@shop.example")).toBeUndefined();
    expect(isMicrosoft("me@hotmail.co.uk")).toBe(true);
    expect(isMicrosoft("me@outlook-shop.com")).toBe(false);
  });
});

it("a login needs real mail servers, and Google's spaces come out of the password", () => {
  const ok = { address: "me@gmail.com", password: "abcd efgh ijkl mnop", imap: "imap.gmail.com", smtp: "smtp.gmail.com", smtpPort: 465 };
  expect(readLogin(ok).password).toBe("abcdefghijklmnop");
  expect(() => readLogin({ ...ok, imap: "localhost" })).toThrow(/mail servers/);
  expect(() => readLogin({ ...ok, imap: "a.b/c" })).toThrow(/mail servers/);
  expect(() => readLogin({ ...ok, password: "" })).toThrow(/app password/);
});

it("an answer stays in its thread and goes where the sender asked", () => {
  const m = { subject: "Order", from: { name: "Ann", address: "ann@x.com" }, messageId: "<2@x>", references: "<1@x>" } as MailMessage;
  expect(replyTo(m)).toMatchObject({ to: "ann@x.com", subject: "Re: Order", inReplyTo: "<2@x>", references: "<1@x> <2@x>" });
  expect(replyTo({ ...m, subject: "RE: Order", replyTo: "orders@x.com" })).toMatchObject({ to: "orders@x.com", subject: "RE: Order" });
});

it("takes the email Orbit wrote out of its reply", () => {
  expect(takeEmail('Sure.\n<email to="ann@x.com" subject="Re: Order" id="3">\nHi Ann,\n\nYes.\n</email>')).toEqual({ text: "Sure.", email: { to: "ann@x.com", subject: "Re: Order", text: "Hi Ann,\n\nYes.", uid: 3 } });
  // Still being written: the tag never shows.
  expect(takeEmail('Sure.\n<email to="a@x.com" subject="Hi">\nHi A').text).toBe("Sure.");
  expect(takeEmail("Nothing new.")).toEqual({ text: "Nothing new." });
});

it("knows when a text is about email", () => {
  expect(aboutMail("any new emails?")).toBe(true);
  expect(aboutMail("what did Ann say", true)).toBe(true);
  expect(aboutMail("what did Ann say")).toBe(false);
  expect(aboutMail("build me a website for the shop", true)).toBe(false);
});

it("turns a web page email into words", () => {
  expect(htmlToText("<style>p{}</style><p>Hi&nbsp;Ann</p><p>5 &lt; 6 &amp; 7</p><script>x()</script>")).toBe("Hi Ann\n5 < 6 & 7");
});

describe("calendars by link", () => {
  const ics = (body: string) => `BEGIN:VCALENDAR\r\nVERSION:2.0\r\nX-WR-CALNAME:Shop\r\n${body}\r\nEND:VCALENDAR`;
  const now = new Date("2026-12-10T12:00:00Z");
  it("writes out repeats, leaves out cancelled days, and finds the video call", () => {
    const { name, events } = readCalendar(
      ics(
        "BEGIN:VEVENT\r\nUID:a\r\nDTSTART:20261201T150000Z\r\nDTEND:20261201T153000Z\r\nRRULE:FREQ=WEEKLY;COUNT=4\r\nEXDATE:20261215T150000Z\r\nSUMMARY:Supplier\r\nDESCRIPTION:Join https://meet.google.com/abc-defg-hij now\r\nEND:VEVENT\r\nBEGIN:VEVENT\r\nUID:b\r\nDTSTART;VALUE=DATE:20261224\r\nDTEND;VALUE=DATE:20261226\r\nSUMMARY:Closed\r\nEND:VEVENT",
      ),
      now,
    );
    expect(name).toBe("Shop");
    expect(events.filter((e) => e.title === "Supplier").map((e) => e.start.slice(0, 10))).toEqual(["2026-12-01", "2026-12-08", "2026-12-22"]);
    expect(events[0].join).toBe("https://meet.google.com/abc-defg-hij");
    expect(events.find((e) => e.title === "Closed")).toMatchObject({ start: "2026-12-24", end: "2026-12-26", allDay: true });
    expect(comingUp(now, 14, events.map((e) => ({ ...e, from: "Shop" }))).map((e) => e.title)).toEqual(["Supplier", "Closed"]);
  });
  it("says so when the link is a web page", () => {
    expect(() => readCalendar("<!doctype html><p>Sign in", now)).toThrow(/doesn't lead to a calendar/);
  });
  it("fills in Google's new event page", () => {
    const u = new URL(googleEventLink("Call Ann & co", new Date("2026-12-10T15:00:00Z")));
    expect(u.searchParams.get("text")).toBe("Call Ann & co");
    expect(u.searchParams.get("dates")).toBe("20261210T150000Z/20261210T160000Z");
  });
});
