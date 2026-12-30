// Fake Google sign-in and Gmail API for end-to-end tests.
import { createServer } from "node:http";

const b64 = (o) => Buffer.from(JSON.stringify(o)).toString("base64url");
createServer(async (req, res) => {
  const url = new URL(req.url, "http://127.0.0.1:4030");
  if (url.pathname === "/spotify/authorize") {
    const back = new URL(url.searchParams.get("redirect_uri"));
    back.searchParams.set("code", "spotify-code");
    back.searchParams.set("state", url.searchParams.get("state"));
    return res.writeHead(302, { location: back.toString() }).end();
  }
  if (url.pathname === "/spotify/token") return res.writeHead(200, { "content-type": "application/json" }).end(JSON.stringify({ access_token: "sp-access", refresh_token: "sp-refresh", expires_in: 3600, scope: "user-read-playback-state" }));
  if (url.pathname === "/v1/me" && req.headers.authorization === "Bearer sp-access") return res.writeHead(200, { "content-type": "application/json" }).end(JSON.stringify({ display_name: "Shawn", email: "shawn@music.example" }));
  if (url.pathname === "/v1/me/player/currently-playing" && req.headers.authorization === "Bearer sp-access")
    return res.writeHead(200, { "content-type": "application/json" }).end(JSON.stringify({ is_playing: true, item: { name: "Clair de Lune", uri: "spotify:track:1", artists: [{ name: "Debussy" }], album: { name: "Suite" } } }));
  if (url.pathname === "/auth") {
    const back = new URL(url.searchParams.get("redirect_uri"));
    back.searchParams.set("code", "test-code");
    back.searchParams.set("state", url.searchParams.get("state"));
    return res.writeHead(302, { location: back.toString() }).end();
  }
  if (url.pathname === "/token") {
    let body = "";
    for await (const c of req) body += c;
    const p = new URLSearchParams(body);
    const ok = (p.get("grant_type") === "authorization_code" && p.get("code") === "test-code" && p.get("code_verifier")) || p.get("grant_type") === "refresh_token";
    if (!ok) return res.writeHead(400, { "content-type": "application/json" }).end(JSON.stringify({ error_description: "bad grant" }));
    return res.writeHead(200, { "content-type": "application/json" }).end(
      JSON.stringify({ access_token: "g-access", refresh_token: "g-refresh", expires_in: 3600, scope: "openid email gmail", id_token: `${b64({ alg: "none" })}.${b64({ email: "shawn@example.com" })}.x` }),
    );
  }
  if (req.headers.authorization !== "Bearer g-access") return res.writeHead(401).end();
  res.setHeader("content-type", "application/json");
  if (url.pathname === "/gmail/v1/users/me/messages") return res.end(JSON.stringify({ messages: [{ id: "m1" }] }));
  if (url.pathname === "/gmail/v1/users/me/messages/m1")
    return res.end(JSON.stringify({ id: "m1", snippet: "Lunch at noon?", payload: { headers: [{ name: "From", value: "Ann" }, { name: "Subject", value: "Lunch" }, { name: "Date", value: "Mon" }] } }));
  if (url.pathname === "/youtube/v3/subscriptions") return res.end(JSON.stringify({ items: [{ snippet: { title: "Moon Science", resourceId: { channelId: "UC1" } } }] }));
  if (url.pathname === "/calendar/v3/calendars/primary/events" && req.method === "POST") {
    let body = "";
    for await (const c of req) body += c;
    const e = JSON.parse(body);
    const meet = e.conferenceData?.createRequest?.conferenceSolutionKey?.type === "hangoutsMeet" && url.searchParams.get("conferenceDataVersion") === "1";
    return res.end(JSON.stringify({ htmlLink: `https://calendar.google.com/e?guest=${e.attendees?.[0]?.email}&${url.searchParams}`, hangoutLink: meet ? "https://meet.google.com/new-meet-now" : undefined }));
  }
  if (url.pathname === "/drive/v3/files/doc1") return res.end(JSON.stringify({ name: "Prices", mimeType: "application/vnd.google-apps.document", webViewLink: "https://docs.google.com/document/d/doc1" }));
  if (url.pathname === "/drive/v3/files/doc1/export" && url.searchParams.get("mimeType") === "text/markdown") return res.end("# Price list for 2027");
  if (url.pathname === "/v4/spreadsheets/sheet1/values/Orders!A1%3AB2") return res.end(JSON.stringify({ range: "Orders!A1:B2", values: [["Who", "Boxes"], ["Ann", "40"]] }));
  if (url.pathname === "/v1/people:searchContacts") return res.end(JSON.stringify({ results: [{ person: { names: [{ displayName: "Ann Ray" }], emailAddresses: [{ value: "ann@bakery.example" }] } }] }));
  if (url.pathname === "/tasks/v1/lists/@default/tasks") return res.end(JSON.stringify({ items: [{ title: "Order boxes", due: "2027-01-04T00:00:00.000Z" }] }));
  res.writeHead(404).end("{}");
}).listen(4030, "127.0.0.1");
