"use client";

import { createBrowserClient } from "@supabase/ssr";
import type { SupabaseClient } from "@supabase/supabase-js";
import { useEffect, useState } from "react";
import type { User } from "@supabase/supabase-js";
import { inPanel } from "../browser-ext";

// Accounts are optional: everything works on this device without one. Account features appear only when this build
// has a Supabase project configured.
export const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
const KEY = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? "";
export const accountsEnabled = !!(SUPABASE_URL && KEY);

// Chrome's side panel: the page can't read cookies there, so the server hands over the sign-in (api/panel-session) and is
// the only one that renews it. If the panel renewed it by itself, your open tabs would be signed out.
let handed: { at: number; cookies: Promise<{ name: string; value: string }[]> } | undefined;
const panelOptions = {
  cookies: {
    getAll: () => {
      if (!handed || Date.now() - handed.at > 60_000)
        handed = {
          at: Date.now(),
          cookies: fetch("/api/panel-session")
            .then((r) => r.json())
            .then((d: { cookies?: { name: string; value: string }[] }) => d.cookies ?? [])
            .catch(() => []),
        };
      return handed.cookies;
    },
    setAll: () => {},
  },
  auth: { autoRefreshToken: false },
  global: {
    fetch: (url: RequestInfo | URL, init?: RequestInit) =>
      /\/token\?grant_type=refresh_token/.test(String(url)) ? Promise.reject(new TypeError("The server renews the sign-in here.")) : fetch(url, init),
  },
};

let client: SupabaseClient | undefined;
export function supabase(): SupabaseClient {
  if (!accountsEnabled) throw new Error("Accounts aren't set up on this server.");
  client ??= createBrowserClient(SUPABASE_URL, KEY, inPanel() ? panelOptions : undefined);
  return client;
}

/** The signed-in user, or null when signed out (undefined while loading). */
export function useUser() {
  const [user, setUser] = useState<User | null | undefined>(accountsEnabled ? undefined : null);
  useEffect(() => {
    if (!accountsEnabled) return;
    const sb = supabase();
    sb.auth.getUser().then(({ data }) => setUser(data.user ?? null));
    const { data } = sb.auth.onAuthStateChange((_e, session) => setUser(session?.user ?? null));
    return () => data.subscription.unsubscribe();
  }, []);
  return user;
}

/** Only same-site paths are allowed as a place to return to after signing in. */
export function safeNext(next: string | null | undefined, fallback = "/app") {
  // Never send someone back into sign-in or onboarding after finishing them (that loops).
  return next && /^\/(?![/\\])/.test(next) && !/^\/(onboarding|signin|auth)(\/|\?|$)/.test(next) ? next : fallback;
}
