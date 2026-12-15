"use client";

/**
 * Shown when a root layout itself fails (PSI 2026-10-24, REL-01): it replaces the whole document, so it carries its own `<html>` and
 * `<body>`, knows neither the site nor its language, and says so plainly in the four hand-written languages, as `global-not-found.tsx`
 * does. A store page's own failures are caught lower down, in the shopper's language, by `s/[store]/[market]/error.tsx`.
 *
 * It imports no stylesheet: Next names this file's CSS on every page, so an import made the admin preload the site's sheet, which it
 * never applies (bloat review step 2.11, D997). Its look is one short sheet of its own, as few bytes as the classes it had, since this
 * script is in every page's first scripts; the light or dark of the device and the browser's own button do the rest.
 */
const CSS =
  "html{color-scheme:light dark}body{margin:0;min-height:100vh;display:grid;place-content:center;place-items:center;gap:1rem;" +
  "padding:1.5rem;text-align:center;font:1rem/1.5 system-ui}h1,p{margin:0}button{min-height:2.75rem;padding:0 1.25rem;font:inherit}";

export default function GlobalError({ error, retry }: { error: unknown; retry: () => void }) {
  const digest = error instanceof Error && "digest" in error && typeof error.digest === "string" ? error.digest : null;
  return (
    <html lang="en">
      <body>
        <style>{CSS}</style>
        <title>Something went wrong</title>
        <h1>Something went wrong</h1>
        <p>
          This page could not be shown. · <span lang="nb">Siden kunne ikke vises.</span> ·{" "}
          <span lang="sv">Sidan kunde inte visas.</span> · <span lang="da">Siden kunne ikke vises.</span>
        </p>
        <button type="button" onClick={retry}>
          Try again · <span lang="nb">Prøv igjen</span>
        </button>
        {digest ? (
          <p>
            <small>Reference: {digest}</small>
          </p>
        ) : null}
      </body>
    </html>
  );
}
