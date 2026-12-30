/** What the app keeps about a mailbox. The app password sits in the PC's keychain, never here. */
export interface MailServers {
  imap: string;
  smtp: string;
  /** 465 (secure from the start) or 587 (turns secure before the password is sent). */
  smtpPort: number;
}

export interface MailService extends MailServers {
  id: string;
  name: string;
  /** Endings of addresses that belong to it. */
  domains: string[];
  /** The service's own page for making an app password. */
  passwordPage: string;
  steps: string;
  /** It files what you send by itself. Elsewhere the app puts a copy in Sent. */
  keepsSent?: boolean;
}

export const MAIL_SERVICES: MailService[] = [
  {
    id: "gmail",
    name: "Gmail",
    domains: ["gmail.com", "googlemail.com"],
    imap: "imap.gmail.com",
    smtp: "smtp.gmail.com",
    smtpPort: 465,
    passwordPage: "https://myaccount.google.com/apppasswords",
    steps: "Type a name like Stjarna, press Create, and copy the 16 letters. Google shows this page once 2-Step Verification is on.",
    keepsSent: true,
  },
  {
    id: "icloud",
    name: "iCloud",
    domains: ["icloud.com", "me.com", "mac.com"],
    imap: "imap.mail.me.com",
    smtp: "smtp.mail.me.com",
    smtpPort: 587,
    passwordPage: "https://account.apple.com/account/manage",
    steps: "Open App-Specific Passwords, make one called Stjarna, and copy it.",
  },
  {
    id: "yahoo",
    name: "Yahoo",
    domains: ["yahoo.com", "ymail.com", "rocketmail.com"],
    imap: "imap.mail.yahoo.com",
    smtp: "smtp.mail.yahoo.com",
    smtpPort: 465,
    passwordPage: "https://login.yahoo.com/account/security",
    steps: "Press Generate app password, call it Stjarna, and copy it.",
  },
  {
    id: "fastmail",
    name: "Fastmail",
    domains: ["fastmail.com", "fastmail.fm"],
    imap: "imap.fastmail.com",
    smtp: "smtp.fastmail.com",
    smtpPort: 465,
    passwordPage: "https://app.fastmail.com/settings/security/tokens",
    steps: "Make a new app password for Mail (IMAP and SMTP) and copy it.",
  },
  {
    id: "zoho",
    name: "Zoho",
    domains: ["zoho.com", "zohomail.com"],
    imap: "imap.zoho.com",
    smtp: "smtp.zoho.com",
    smtpPort: 465,
    passwordPage: "https://accounts.zoho.com/home#security/app_password",
    steps: "Generate an app password called Stjarna and copy it.",
  },
];

/** Microsoft turned off passwords for other mail apps, so these addresses can't be added this way. */
const MICROSOFT = /@(?:outlook|hotmail|live|msn)\.[a-z.]+$/i;
export const isMicrosoft = (address: string) => MICROSOFT.test(address.trim());

export function serviceFor(address: string): MailService | undefined {
  const domain = address.trim().toLowerCase().split("@")[1];
  return domain ? MAIL_SERVICES.find((s) => s.domains.includes(domain)) : undefined;
}

export interface MailSummary {
  uid: number;
  from: { name: string; address: string };
  to: string;
  subject: string;
  /** ISO date. */
  date: string;
  unread: boolean;
  files: boolean;
}

export interface MailMessage extends MailSummary {
  cc: string;
  replyTo?: string;
  text: string;
  html?: string;
  attachments: { index: number; name: string; type: string; size: number }[];
  messageId?: string;
  references?: string;
}

export type MailBox = "inbox" | "sent" | "archive" | "trash";

export interface Draft {
  to: string;
  cc?: string;
  subject: string;
  text: string;
  inReplyTo?: string;
  references?: string;
  /** Files sent along, as base64. */
  files?: { name: string; type: string; data: string }[];
}

const ADDRESS = /^[^\s@<>,;"]+@[^\s@<>,;"]+\.[^\s@<>,;"]+$/;
/** Whether two "To" lines go to the same people. */
export const sameAddress = (a: string, b: string) => {
  try {
    const [x, y] = [a, b].map((t) => readAddresses(t).map((z) => z.toLowerCase()).sort().join());
    return x === y;
  } catch {
    return false;
  }
};
/** "Ann <ann@x.com>, bob@y.com" as plain addresses. Throws on one that isn't an address, so nothing goes to a wrong place. */
export function readAddresses(list: string): string[] {
  // Commas inside quotes belong to a name ("Doe, Ann" <ann@x.com>).
  const parts = list.match(/(?:"(?:\\.|[^"\\])*"|[^,;"])+/g) ?? [];
  return parts
    .map((p) => p.trim())
    .filter(Boolean)
    .map((p) => {
      const address = (/<([^<>]+)>\s*$/.exec(p)?.[1] ?? p).trim();
      if (!ADDRESS.test(address)) throw new Error(`"${p}" isn't an email address.`);
      return address;
    });
}

/** The answer to a message, ready to be written: who it goes to, the subject, and what makes it land in the same thread. */
export function replyTo(m: MailMessage): Draft {
  return {
    to: m.replyTo || m.from.address,
    subject: /^re:/i.test(m.subject) ? m.subject : `Re: ${m.subject}`,
    text: "",
    inReplyTo: m.messageId,
    references: [m.references, m.messageId].filter(Boolean).join(" ") || undefined,
  };
}
