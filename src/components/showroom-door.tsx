"use client";

import { useEffect, useEffectEvent, useRef, useState, type ComponentType, type ReactNode } from "react";

import type { DoorDates } from "@/lib/buying-dates";
import { showroomAim, takeEditAim } from "@/lib/edit-link";
import type { TileFactsAnswer } from "@/lib/shop-tiles";
import { isSold, workInHash, type ShowroomEditAt, type ShowroomSet, type ShowroomWork } from "@/lib/showroom";
import type { ShowroomHanging, ShowroomLook } from "@/lib/showroom-choices";

import { useBuyingState } from "./buying-state";
import type { ShowroomClosed, ShowroomRoomProps, ShowroomShop, ShowroomWords } from "./showroom-room";
import { useRoomAhead } from "./showroom-ahead";
import { ShowroomStill } from "./showroom-still";

/**
 * The room's script, fetched on the press of Enter, and ahead of it as a pointer, a touch or the keyboard reaches the button: one loader
 * for both, so the press finds what the warm-up fetched. Never drawn by the server, so there is no script for the page to preload.
 */
const loadRoom = () => import("./showroom-room").then((m) => m.ShowroomRoom);

export type ShowroomDoorProps = {
  works: readonly ShowroomWork[];
  /** The bundles that sell works of the room together (D1078). */
  sets: readonly ShowroomSet[];
  /** Each work's and each set's price as the store shows it, drawn by the server, by product id. */
  prices: Record<string, ReactNode>;
  look: ShowroomLook | undefined;
  sideCm: number | undefined;
  /** The works as the owner hung them by hand (D1068); none: the room hangs them. */
  hang?: ShowroomHanging;
  /** Where the light of its photoreal room lies, or will once it is worked out (D1080); null for the ordinary look. */
  light?: string | null;
  /** The store's name, lettered on the wall a visitor arrives by, and the owner's own heading under it when they wrote one. */
  name: string;
  line: string;
  /** The heading and the words over Enter: the owner's, else the showroom's own in the page's language. */
  title: string;
  text: string;
  /** How many works hang: "12 works on the walls". */
  count: string;
  words: ShowroomWords;
  shop: ShowroomShop | null;
  /** Where the works' stock is asked: the store and its market, as their addresses name them. */
  stockAt: { store: string; market: string } | null;
  /** What the sticker on a sold work says (D1052); null where the owner hangs none. */
  sticker: string | null;
  /** The dates its works can be bought between (D1053), each state's sentence written out; null for a showroom with none. */
  dates: DoorDates | null;
  track: string | null;
  /** Which showroom of which page it is, where staff may change its look from inside the room (D1067); null where they may not. */
  edit?: ShowroomEditAt | null;
  /** It may be on the first screen: the still picture's works load at once. */
  eager?: boolean;
  /** The list of the same works shows under the door; false (D1077): it is there but not shown until asked for, or the room cannot be shown. */
  listed?: boolean;
};

/**
 * A showroom's door on the page (D1047): a still picture of the room with the first works on its wall, the heading, the words and Enter,
 * all in the server's HTML. The 3D room is fetched only on a press (`ShowroomRoom`, then Three.js as it opens), so a page with a showroom
 * loads no 3D until a visitor asks for it. A link to one work (`#showroom=moon-jar`, copied from its label) opens the room in front of it.
 * Where the room cannot be shown (no 3D in the browser, a fetch that failed, graphics memory taken back) a line says so and points to the
 * list of the same works under the door, which is always there: where the owner switched the list off (D1077) the door has a link that
 * shows it, and shows it itself when the room cannot be shown.
 *
 * The works' stock is asked here and never kept (`/api/shop/tiles`): once as the still picture is first seen, where a sold work gets a
 * sticker (D1052), and each time the room opens, for its labels. A showroom with dates its works can be bought between (D1053) says them
 * under its words, by the visitor's own clock; whether a work can be bought is the answer's, never the door's.
 */
export function ShowroomDoor({ works, sets, prices, look, sideCm, hang, light = null, name, line, title, text, count, words, shop, stockAt, sticker, dates, track, edit = null, eager = false, listed = true }: ShowroomDoorProps) {
  const root = useRef<HTMLDivElement>(null);
  // What the door says of its dates now: when buying opens, the last moment to buy, or that the works are no longer for sale.
  const state = useBuyingState(dates);
  const said = dates && state ? dates[state] : "";
  const [Room, setRoom] = useState<ComponentType<ShowroomRoomProps> | null>(null);
  // The room is open, or on its way: the work it starts at, by key, or the door; and whether it opens with Customise (D1067).
  const [at, setAt] = useState<{ start: string | null; customise: boolean } | null>(null);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState("");
  // The list under the door, where it is not shown as the page comes: asked for, or the room could not be shown.
  const [listShown, setListShown] = useState(false);
  const [facts, setFacts] = useState<TileFactsAnswer | null>(null);
  const asked = useRef(0);

  // An answer that comes after a later ask's is let go: the later one is the fresher.
  const ask = useEffectEvent(() => {
    if (!stockAt || works.length === 0) return;
    asked.current += 1;
    const mine = asked.current;
    const query = new URLSearchParams({ store: stockAt.store, market: stockAt.market, ids: [...works, ...sets].map((one) => one.id).join(",") });
    fetch(`/api/shop/tiles?${query}`, { headers: { accept: "application/json" } })
      .then((response) => (response.ok ? (response.json() as Promise<TileFactsAnswer>) : null))
      .then(
        (answer) => {
          if (answer && mine === asked.current) setFacts(answer);
        },
        () => {},
      );
  });
  // Each time the room opens: what was true when the page arrived may be sold by now. And as a date passes while it is open, so the
  // labels' buttons come and go on the minute.
  const open = at !== null;
  useEffect(() => {
    if (open) ask();
  }, [open, state]);
  useRoomAhead(root, look, works.length, light, loadRoom);
  // For the still picture's stickers, once, when it is first seen: a showroom far down a page asks nothing until then.
  const stickers = sticker !== null && stockAt !== null;
  useEffect(() => {
    const box = root.current;
    if (!stickers || !box || typeof IntersectionObserver !== "function") return;
    const seen = new IntersectionObserver(
      (entries) => {
        if (!entries.some((entry) => entry.isIntersecting)) return;
        seen.disconnect();
        ask();
      },
      { rootMargin: "240px" },
    );
    seen.observe(box);
    return () => seen.disconnect();
  }, [stickers]);

  const enter = async (start: string | null, customise = false) => {
    // On the builder's canvas and in a theme's preview a press opens nothing.
    if (busy || root.current?.closest("[data-theme-canvas], [data-theme-preview]")) return;
    setNote("");
    setBusy(true);
    try {
      const View = Room ?? (await loadRoom());
      setRoom(() => View);
      setAt({ start, customise });
    } catch {
      setBusy(false);
      setNote(words.failed);
      setListShown(true);
    }
  };

  // A link to one work opens the room in front of it, and leaves the visitor at the showroom when they step out: as the page arrives,
  // and when a link on the page itself names a work.
  const arrive = useEffectEvent(() => {
    if (at !== null) return;
    // Back from the admin with the pass this showroom's Customise asked for (D1067): the room opens again, and Customise with it.
    if (edit && takeEditAim(showroomAim(edit.block))) {
      root.current?.scrollIntoView({ block: "center" });
      void enter(null, true);
      return;
    }
    const key = workInHash(window.location.hash);
    if (!key || !works.some((work) => work.key === key)) return;
    root.current?.scrollIntoView({ block: "center" });
    void enter(key);
  });
  useEffect(() => {
    const named = () => arrive();
    const timer = window.setTimeout(named, 0);
    window.addEventListener("hashchange", named);
    // The door answers presses from here on, and says so: a browser test waits for this and presses once (as `useReadyMark` in the admin).
    root.current?.setAttribute("data-ready", "");
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("hashchange", named);
    };
  }, []);

  const closed = (why?: ShowroomClosed) => {
    setAt(null);
    setBusy(false);
    setNote(why === "no3d" ? words.no3d : why === "lost" ? words.lost : why === "failed" ? words.failed : "");
    // The note points to the list: it is shown.
    if (why === "no3d" || why === "lost" || why === "failed") setListShown(true);
  };
  const warm = () => void loadRoom().catch(() => {});

  return (
    <div ref={root} className="kfs" data-showroom="" data-list={!listed && listShown ? "shown" : undefined}>
      <ShowroomStill
        look={look}
        works={works.map((work) => ({ key: work.key, url: work.pictures[0].url, aspect: work.aspect, only: work.only, bare: work.bare, frame: work.frame, sold: isSold(facts?.facts[work.id]) }))}
        sticker={sticker}
        eager={eager}
        onEnter={() => void enter(null)}
      />
      <div className="kfs-words">
        <p className="kfs-count">{count}</p>
        <h2 className="kfs-title font-heading">{title}</h2>
        {text && <p className="kfs-text">{text}</p>}
        {said && (
          <p className="kfs-dates" data-dates={state}>
            {said}
          </p>
        )}
        <button type="button" className="button-primary kfs-enter" aria-busy={busy || undefined} onClick={() => void enter(null)} onPointerEnter={warm} onTouchStart={warm} onFocus={warm}>
          {busy ? words.loading : words.enter}
        </button>
        <p className="kfs-note" role="status">
          {note}
        </p>
        {!listed && (
          <button type="button" className="kfs-aslist" aria-expanded={listShown} onClick={() => setListShown((shown) => !shown)}>
            {words.listOpen}
          </button>
        )}
      </div>
      {Room && (
        <Room
          open={at !== null}
          start={at?.start ?? null}
          works={works}
          sets={sets}
          prices={prices}
          look={look}
          sideCm={sideCm}
          hang={hang}
          light={light}
          name={name}
          line={line}
          words={words}
          shop={shop}
          facts={facts}
          sticker={sticker}
          track={track}
          edit={edit}
          customise={at?.customise ?? false}
          onShown={() => setBusy(false)}
          onClose={closed}
        />
      )}
    </div>
  );
}
