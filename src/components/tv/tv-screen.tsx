"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import { fontCssHref } from "@/lib/fonts";
import {
  boardToRemember,
  crossedMilestone,
  crossedVisitors,
  isPlatformFigures,
  isSiteFigures,
  tvLinkOf,
  TV_FONTS,
  TV_LINK_HEADER,
  TV_REFRESH_MS,
  TV_REMEMBERED,
  TV_TALL_WIDTH,
  type TvFigures,
  type TvLang,
  type TvTheme,
} from "@/lib/tv-board";
import { TV_WORDS } from "@/lib/tv-words";

import { TvBoard, type BoardProps } from "./tv-board";
import { digitsOf } from "./tv-format";
import { TvPairing } from "./tv-pairing";
import { PlatformBoard } from "./tv-platform-board";
import { SiteBoard } from "./tv-site-board";

/**
 * The TV's whole page (D1014): asks `/api/tv/board` every `TV_REFRESH_MS` and draws what it answers: the code to type while the TV waits
 * (asking `/api/tv/start` for one), the board once connected, or a word when there is nothing to show. With `?store=` it is a signed-in
 * member's own screen, no pairing (a store without a shop answers a website's board, D1023); with `?platform`, Kaizena Flow's own board
 * (D1017) for someone on its team; with a link's token after the
 * `#` (D1020), the board that link shows, the token sent in a header and never asked for a code. It never stops trying: a lost network shows a line and is asked again with a growing pause, so a TV
 * comes back by itself after a power cut. The stage is 1920 × 1080, scaled to fit; on a screen standing upright (a phone, D1028) it is
 * `TV_TALL_WIDTH` wide, its panels one under another, zoomed to the width and scrolling. A press anywhere asks for full screen, and the
 * screen is kept awake where the browser allows it. Started as an app from a home screen with nothing in its address, it opens the board
 * it was last opened for on this device (`boardToRemember()`).
 */

type Shown =
  | { kind: "loading" }
  | { kind: "pair"; code: string | null; expiresAt: string | null }
  | { kind: "board"; figures: Figures; theme: TvTheme; lang: TvLang }
  | { kind: "off" }
  | { kind: "signed_out" }
  | { kind: "gone" };

/** A store's board, Kaizena Flow's or a website's. A store's and Kaizena Flow's share a day, a goal and a feed, so they are celebrated alike. */
type Figures = TvFigures;

/** Which board figures are for: a reading is compared only with one of the same board. */
const boardOf = (figures: Figures) => (isPlatformFigures(figures) ? "platform" : isSiteFigures(figures) ? "site" : "store");

const PARTY_MS = 8_000;
const WAITING_MS = 3_000;

function browserLang(): TvLang {
  const tag = typeof navigator === "undefined" ? "en" : navigator.language.toLowerCase();
  return tag.startsWith("nb") || tag.startsWith("no") || tag.startsWith("nn") ? "nb" : "en";
}

export function TvScreen() {
  const [shown, setShown] = useState<Shown>({ kind: "loading" });
  // The clock starts once the page is in the browser: the page itself is drawn ahead of time, with nothing on its stage yet.
  const [now, setNow] = useState(0);
  const [offline, setOffline] = useState(false);
  const [fresh, setFresh] = useState<ReadonlySet<string>>(new Set());
  const [party, setParty] = useState<BoardProps["party"]>(null);
  const [fit, setFit] = useState<{ scale: number; tall: boolean; minHeight: number }>({ scale: 1, tall: false, minHeight: 1080 });
  const last = useRef<Figures | null>(null);
  const code = useRef<{ code: string; expiresAt: string } | null>(null);
  const failures = useRef(0);

  const query = useCallback(() => {
    if (tvLinkOf(window.location.hash)) return "";
    const params = new URLSearchParams(window.location.search);
    const store = params.get("store");
    const platform = params.has("platform");
    if (!store && !platform) return "";
    const out = new URLSearchParams(store ? { store } : { platform: "1" });
    const theme = params.get("theme");
    if (theme) out.set("theme", theme);
    return `?${out.toString()}`;
  }, []);

  const celebrate = useCallback((before: Figures | null, after: Figures) => {
    if (!before || before.today !== after.today || boardOf(before) !== boardOf(after)) return;
    const ids = new Set<string>(before.feed.map((e) => e.id));
    setFresh(new Set(after.feed.filter((e) => !ids.has(e.id)).map((e) => e.id)));
    // A website's board (D1023): a deal won, or a round count of visitors.
    if (isSiteFigures(after)) {
      if (!isSiteFigures(before)) return;
      if (before.work.kind === "deals" && after.work.kind === "deals" && after.work.wonToday > before.work.wonToday) {
        setParty({ kind: "won" });
        return;
      }
      const visitors = crossedVisitors(before.day.visitors, after.day.visitors);
      if (visitors !== null) setParty({ kind: "visitors", n: visitors });
      return;
    }
    if (isSiteFigures(before)) return;
    const goal = after.dayGoalMinor;
    if (goal !== null && goal > 0 && before.day.minor < goal && after.day.minor >= goal) {
      setParty({ kind: "goal" });
      return;
    }
    // Kaizena Flow's board: a store that started paying today is worth a party of its own.
    if (isPlatformFigures(before) && isPlatformFigures(after) && after.steps.startedPaying > before.steps.startedPaying) {
      setParty({ kind: "paying" });
      return;
    }
    const digits = digitsOf(after.currency);
    const passed = crossedMilestone(before.day.minor, after.day.minor, digits);
    if (passed !== null) setParty({ kind: "milestone", minor: passed * 10 ** digits });
  }, []);

  // The loop: one request at a time, the next after the answer.
  useEffect(() => {
    rememberBoard();
    let stopped = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const later = (ms: number) => {
      if (!stopped) timer = setTimeout(run, ms);
    };
    const start = async () => {
      const res = await fetch("/api/tv/start", { method: "POST", cache: "no-store", credentials: "same-origin" });
      if (res.status === 429) return null;
      const body = (await res.json()) as { state: string; code?: string; expiresAt?: string };
      if (body.state === "waiting" && body.code && body.expiresAt) {
        code.current = { code: body.code, expiresAt: body.expiresAt };
        return code.current;
      }
      return null;
    };
    async function run() {
      try {
        // A link's token goes in a header of its own, read again each time: it stays in the address, so a reload keeps the board.
        const link = tvLinkOf(window.location.hash);
        const res = await fetch(`/api/tv/board${query()}`, {
          cache: "no-store",
          credentials: "same-origin",
          headers: link ? { [TV_LINK_HEADER]: link } : undefined,
        });
        const answer = (await res.json()) as { state: string; theme?: TvTheme; lang?: TvLang; figures?: Figures; expiresAt?: string | null };
        failures.current = 0;
        setOffline(false);
        if (answer.state === "board" && answer.figures && answer.theme && answer.lang) {
          code.current = null;
          celebrate(last.current, answer.figures);
          last.current = answer.figures;
          setShown({ kind: "board", figures: answer.figures, theme: answer.theme, lang: answer.lang });
          later(TV_REFRESH_MS);
          return;
        }
        if (answer.state === "off") {
          setShown({ kind: "off" });
          later(60_000);
          return;
        }
        if (answer.state === "signed_out") {
          setShown({ kind: "signed_out" });
          return;
        }
        if (answer.state === "gone") {
          setShown({ kind: "gone" });
          return;
        }
        // Waiting for a code to be typed: a code this page holds and has not ended is shown; else a new one is asked for.
        const held = code.current;
        const usable = held && answer.state === "waiting" && Date.parse(held.expiresAt) - Date.now() > 5_000 ? held : await start();
        setShown({ kind: "pair", code: usable?.code ?? null, expiresAt: usable?.expiresAt ?? null });
        later(usable ? WAITING_MS : 60_000);
      } catch {
        failures.current += 1;
        setOffline(true);
        later(Math.min(30_000, 2_000 * 2 ** Math.min(4, failures.current)));
      }
    }
    void run();
    return () => {
      stopped = true;
      if (timer) clearTimeout(timer);
    };
  }, [celebrate, query]);

  // The clock, once a second.
  useEffect(() => {
    const read = () => setNow(Date.now());
    const first = setTimeout(read, 0);
    const tick = setInterval(read, 1000);
    return () => {
      clearTimeout(first);
      clearInterval(tick);
    };
  }, []);

  // A celebration lasts a few seconds.
  useEffect(() => {
    if (!party) return;
    const done = setTimeout(() => setParty(null), PARTY_MS);
    return () => clearTimeout(done);
  }, [party]);

  // The stage fits the screen, whatever its size: lying down, all of it at once; standing up, the screen's width, and it scrolls.
  useEffect(() => {
    const measure = () => {
      const width = window.innerWidth;
      const height = window.innerHeight;
      if (height > width) {
        const scale = width / TV_TALL_WIDTH;
        setFit({ scale, tall: true, minHeight: height / scale });
      } else setFit({ scale: Math.min(width / 1920, height / 1080), tall: false, minHeight: 1080 });
    };
    measure();
    window.addEventListener("resize", measure);
    return () => window.removeEventListener("resize", measure);
  }, []);

  // Keep the screen awake while the board shows (where the browser can), and take the lock again when the page is shown again.
  useEffect(() => {
    let lock: { release: () => Promise<void> } | null = null;
    const wake = async () => {
      try {
        const nav = navigator as Navigator & { wakeLock?: { request: (type: "screen") => Promise<{ release: () => Promise<void> }> } };
        if (document.visibilityState === "visible" && nav.wakeLock) lock = await nav.wakeLock.request("screen");
      } catch {
        lock = null;
      }
    };
    void wake();
    document.addEventListener("visibilitychange", wake);
    return () => {
      document.removeEventListener("visibilitychange", wake);
      void lock?.release().catch(() => undefined);
    };
  }, []);

  const fullScreen = () => {
    if (!document.fullscreenElement) void document.documentElement.requestFullscreen?.().catch(() => undefined);
  };

  const lang = shown.kind === "board" ? shown.lang : browserLang();
  const words = TV_WORDS[lang];
  const theme = shown.kind === "board" ? shown.theme : "ink";
  let stage: React.ReactNode;
  switch (shown.kind) {
    case "board":
      stage = isSiteFigures(shown.figures) ? (
        <SiteBoard figures={shown.figures} theme={shown.theme} lang={shown.lang} words={words} now={now} fresh={fresh} party={party} banner={offline ? words.offline : null} />
      ) : isPlatformFigures(shown.figures) ? (
        <PlatformBoard figures={shown.figures} theme={shown.theme} lang={shown.lang} words={words} now={now} fresh={fresh} party={party} banner={offline ? words.offline : null} />
      ) : (
        <TvBoard figures={shown.figures} theme={shown.theme} lang={shown.lang} words={words} now={now} fresh={fresh} party={party} banner={offline ? words.offline : null} />
      );
      break;
    case "pair":
      stage = <TvPairing code={shown.code} expiresAt={shown.expiresAt} now={now} lang={lang} words={words} notice={offline ? words.offline : null} />;
      break;
    case "loading":
      stage = <div className="tv-stage tv-ink" data-tv-stage="" />;
      break;
    case "off":
    case "signed_out":
    case "gone":
      stage = (
        <div className="tv-stage tv-ink tv-pair" data-tv-stage="">
          <div className="tv-pair-foot">{shown.kind === "off" ? words.off : shown.kind === "gone" ? words.linkGone : words.signedOut}</div>
        </div>
      );
      break;
  }
  return (
    <div className={`tv-fit tv-${theme}${fit.tall ? " tv-tall" : ""}`} onClick={fullScreen}>
      {/* The look's typefaces asked for again under an address of their own: a look given to its first TV is installed as it connects,
          after the page asked for every look's at its start. */}
      {shown.kind === "board"
        ? TV_FONTS[shown.theme].map((family) => <link key={family} rel="stylesheet" href={`${fontCssHref(family)}&look=${shown.theme}`} precedence="fonts" />)
        : null}
      {fit.tall ? (
        // Zoomed rather than scaled, so the page scrolls by the stage's real height.
        <div className="tv-column" style={{ width: TV_TALL_WIDTH, minHeight: fit.minHeight, zoom: fit.scale }}>
          {stage}
        </div>
      ) : (
        <div style={{ flex: "none", width: 1920, height: 1080, transform: `scale(${fit.scale})` }}>{stage}</div>
      )}
    </div>
  );
}

/**
 * Keeps the board this page was opened for on this device, or, started as an app with nothing in its address, goes back to it (D1028), so a
 * board added to a phone's home screen opens as that board and never asks for a code. Without storage it does nothing.
 */
function rememberBoard() {
  try {
    const opened = boardToRemember(window.location.hash, window.location.search);
    if (opened) {
      window.localStorage.setItem(TV_REMEMBERED, opened);
      return;
    }
    if (window.location.hash || window.location.search) return;
    const app = window.matchMedia("(display-mode: fullscreen), (display-mode: standalone)").matches;
    const kept = window.localStorage.getItem(TV_REMEMBERED);
    const again = kept ? boardToRemember(kept.startsWith("#") ? kept : "", kept.startsWith("?") ? kept : "") : null;
    if (app && again) window.history.replaceState(null, "", `${window.location.pathname}${again}`);
  } catch {
    // Storage refused (a private window): the page is as it was opened.
  }
}
