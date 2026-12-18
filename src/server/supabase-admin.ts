import "server-only";

import { createClient, type SupabaseClient } from "@supabase/supabase-js";

import { envVar, publicEnv } from "@/lib/env";
import { supabaseKeyKind } from "@/lib/supabase-key";
import { log } from "./log";

/**
 * Supabase Auth's admin API, for the few things only the server may do for a person: take a second-step factor away from an
 * account (a recovery code used, a platform admin's reset). It needs the secret key (`SUPABASE_SECRET_KEY`, the one the Storage
 * uploads use); the publishable key is refused by name, as `media.ts` does, so the mistake is a sentence and not a failed call.
 * The client keeps no session and refreshes no token: it is a key and nothing else.
 */
export type AdminAuth = SupabaseClient["auth"]["admin"];

export type AdminClient = { ok: true; admin: AdminAuth } | { ok: false; problem: string };

export function adminAuth(): AdminClient {
  const key = envVar("SUPABASE_SECRET_KEY")?.trim();
  if (!key) return { ok: false, problem: "Recovery is not available on this server. Ask a platform admin to reset your two-step." };
  if (supabaseKeyKind(key) === "publishable") {
    log("error", "two_step.secret_key_is_publishable");
    return { ok: false, problem: "Recovery is not available on this server. Ask a platform admin to reset your two-step." };
  }
  let url: string;
  try {
    url = publicEnv().NEXT_PUBLIC_SUPABASE_URL;
  } catch {
    return { ok: false, problem: "Recovery is not available on this server. Ask a platform admin to reset your two-step." };
  }
  const client = createClient(url, key, { auth: { autoRefreshToken: false, persistSession: false, detectSessionInUrl: false } });
  return { ok: true, admin: client.auth.admin };
}

/**
 * A private Storage bucket through the secret key (the server's alone; no policy lets a browser in), or null when this server has none. The
 * same client the older buckets each make for themselves (`form-files.ts`, `map-shots.ts`): a new private bucket uses this one.
 */
export function secretBucket(name: string): ReturnType<SupabaseClient["storage"]["from"]> | null {
  const key = envVar("SUPABASE_SECRET_KEY")?.trim();
  if (!key || supabaseKeyKind(key) === "publishable") return null;
  let url: string;
  try {
    url = publicEnv().NEXT_PUBLIC_SUPABASE_URL;
  } catch {
    return null;
  }
  return createClient(url, key, { auth: { autoRefreshToken: false, persistSession: false, detectSessionInUrl: false } }).storage.from(name);
}
