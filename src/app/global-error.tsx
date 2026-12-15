"use client";

import type { CSSProperties } from "react";

/**
 * Shown when a root layout itself fails (PSI 2026-10-24, REL-01): it replaces the whole document, so it carries its own `<html>` and
 * `<body>`, knows neither the site nor its language, and says so plainly in the four hand-written languages, as `global-not-found.tsx`
 * does. A store page's own failures are caught lower down, in the shopper's language, by `s/[store]/[market]/error.tsx`.
 *
 * It styles itself inline and imports no stylesheet: Next names this file's CSS on every page it renders, so an import here made the
 * admin preload the site's sheet, which it never applies (bloat review step 2.11, D997).
 */
const BODY: CSSProperties = {
  margin: 0,
  minHeight: "100vh",
  display: "flex",
  flexDirection: "column",
  alignItems: "center",
  justifyContent: "center",
  gap: "1rem",
  padding: "1.5rem",
  textAlign: "center",
  fontFamily: "system-ui, sans-serif",
  lineHeight: 1.5,
  background: "Canvas",
  color: "CanvasText",
  WebkitFontSmoothing: "antialiased",
};

const BUTTON: CSSProperties = {
  minHeight: "2.75rem",
  padding: "0 1.25rem",
  borderRadius: "9999px",
  border: "1px solid currentColor",
  background: "transparent",
  color: "inherit",
  font: "inherit",
  cursor: "pointer",
};

export default function GlobalError({ error, retry }: { error: unknown; retry: () => void }) {
  const digest = error instanceof Error && "digest" in error && typeof error.digest === "string" ? error.digest : null;
  return (
    <html lang="en" style={{ colorScheme: "light dark" }}>
      <body style={BODY}>
        <title>Something went wrong</title>
        <h1 style={{ margin: 0, fontSize: "1.5rem" }}>Something went wrong</h1>
        <p style={{ margin: 0 }}>
          This page could not be shown. · <span lang="nb">Siden kunne ikke vises.</span> ·{" "}
          <span lang="sv">Sidan kunde inte visas.</span> · <span lang="da">Siden kunne ikke vises.</span>
        </p>
        <button type="button" onClick={retry} style={BUTTON}>
          Try again · <span lang="nb">Prøv igjen</span>
        </button>
        {digest ? <p style={{ margin: 0, fontSize: "0.875rem", opacity: 0.7 }}>Reference: {digest}</p> : null}
      </body>
    </html>
  );
}
