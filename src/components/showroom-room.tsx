"use client";

import { useEffect, useEffectEvent, useRef, useState, useSyncExternalStore, type ComponentType, type ReactNode } from "react";

import { handedOffPath, hasSessionCookie } from "@/lib/admin-return";
import { editPassActive } from "@/lib/edit-link";
import { drawingBox } from "@/lib/image-size";
import type { ShowroomMessages } from "@/lib/messages/en-showroom";
import { LIST_ITEMS_MAX, trackShop } from "@/lib/shop-events";
import type { TileFact, TileFactsAnswer } from "@/lib/shop-tiles";
import { fillWords, hungSize, isDrawing, isSold, pictureSteps, roomChoices, roomHanging, roomSettings, setsOf, SHOWROOM_GLASS, SHOWROOM_HASH, type ShowroomEditAt, type ShowroomGlass, type ShowroomSet, type ShowroomWork } from "@/lib/showroom";
import type { ArrangeScene } from "@/lib/showroom-arrange";
import { SHOWROOM_STICKER_RED, type ShowroomHanging, type ShowroomLook } from "@/lib/showroom-choices";
import type { LightState, Room } from "@/lib/showroom/options";

import { AddToCart, type AddToCartLabels } from "./add-to-cart";
import { onStaff } from "./back-to-admin";
import { BlockLink } from "./block-link";
import type { ShowroomCustomiseProps } from "./inline-edit/showroom-customise";
import { TrackContext } from "./shop-track";
import { ShowroomSetOffer, type SetOffer } from "./showroom-set-offer";
import { useCart } from "./shopper-own";

/** The room's words in the page's language: the showroom's own, and the site's for a product's link, the cart and Add to cart. */
export type ShowroomWords = ShowroomMessages & { view: string; cart: string; buy: AddToCartLabels };

/** Where a label's Add to cart goes: a store's own page, in the shopper's market. */
export type ShowroomShop = { store: string; market: string; cart: string; redraw: boolean };

/** Why the room closed by itself: the browser has no 3D, the room could not be fetched or built, or the browser took its graphics memory back. */
export type ShowroomClosed = "no3d" | "failed" | "lost";

export type ShowroomRoomProps = {
  open: boolean;
  /** The work to stand before as the room opens, by its key; the door otherwise. */
  start: string | null;
  works: readonly ShowroomWork[];
  /** The bundles that sell works of the room together (D1078); the page builder's room, which sells nothing, is given none. */
  sets?: readonly ShowroomSet[];
  /** Each work's and each set's price as the store shows it, drawn by the server, by product id. */
  prices: Record<string, ReactNode>;
  look: ShowroomLook | undefined;
  sideCm: number | undefined;
  /** The works as the owner hung them by hand (D1068); none: the room hangs them. */
  hang: ShowroomHanging | undefined;
  /** Where the light of its photoreal look lies, or will once it is worked out (D1080); null for the ordinary look. */
  light?: string | null;
  /** Lettered on the wall a visitor arrives by: the store's name and a line under it. */
  name: string;
  line: string;
  words: ShowroomWords;
  /** Absent on Kaizena Flow's own pages, where a label links to the product and sells nothing. */
  shop: ShowroomShop | null;
  /** The works' stock and whether each can be bought from here, as the door asked them when the room opened; null until they come. */
  facts: TileFactsAnswer | null;
  /** What the sticker on a sold work says (D1052); null where the owner hangs none. */
  sticker: string | null;
  /** The store has a tag (D303 I1): the currency its events carry. */
  track: string | null;
  /** Which showroom of which page it is, where staff may change its look from inside the room (D1067); null where they may not. */
  edit: ShowroomEditAt | null;
  /** It opens with Customise: back from the admin with the pass Customise asked for. */
  customise: boolean;
  /**
   * The page builder's room (D1068): a panel of its own over the room, handed the open room and its works to hang them by hand, and
   * telling where it stands so the work in front stays clear of it. A room with one sells nothing and links nowhere.
   */
  tool?: (scene: ArrangeScene, onPanel: (panel: HTMLElement | null) => void) => ReactNode;
  onShown: () => void;
  onClose: (why?: ShowroomClosed) => void;
};

/**
 * Whether this browser may be staff's (D1067), found without asking a server, so a visitor's room asks nothing: `ask` with the admin's
 * session or a pass for the store's own domain (D193), where the server then says whether they may change this page; `pass` for staff
 * who came from the admin of another host, who ask it for a pass first; `none` for everyone else.
 */
type Staff = "none" | "ask" | "pass";
function staffOf(edit: ShowroomEditAt | null): Staff {
  if (!edit) return "none";
  if (hasSessionCookie(document.cookie) || (edit.store !== null && editPassActive(edit.store))) return "ask";
  return edit.store !== null && edit.admin !== "" && handedOffPath(edit.store) ? "pass" : "none";
}

type Hung = { work: ShowroomWork; aspect: number; /** A drawing's picture with a size, kept as this page's own (`sizedDrawing()`). */ drawing?: string };

/** A drawing as the room can hang it: its picture's address on this page, and its shape. */
type Drawing = { url: string; aspect: number };

/** A wide screen keeps the label as a card beside the work; a phone, and a window taller than wide, as a sheet under it (`showroom-css.ts`). */
const NO_SETS: readonly ShowroomSet[] = [];
const WIDE = "(min-width: 900px) and (min-aspect-ratio: 1/1)";
/** How long the room waits for the shape of a picture the library does not know, before it hangs the others. */
const SHAPES_WAIT_MS = 9000;
/** How long it waits for every work's first picture before it lifts the veil anyway. */
const READY_WAIT_MS = 12000;
/** How often staff's browser looks whether the room's light has been worked out. */
const LIGHT_AGAIN_MS = 10_000;
/** The sizes a picture kept in one file is asked in: the room draws the file down to each (`fitted()` in `pictures.ts`). */
const ONE_FILE_STEPS = [480, 800, 1600];
/** How wide a drawing is made, in pixels: wider than the sharpest size asked for, so it is drawn down to each like a photograph in one file. */
const DRAWING_WIDTH = 2048;

const wait = (ms: number) => new Promise<null>((resolve) => window.setTimeout(() => resolve(null), ms));

function shapeOf(url: string): Promise<number | null> {
  return new Promise((resolve) => {
    const image = new Image();
    // Asked as the room asks for it, so this fetch is the room's first too.
    image.crossOrigin = "anonymous";
    image.decoding = "async";
    image.onload = () => resolve(image.naturalWidth > 0 && image.naturalHeight > 0 ? image.naturalWidth / image.naturalHeight : null);
    image.onerror = () => resolve(null);
    image.src = url;
  });
}

/**
 * A drawing as a picture with a size. An SVG file may say no width and height of its own (the demo catalogue's say none), and then a
 * browser can neither measure it nor paint it in 3D: its file is read, given the size of its own box, and kept as a picture of this page's
 * own (a `blob:` address, let go with the page). It is made wider than any size the room asks for, so the room draws it down to each, sharp
 * at every distance. Null when the file cannot be fetched or says no shape: the room then asks for it as for any picture.
 */
async function sizedDrawing(url: string): Promise<Drawing | null> {
  try {
    const answer = await fetch(url, { mode: "cors", credentials: "omit" });
    if (!answer.ok) return null;
    const drawing = new DOMParser().parseFromString(await answer.text(), "image/svg+xml");
    const root = drawing.documentElement;
    if (root.localName !== "svg") return null;
    const box = drawingBox({ width: root.getAttribute("width"), height: root.getAttribute("height"), viewBox: root.getAttribute("viewBox") });
    if (!box) return null;
    const { width, height } = box;
    if (!box.boxed) root.setAttribute("viewBox", `0 0 ${width} ${height}`);
    root.setAttribute("width", String(DRAWING_WIDTH));
    root.setAttribute("height", String(Math.max(1, Math.round((DRAWING_WIDTH * height) / width))));
    const file = new Blob([new XMLSerializer().serializeToString(drawing)], { type: "image/svg+xml" });
    return { url: URL.createObjectURL(file), aspect: width / height };
  } catch {
    return null;
  }
}

/**
 * The works that can hang, each with its picture's shape: the library's where it knows it, else measured from the smallest file. A work for
 * the other kind of buyer is left out, as its tile is; so is one whose picture cannot be read, which is never hung in a guessed shape. A
 * drawing is read once a page (`drawings`), however often the room is built.
 */
async function hangable(works: readonly ShowroomWork[], drawings: Map<string, Promise<Drawing | null>>): Promise<Hung[]> {
  const buyer = document.documentElement.dataset.buyer === "business" ? "for-business" : "for-private";
  const mine = works.filter((work) => (!work.only || work.only === buyer) && work.pictures.length > 0);
  const late = wait(SHAPES_WAIT_MS);
  const read = await Promise.all(
    mine.map(async (work): Promise<Hung | null> => {
      const url = work.pictures[0].url;
      if (isDrawing(url)) {
        let sized = drawings.get(url);
        if (!sized) {
          sized = sizedDrawing(url);
          drawings.set(url, sized);
        }
        const drawing = await Promise.race([sized, late]);
        if (drawing) return { work, aspect: work.aspect ?? drawing.aspect, drawing: drawing.url };
      }
      const aspect = work.aspect ?? (await Promise.race([shapeOf(url), late]));
      return aspect ? { work, aspect } : null;
    }),
  );
  return read.flatMap((one) => one ?? []);
}

/** The page's own fonts, which the room letters its wall and its plaques with: they must have arrived before it paints. */
async function pageFonts(box: HTMLElement): Promise<{ body: string; display: string }> {
  const body = getComputedStyle(box).fontFamily || "system-ui, sans-serif";
  const heading = box.querySelector("h2");
  const display = (heading && getComputedStyle(heading).fontFamily) || body;
  try {
    const wanted = [`500 200px ${display}`, `500 31px ${body}`, `600 25px ${body}`, `400 25px ${body}`].map((font) => document.fonts.load(font));
    await Promise.race([Promise.all(wanted), wait(1800)]);
  } catch {
    // The fallback fonts will do.
  }
  return { body, display };
}

/** What a camera adds to a room: a fine grain that never sits still, painted once from a fixed seed. */
function grainPicture(): { image: string; size: string } {
  const side = 128;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = side;
  const pen = canvas.getContext("2d");
  if (!pen) return { image: "", size: "" };
  const specks = pen.createImageData(side, side);
  let seed = 20261217;
  for (let i = 0; i < side * side; i += 1) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    const chance = seed / 4294967296;
    const tone = chance > 0.5 ? 255 : 0;
    specks.data.set([tone, tone, tone, Math.round(Math.abs(chance - 0.5) * 2 * 16)], i * 4);
  }
  pen.putImageData(specks, 0, 0);
  const fine = side / Math.min(3, Math.max(1, Math.round(window.devicePixelRatio || 1)));
  return { image: `url(${canvas.toDataURL("image/png")})`, size: `${fine}px ${fine}px` };
}

/**
 * A showroom's room over the page (D1047): the browser's own modal `<dialog>` holding the 3D picture and, over it, Leave, the cart and the
 * label of the work in front, which sells it. Fetched on the press of Enter (`ShowroomDoor`), and Three.js with the room's engine only as it
 * first opens (`import("@/lib/showroom/room")`), behind a dark veil. Leaving puts the room to sleep with its pictures kept, so coming back is
 * at once; it is thrown away with the page, or when the browser takes its graphics memory back.
 *
 * The label is the page's own: the work's title, its price as the store shows it (drawn by the server), its stock as the product's tile
 * would say it and Add to cart for a product that can be bought without choosing anything (`/api/shop/tiles`, asked by the door as the room
 * opens and never cached); any other work links to its page. A work that is sold keeps hanging: its label says so in the owner's words,
 * and the same sticker hangs over its plaque (D1052). Escape steps back from a work first and leaves next; the arrow keys walk the works.
 */
export function ShowroomRoom({ open, start, works, sets = NO_SETS, prices, look: pageLook, sideCm, hang: pageHang, light = null, name, line, words, shop, facts, sticker, track, edit, customise, tool, onShown, onClose }: ShowroomRoomProps) {
  const dialog = useRef<HTMLDialogElement>(null);
  const stage = useRef<HTMLCanvasElement>(null);
  const label = useRef<HTMLElement>(null);
  const leave = useRef<HTMLButtonElement>(null);
  const grain = useRef<HTMLDivElement>(null);
  const room = useRef<Room | null>(null);
  // The drawings read on this page, by their address (`sizedDrawing()`): kept while the room may be built again, let go with the page.
  const drawings = useRef(new Map<string, Promise<Drawing | null>>());
  const told = useRef<{ list: boolean; seen: Set<string> }>({ list: false, seen: new Set() });
  const [hung, setHung] = useState<Hung[]>([]);
  const [rooms, setRooms] = useState(1);
  // The work in front, as the room names it: its place among the works hung, and its key.
  const [front, setFront] = useState<{ index: number; key: string } | null>(null);
  const [lifted, setLifted] = useState(false);
  const [hint, setHint] = useState(false);
  const [toast, setToast] = useState("");
  // A fresh canvas after the browser took the graphics memory back: the old one can draw nothing more.
  const [stageKey, setStageKey] = useState(0);
  const cart = useCart();
  // Staff's Customise (D1067): fetched only for a browser that may be theirs, once the room is seen; the look as they change it, which
  // the room then has in place of the page's; and its panel, which the work in front stays clear of as it does of the label.
  const staff = useSyncExternalStore(onStaff, () => staffOf(edit), () => "none" as const);
  const [Customise, setCustomise] = useState<ComponentType<ShowroomCustomiseProps> | null>(null);
  const [customising, setCustomising] = useState(false);
  const [ownLook, setOwnLook] = useState<ShowroomLook | null>(null);
  // The works as staff hang them by hand (D1068), which the room then has in place of the page's (null: by the plan again), and the
  // open room with its works, which their tool moves them in.
  const [ownHang, setOwnHang] = useState<ShowroomHanging | null | undefined>(undefined);
  const [scene, setScene] = useState<ArrangeScene | null>(null);
  const [chips, setChips] = useState<HTMLElement | null>(null);
  const [panel, setPanel] = useState<HTMLElement | null>(null);
  const look = ownLook ?? pageLook;
  // The photoreal look (D1080): where the room's light lies while its look asks for it, and how that light stands. It takes the page's
  // lens over: a camera's darker corners are in its own picture, and the page's go as softly as that picture comes.
  const lightAt = look?.photo ? light : null;
  const [lit, setLit] = useState<LightState>("off");
  const lens = look?.lens !== false;
  const photoOn = lit === "on";
  // The window staff just switched on (D1069), which they are stood before: at once where the garden is planted, else when it has come.
  // The garden's own state is said on the room (`data-garden`): it is fetched only by a room that has glass on it.
  const lookingAt = useRef<ShowroomGlass | null>(null);
  const [garden, setGarden] = useState<"coming" | "here" | "failed" | null>(null);
  const lookOut = () => {
    if (lookingAt.current && room.current?.lookOut(lookingAt.current)) lookingAt.current = null;
  };
  const gardenTold = useEffectEvent((state: "coming" | "here" | "failed") => {
    setGarden(state);
    // The walls turn to glass in the same breath: the look out waits for the room as it then is.
    if (state === "here") void Promise.resolve().then(lookOut);
  });

  // Tells the room which part of the screen the label leaves free, so a work is shown whole beside or above it.
  const report = useEffectEvent(() => {
    const [made, canvas, card, out] = [room.current, stage.current, label.current, leave.current];
    if (!made || !canvas || !card || !out) return;
    const [all, taken] = [canvas.getBoundingClientRect(), card.getBoundingClientRect()];
    const top = out.getBoundingClientRect().bottom - all.top + 10;
    // Customise's panel (D1067) stands at the right of a wide screen and over the label on a phone.
    const side = panel?.getBoundingClientRect();
    if (window.matchMedia(WIDE).matches) made.setSafeArea({ left: taken.right - all.left + 28, right: side ? all.right - side.left + 28 : 28, top, bottom: 28 });
    else made.setSafeArea({ left: 14, right: 14, top, bottom: all.bottom - Math.min(taken.top, side?.top ?? taken.top) + 14 });
  });

  const closed = useEffectEvent((why?: ShowroomClosed) => onClose(why));

  // The browser may take the graphics memory back (a phone under pressure does): the room is thrown away, and the next press builds it anew.
  const lost = useEffectEvent(() => {
    room.current?.dispose();
    room.current = null;
    setStageKey((key) => key + 1);
    setScene(null);
    setFront(null);
    setLifted(false);
    setGarden(null);
    setLit("off");
    onClose("lost");
  });

  const enter = useEffectEvent(async (live: () => boolean) => {
    const box = dialog.current;
    if (!box) return;
    if (!box.open) box.showModal();
    try {
      let made = room.current;
      if (!made) {
        const [engine, hanging] = await Promise.all([import("@/lib/showroom/room"), hangable(works, drawings.current)]);
        if (hanging.length === 0) throw new Error("No work's picture could be read.");
        const fonts = await pageFonts(box);
        const canvas = stage.current;
        if (!live() || room.current || !canvas) return;
        made = engine.createRoom(canvas, {
          works: hanging.map(({ work, aspect, drawing }) => {
            // A drawing is one file whatever copies the library keeps of it.
            const oneFile = work.pictures.length === 1 || drawing !== undefined;
            const steps = oneFile ? ONE_FILE_STEPS : pictureSteps(work.pictures);
            return {
              key: work.key,
              title: work.title,
              ...hungSize(work.size, aspect, sideCm),
              sizes: steps,
              src: (width: number) => drawing ?? work.pictures[oneFile ? 0 : Math.max(0, steps.indexOf(width))].url,
              lines: work.plaque,
              bare: work.bare,
            };
          }),
          name,
          line: line || undefined,
          fonts,
          reducedMotion: window.matchMedia("(prefers-reduced-motion: reduce)").matches,
          sticker: sticker ? { text: sticker, colour: SHOWROOM_STICKER_RED } : undefined,
          options: { ...roomChoices(look, hanging.length), ...roomHanging(ownHang === undefined ? pageHang : (ownHang ?? undefined), hanging.map(({ work }) => work.id)) },
          onFocus: (index, shown) => setFront(index !== null && shown ? { index, key: shown.key } : null),
          onLost: () => lost(),
          light: lightAt,
          onLight: (state) => setLit(state),
          onGarden: (state) => gardenTold(state),
        });
        room.current = made;
        setHung(hanging);
        if (edit || tool) setScene({ room: made, stage: canvas, works: hanging.map(({ work, drawing }) => ({ id: work.id, title: work.title, picture: drawing ?? work.pictures[0].url, bare: work.bare })) });
        setRooms(made.rooms());
      } else {
        made.setActive(true);
        made.resize();
      }
      // Whoever left while it was still being made, and comes back, waits for it as well; who has seen it has it at once.
      if (!lifted) await Promise.race([made.ready, wait(READY_WAIT_MS)]);
      if (!live()) return;
      report();
      // A link to one work opens the room in front of it.
      const at = start ? Array.from({ length: made.count() }, (_, index) => made.workAtIndex(index)?.key).indexOf(start) : -1;
      if (at >= 0) await made.focus(at, { instant: true });
      if (!live()) return;
      setLifted(true);
      setHint(true);
      if (customise) setCustomising(true);
      onShown();
      stage.current?.focus({ preventScroll: true });
    } catch (error) {
      if (!live()) return;
      closed(error instanceof Error && "reason" in error && error.reason === "no-webgl" ? "no3d" : "failed");
    }
  });

  // Opens the room, or wakes it, once this render is on the screen; the first opening fetches Three.js and builds it.
  useEffect(() => {
    if (!open) return;
    let on = true;
    void Promise.resolve().then(() => (on ? enter(() => on) : undefined));
    return () => {
      on = false;
    };
  }, [open, stageKey]);

  // Leaves: the room sleeps with its pictures kept, and the page is the page again.
  useEffect(() => {
    if (open) return;
    room.current?.setActive(false);
    const box = dialog.current;
    if (box?.open) box.close();
  }, [open]);

  // With the page, the room goes too, and the drawings it read.
  useEffect(() => {
    const read = drawings.current;
    return () => {
      const made = room.current;
      room.current = null;
      made?.dispose();
      for (const sized of read.values()) void sized.then((drawing) => (drawing ? URL.revokeObjectURL(drawing.url) : undefined));
      read.clear();
    };
  }, []);

  // The room follows the window, and the work in front stays clear of the label as the label grows and shrinks.
  useEffect(() => {
    const [box, card] = [dialog.current, label.current];
    if (!box || !card) return;
    const watch = new ResizeObserver(() => {
      if (!box.open) return;
      room.current?.resize();
      report();
    });
    watch.observe(box);
    watch.observe(card);
    return () => watch.disconnect();
  }, []);

  // The arrow keys walk the works wherever the focus is in the room: a button that was pressed may be gone the next moment (Start with the
  // first is), and the focus with it.
  const walk = useEffectEvent((event: KeyboardEvent) => {
    if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey) return;
    if (event.key !== "ArrowRight" && event.key !== "ArrowLeft") return;
    if (event.target instanceof Element && event.target.closest("input, textarea, select, [contenteditable]")) return;
    event.preventDefault();
    void (event.key === "ArrowRight" ? room.current?.next() : room.current?.previous());
  });
  useEffect(() => {
    if (!open) return;
    const heard = (event: KeyboardEvent) => walk(event);
    window.addEventListener("keydown", heard);
    return () => window.removeEventListener("keydown", heard);
  }, [open]);

  // Staff's Customise is fetched once the room is seen, and only by a browser that may be theirs: a visitor's room never asks for it.
  useEffect(() => {
    if (!lifted || staff === "none" || Customise) return;
    let on = true;
    void import("./inline-edit/showroom-customise").then(
      (module) => (on ? setCustomise(() => module.ShowroomCustomise) : undefined),
      () => {},
    );
    return () => {
      on = false;
    };
  }, [lifted, staff, Customise]);

  // Whoever can change the room may come to need its ordinary look at any moment.
  const changes = tool !== undefined || staff !== "none";
  useEffect(() => {
    if (lifted && changes) room.current?.prepare();
  }, [lifted, changes]);

  // The look as staff change it: the room is set to it at once, every setting said, so one taken away goes back to the room's own.
  const setLook = (next: ShowroomLook) => {
    setOwnLook(next);
    const made = room.current;
    if (!made) return;
    made.set(roomSettings(next, made.count()));
    setRooms(made.rooms());
    lookingAt.current = SHOWROOM_GLASS.find((glass) => next[glass] && !look?.[glass]) ?? null;
    lookOut();
  };

  // Another light for the room: the look was switched, or the page has been drawn again after a save and names the one for the room as saved.
  useEffect(() => {
    room.current?.setLight(lightAt);
  }, [lightAt]);
  // It is worked out for some minutes after a save. Whoever saved it waits in the room, so their browser looks for it again; a visitor's
  // looks once, as the room opens.
  useEffect(() => {
    if (lit !== "waiting" || staff === "none" || !open) return;
    const again = window.setInterval(() => room.current?.setLight(lightAt), LIGHT_AGAIN_MS);
    return () => window.clearInterval(again);
  }, [lit, staff, open, lightAt]);

  // The work in front stays clear of Customise's panel too, as it comes, goes and changes its size. The page builder's is there from the
  // first look on: once it says where it stands, whoever comes in is stood where the picture is best beside it.
  const arranging = tool !== undefined;
  useEffect(() => {
    report();
    if (!panel) return;
    if (arranging) void room.current?.overview({ instant: true });
    const watch = new ResizeObserver(() => report());
    watch.observe(panel);
    return () => watch.disconnect();
  }, [panel, arranging]);

  // The hint goes by itself.
  useEffect(() => {
    if (!hint) return;
    const timer = window.setTimeout(() => setHint(false), 7000);
    return () => window.clearTimeout(timer);
  }, [hint]);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(""), 2400);
    return () => window.clearTimeout(timer);
  }, [toast]);

  // The grain is painted once, when the room is first seen with the lens on.
  useEffect(() => {
    const layer = grain.current;
    if (!lifted || !lens || photoOn || !layer || layer.style.backgroundImage) return;
    const { image, size } = grainPicture();
    layer.style.backgroundImage = image;
    layer.style.backgroundSize = size;
  }, [lifted, lens, photoOn]);

  // The works that are sold get their sticker in the room, as their stock is known (D1052): the room is made before `hung` is set.
  useEffect(() => {
    if (!sticker || hung.length === 0) return;
    room.current?.setSold(hung.filter(({ work }) => isSold(facts?.facts[work.id])).map(({ work }) => work.key));
  }, [sticker, facts, hung]);

  // The store's tags hear of the works as a list once, and of each work stepped up to once (D303 I1).
  useEffect(() => {
    if (!track || !lifted || hung.length === 0 || told.current.list) return;
    told.current.list = true;
    const items = hung.flatMap(({ work }) => (work.amount === null ? [] : [{ id: work.id, name: work.title, price: work.amount, quantity: 1 }]));
    if (items.length > 0) trackShop({ kind: "view_item_list", list: "showroom", currency: track, items: items.slice(0, LIST_ITEMS_MAX) });
  }, [track, lifted, hung]);
  const work = front === null ? null : (hung.find((one) => one.work.key === front.key)?.work ?? null);
  useEffect(() => {
    if (!track || !lifted || !work?.sku || work.amount === null || told.current.seen.has(work.id)) return;
    told.current.seen.add(work.id);
    trackShop({ kind: "view_item", currency: track, items: [{ id: work.sku, name: work.title, price: work.amount, quantity: 1 }] });
  }, [track, lifted, work]);

  const share = async (shared: ShowroomWork) => {
    const address = `${window.location.origin}${window.location.pathname}${window.location.search}#${SHOWROOM_HASH}=${encodeURIComponent(shared.key)}`;
    try {
      await navigator.clipboard.writeText(address);
      setToast(words.shared);
    } catch {
      // No clipboard here (an old browser, a page inside another): the phone's own share sheet, where there is one.
      if (typeof navigator.share === "function") void navigator.share({ url: address }).catch(() => {});
    }
  };

  const fact: TileFact | null = work && facts ? (facts.facts[work.id] ?? null) : null;
  const buy = shop && fact?.buy ? fact.buy : null;
  // Sold out, on backorder and on pre-order are always said; "In stock" and "Only 3 left" where the store's tiles say them. The sentence
  // is in the store's language, so it is said where the label sells: Kaizena Flow's own page, in its own language, has the sticker alone.
  const stock =
    shop && fact?.stock && (fact.stock.kind === "out" || fact.stock.kind === "backorder" || fact.stock.kind === "preorder" || facts?.settings.tileStock) ? fact.stock.text : "";
  // A work that is sold says so in the owner's words, as its sticker on the wall does, in place of the stock's own sentence.
  const sold = sticker !== null && isSold(fact);
  // The dates its showroom says it can be bought between (D1053): outside them, when it opens stands where its stock was (its button is
  // gone with `fact.buy`); within them, the last moment to buy stands under its stock. In the store's language, so only where the label sells.
  const dates = shop && !sold && fact?.buying?.text ? fact.buying : null;
  const size = work?.sizeText ?? "";
  // The sets this work is sold in (D1078): offered while one can be bought, and always named where the work is sold only so.
  const offers: SetOffer[] =
    work && shop
      ? setsOf(sets, work.id).flatMap((set) => {
          const said = facts?.facts[set.id];
          return said?.buy?.canBuy || (set.only && !sold) ? [{ set, buy: said?.buy ?? null, when: said?.buying?.text ?? "", bids: said?.buying?.bids === true }] : [];
        })
      : [];
  // Its set's own block says that it is sold only so: the sentence that names the set is for the tiles and the product page.
  const inSet = work?.together === true && offers.some(({ set }) => set.only);
  const setOffers = shop && offers.map((offer) => <ShowroomSetOffer key={offer.set.id} offer={offer} price={prices[offer.set.id]} shop={shop} words={words} track={track} />);

  return (
    <dialog
      ref={dialog}
      className="kfs-room"
      aria-label={words.room}
      data-showroom-room=""
      data-garden={garden ?? undefined}
      data-light={lit === "off" ? undefined : lit}
      // In the page builder it is a piece of the store drawn inside the admin, which the admin's look leaves alone (`admin.css`).
      data-theme-preview={tool ? "" : undefined}
      onCancel={(event) => {
        // Escape closes Customise first, steps back from the work next, and leaves the room last.
        if (customising) {
          event.preventDefault();
          setCustomising(false);
          return;
        }
        const made = room.current;
        if (made && made.focused() !== null) {
          event.preventDefault();
          void made.back();
        }
      }}
      onClose={() => {
        if (open) onClose();
      }}
    >
      <canvas key={stageKey} ref={stage} className="kfs-stage" tabIndex={0} aria-label={words.canvas} onPointerDown={() => setHint(false)} />
      {lens && (
        <div className="kfs-lens" data-gone={photoOn ? "" : undefined} aria-hidden="true">
          <div ref={grain} className="kfs-grain" />
        </div>
      )}
      <div className="kfs-veil" data-gone={lifted ? "" : undefined} aria-hidden={lifted || undefined}>
        <p role="status">{lifted ? "" : words.loading}</p>
      </div>

      <div className="kfs-top">
        <button ref={leave} type="button" className="kfs-chip kfs-glass" onClick={() => onClose()}>
          <svg width="14" height="14" viewBox="0 0 14 14" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M8.5 2 3.5 7l5 5" />
          </svg>
          {words.leave}
        </button>
        {/* Staff's Customise puts its chip here (D1067); empty, and no box of its own, for everyone else. */}
        {edit && <span ref={setChips} style={{ display: "contents" }} />}
        {shop && (
          <BlockLink href={shop.cart} className="kfs-chip kfs-glass">
            {words.cart}
            {cart !== null && cart > 0 && <b>{cart}</b>}
          </BlockLink>
        )}
      </div>
      {Customise && edit && staff !== "none" && lifted && (
        <Customise
          at={edit}
          staff={staff}
          open={customising}
          onOpen={setCustomising}
          chips={chips}
          onLook={setLook}
          light={lit}
          onLightAnyway={() => room.current?.setLight(lightAt, true)}
          onPanel={setPanel}
          scene={scene}
          onHang={(next) => {
            setOwnHang(next);
            setRooms(room.current?.rooms() ?? 1);
          }}
        />
      )}
      {tool && scene && lifted && tool(scene, setPanel)}

      <p className="kfs-hint kfs-glass" data-gone={hint ? undefined : ""} aria-hidden="true">
        {words.hint}
      </p>
      <p className="kfs-toast kfs-glass" data-on={toast ? "" : undefined} role="status">
        {toast}
      </p>

      <section ref={label} className="kfs-label kfs-glass" aria-label={work ? work.title : words.around}>
        <button type="button" className="kfs-step" data-step="previous" data-kz-no-rage="" aria-label={words.previous} onClick={() => void room.current?.previous()}>
          <svg viewBox="0 0 22 22" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M13.5 4.5 7 11l6.5 6.5" />
          </svg>
        </button>
        <div className="kfs-body" aria-live="polite">
          {work ? (
            <>
              <p className="kfs-of">{fillWords(words.count, { i: (front?.index ?? 0) + 1, n: hung.length })}</p>
              <h2>{work.title}</h2>
              {size && <p className="kfs-meta">{size}</p>}
              {prices[work.id] && <div className="kfs-price">{prices[work.id]}</div>}
              {sold ? <p className="kfs-sold">{sticker}</p> : (!dates || dates.open) && stock && <p className="kfs-stock">{stock}</p>}
              {dates && !inSet && (
                <p className="kfs-stock" data-dates={dates.open ? "open" : "closed"}>
                  {dates.text}
                </p>
              )}
              {inSet && setOffers}
              <div className="kfs-acts">
                {tool ? null : shop && buy ? (
                  <TrackContext.Provider
                    value={track && work.amount !== null ? { name: work.title, currency: track, variants: { [buy.variantId]: { id: work.sku ?? buy.variantId, price: work.amount } } } : null}
                  >
                    <AddToCart key={work.id} store={shop.store} market={shop.market} cartHref={shop.cart} redraw={shop.redraw} variantId={buy.variantId} disabled={!buy.canBuy} labels={words.buy} />
                  </TrackContext.Provider>
                ) : inSet ? null : (
                  <BlockLink href={work.href} className="button-primary kfs-go">
                    {/* A work on auction (D1060) takes its bids on its own page. */}
                    {dates?.bids ? words.bid : words.view}
                  </BlockLink>
                )}
                {shop && (buy || inSet) && (
                  <BlockLink href={work.href} className="kfs-link">
                    {words.view}
                  </BlockLink>
                )}
                {!tool && (
                  <button type="button" className="kfs-link" onClick={() => void share(work)}>
                    {words.share}
                  </button>
                )}
                <button
                  type="button"
                  className="kfs-link"
                  onClick={() => {
                    void room.current?.back();
                    stage.current?.focus({ preventScroll: true });
                  }}
                >
                  {words.around}
                </button>
              </div>
              {!inSet && setOffers}
            </>
          ) : (
            <>
              <p className="kfs-of">{hung.length > 0 ? fillWords(rooms > 1 ? words.twoRooms : hung.length === 1 ? words.workOne : words.workMany, { n: hung.length }) : ""}</p>
              <h2>{words.around}</h2>
              <p className="kfs-meta">{words.aroundText}</p>
              <div className="kfs-acts">
                <button
                  type="button"
                  className="button-primary kfs-go"
                  onClick={() => {
                    void room.current?.focus(0);
                    // This button goes as the label names the work: the focus stays in the room.
                    stage.current?.focus({ preventScroll: true });
                  }}
                >
                  {words.first}
                </button>
              </div>
            </>
          )}
        </div>
        <button type="button" className="kfs-step" data-step="next" data-kz-no-rage="" aria-label={words.next} onClick={() => void room.current?.next()}>
          <svg viewBox="0 0 22 22" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M8.5 4.5 15 11l-6.5 6.5" />
          </svg>
        </button>
      </section>
    </dialog>
  );
}
