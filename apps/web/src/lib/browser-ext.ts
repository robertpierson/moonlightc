"use client";

import { useSyncExternalStore } from "react";
// Talks to the Stjarna Chrome extension through its bridge script (which only runs on Stjarna's pages).

export const hasExtension = () => typeof document !== "undefined" && !!document.documentElement.dataset.mooncExtension;

/** Its version, or "" without it. In the PC app it comes and goes with Chrome, so this follows along. */
export const useExtension = () =>
  useSyncExternalStore(
    (changed) => {
      const o = new MutationObserver(changed);
      o.observe(document.documentElement, { attributeFilter: ["data-moonc-extension"] });
      return () => o.disconnect();
    },
    () => document.documentElement.dataset.mooncExtension ?? "",
    () => "",
  );

/** This page is the chat in the Chrome extension's side panel. */
export const inPanel = () => typeof location !== "undefined" && location.pathname === "/panel";

/** What the AI may use in the browser right now, asked just before each answer. */
export type BrowserNow = { shared: boolean; follow?: boolean; tab?: { title?: string; url?: string } };

export function callExtension<T = unknown>(method: string, params?: object, timeoutMs = 180_000): Promise<T> {
  return new Promise((resolve, reject) => {
    if (!hasExtension()) return reject(new Error("The Stjarna Chrome extension isn't installed in this browser."));
    const id = crypto.randomUUID();
    const done = (e: MessageEvent) => {
      if (e.source !== window || e.data?.source !== "moonc-ext" || e.data.id !== id) return;
      cleanup();
      if (e.data.error) reject(new Error(e.data.error));
      else resolve(e.data.result as T);
    };
    const timer = setTimeout(() => {
      cleanup();
      reject(new Error("The browser extension didn't answer."));
    }, timeoutMs);
    const cleanup = () => {
      clearTimeout(timer);
      removeEventListener("message", done);
    };
    addEventListener("message", done);
    window.postMessage({ source: "moonc-app", id, method, params }, location.origin);
  });
}

/** Tool name -> extension method. */
export const BROWSER_TOOLS: Record<string, string> = { browser_tabs: "tabs", browser_read: "read", browser_click: "click", browser_type: "type", browser_scroll: "scroll", browser_open: "navigate" };
