"use client";

import { useEffect, useState } from "react";

import { ADMIN_PAGES_CACHE, ADMIN_PAGES_PREFIX, isKeptAdminPath, savedAtOf, savedTime, titleOf } from "@/lib/admin-offline";

type Words = { savedTitle: string; savedText: string; savedNone: string };
type Saved = { href: string; title: string; whose: string; at: number };

/** The tab title's own name, without the admin's trailing " · Kaizena Flow admin" (or " | Kaizena Flow"). */
function shortTitle(title: string): string {
  return title.replace(/\s*[·|–-]\s*Kaizena Flow(?: admin)?\s*$/, "").trim() || title;
}

/** Whose page it is: the store's address, or the platform's. */
function whose(pathname: string): string {
  const first = pathname.split("/")[2] ?? "";
  return first === "platform" ? "Kaizena Flow" : first;
}

/**
 * The offline page's list of pages saved on this device (D946): read from the service worker's copies in the browser, newest first, each a
 * plain link the worker answers with its copy. No account is known offline, so the words are English with Norwegian beside them.
 */
export function SavedPages({ en, nb }: { en: Words; nb: Words }) {
  const [saved, setSaved] = useState<Saved[] | null>(null);

  useEffect(() => {
    (async () => {
      if (!("caches" in window)) return [];
      const pages = await caches.open(ADMIN_PAGES_CACHE);
      const out: Saved[] = [];
      for (const request of await pages.keys()) {
        const url = new URL(request.url);
        if (url.origin !== location.origin || !isKeptAdminPath(url.pathname)) continue;
        const copy = await pages.match(request);
        if (!copy) continue;
        out.push({ href: url.pathname + url.search, title: shortTitle(titleOf(copy) ?? url.pathname), whose: whose(url.pathname), at: savedAtOf(copy) });
      }
      return out.sort((a, b) => b.at - a.at);
    })()
      .catch(() => [])
      .then(setSaved);
  }, []);

  if (saved === null) return null;
  return (
    <section className="flex flex-col gap-3 border-t border-line pt-4" aria-labelledby="saved-pages">
      <h2 id="saved-pages" className="text-body-strong text-ink">
        {en.savedTitle} · <span lang="nb">{nb.savedTitle}</span>
      </h2>
      {saved.length === 0 ? (
        <p className="text-body text-ink-2">
          {en.savedNone} <span lang="nb">{nb.savedNone}</span>
        </p>
      ) : (
        <>
          <p className="text-caption text-ink-2">
            {en.savedText} <span lang="nb">{nb.savedText}</span>
          </p>
          <ul className="flex flex-col divide-y divide-line rounded-panel border border-line bg-card">
            {saved.map((page) => (
              <li key={page.href}>
                <a href={page.href} className="flex items-center justify-between gap-3 px-4 py-3 hover:bg-sunken">
                  <span className="flex min-w-0 flex-col">
                    <span className="truncate text-body text-ink">{page.title}</span>
                    <span className="truncate text-caption text-ink-2">{page.whose}</span>
                  </span>
                  {page.at > 0 && <span className="shrink-0 text-caption text-ink-2">{savedTime(page.at, "en")}</span>}
                </a>
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}

/**
 * Forgets every page saved on this device (D946), on the sign-in page: signing out lands here, and so does a session that ended, so one
 * person's copies are never left for the next. The service worker also forgets them on a page load of sign-in.
 */
export function ForgetSavedPages() {
  useEffect(() => {
    if (!("caches" in window)) return;
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((key) => key.startsWith(ADMIN_PAGES_PREFIX)).map((key) => caches.delete(key))))
      .catch(() => {});
  }, []);
  return null;
}
