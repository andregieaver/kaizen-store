"use client";

import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";

import { useAdminLang, useAdminText } from "@/components/admin/admin-text";
import { fillWords } from "@/lib/admin-fill";
import { ADMIN_PAGES_CACHE, isKeptAdminPath, savedAtOf, savedTime } from "@/lib/admin-offline";
import { serviceWorkerOf } from "@/lib/browser-access";

/** The wait after a page opened inside the admin before the worker fetches it for its copy, so it never competes with the page itself. */
const KEEP_AFTER_MS = 3000;

/** Every form's send button, dimmed while changes are off (D946). */
const CHANGES_OFF_CSS =
  'html[data-admin][data-offline] form :is(button:not([type="button"]):not([type="reset"]),input[type="submit"]){opacity:.45;cursor:not-allowed}';

/**
 * The admin's service worker (D361) and reading offline (D946), loaded by `AdminServiceWorker` (`session.tsx`) once the shell is drawn, so it is in no
 * screen's first scripts (the worker keeps its file with the others). It registers the worker, so the admin can be installed; a page of
 * `KEPT_ADMIN_PATH` opened inside the admin is handed to the worker to keep; and while the device is offline, or the page is a copy the
 * worker kept, a line at the top says so and when it was saved, and no form is sent.
 */
export function OfflineLine() {
  const pathname = usePathname();
  const words = useAdminText("shell").offline;
  const lang = useAdminLang();
  const [offline, setOffline] = useState(false);
  const [savedAt, setSavedAt] = useState(0);
  const firstPath = useRef(pathname);

  useEffect(() => {
    // None in a template's sandboxed preview frame (D127), where reading the container throws and took the page down.
    const sw = serviceWorkerOf(navigator);
    sw?.register("/admin/sw.js", { scope: "/admin/" }).catch(() => {});
    const sync = () => setOffline(!navigator.onLine);
    sync();
    window.addEventListener("online", sync);
    window.addEventListener("offline", sync);
    // Was this page answered with its copy? The worker knows; with no connection the copy itself says when it was saved.
    let done = false;
    const answer = (at: number) => {
      if (!done && at > 0) setSavedAt(at);
      done = true;
    };
    const controller = sw?.controller;
    if (controller) {
      const channel = new MessageChannel();
      channel.port1.onmessage = (event: MessageEvent<{ savedAt?: unknown }>) =>
        answer(typeof event.data?.savedAt === "number" ? event.data.savedAt : 0);
      controller.postMessage({ type: "status" }, [channel.port2]);
    }
    if (!navigator.onLine && "caches" in window) {
      caches
        .open(ADMIN_PAGES_CACHE)
        .then((pages) => pages.match(location.origin + location.pathname + location.search))
        .then((copy) => answer(savedAtOf(copy)))
        .catch(() => {});
    }
    return () => {
      window.removeEventListener("online", sync);
      window.removeEventListener("offline", sync);
    };
  }, []);

  useEffect(() => {
    // A page reached inside the admin is live, not the copy the document opened with.
    if (pathname !== firstPath.current) setSavedAt(0);
    if (!isKeptAdminPath(pathname)) return;
    const timer = window.setTimeout(() => {
      const controller = serviceWorkerOf(navigator)?.controller;
      if (navigator.onLine && controller) controller.postMessage({ type: "keep", url: location.href });
    }, KEEP_AFTER_MS);
    return () => window.clearTimeout(timer);
  }, [pathname]);

  const changesOff = offline || savedAt > 0;
  useEffect(() => {
    if (!changesOff) return;
    const root = document.documentElement;
    root.setAttribute("data-offline", "");
    const stop = (event: Event) => {
      event.preventDefault();
      event.stopPropagation();
    };
    document.addEventListener("submit", stop, true);
    return () => {
      root.removeAttribute("data-offline");
      document.removeEventListener("submit", stop, true);
    };
  }, [changesOff]);

  if (!changesOff) return null;
  const saved = savedAt > 0 ? fillWords(words.saved, { time: savedTime(savedAt, lang) }) : "";
  const text = offline ? `${words.off}${saved ? ` ${saved}` : ""}` : saved;
  return (
    <div
      role="status"
      data-offline-banner=""
      className="sticky top-0 z-50 flex flex-wrap items-center justify-center gap-x-4 gap-y-1 border-b border-warning-line bg-warning-soft px-4 pt-[max(0.5rem,env(safe-area-inset-top))] pb-2 text-center text-caption text-warning-text"
    >
      <style>{CHANGES_OFF_CSS}</style>
      <span>{text}</span>
      {!offline && (
        <button type="button" onClick={() => window.location.reload()} className="font-medium underline underline-offset-2">
          {words.latest}
        </button>
      )}
    </div>
  );
}
