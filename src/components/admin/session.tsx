"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState, type ComponentType } from "react";

import { cookiesReadable } from "@/lib/browser-access";
import { signInFor } from "@/lib/sign-in-for";
import { AdminWaiting } from "./admin-waiting";
import type { AdminLang } from "@/lib/admin-lang";

/**
 * Keeps the admin session fresh while a tab is open. The browser's auth client
 * refreshes the access token before it expires and writes the new cookies,
 * so server rendering keeps seeing a valid session. The auth client alone (`src/lib/supabase/auth-client.ts`, step 2.31, not the full Supabase client) is loaded once the page is idle (step 0.9), so it is not in a screen's first scripts.
 */
export function SessionKeeper() {
  useEffect(() => {
    // A template's sandboxed preview frame (D127) cannot read cookies: no session to keep there, and the client's timer would only fail.
    if (!cookiesReadable(document)) return;
    let cancelled = false;
    let unsubscribe: (() => void) | undefined;
    const start = async () => {
      try {
        const { createAuthClient } = await import("@/lib/supabase/auth-client");
        if (cancelled) return;
        const { data } = createAuthClient().onAuthStateChange(() => {});
        unsubscribe = () => data.subscription.unsubscribe();
        if (cancelled) unsubscribe();
      } catch {}
    };
    const useIdle = typeof window.requestIdleCallback === "function";
    const idle = useIdle ? window.requestIdleCallback(() => void start(), { timeout: 2000 }) : window.setTimeout(() => void start(), 2000);
    return () => {
      cancelled = true;
      if (useIdle) window.cancelIdleCallback(idle);
      else window.clearTimeout(idle);
      unsubscribe?.();
    };
  }, []);
  return null;
}

/**
 * The admin's service worker (D361) and reading offline (D946), fetched once the signed-in shell is drawn: `OfflineLine` registers the worker
 * and draws the offline line, so neither adds to any screen's first scripts. Here beside the session's keeper, not in a file of its own, and
 * this small, because every admin screen loads it (the script budgets of `e2e/signed-in/admin-scripts.spec.ts`).
 */
export function AdminServiceWorker() {
  const [Line, setLine] = useState<ComponentType | null>(null);
  useEffect(() => {
    import("./offline-line").then((part) => setLine(() => part.OfflineLine), () => {});
  }, []);
  return Line && <Line />;
}

const RECOVERY_KEY = "kaizen-admin-recovery";

/**
 * Shown when the server finds no valid staff session. If the access token
 * has merely expired, refresh it and reload; otherwise go to sign-in, which
 * brings the person back to this page afterwards (`signInFor()`).
 */
export function SessionRecovery({ waiting }: { waiting: Record<AdminLang, string> }) {
  const router = useRouter();
  useEffect(() => {
    let cancelled = false;
    const signIn = signInFor(`${window.location.pathname}${window.location.search}`);
    (async () => {
      let client;
      try {
        const { createAuthClient } = await import("@/lib/supabase/auth-client");
        client = createAuthClient();
      } catch {
        router.replace(signIn);
        return;
      }
      if (cancelled) return;
      const { data } = await client.getSession();
      if (cancelled) return;
      if (!data.session) {
        router.replace(signIn);
        return;
      }
      // There is a session, yet the server refused it. Refresh once; if that
      // was already tried moments ago, this account simply has no access.
      const last = Number(sessionStorage.getItem(RECOVERY_KEY) ?? 0);
      if (Date.now() - last < 15_000) {
        sessionStorage.removeItem(RECOVERY_KEY);
        router.replace("/admin/sign-in?error=no-access");
        return;
      }
      sessionStorage.setItem(RECOVERY_KEY, String(Date.now()));
      router.refresh();
    })();
    return () => {
      cancelled = true;
    };
  }, [router]);
  return <AdminWaiting words={waiting} />;
}
