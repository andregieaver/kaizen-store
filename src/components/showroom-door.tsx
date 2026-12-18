"use client";

import { useEffect, useEffectEvent, useRef, useState, type ComponentType, type ReactNode } from "react";

import { workInHash, type ShowroomWork } from "@/lib/showroom";
import type { ShowroomLook } from "@/lib/showroom-choices";

import type { ShowroomClosed, ShowroomRoomProps, ShowroomShop, ShowroomWords } from "./showroom-room";
import { ShowroomStill } from "./showroom-still";

/**
 * The room's script, fetched on the press of Enter, and ahead of it as a pointer, a touch or the keyboard reaches the button: one loader
 * for both, so the press finds what the warm-up fetched. Never drawn by the server, so there is no script for the page to preload.
 */
const loadRoom = () => import("./showroom-room").then((m) => m.ShowroomRoom);

export type ShowroomDoorProps = {
  works: readonly ShowroomWork[];
  /** Each work's price as the store shows it, drawn by the server, by product id. */
  prices: Record<string, ReactNode>;
  look: ShowroomLook | undefined;
  sideCm: number | undefined;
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
  track: string | null;
  /** It may be on the first screen: the still picture's works load at once. */
  eager?: boolean;
};

/**
 * A showroom's door on the page (D1047): a still picture of the room with the first works on its wall, the heading, the words and Enter,
 * all in the server's HTML. The 3D room is fetched only on a press (`ShowroomRoom`, then Three.js as it opens), so a page with a showroom
 * loads no 3D until a visitor asks for it. A link to one work (`#showroom=moon-jar`, copied from its label) opens the room in front of it.
 * Where the room cannot be shown (no 3D in the browser, a fetch that failed, graphics memory taken back) a line says so and points to the
 * list of the same works under the door, which is always there.
 */
export function ShowroomDoor({ works, prices, look, sideCm, name, line, title, text, count, words, shop, track, eager = false }: ShowroomDoorProps) {
  const root = useRef<HTMLDivElement>(null);
  const [Room, setRoom] = useState<ComponentType<ShowroomRoomProps> | null>(null);
  // The room is open, or on its way: the work it starts at, by key, or the door.
  const [at, setAt] = useState<{ start: string | null } | null>(null);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState("");

  const enter = async (start: string | null) => {
    // On the builder's canvas and in a theme's preview a press opens nothing.
    if (busy || root.current?.closest("[data-theme-canvas], [data-theme-preview]")) return;
    setNote("");
    setBusy(true);
    try {
      const View = Room ?? (await loadRoom());
      setRoom(() => View);
      setAt({ start });
    } catch {
      setBusy(false);
      setNote(words.failed);
    }
  };

  // A link to one work opens the room in front of it, and leaves the visitor at the showroom when they step out: as the page arrives,
  // and when a link on the page itself names a work.
  const arrive = useEffectEvent(() => {
    const key = workInHash(window.location.hash);
    if (!key || at !== null || !works.some((work) => work.key === key)) return;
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
  };
  const warm = () => void loadRoom().catch(() => {});

  return (
    <div ref={root} className="kfs" data-showroom="">
      <ShowroomStill
        look={look}
        works={works.map((work) => ({ key: work.key, url: work.pictures[0].url, aspect: work.aspect, only: work.only, bare: work.bare }))}
        eager={eager}
        onEnter={() => void enter(null)}
      />
      <div className="kfs-words">
        <p className="kfs-count">{count}</p>
        <h2 className="kfs-title font-heading">{title}</h2>
        {text && <p className="kfs-text">{text}</p>}
        <button type="button" className="button-primary kfs-enter" aria-busy={busy || undefined} onClick={() => void enter(null)} onPointerEnter={warm} onTouchStart={warm} onFocus={warm}>
          {busy ? words.loading : words.enter}
        </button>
        <p className="kfs-note" role="status">
          {note}
        </p>
      </div>
      {Room && (
        <Room
          open={at !== null}
          start={at?.start ?? null}
          works={works}
          prices={prices}
          look={look}
          sideCm={sideCm}
          name={name}
          line={line}
          words={words}
          shop={shop}
          track={track}
          onShown={() => setBusy(false)}
          onClose={closed}
        />
      )}
    </div>
  );
}
