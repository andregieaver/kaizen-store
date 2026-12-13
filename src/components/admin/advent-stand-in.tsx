"use client";

import type { CSSProperties } from "react";

import { useAdminText } from "@/components/admin/admin-text";
import { doorPlaces, flowSides, rowDoors, type AdventLook, type DoorPlace } from "@/lib/advent";
import { fillWords } from "@/lib/admin-fill";
import type { AdventBlock } from "@/lib/page-content";

/**
 * Each look as the canvas draws it: the frame, the four door finishes and the gold door, and the number on each (`inks`, then `goldInk`);
 * a look with its own typeface and corners (`font`, `radius`) shows them too, the typeface loaded with the page's fonts (`blockFonts`).
 */
export const LOOK_SWATCH: Record<
  AdventLook,
  { bg: string; doors: [string, string, string, string]; inks: [string, string, string, string]; gold: string; goldInk: string; light?: true; font?: string; radius?: string }
> = {
  night: { bg: "#0E211A", doors: ["#1E4B3B", "#9E3426", "#1C2E4E", "#F2E6CC"], inks: ["#F3D488", "#F3D488", "#F3D488", "#8A2F22"], gold: "#D4A443", goldInk: "#3A2508" },
  gilded: {
    bg: "#0D0C0B",
    doors: ["#151412", "#1C1A17", "#111010", "#F2EBDD"],
    inks: ["#D8B46A", "#EADFC6", "#D8B46A", "#1A1408"],
    gold: "linear-gradient(135deg,#F0D899,#C9A04F 55%,#A9802F)",
    goldInk: "#1A1408",
    font: '"Cormorant Garamond", Georgia, serif',
    radius: "2px",
  },
  frost: {
    bg: "#CFE3F1",
    doors: ["#EAF3FA", "#FFFFFF", "#9CC4E4", "#1C5796"],
    inks: ["#0B2540", "#1C5796", "#0B2540", "#FFFFFF"],
    gold: "linear-gradient(140deg,#fff,#DCEAF5 50%,#B5CFE4)",
    goldInk: "#0B2540",
    light: true,
    font: '"Josefin Sans", system-ui, sans-serif',
    radius: "8px",
  },
  workshop: {
    bg: "#6E4024",
    doors: ["#C23B2E", "#2E6B43", "#F3E3C3", "#2C4C7C"],
    inks: ["#FFF4E2", "#FFF4E2", "#8E2A20", "#FFF4E2"],
    gold: "#F2B33D",
    goldInk: "#3A1E0C",
    font: '"Alfa Slab One", Rockwell, serif',
    radius: "6px",
  },
  hygge: {
    bg: "#F1ECE4",
    doors: ["#E5DED2", "#FBF9F5", "#A8B2A0", "#CDBCA9"],
    inks: ["#2B2A27", "#2B2A27", "#1F2620", "#2B2A27"],
    gold: "#2B2A27",
    goldInk: "#F1ECE4",
    light: true,
    font: '"Jost", system-ui, sans-serif',
    radius: "10px",
  },
  gingerbread: {
    bg: "#F6E7D7",
    doors: ["#B8763D", "#9A5A2A", "#D9A066", "#FFFDF9"],
    inks: ["#FFFFFF", "#FFFFFF", "#4A2614", "#9A5A2A"],
    gold: "#B83A5C",
    goldInk: "#FFFFFF",
    light: true,
    font: '"Fredoka", system-ui, sans-serif',
    radius: "9px",
  },
  market: {
    bg: "#241B27",
    doors: ["#8A5532", "#8E1F2B", "#2F4A3A", "#F2E1C6"],
    inks: ["#FCEFE0", "#FCEFE0", "#FCEFE0", "#8E1F2B"],
    gold: "#E8A33C",
    goldInk: "#2A1606",
    font: '"Bree Serif", Georgia, serif',
    radius: "2px",
  },
  riviera: {
    light: true,
    bg: "#F4E9D8",
    doors: ["#1F4E8C", "#F2C230", "#B04E28", "#6E7F4E"],
    inks: ["#F7EEDD", "#2E2A22", "#FFF6E8", "#FFF6E8"],
    gold: "radial-gradient(circle at 0 0,#1F4E8C 0 5px,transparent 6px) 0 0/16px 16px,radial-gradient(circle at 8px 8px,#F2C230 0 2px,transparent 3px) 0 0/16px 16px,#FBF6EC",
    goldInk: "#1F4E8C",
    font: 'Fraunces, Georgia, serif',
    radius: "4px",
  },
  neon: {
    bg: "#0E0B1F",
    doors: ["#171233", "#171233", "#1D1744", "#FF3EA5"],
    inks: ["#FF6CC0", "#4FE6F7", "#C8F560", "#14061E"],
    gold: "#36E2F5",
    goldInk: "#0E0B1F",
    font: 'Unbounded, system-ui, sans-serif',
    radius: "5px",
  },
  candy: { light: true, bg: "#FCE9E7", doors: ["#D6343D", "#FFFDF9", "#2F7A57", "#F7C6CB"], inks: ["#FFFFFF", "#C8323A", "#FFFFFF", "#7A1F2A"], gold: "#C8323A", goldInk: "#FFFFFF" },
  paper: { light: true, bg: "#E9DCC4", doors: ["#D2B88E", "#F6EEDF", "#A9432D", "#3F5A47"], inks: ["#3A2A18", "#A9432D", "#F6EEDF", "#F6EEDF"], gold: "#C9A24A", goldInk: "#2E2418" },
  // The theme's own colours by their plain names: naming Tailwind's colour variables here would add them to every page's stylesheet.
  theme: {
    light: true,
    bg: "var(--sunken)",
    doors: ["var(--brand)", "var(--card)", "var(--ink)", "var(--brand-soft)"],
    inks: ["var(--brand-ink)", "var(--ink)", "var(--card)", "var(--ink)"],
    gold: "var(--brand)",
    goldInk: "var(--brand-ink)",
  },
};

/**
 * The calendar on the canvas (D928): its heading (unless the owner hid the words) and its 24 doors in the chosen look, order and layout
 * (D930: the grid, a coverflow around door 4 or a row running off the edge), each filled door marked, so the owner sees the page's shape;
 * what a shopper sees behind a door shows only on the site, on its day.
 */
export function AdventStandIn({ block }: { block: AdventBlock }) {
  const w = useAdminText("blocks").advent;
  const look = block.look ?? "night";
  const swatch = LOOK_SWATCH[look];
  const light = swatch.light === true;
  const filled = block.doors.filter((door) => door.productId).length;
  const priced = block.doors.filter((door) => door.productId && door.campaignId).length;
  const layout = block.layout ?? "grid";
  // Where the layouts start (D931): a coverflow's middle door with all its neighbours either side, or door 1; a carousel with a count of
  // doors in view so that door 4 (standing for today's) sits in their middle, or at door 1.
  const sides = flowSides(block.inView);
  const middle = block.from ? 1 : 1 + sides;
  const count = rowDoors(block.inView);
  const first = block.from || !count ? 1 : Math.max(1, 4 - Math.floor((count - 1) / 2));
  const face = (place: DoorPlace, style: CSSProperties, className = "") => {
    const door = block.doors[place.day - 1];
    return (
      <li
        key={place.day}
        className={`relative flex items-center justify-center rounded-md text-sm font-medium shadow-sm ${className}`}
        style={{
          background: place.finish === "gold" ? swatch.gold : swatch.doors[place.finish],
          color: place.finish === "gold" ? swatch.goldInk : swatch.inks[place.finish],
          borderRadius: swatch.radius,
          ...style,
        }}
      >
        {place.day}
        {door?.productId && <span aria-hidden className="absolute top-1 right-1 size-1.5 rounded-full bg-current opacity-80" />}
      </li>
    );
  };
  return (
    <div className="flex flex-col gap-3 rounded-xl p-4" style={{ background: swatch.bg, color: light ? "var(--ink)" : "#FBF6EC", fontFamily: swatch.font }} data-advent-stand-in="">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        {!block.hide?.includes("words") && <p className="text-lg font-medium">{block.title.trim() || w.titleExample}</p>}
        <p className="text-xs opacity-80">
          {fillWords(w.standInFilled, { count: filled })}
          {priced > 0 && ` · ${fillWords(w.standInPrices, { count: priced })}`}
        </p>
      </div>
      {/* The grid's rows and dense flow, and the other layouts' places, inline: classes only the calendar uses would weigh on every page's stylesheet. */}
      {layout === "grid" ? (
        <ol className="grid grid-cols-6 gap-1.5" style={{ gridAutoRows: "2.5rem", gridAutoFlow: "row dense" }}>
          {doorPlaces(block.inOrder === true).map((place) =>
            face(
              place,
              { gridRow: place.span === "big" || place.span === "tall" ? "span 2" : undefined },
              place.span === "big" ? "col-span-2 text-2xl" : place.span === "wide" ? "col-span-2" : "",
            ),
          )}
        </ol>
      ) : layout === "coverflow" ? (
        <ol className="relative h-32 overflow-hidden" style={{ perspective: 700 }}>
          {doorPlaces(true, true)
            .filter((place) => Math.abs(place.day - middle) <= sides)
            .map((place) => {
              const offset = place.day - middle;
              const away = Math.abs(offset);
              const side = Math.sign(offset);
              // The outermost doors as far out and as deep whatever their number, as on the page (D931).
              const step = away ? (away - 1) * (80 / (sides - 1)) : 0;
              return face(
                place,
                {
                  position: "absolute",
                  left: "50%",
                  top: 8,
                  width: 84,
                  height: 105,
                  zIndex: 10 - away,
                  opacity: away === sides ? 0.5 : 1,
                  transform: `translateX(calc(-50% + ${side * (away ? 70 + step : 0)}px)) translateZ(${away ? -(60 + step) : 0}px) rotateY(${-side * (away ? 50 : 0)}deg)`,
                },
                away === 0 ? "text-2xl" : "",
              );
            })}
        </ol>
      ) : (
        <ol className="flex gap-1.5 overflow-hidden">
          {doorPlaces(true, true)
            .filter((place) => place.day >= first && place.day < first + (count ?? 10))
            .map((place) => face(place, count ? { flex: "1 1 0", height: 80 } : { flex: "none", width: 64, height: 80 }))}
        </ol>
      )}
    </div>
  );
}
