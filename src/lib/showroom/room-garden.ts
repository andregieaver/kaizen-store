// The garden outside the room's glass (`room.ts`): which one the room is to have, and how it comes. There are two kinds behind the same words: the drawn one (`garden.ts`), which either look of
// the room can show, and a photographed one (`photographed/garden.ts`, D1080), which only the photoreal look can. Neither is fetched before a room asks for it.

import * as THREE from "three";

import type { Garden } from "./garden";
import { GARDEN_BASE, GLASS_KEYS, type OutsideKey, PHOTOGRAPHED_BASE, type RoomSetup } from "./options";
import type { Photographed } from "./photographed/garden";
import type { roomBase } from "./room-base";
import { GARDEN_GLASS } from "./shaders";

interface GardenHost {
  /** Whether the room has any glass on a garden. */
  asked: () => boolean;
  /** Whether the photoreal look draws the room, or may soon. */
  coming: () => boolean;
  has: () => Garden | null;
  /** Whether the room has been closed. */
  gone: () => boolean;
  /** A page larger than a phone's: the garden's picture of itself is worth taking finer. */
  roomy: () => boolean;
  sky: { over: THREE.IUniform<THREE.Color>; cover: THREE.IUniform<number> };
  pictured: () => void;
  changed: () => void;
  /** It is ready, and takes the place of the one there was. */
  here: (garden: Garden) => void;
  /** It is here, or will not come. */
  settled: () => void;
}

/** Which garden this one is. */
export const kindOf = (garden: Garden): OutsideKey => ("kind" in garden ? (garden as Photographed).kind : "drawn");

/**
 * Fetches the garden the room is to have now, whenever it is asked and has not got it. The one before it stays until the new one is ready, and a wall turns to glass only then, so nobody
 * looks out on nothing.
 */
export function roomGarden(base: ReturnType<typeof roomBase>, setup: RoomSetup, host: GardenHost): () => void {
  const { options, renderer, win, seen, glassVeil, roomGlow } = base;
  const inside = {
    shade: win.uWinShade,
    shadeSize: win.uWinShadeSize,
    wind: win.uWinWind,
    time: win.uWinTime,
    sunWay: win.uWinSunWay,
    sunLight: win.uWinSun,
    skyLight: win.uWinSky,
    groundLight: win.uWinGround,
    seenHigh: seen.uSeenOutHigh,
    seenLow: seen.uSeenOutLow,
    veil: glassVeil,
    glow: roomGlow,
    over: host.sky.over,
    cover: host.sky.cover,
    seen: seen.uSeenGarden,
    seenAt: seen.uSeenGardenAt,
  };
  // Each folder is read against the page's own address.
  const from = (folder: string) => new URL(folder, document.baseURI).href;
  const common = { inside, mood: options.mood, onChange: host.changed, onPicture: host.pictured };
  const make = async (kind: OutsideKey): Promise<Garden> => {
    const now = { ...common, mood: options.mood };
    if (kind !== "drawn") return (await import("./photographed/garden")).createGarden(renderer, kind, { ...now, base: from(setup.photographedBase ?? PHOTOGRAPHED_BASE) });
    return (await import("./garden")).createGarden(renderer, {
      ...now,
      base: from(setup.gardenBase ?? GARDEN_BASE),
      glass: { pars: GARDEN_GLASS, uniforms: { ...seen, uWindow: win.uWindow, uCorners: win.uCorners, uGlass2: win.uGlass2, uGlassVeil: glassVeil } },
      season: options.season,
      roomy: host.roomy(),
    });
  };
  const wanted = (): OutsideKey => (host.coming() ? options.outside : "drawn");
  let there: OutsideKey | null = null; // the one the room has
  let coming: OutsideKey | null = null; // and the one that is being fetched

  return function want() {
    const kind = wanted();
    if (!host.asked() || coming === kind || (coming === null && host.has() && there === kind)) return;
    coming = kind;
    const late = () => host.gone() || coming !== kind;
    if (!host.has()) setup.onGarden?.("coming");
    let made: Garden | null = null;
    make(kind)
      .then(async (garden) => {
        made = garden;
        await garden.ready;
        // Another was asked for meanwhile, or this one is no longer wanted.
        if (late()) return garden.dispose();
        coming = null;
        there = kind;
        garden.setSeason(options.season, true);
        garden.setMood(options.mood, true);
        if (setup.reducedMotion) garden.pause(true);
        host.here(garden);
        setup.onGarden?.("here");
        host.settled();
        // Only now that its windows are open is it known whether the room's light is its own: where not, no photograph is wanted any more.
        want();
      })
      .catch((error) => {
        made?.dispose();
        if (late()) return;
        coming = null;
        console.error("The garden did not come:", error);
        if (kind !== "drawn") {
          // The room has the drawn one then, as it has in its ordinary look.
          options.outside = "drawn";
          return want();
        }
        if (!host.has()) {
          for (const key of GLASS_KEYS) options[key] = false;
          setup.onGarden?.("failed", error);
        }
        host.settled();
      });
  };
}
