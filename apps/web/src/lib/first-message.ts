"use client";

import { track } from "./analytics";

// Counts someone as a user once they send their first message, with where they first came from.
// One count per browser, no account needed. Only the source's short name is sent, never the message.

const SOURCE = "moonc:ref";
const SENT = "moonc:first-sent";

/** Where this browser first came from: a ?ref= or utm_source tag, else the other site's name, else "direct". */
export function noteSource() {
  try {
    if (localStorage.getItem(SOURCE)) return;
    const q = new URLSearchParams(location.search);
    let source = q.get("ref") ?? q.get("utm_source") ?? "";
    if (!source && document.referrer) {
      const host = new URL(document.referrer).hostname.replace(/^www\./, "");
      source = host === location.hostname ? "" : host;
    }
    localStorage.setItem(SOURCE, source.replace(/[^A-Za-z0-9._-]/g, "").slice(0, 40).toLowerCase() || "direct");
  } catch {}
}

/** Call after a message is sent. Only the first one in this browser counts. */
export function countFirstMessage() {
  try {
    if (localStorage.getItem(SENT)) return;
    localStorage.setItem(SENT, "1");
    track("chat.first_message", { source: localStorage.getItem(SOURCE) || "direct" });
  } catch {}
}
