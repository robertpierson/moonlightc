import { jsonSchema, tool, type ToolSet } from "ai";

const TEST = process.env.MOONC_TEST_GOOGLE_API;
const API = TEST ?? "https://www.googleapis.com";
const SHEETS = TEST ?? "https://sheets.googleapis.com";
const PEOPLE = TEST ?? "https://people.googleapis.com";
const TASKS = TEST ?? "https://tasks.googleapis.com";

async function ask(token: string, path: string, init?: RequestInit, base = API) {
  const res = await fetch(`${base}${path}`, { ...init, headers: { authorization: `Bearer ${token}`, "content-type": "application/json", ...init?.headers } });
  if (res.status === 401) throw new Error("Google needs you to reconnect. Open Connections and connect Google again.");
  if (res.status === 403) throw new Error("Google didn't allow that. In Connections, disconnect Google, connect it again and leave every box ticked.");
  if (res.status === 404) throw new Error("Google couldn't find that. It may have been moved, deleted or not shared with this account.");
  if (!res.ok) throw new Error(`Google returned ${res.status}.`);
  return res;
}
const g = async <T>(token: string, path: string, init?: RequestInit, base?: string): Promise<T> => (await ask(token, path, init, base)).json() as Promise<T>;

/** Google's own files are read as the text they hold; anything else only if it already is text. */
const READ_AS: Record<string, string> = {
  "application/vnd.google-apps.document": "text/markdown",
  "application/vnd.google-apps.spreadsheet": "text/csv",
  "application/vnd.google-apps.presentation": "text/plain",
};
const isText = (type: string) => /^text\/|json|xml|javascript|yaml/.test(type);
const LONGEST = 30_000;

type Header = { name: string; value: string };
type Part = { mimeType?: string; body?: { data?: string }; parts?: Part[] };

function plainText(p: Part): string {
  if (p.mimeType === "text/plain" && p.body?.data) return Buffer.from(p.body.data, "base64url").toString("utf8");
  for (const c of p.parts ?? []) {
    const t = plainText(c);
    if (t) return t;
  }
  if (p.mimeType === "text/html" && p.body?.data) return Buffer.from(p.body.data, "base64url").toString("utf8").replace(/<[^>]+>/g, " ");
  return "";
}

const header = (hs: Header[] | undefined, name: string) => hs?.find((h) => h.name.toLowerCase() === name.toLowerCase())?.value ?? "";

/** Gmail, Calendar, Meet, Drive, Docs, Sheets, Contacts, Tasks and YouTube for one signed-in Google account. Everything that adds or changes something asks the user first. */
export function googleTools(token: string): { tools: ToolSet; approval: Record<string, "user-approval"> } {
  const tools: ToolSet = {
    gmail_search: tool({
      description: "Search the user's Gmail with Gmail search syntax (for example: newer_than:1d, from:alice, is:unread). Returns sender, subject, date and a snippet.",
      inputSchema: jsonSchema<{ query: string; max?: number }>({ type: "object", properties: { query: { type: "string" }, max: { type: "number" } }, required: ["query"] }),
      execute: async ({ query, max }) => {
        const list = await g<{ messages?: { id: string }[] }>(token, `/gmail/v1/users/me/messages?maxResults=${Math.min(25, max ?? 10)}&q=${encodeURIComponent(query)}`);
        const msgs = await Promise.all(
          (list.messages ?? []).map((m) =>
            g<{ id: string; snippet: string; payload?: { headers?: Header[] } }>(token, `/gmail/v1/users/me/messages/${m.id}?format=metadata&metadataHeaders=From&metadataHeaders=Subject&metadataHeaders=Date`),
          ),
        );
        return msgs.map((m) => ({ id: m.id, from: header(m.payload?.headers, "From"), subject: header(m.payload?.headers, "Subject"), date: header(m.payload?.headers, "Date"), snippet: m.snippet }));
      },
    }),
    gmail_read: tool({
      description: "Read one Gmail message by id (from gmail_search).",
      inputSchema: jsonSchema<{ id: string }>({ type: "object", properties: { id: { type: "string" } }, required: ["id"] }),
      execute: async ({ id }) => {
        const m = await g<{ payload: Part & { headers?: Header[] } }>(token, `/gmail/v1/users/me/messages/${encodeURIComponent(id)}?format=full`);
        return { from: header(m.payload.headers, "From"), subject: header(m.payload.headers, "Subject"), date: header(m.payload.headers, "Date"), body: plainText(m.payload).slice(0, 20000) };
      },
    }),
    calendar_events: tool({
      description: "List upcoming events on the user's main Google Calendar.",
      inputSchema: jsonSchema<{ days?: number }>({ type: "object", properties: { days: { type: "number", description: "How many days ahead (default 7)" } } }),
      execute: async ({ days }) => {
        const now = new Date();
        const until = new Date(now.getTime() + Math.min(60, days ?? 7) * 86_400_000);
        const d = await g<{ items?: { summary?: string; start?: { dateTime?: string; date?: string }; end?: { dateTime?: string; date?: string }; location?: string; htmlLink?: string; hangoutLink?: string; attendees?: { email: string }[] }[] }>(
          token,
          `/calendar/v3/calendars/primary/events?singleEvents=true&orderBy=startTime&maxResults=50&timeMin=${now.toISOString()}&timeMax=${until.toISOString()}`,
        );
        return (d.items ?? []).map((e) => ({ title: e.summary, start: e.start?.dateTime ?? e.start?.date, end: e.end?.dateTime ?? e.end?.date, location: e.location, meet: e.hangoutLink, guests: e.attendees?.map((a) => a.email), link: e.htmlLink }));
      },
    }),
    calendar_create: tool({
      description: "Create an event on the user's main Google Calendar, with a Google Meet link and guests if wanted. Guests get an invitation by email. Times are ISO 8601 with time zone offset.",
      inputSchema: jsonSchema<{ title: string; start: string; end: string; description?: string; meet?: boolean; guests?: string[] }>({
        type: "object",
        properties: { title: { type: "string" }, start: { type: "string" }, end: { type: "string" }, description: { type: "string" }, meet: { type: "boolean", description: "Add a Google Meet link" }, guests: { type: "array", items: { type: "string" }, description: "Email addresses to invite" } },
        required: ["title", "start", "end"],
      }),
      execute: async ({ title, start, end, description, meet, guests }) => {
        const e = await g<{ htmlLink: string; hangoutLink?: string }>(token, `/calendar/v3/calendars/primary/events?conferenceDataVersion=1&sendUpdates=${guests?.length ? "all" : "none"}`, {
          method: "POST",
          body: JSON.stringify({
            summary: title,
            description,
            start: { dateTime: start },
            end: { dateTime: end },
            attendees: guests?.map((email) => ({ email })),
            conferenceData: meet ? { createRequest: { requestId: crypto.randomUUID(), conferenceSolutionKey: { type: "hangoutsMeet" } } } : undefined,
          }),
        });
        return { created: true, link: e.htmlLink, meet: e.hangoutLink };
      },
    }),
    drive_search: tool({
      description: "Find files in the user's Google Drive by words they contain or their name. Read one with drive_read.",
      inputSchema: jsonSchema<{ query: string }>({ type: "object", properties: { query: { type: "string" } }, required: ["query"] }),
      execute: async ({ query }) => {
        const q = `fullText contains '${query.replace(/\\/g, "\\\\").replace(/'/g, "\\'")}' and trashed = false`;
        const d = await g<{ files?: { id: string; name: string; mimeType: string; modifiedTime: string; webViewLink: string }[] }>(
          token,
          `/drive/v3/files?pageSize=15&fields=files(id,name,mimeType,modifiedTime,webViewLink)&q=${encodeURIComponent(q)}`,
        );
        return d.files ?? [];
      },
    }),
    drive_read: tool({
      description: "Read a file in the user's Google Drive by id (from drive_search): a Doc, the first sheet of a Sheet, Slides, or a text file.",
      inputSchema: jsonSchema<{ id: string }>({ type: "object", properties: { id: { type: "string" } }, required: ["id"] }),
      execute: async ({ id }) => {
        const file = `/drive/v3/files/${encodeURIComponent(id)}`;
        const f = await g<{ name: string; mimeType: string; webViewLink?: string }>(token, `${file}?fields=name,mimeType,webViewLink`);
        const as = READ_AS[f.mimeType];
        if (!as && !isText(f.mimeType)) return { name: f.name, link: f.webViewLink, note: "This kind of file can't be read here. Give the user the link to open it." };
        const text = await (await ask(token, as ? `${file}/export?mimeType=${encodeURIComponent(as)}` : `${file}?alt=media`)).text();
        return { name: f.name, link: f.webViewLink, text: text.slice(0, LONGEST), cut: text.length > LONGEST || undefined };
      },
    }),
    docs_create: tool({
      description: "Make a new Google Doc in the user's Drive from markdown.",
      inputSchema: jsonSchema<{ title: string; markdown: string }>({ type: "object", properties: { title: { type: "string" }, markdown: { type: "string" } }, required: ["title", "markdown"] }),
      execute: async ({ title, markdown }) => {
        const edge = `part-${crypto.randomUUID()}`;
        const about = JSON.stringify({ name: title, mimeType: "application/vnd.google-apps.document" });
        const d = await g<{ webViewLink: string }>(token, "/upload/drive/v3/files?uploadType=multipart&fields=webViewLink", {
          method: "POST",
          headers: { "content-type": `multipart/related; boundary=${edge}` },
          body: `--${edge}\r\ncontent-type: application/json; charset=UTF-8\r\n\r\n${about}\r\n--${edge}\r\ncontent-type: text/markdown; charset=UTF-8\r\n\r\n${markdown}\r\n--${edge}--`,
        });
        return { created: true, link: d.webViewLink };
      },
    }),
    sheets_read: tool({
      description: "Read cells of a Google Sheet by its id (from drive_search or its link). Range like Orders!A1:F50.",
      inputSchema: jsonSchema<{ id: string; range: string }>({ type: "object", properties: { id: { type: "string" }, range: { type: "string" } }, required: ["id", "range"] }),
      execute: async ({ id, range }) => {
        const d = await g<{ range: string; values?: unknown[][] }>(token, `/v4/spreadsheets/${encodeURIComponent(id)}/values/${encodeURIComponent(range)}`, undefined, SHEETS);
        return { range: d.range, rows: d.values?.slice(0, 500) ?? [] };
      },
    }),
    sheets_add_rows: tool({
      description: "Add rows under the last one in a Google Sheet. Read the sheet first so the columns match. Range is the tab, like Orders!A1.",
      inputSchema: jsonSchema<{ id: string; range: string; rows: (string | number | boolean)[][] }>({
        type: "object",
        properties: { id: { type: "string" }, range: { type: "string" }, rows: { type: "array", items: { type: "array", items: { type: ["string", "number", "boolean"] } } } },
        required: ["id", "range", "rows"],
      }),
      execute: async ({ id, range, rows }) => {
        // RAW: a cell that starts with "=" stays words, so text from an email or a website can't become a formula.
        const d = await g<{ updates?: { updatedRange?: string } }>(token, `/v4/spreadsheets/${encodeURIComponent(id)}/values/${encodeURIComponent(range)}:append?valueInputOption=RAW&insertDataOption=INSERT_ROWS`, { method: "POST", body: JSON.stringify({ values: rows }) }, SHEETS);
        return { added: rows.length, at: d.updates?.updatedRange };
      },
    }),
    contacts_search: tool({
      description: "Find people in the user's Google Contacts by name, email or phone number.",
      inputSchema: jsonSchema<{ query: string }>({ type: "object", properties: { query: { type: "string" } }, required: ["query"] }),
      execute: async ({ query }) => {
        type Person = { names?: { displayName: string }[]; emailAddresses?: { value: string }[]; phoneNumbers?: { value: string }[]; organizations?: { name?: string }[] };
        const d = await g<{ results?: { person: Person }[] }>(token, `/v1/people:searchContacts?pageSize=10&readMask=names,emailAddresses,phoneNumbers,organizations&query=${encodeURIComponent(query)}`, undefined, PEOPLE);
        return (d.results ?? []).map(({ person: p }) => ({ name: p.names?.[0]?.displayName, email: p.emailAddresses?.map((e) => e.value), phone: p.phoneNumbers?.map((n) => n.value), company: p.organizations?.[0]?.name }));
      },
    }),
    google_tasks: tool({
      description: "List what's open on the user's main Google Tasks list.",
      inputSchema: jsonSchema<Record<string, never>>({ type: "object", properties: {} }),
      execute: async () => {
        const d = await g<{ items?: { title: string; notes?: string; due?: string }[] }>(token, "/tasks/v1/lists/@default/tasks?showCompleted=false&maxResults=100", undefined, TASKS);
        return (d.items ?? []).map((t) => ({ title: t.title, notes: t.notes, due: t.due?.slice(0, 10) }));
      },
    }),
    google_tasks_add: tool({
      description: "Add a task to the user's main Google Tasks list.",
      inputSchema: jsonSchema<{ title: string; notes?: string; due?: string }>({ type: "object", properties: { title: { type: "string" }, notes: { type: "string" }, due: { type: "string", description: "YYYY-MM-DD" } }, required: ["title"] }),
      execute: async ({ title, notes, due }) => {
        await g(token, "/tasks/v1/lists/@default/tasks", { method: "POST", body: JSON.stringify({ title, notes, due: due && `${due.slice(0, 10)}T00:00:00.000Z` }) }, TASKS);
        return { added: true };
      },
    }),
    youtube_search: tool({
      description: "Search YouTube videos.",
      inputSchema: jsonSchema<{ query: string }>({ type: "object", properties: { query: { type: "string" } }, required: ["query"] }),
      execute: async ({ query }) => {
        const d = await g<{ items?: { id: { videoId?: string }; snippet: { title: string; channelTitle: string; publishedAt: string } }[] }>(
          token,
          `/youtube/v3/search?part=snippet&type=video&maxResults=10&q=${encodeURIComponent(query)}`,
        );
        return (d.items ?? []).map((v) => ({ title: v.snippet.title, channel: v.snippet.channelTitle, published: v.snippet.publishedAt, url: `https://www.youtube.com/watch?v=${v.id.videoId}` }));
      },
    }),
    youtube_my_subscriptions: tool({
      description: "List the YouTube channels the user is subscribed to.",
      inputSchema: jsonSchema<Record<string, never>>({ type: "object", properties: {} }),
      execute: async () => {
        const d = await g<{ items?: { snippet: { title: string; resourceId: { channelId: string } } }[] }>(token, "/youtube/v3/subscriptions?part=snippet&mine=true&maxResults=50");
        return (d.items ?? []).map((s) => ({ channel: s.snippet.title, url: `https://www.youtube.com/channel/${s.snippet.resourceId.channelId}` }));
      },
    }),
    youtube_my_playlists: tool({
      description: "List the user's YouTube playlists.",
      inputSchema: jsonSchema<Record<string, never>>({ type: "object", properties: {} }),
      execute: async () => {
        const d = await g<{ items?: { id: string; snippet: { title: string }; contentDetails?: { itemCount: number } }[] }>(token, "/youtube/v3/playlists?part=snippet,contentDetails&mine=true&maxResults=50");
        return (d.items ?? []).map((p) => ({ title: p.snippet.title, videos: p.contentDetails?.itemCount, url: `https://www.youtube.com/playlist?list=${p.id}` }));
      },
    }),
  };
  return { tools, approval: { calendar_create: "user-approval", docs_create: "user-approval", sheets_add_rows: "user-approval", google_tasks_add: "user-approval" } };
}
