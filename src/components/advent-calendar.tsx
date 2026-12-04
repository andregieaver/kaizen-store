"use client";

import { useCallback, useEffect, useId, useRef, useState, type CSSProperties, type ReactNode } from "react";

import { ADVENT_DAYS, daysUntil, flowSides, rowDoors, type AdventAnswer, type AdventDoorFact, type AdventLayout, type AdventLook, type AdventPart, type DoorPlace } from "@/lib/advent";

import { AddToCart, type AddToCartLabels } from "./add-to-cart";
import { PolicyLink } from "./policy-link";
import type { QuantityStepperLabels } from "./quantity-stepper";

/**
 * The words a Christmas calendar says, in the page's language, handed down by `AdventSection` as plain strings: `{door}`, `{days}`,
 * `{name}`, `{date}` and `{count}` stand for what each sentence fills in.
 */
export type AdventWords = {
  title: string;
  text: string;
  dates: string;
  /** Under door 24 when it falls on Christmas Eve; empty otherwise. */
  lastDoor: string;
  openMe: string;
  findToday: string;
  soundOn: string;
  soundOff: string;
  yours: string;
  ofDoors: string;
  nextDoor: string;
  opensOn: string;
  over: string;
  stayOpen: string;
  doorOpen: string;
  doorToday: string;
  doorEmpty: string;
  doorTomorrow: string;
  doorLater: string;
  peekTomorrow: string;
  peekLater: string;
  todayOnly: string;
  openedOn: string;
  endsIn: string;
  usualPrice: string;
  greeting: string;
  back: string;
  counted: string;
  takenOff: string;
  /** The arrows of a coverflow and a carousel (D930). */
  earlier: string;
  later: string;
  lowestNote: string;
  from: string;
  viewProduct: string;
  close: string;
  cart: AddToCartLabels;
  quantity: QuantityStepperLabels;
};

type Where = { store: string; market: string; cart: string; locale: string };
type Ask = { page: string; block: string; type: "page" | "article" };

const fill = (text: string, values: Record<string, string | number>) => text.replace(/\{(\w+)\}/g, (all, key: string) => (key in values ? String(values[key]) : all));

/** What a shopper opened on its own day, and whether they want the bell, kept in this browser only: one list a calendar a year. */
const keptKey = (store: string, block: string, start: string) => `kf-advent:${store}:${block}:${start}`;
const SOUND_KEY = "kf-advent-sound";

/** Asks `/api/shop/advent` what the calendar's open doors hold; null when it cannot say (offline, refused, no such calendar). */
async function askAnswer(ask: Ask & { store: string; market: string }): Promise<AdventAnswer | null> {
  const query = new URLSearchParams({ store: ask.store, market: ask.market, page: ask.page, block: ask.block, type: ask.type });
  try {
    const response = await fetch(`/api/shop/advent?${query}`, { headers: { accept: "application/json" }, cache: "no-store" });
    return response.ok ? ((await response.json()) as AdventAnswer) : null;
  } catch {
    return null;
  }
}

function readSound(): boolean {
  try {
    return window.localStorage.getItem(SOUND_KEY) === "on";
  } catch {
    return false;
  }
}

function readKept(key: string): number[] {
  try {
    const value: unknown = JSON.parse(window.localStorage.getItem(key) ?? "[]");
    return Array.isArray(value) ? value.filter((n): n is number => Number.isInteger(n) && n >= 1 && n <= ADVENT_DAYS) : [];
  } catch {
    return [];
  }
}

function keep(key: string, value: string) {
  try {
    window.localStorage.setItem(key, value);
  } catch {
    // A browser that keeps nothing (private mode, storage full) still opens the doors; they are only not remembered.
  }
}

/** A span of time as H:MM:SS, the way a countdown reads in every language. */
function clock(ms: number): string {
  const total = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  return `${h}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

/**
 * The look's sound, played in the browser (no sound file to fetch): a little bell's three notes, each a few partials that ring out;
 * Gilded's, Hygge's and Riviera's softer, lower chime; Winter wonderland's and the Christmas market's sleigh bells, a shake of small bright
 * tings close together; Electric's synth chime, four rising notes of two slightly detuned triangle waves. Santa's workshop and Gingerbread
 * keep the bell.
 */
function ring(context: AudioContext, look: AdventLook) {
  const start = context.currentTime + 0.02;
  const strike = (note: number, at: number, partials: number[][], length: number, tail: number, wave: OscillatorType = "sine") => {
    for (const [ratio, level] of partials) {
      const tone = context.createOscillator();
      const gain = context.createGain();
      tone.type = wave;
      tone.frequency.value = note * ratio;
      gain.gain.setValueAtTime(0.0001, at);
      gain.gain.exponentialRampToValueAtTime(level, at + 0.006);
      gain.gain.exponentialRampToValueAtTime(0.0001, at + length / ratio + tail);
      tone.connect(gain).connect(context.destination);
      tone.start(at);
      tone.stop(at + length + tail + 0.1);
    }
  };
  if (look === "frost" || look === "market") {
    for (let i = 0; i < 14; i++) strike(2600 + ((i * 397) % 1300), start + i * 0.055 + (i % 3) * 0.012, [[1, 0.05], [1.51, 0.03], [2.37, 0.015]], 0.16, 0.04);
    return;
  }
  if (look === "neon") {
    [659.3, 830.6, 987.8, 1318.5].forEach((note, index) => strike(note, start + index * 0.08, [[1, 0.09], [1.006, 0.07], [2, 0.02]], 0.7, 0.15, "triangle"));
    return;
  }
  const chime = look === "gilded" || look === "hygge" || look === "riviera";
  const partials = chime ? [[1, 0.16], [3, 0.025]] : [[1, 0.22], [2.76, 0.07], [5.4, 0.025]];
  (chime ? [1046.5, 1318.5, 1568] : [1318.5, 1661.2, 1975.5]).forEach((note, index) => strike(note, start + index * (chime ? 0.2 : 0.12), partials, chime ? 2.4 : 1.4, 0.3));
}

const BULBS = 28;
const SPARKS = Array.from({ length: 12 }, (_, i) => <i key={i} />);

const icon = { fill: "none", stroke: "currentColor", strokeWidth: 1.6, strokeLinecap: "round", strokeLinejoin: "round", "aria-hidden": true } as const;
const Star = (props: { className?: string }) => (
  <svg viewBox="0 0 24 24" width="20" height="20" {...icon} {...props}>
    <path d="M12 3l2.6 5.6 6 .7-4.5 4.1 1.2 6L12 16.4 6.7 19.4l1.2-6L3.4 9.3l6-.7z" />
  </svg>
);
const DECOS: ((props: { className?: string }) => ReactNode)[] = [
  Star,
  (props) => (
    <svg viewBox="0 0 24 24" {...icon} {...props}>
      <path d="M12 3v18M4.2 7.5l15.6 9M4.2 16.5l15.6-9M9.5 4.5 12 7l2.5-2.5M9.5 19.5 12 17l2.5 2.5" />
    </svg>
  ),
  (props) => (
    <svg viewBox="0 0 24 24" {...icon} {...props}>
      <path d="M12 3 6.5 10h3L5.5 16h13l-4-6h3z" />
      <path d="M12 16v4" />
    </svg>
  ),
];
const Sparkle = (props: { className?: string }) => (
  <svg viewBox="0 0 24 24" {...icon} {...props}>
    <path d="M12 3l1.6 6.4L20 11l-6.4 1.6L12 19l-1.6-6.4L4 11l6.4-1.6z" />
  </svg>
);
const Present = (props: { className?: string }) => (
  <svg viewBox="0 0 24 24" {...icon} {...props}>
    <path d="M4 11h16v9H4zM3 8h18v3H3zM12 8v12M12 8c-1.5-3.5-5.5-3.5-5 0M12 8c1.5-3.5 5.5-3.5 5 0" />
  </svg>
);
const Candle = (props: { className?: string }) => (
  <svg viewBox="0 0 24 24" {...icon} {...props}>
    <path d="M9.5 11h5v10h-5zM12 11V9M12 3.5c1.6 1.8 1.6 3.4 0 5-1.6-1.6-1.6-3.2 0-5z" />
  </svg>
);
const Heart = (props: { className?: string }) => (
  <svg viewBox="0 0 24 24" {...icon} {...props}>
    <path d="M12 20s-7-4.3-7-9.6A3.9 3.9 0 0 1 12 8a3.9 3.9 0 0 1 7 2.4C19 15.7 12 20 12 20z" />
  </svg>
);
const Twinkle = (props: { className?: string }) => (
  <svg viewBox="0 0 24 24" {...icon} {...props}>
    <path d="M12 3v18M3 12h18M5.6 5.6l12.8 12.8M18.4 5.6L5.6 18.4" />
  </svg>
);
const Olive = (props: { className?: string }) => (
  <svg viewBox="0 0 24 24" {...icon} {...props}>
    <path d="M5 20C9 15 13 10 19 4M9 15.5c-2.2-.4-3.4-2-3.2-4 2 .1 3.5 1.6 3.2 4zM13 11.5c-2.2-.4-3.4-2-3.2-4 2 .1 3.5 1.6 3.2 4zM11 13.5c.4-2.2 2-3.4 4-3.2-.1 2-1.6 3.5-4 3.2zM15 9.5c.4-2.2 2-3.4 4-3.2-.1 2-1.6 3.5-4 3.2z" />
  </svg>
);
const Bolt = (props: { className?: string }) => (
  <svg viewBox="0 0 24 24" {...icon} {...props}>
    <path d="M13 3L5 13.5h6L10 21l8-10.5h-6z" />
  </svg>
);
/** The ornament on every other closed door: the look's own, or the three that take turns. */
const LOOK_DECOS: Partial<Record<AdventLook, typeof DECOS>> = {
  gilded: [Sparkle],
  frost: [DECOS[1]],
  workshop: [Present],
  hygge: [Candle],
  gingerbread: [Heart],
  market: [Twinkle],
  riviera: [Olive],
  neon: [Bolt],
};
const Gift = () => (
  <svg viewBox="0 0 24 24" {...icon}>
    <rect x="4" y="9.5" width="16" height="10.5" rx="1.5" />
    <path d="M3 9.5h18M12 9.5V20" />
    <path d="M12 9.5C11 6.5 7 5.5 7 8s3 1.5 5 1.5S17 10.5 17 8s-4-1.5-5 1.5z" />
  </svg>
);

/**
 * A coverflow door's place (D930) `offset` doors from the middle one, with `sides` doors either side (D931, three unless the owner chose
 * two or four): across in steps (`--kfa-cf-x`), back and turned away, the outermost as far out and as deep whatever their number, half
 * seen; gone past them.
 */
function flowPlace(offset: number, sides: number) {
  const away = Math.min(sides + 1, Math.abs(offset));
  const side = Math.sign(offset);
  const step = 1.12 / (sides - 1);
  const across = away === 0 ? 0 : side * (1 + (away - 1) * step);
  return {
    side: away > 0,
    far: away > sides,
    style: {
      transform: `translateX(calc(-50% + ${across.toFixed(2)} * var(--kfa-cf-x))) translateZ(${away === 0 ? 0 : Math.round(-110 - (away - 1) * 125 * step)}px) rotateY(${away === 0 ? 0 : -side * 50}deg)`,
      zIndex: 10 - away,
      opacity: away > sides ? 0 : away === sides ? 0.5 : 1,
    },
  };
}

/** The room between a carousel's doors, in pixels. */
const gapOf = (row: HTMLElement) => parseFloat(getComputedStyle(row).columnGap) || 0;

/**
 * A Christmas calendar on a store's page (D928): 24 doors, one opening each day in the store's time zone. The page's HTML holds only the
 * frame and the numbered doors; what is behind them comes from `/api/shop/advent`, which never answers a door before its day. Today's
 * door creaks until it is opened: then it swings, sparks fly (and a bell rings, if the shopper turned the sound on) and the product is
 * revealed with its day price and Add to cart. A door still to come shakes and says how long to wait. Opened doors stay open.
 *
 * The doors are a grid, a coverflow or a carousel (`layout`, D930). The coverflow keeps one door in the middle, today's once the answer
 * is here: the arrows, a swipe, the arrow keys (Home and End) or a press on a side door bring another to the middle, and only the middle
 * door is a tab stop. The carousel is a row the browser scrolls (a swipe, the arrows, or the tab key reaching a door), today's door
 * brought to the middle once. Each part around the doors can be off (`hide`); without the words the heading stays for screen readers.
 * Both start at today's door unless at door 1 (`from`), and show the doors `inView` sets (D931): a carousel's then fill its width, whole.
 */
export function AdventCalendar({
  where,
  ask,
  places,
  dates,
  look,
  layout = "grid",
  hide = [],
  from,
  inView,
  snow,
  sound,
  redraw = false,
  words,
}: {
  where: Where;
  ask: Ask;
  places: DoorPlace[];
  layout?: AdventLayout;
  hide?: AdventPart[];
  from?: 1;
  inView?: number;
  /** Each door's day as the page writes it, door 1 first. */
  dates: string[];
  look: AdventLook;
  snow: boolean;
  /** The shopper may turn on the bell; the owner can take it away. */
  sound: boolean;
  redraw?: boolean;
  words: AdventWords;
}) {
  const [answer, setAnswer] = useState<AdventAnswer | null>(null);
  const [kept, setKept] = useState<number[]>([]);
  const [swing, setSwing] = useState<number | null>(null);
  const [shake, setShake] = useState<number | null>(null);
  const [find, setFind] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [reveal, setReveal] = useState<number | null>(null);
  const [bell, setBell] = useState(false);
  const [now, setNow] = useState(0);
  // The coverflow's middle door (door 1 until the answer names today's), and whether it has moved since (only then does it glide).
  const [center, setCenter] = useState(1);
  const [glide, setGlide] = useState(false);
  // Whether the carousel's row is at either end; its bar (`bar`) is moved without drawing the doors again.
  const [ends, setEnds] = useState({ start: true, end: false });
  const list = useRef<HTMLUListElement>(null);
  const bar = useRef<HTMLElement>(null);
  const placed = useRef(false);
  const frame = useRef(0);
  const swipe = useRef<{ x: number; moved: boolean } | null>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const audio = useRef<AudioContext | null>(null);
  const timers = useRef<number[]>([]);
  const titleId = useId();
  const revealId = useId();
  const { store, market } = where;
  const { page, block, type } = ask;

  const later = useCallback((ms: number, then: () => void) => {
    timers.current.push(window.setTimeout(then, ms));
  }, []);
  useEffect(() => () => timers.current.forEach((id) => window.clearTimeout(id)), []);

  // What the doors hold, asked of the server; taken in once it answers (a refused or failed ask leaves the doors shut).
  const take = useCallback(
    (next: AdventAnswer | null) => {
      if (!next) return;
      setAnswer(next);
      if (!placed.current && !from) setCenter(Math.min(ADVENT_DAYS, Math.max(1, next.day)));
      setKept(readKept(keptKey(store, block, next.start)));
      setBell(sound && readSound());
    },
    [store, block, sound, from],
  );
  const asking = useRef(false);
  const load = useCallback(() => {
    if (asking.current) return;
    asking.current = true;
    void askAnswer({ store, market, page, block, type })
      .then(take)
      .finally(() => {
        asking.current = false;
      });
  }, [store, market, page, block, type, take]);

  useEffect(() => {
    let live = true;
    void askAnswer({ store, market, page, block, type }).then((next) => live && take(next));
    return () => {
      live = false;
    };
  }, [store, market, page, block, type, take]);

  // The clock ticks once the answer is here; when the next door's moment passes, the calendar asks again and the new door appears.
  const nextAt = answer?.next ? Date.parse(answer.next) : null;
  useEffect(() => {
    if (!answer) return;
    const tick = () => {
      const at = Date.now();
      setNow(at);
      if (nextAt !== null && at >= nextAt + 1000) load();
    };
    const first = window.setTimeout(tick, 0);
    const id = window.setInterval(tick, 1000);
    return () => {
      window.clearTimeout(first);
      window.clearInterval(id);
    };
  }, [answer, nextAt, load]);

  // The reveal is a real dialog: it holds the focus, Escape closes it and the focus goes back to the door.
  useEffect(() => {
    const element = dialog.current;
    if (!element) return;
    if (reveal !== null && !element.open) element.showModal();
    if (reveal === null && element.open) element.close();
  }, [reveal]);

  const still = () => typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const cellOf = (door: number) => list.current?.querySelector<HTMLButtonElement>(`[data-door="${door}"]`) ?? null;

  // The carousel's window on its row, in per cent of the row, measured on the next frame after a scroll or a resize.
  const measure = useCallback(() => {
    window.cancelAnimationFrame(frame.current);
    frame.current = window.requestAnimationFrame(() => {
      const row = list.current;
      if (!row || row.scrollWidth <= 0) return;
      bar.current?.style.setProperty("left", `${(row.scrollLeft / row.scrollWidth) * 100}%`);
      bar.current?.style.setProperty("width", `${(row.clientWidth / row.scrollWidth) * 100}%`);
      const start = row.scrollLeft <= 1;
      const end = row.scrollLeft >= row.scrollWidth - row.clientWidth - 1;
      setEnds((was) => (was.start === start && was.end === end ? was : { start, end }));
    });
  }, []);
  useEffect(() => {
    if (layout !== "carousel") return;
    measure();
    window.addEventListener("resize", measure);
    return () => {
      window.removeEventListener("resize", measure);
      window.cancelAnimationFrame(frame.current);
    };
  }, [layout, measure]);

  // The doors a carousel shows at once, when the owner chose (D931): its row then snaps to whole doors.
  const count = layout === "carousel" ? rowDoors(inView) : null;
  /** Brings door `door` to the middle of the carousel's row; with a `count`, to the middle of the whole doors in view (second of four). */
  const centreRow = useCallback(
    (door: number, behavior: ScrollBehavior) => {
      const row = list.current;
      const slot = (n: number) => row?.querySelector<HTMLElement>(`[data-door="${n}"]`)?.parentElement;
      const one = slot(door);
      if (!row || !one) return;
      if (!count) return row.scrollTo({ left: one.offsetLeft - (row.clientWidth - one.offsetWidth) / 2, behavior });
      const pad = parseFloat(getComputedStyle(row).paddingLeft) || 0;
      const shown = Math.round((row.clientWidth - 2 * pad + gapOf(row)) / (one.offsetWidth + gapOf(row)));
      row.scrollTo({ left: (slot(Math.max(1, door - Math.floor((shown - 1) / 2))) ?? one).offsetLeft - pad, behavior });
    },
    [count],
  );

  // Once the answer is here, the carousel opens on today's door unless it starts at door 1 (the coverflow's is set as the answer comes).
  const firstDay = answer ? Math.min(ADVENT_DAYS, Math.max(1, answer.day)) : null;
  useEffect(() => {
    if (firstDay === null || placed.current) return;
    placed.current = true;
    if (layout === "carousel" && !from) centreRow(firstDay, "auto");
  }, [firstDay, layout, centreRow, from]);

  /** Brings door `door` to the coverflow's middle; with `focus`, the focus goes with it. */
  function go(door: number, focus = false) {
    const to = Math.min(ADVENT_DAYS, Math.max(1, door));
    setGlide(true);
    setCenter(to);
    if (focus) cellOf(to)?.focus({ preventScroll: true });
  }
  const day = answer?.day ?? 0;
  const isOpen = (door: number) => door < day || (door === day && (kept.includes(door) || swing === door));
  const stateOf = (door: number) => (!answer ? undefined : isOpen(door) ? "open" : door === day ? "today" : "locked");
  const fact = (door: number): AdventDoorFact | undefined => answer?.doors[String(door)];

  function say(text: string) {
    setToast(text);
    later(2600, () => setToast((shown) => (shown === text ? null : shown)));
  }

  function press(door: number) {
    if (!answer) return;
    const state = stateOf(door);
    if (state === "locked") {
      const days = daysUntil(door, day);
      setShake(door);
      later(600, () => setShake((shaking) => (shaking === door ? null : shaking)));
      say(fill(days === 1 ? words.peekTomorrow : words.peekLater, { door, days }));
      return;
    }
    if (state === "today") {
      const opened = [...new Set([...kept, door])];
      setKept(opened);
      keep(keptKey(store, block, answer.start), JSON.stringify(opened));
      setSwing(door);
      if (bell) {
        try {
          audio.current ??= new AudioContext();
          void audio.current.resume().then(() => audio.current && ring(audio.current, look));
        } catch {
          // No sound in this browser: the door opens all the same.
        }
      }
      later(still() ? 0 : 950, () => setReveal(door));
      later(1300, () => setSwing((swinging) => (swinging === door ? null : swinging)));
      return;
    }
    setReveal(door);
  }

  function findToday() {
    const cell = cellOf(day);
    if (!cell) return;
    const behavior = still() ? "auto" : "smooth";
    if (layout === "grid") cell.scrollIntoView({ behavior, block: "center" });
    else {
      // The row or the stage comes into view, then today's door to its middle: the doors' own boxes are moved, so not theirs.
      list.current?.scrollIntoView({ behavior, block: "center" });
      if (layout === "coverflow") go(day);
      else centreRow(day, behavior);
    }
    cell.focus({ preventScroll: true });
    setFind(true);
    later(2500, () => setFind(false));
  }

  function toggleBell() {
    const on = !bell;
    setBell(on);
    keep(SOUND_KEY, on ? "on" : "off");
    if (on) {
      try {
        audio.current ??= new AudioContext();
        void audio.current.resume().then(() => audio.current && ring(audio.current, look));
      } catch {
        setBell(false);
      }
    }
  }

  function label(door: number): string | undefined {
    const state = stateOf(door);
    if (!state) return undefined;
    if (state === "open") {
      const held = fact(door);
      return held?.kind === "product" ? fill(words.doorOpen, { door, name: held.title }) : fill(words.doorEmpty, { door });
    }
    if (state === "today") return fill(words.doorToday, { door });
    const days = daysUntil(door, day);
    return fill(days === 1 ? words.doorTomorrow : words.doorLater, { door, days });
  }

  const opened = Math.min(ADVENT_DAYS, Math.max(0, day - 1)) + (day >= 1 && day <= ADVENT_DAYS && isOpen(day) ? 1 : 0);
  const onDay = kept.length;
  const today = day >= 1 && day <= ADVENT_DAYS ? day : null;
  const shown = reveal !== null ? fact(reveal) : undefined;
  const decos = LOOK_DECOS[look] ?? DECOS;
  const shows = (part: AdventPart) => !hide.includes(part);
  const acts = shows("buttons") && (today !== null || sound);
  const flow = layout === "coverflow";
  const arrow = (back: boolean) => (
    <svg viewBox="0 0 24 24" width="20" height="20" {...icon} strokeWidth={2}>
      <path d={back ? "M15 6l-6 6 6 6" : "M9 6l6 6-6 6"} />
    </svg>
  );
  // A carousel's arrow moves it most of a view, or a whole view of doors when the owner chose how many show (D931).
  const scroll = (by: number) => {
    const row = list.current;
    if (!row) return;
    const page = count ? row.clientWidth - 2 * (parseFloat(getComputedStyle(row).paddingLeft) || 0) + gapOf(row) : row.clientWidth * 0.8;
    row.scrollBy({ left: by * page, behavior: still() ? "auto" : "smooth" });
  };
  const sides = flowSides(inView);

  return (
    <section className="kfa" data-look={look} data-kfa-block={block} aria-labelledby={titleId}>
      {snow && (
        <>
          <div className="kfa-snow" aria-hidden="true" />
          <div className="kfa-snow" aria-hidden="true" />
        </>
      )}
      <div className="kfa-q">
        <div className="kfa-lights" aria-hidden="true">
          {Array.from({ length: BULBS }, (_, i) => (
            <i key={i} className="kfa-bulb" />
          ))}
        </div>
        <div className="kfa-wrap">
          {!shows("words") && (
            <h2 id={titleId} className="kfa-sr">
              {words.title}
            </h2>
          )}
          {(shows("words") || acts || shows("progress")) && (
            <header className="kfa-hdr">
              {(shows("words") || acts) && (
                <div className="kfa-intro">
                  {shows("words") && (
                    <>
                      {words.dates && <div className="kfa-eye">{words.dates}</div>}
                      <h2 id={titleId} className="kfa-title">
                        {words.title}
                      </h2>
                      {words.text && <p className="kfa-lede">{words.text}</p>}
                    </>
                  )}
                  {acts && (
                    <div className="kfa-acts">
                      {today !== null && (
                        <button type="button" className="kfa-btn" onClick={findToday}>
                          <Star />
                          {words.findToday}
                        </button>
                      )}
                      {sound && (
                        <button type="button" className="kfa-ghost" onClick={toggleBell} aria-pressed={bell}>
                          <svg viewBox="0 0 24 24" width="20" height="20" {...icon}>
                            <path d="M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15z" />
                            <path d="M10 20a2 2 0 0 0 4 0" />
                          </svg>
                          {bell ? words.soundOff : words.soundOn}
                        </button>
                      )}
                    </div>
                  )}
                </div>
              )}
              {shows("progress") && (
                <aside className="kfa-prog" aria-label={words.yours}>
                  <div className="kfa-plabel">{words.yours}</div>
                  <p className="kfa-pbig">
                    <b>{answer ? opened : "–"}</b> {words.ofDoors}
                  </p>
                  <div className="kfa-dots" aria-hidden="true">
                    {Array.from({ length: ADVENT_DAYS }, (_, i) => {
                      const door = i + 1;
                      return <i key={door} className="kfa-dot" data-on={answer && isOpen(door) ? "" : undefined} data-now={answer && door === today && !isOpen(door) ? "" : undefined} />;
                    })}
                  </div>
                  {answer && (
                    <p className="kfa-pnext">
                      {day < 1 ? (
                        words.opensOn
                      ) : day > ADVENT_DAYS ? (
                        words.over
                      ) : nextAt !== null && now > 0 ? (
                        <>
                          {words.nextDoor} <b>{clock(nextAt - now)}</b>
                        </>
                      ) : (
                        words.stayOpen
                      )}
                    </p>
                  )}
                </aside>
              )}
            </header>
          )}
          {/* The carousel's arrows sit over its row's ends. */}
          <div className={layout === "carousel" ? "kfa-carbox" : undefined}>
            <ul
              ref={list}
              className={flow ? "kfa-cf" : layout === "carousel" ? "kfa-car" : "kfa-grid"}
              data-glide={flow && glide ? "" : undefined}
              data-n={count ?? undefined}
              style={count ? ({ "--kfa-v": count } as CSSProperties) : undefined}
              onScroll={layout === "carousel" ? measure : undefined}
              onKeyDown={
                flow
                  ? (event) => {
                      const to = event.key === "ArrowLeft" ? center - 1 : event.key === "ArrowRight" ? center + 1 : event.key === "Home" ? 1 : event.key === "End" ? ADVENT_DAYS : null;
                      if (to === null) return;
                      event.preventDefault();
                      go(to, true);
                    }
                  : undefined
              }
              // A swipe (or a drag) across the coverflow moves it a door, two for a long one; the press that ends it opens nothing.
              onPointerDown={flow ? (event) => event.isPrimary && (swipe.current = { x: event.clientX, moved: false }) : undefined}
              onPointerUp={
                flow
                  ? (event) => {
                      const moved = swipe.current ? event.clientX - swipe.current.x : 0;
                      if (!swipe.current || Math.abs(moved) < 40) return;
                      swipe.current.moved = true;
                      go(center + (moved < 0 ? 1 : -1) * (Math.abs(moved) > 160 ? 2 : 1));
                    }
                  : undefined
              }
              onClickCapture={
                flow
                  ? (event) => {
                      if (swipe.current?.moved) event.stopPropagation();
                      swipe.current = null;
                    }
                  : undefined
              }
            >
              {places.map((place, index) => {
                const door = place.day;
                const state = stateOf(door);
                // Today's door holds its product behind the closed face too, so the picture is there when the door swings.
                const held = state === "open" || state === "today" ? fact(door) : undefined;
                const Deco = decos[door % decos.length];
                const spot = flow ? flowPlace(door - center, sides) : null;
                return (
                  <li
                    key={door}
                    className="kfa-slot"
                    data-span={place.span ?? undefined}
                    data-side={spot?.side ? "" : undefined}
                    data-far={spot?.far ? "" : undefined}
                    style={spot?.style}
                  >
                    <button
                      type="button"
                      className="kfa-cell"
                      data-door={door}
                      data-state={state}
                      data-shake={shake === door ? "" : undefined}
                      data-find={find && door === today ? "" : undefined}
                      aria-label={label(door)}
                      // In the coverflow only the middle door is a tab stop; a press on a side door brings it to the middle.
                      tabIndex={flow && door !== center ? -1 : undefined}
                      onClick={() => (flow && door !== center ? go(door, true) : press(door))}
                    >
                      <span className="kfa-in">
                        {held?.kind === "product" ? (
                          <>
                            {held.image ? (
                              // eslint-disable-next-line @next/next/no-img-element -- the library's own copy, already sized; an open door is small
                              <img className="kfa-pic" src={held.image.url} alt="" loading={state === "today" ? "eager" : "lazy"} decoding={state === "today" ? "sync" : "async"} />
                            ) : (
                              <span className="kfa-gift">
                                <Gift />
                              </span>
                            )}
                            <span className="kfa-name">{held.title}</span>
                          </>
                        ) : held ? (
                          <span className="kfa-gift">
                            <Gift />
                          </span>
                        ) : null}
                      </span>
                      <span className="kfa-door">
                        <span className="kfa-face" data-finish={place.finish}>
                          {index % 2 === 0 && <Deco className="kfa-deco" />}
                          <span className="kfa-num">{door}</span>
                          {door === ADVENT_DAYS && words.lastDoor && <span className="kfa-cap">{words.lastDoor}</span>}
                          <span className="kfa-knob" />
                        </span>
                        <span className="kfa-back" />
                      </span>
                      {swing === door && <span className="kfa-burst">{SPARKS}</span>}
                    </button>
                    {state === "today" && (
                      <span className="kfa-tag" aria-hidden="true">
                        {words.openMe}
                      </span>
                    )}
                  </li>
                );
              })}
            </ul>
            {layout === "carousel" && (
              <>
                <button type="button" className="kfa-arrow" aria-label={words.earlier} disabled={ends.start} onClick={() => scroll(-1)}>
                  {arrow(true)}
                </button>
                <button type="button" className="kfa-arrow" aria-label={words.later} disabled={ends.end} onClick={() => scroll(1)}>
                  {arrow(false)}
                </button>
                <div className="kfa-scrub" aria-hidden="true">
                  <i ref={bar} />
                </div>
              </>
            )}
          </div>
          {flow && (
            <div className="kfa-nav">
              <button type="button" className="kfa-arrow" aria-label={words.earlier} disabled={center <= 1} onClick={() => go(center - 1)}>
                {arrow(true)}
              </button>
              <div className="kfa-navmid" aria-hidden="true">
                <p className="kfa-navcap">{label(center) ?? center}</p>
                <div className="kfa-pips">
                  {places.map((place) => (
                    <i key={place.day} className="kfa-pip" data-at={place.day === center ? "" : undefined} data-on={answer && isOpen(place.day) ? "" : undefined} />
                  ))}
                </div>
              </div>
              <button type="button" className="kfa-arrow" aria-label={words.later} disabled={center >= ADVENT_DAYS} onClick={() => go(center + 1)}>
                {arrow(false)}
              </button>
            </div>
          )}
          {shows("note") && <p className="kfa-foot">{words.stayOpen}</p>}
        </div>
      </div>
      <svg className="kfa-drift" viewBox="0 0 1440 110" preserveAspectRatio="none" aria-hidden="true">
        <path d="M0 70 C 160 30 300 30 460 58 S 760 96 940 60 S 1260 22 1440 54 L1440 110 L0 110 Z" fill="currentColor" opacity=".55" />
        <path d="M0 86 C 220 60 420 70 620 88 S 1040 104 1240 82 S 1400 72 1440 76 L1440 110 L0 110 Z" fill="currentColor" />
      </svg>
      <div className="kfa-toastbox" role="status" aria-live="polite">
        {toast && (
          <div className="kfa-toast">
            <svg viewBox="0 0 24 24" width="20" height="20" {...icon}>
              <rect x="5" y="10.5" width="14" height="10" rx="2" />
              <path d="M8 10.5V8a4 4 0 0 1 8 0v2.5" />
            </svg>
            {toast}
          </div>
        )}
      </div>
      <dialog
        ref={dialog}
        className="kfa-rv"
        aria-labelledby={revealId}
        onClose={() => setReveal(null)}
        onClick={(event) => {
          if (event.target === event.currentTarget) setReveal(null);
        }}
      >
        {reveal !== null && shown && (
          <Reveal
            door={reveal}
            today={reveal === day}
            held={shown}
            date={dates[reveal - 1] ?? ""}
            onDay={onDay}
            now={now}
            where={where}
            buttons={answer?.buttons ?? true}
            redraw={redraw}
            words={words}
            titleId={revealId}
            close={() => setReveal(null)}
          />
        )}
      </dialog>
    </section>
  );
}

/** What is behind an opened door: the product with its price (today's day price on its own day), stock and Add to cart, or a greeting. */
function Reveal({
  door,
  today,
  held,
  date,
  onDay,
  now,
  where,
  buttons,
  redraw,
  words,
  titleId,
  close,
}: {
  door: number;
  today: boolean;
  held: AdventDoorFact;
  date: string;
  onDay: number;
  now: number;
  where: Where;
  buttons: boolean;
  redraw: boolean;
  words: AdventWords;
  titleId: string;
  close: () => void;
}) {
  const eyebrow = fill(today ? words.todayOnly : words.openedOn, { door, date });
  const percent = (value: number) => new Intl.NumberFormat(where.locale, { style: "percent", signDisplay: "always" }).format(-value / 100);
  const deal = today && held.kind === "product" ? held.dayPrice : null;
  return (
    <>
      <button type="button" className="kfa-x" onClick={close} aria-label={words.close}>
        <svg viewBox="0 0 24 24" width="20" height="20" {...icon} strokeWidth={2}>
          <path d="M6 6l12 12M18 6 6 18" />
        </svg>
      </button>
      <div className="kfa-art">
        <div className="kfa-rays" aria-hidden="true" />
        <span className="kfa-burst" aria-hidden="true">
          {SPARKS}
        </span>
        {held.kind === "product" && held.image ? (
          // eslint-disable-next-line @next/next/no-img-element -- the library's 800 px copy, drawn once
          <img className="kfa-rvpic" src={held.image.url} alt={held.image.alt} />
        ) : (
          <span className="kfa-gift">
            <Gift />
          </span>
        )}
      </div>
      <div className="kfa-body">
        <div className="kfa-rveye">{eyebrow}</div>
        {held.kind === "greeting" ? (
          <h3 id={titleId} className="kfa-rvh">
            {words.greeting}
          </h3>
        ) : (
          <>
            <h3 id={titleId} className="kfa-rvh">
              <PolicyLink policy="intent" href={held.href} className="kfa-link">
                {held.title}
              </PolicyLink>
            </h3>
            {deal ? (
              <>
                <div className="kfa-price">
                  <span className="kfa-now">{deal.now}</span>
                  {deal.lowest && <s className="kfa-was">{deal.lowest}</s>}
                  {deal.percent !== null && <span className="kfa-pct">{percent(deal.percent)}</span>}
                </div>
                <p className="kfa-omni">
                  {deal.lowest ? `${words.lowestNote} ` : ""}
                  {words.takenOff}
                </p>
                {now > 0 && (
                  <div className="kfa-ends">
                    <svg viewBox="0 0 24 24" width="20" height="20" {...icon}>
                      <circle cx="12" cy="13" r="8" />
                      <path d="M12 9v4l2.5 2M9 2.5h6" />
                    </svg>
                    <span>
                      {words.endsIn} <b className="kfa-clock">{clock(Date.parse(deal.ends) - now)}</b>
                    </span>
                  </div>
                )}
              </>
            ) : (
              <>
                {held.price && (
                  <div className="kfa-price">
                    <span className="kfa-now">{held.from ? `${words.from} ${held.price}` : held.price}</span>
                  </div>
                )}
                {!today && held.priced && <p className="kfa-omni">{words.usualPrice}</p>}
              </>
            )}
            {held.stock && <p className="kfa-stock">{held.stock.text}</p>}
          </>
        )}
        <div className="kfa-buy">
          {held.kind === "product" && held.buy?.canBuy ? (
            <AddToCart
              store={where.store}
              market={where.market}
              cartHref={where.cart}
              redraw={redraw}
              variantId={held.buy.variantId}
              disabled={false}
              labels={words.cart}
              quantity={{ rule: held.buy.rule, buttons, labels: words.quantity }}
            />
          ) : held.kind === "product" ? (
            <PolicyLink policy="intent" href={held.href} className="kfa-btn">
              {words.viewProduct}
            </PolicyLink>
          ) : null}
          <button type="button" className="kfa-ghost" onClick={close}>
            {words.back}
          </button>
        </div>
        <p className="kfa-stamp">
          <svg viewBox="0 0 24 24" width="22" height="22" {...icon} strokeWidth={1.8}>
            <circle cx="12" cy="12" r="8.5" />
            <path d="M8.5 12.2l2.4 2.4 4.8-5" />
          </svg>
          <span>{fill(words.counted, { count: onDay })}</span>
        </p>
      </div>
    </>
  );
}
