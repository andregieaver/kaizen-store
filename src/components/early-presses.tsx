"use client";

import { ServerInsertedHTMLContext } from "next/navigation";
import { useContext, useEffect } from "react";

import { earlyPressScript, replayOnFirstPress } from "@/lib/early-press";

/**
 * The documents that already ask for the first script, by the one writer Next gives a document's parts for its `<head>`. A page
 * prerendered at build is drawn twice with one writer (a first pass that warms its caches, then the one kept), and every drawing that
 * asks keeps its ask: with a mark of each drawing's own, the script stood twice in every document.
 */
const asked = new WeakSet<object>();

/**
 * Keeps a press on a checkbox or radio made before React has its part, and presses the box again once React can hear it
 * (`src/lib/early-press.ts`). The first script goes into the document's `<head>` once, written outside React's tree, so it is not
 * also sent in the page's payload (as a server component's `<script>` would be) and does not count towards what React lets the shell
 * hold before it sends the page's parts as blocks that need scripts (12,800 bytes). It is asked for on the server alone, so its text
 * is not in the browser's scripts either, and the replay is loaded only once a press is kept. Every part that draws a box React
 * follows draws it beside the box (`early-presses.scan.test.ts`): one first script per document and one replay, however many
 * parts; the admin draws it once, in its layout.
 */
export function EarlyPresses() {
  const write = useContext(ServerInsertedHTMLContext);
  if (typeof window === "undefined" && write && !asked.has(write)) askForFirstScript(write);
  useEffect(() => {
    replayOnFirstPress(() => import("@/lib/early-press-replay"));
  }, []);
  return null;
}

/** Next asks every writer again at each part of the document it sends, so the script is given at the first and never after. */
function askForFirstScript(write: (callback: () => React.ReactNode) => void) {
  asked.add(write);
  let given = false;
  write(() => {
    if (given) return null;
    given = true;
    return <script dangerouslySetInnerHTML={{ __html: earlyPressScript() }} />;
  });
}
