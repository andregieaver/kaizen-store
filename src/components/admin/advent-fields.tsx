"use client";

import { useEffect, useId, useState, type CSSProperties } from "react";

import { useAdminLang, useAdminText } from "@/components/admin/admin-text";
import {
  ADVENT_DAYS,
  ADVENT_LAYOUTS,
  ADVENT_LOOKS,
  ADVENT_PARTS,
  ADVENT_PERCENT_MAX,
  ADVENT_IN_VIEW,
  doorPlaces,
  flowSides,
  rowDoors,
  type AdventLayout,
  type AdventLook,
  type AdventPart,
  type DoorPlace,
} from "@/lib/advent";
import { doorDate } from "@/lib/advent-days";
import { adminDay } from "@/lib/admin-date";
import { fillWords } from "@/lib/admin-fill";
import type { AdventBlock, AdventDoor } from "@/lib/page-content";
import type { AdventChoices } from "@/server/advent-admin";

import { Choices, TextField } from "./block-fields";
import { Check } from "./check-field";
import type { AdventActions } from "./page-context";
import { Button } from "./ui/button";
import { Field, Select, TextInput } from "./ui/field";

/**
 * Each look as the canvas draws it: the frame, the four door finishes and the gold door, and the number on each (`inks`, then `goldInk`);
 * a look with its own typeface and corners (`font`, `radius`) shows them too, the typeface loaded with the page's fonts (`blockFonts`).
 */
const LOOK_SWATCH: Record<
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

/** A calendar's first day for the labels: the owner's own, else 1 December (any year: a label shows no year). */
const labelStart = (block: AdventBlock) => block.start ?? "2001-12-01";

/**
 * A Christmas calendar's settings (D928). For Homer: a product behind each door (or *Fill the empty doors* at once), a day price per door,
 * the layout and what shows around the doors (D930: each part a tick, *Just the calendar* all at once), the heading and words while they
 * show, and the look. For Lisa, under *Customise*: the first day, the grid's doors in number order or where a coverflow or a carousel starts
 * and how many doors it shows (D931), the snow and the bell.
 * The products, each door's day price and the settings' words come from the store (`actions.choices`, so the builder's first load carries
 * only the canvas's few words); day prices are saved as the store's campaigns at once (`actions.prices`, `marketing:write`) and their
 * campaigns written into the calendar, which is saved with the page.
 */
export function AdventFields({ block, actions, onChange }: { block: AdventBlock; actions: AdventActions | undefined; onChange: (patch: Partial<AdventBlock>) => void }) {
  const handed = useAdminText("blocks").advent;
  const lang = useAdminLang();
  const id = useId();
  const [choices, setChoices] = useState<AdventChoices | null>(null);
  // Each door's day price as typed ("" for none), by door number; filled from the doors' campaigns once the choices arrive.
  const [percents, setPercents] = useState<Record<number, string>>({});
  const [changed, setChanged] = useState(false);
  const [saving, setSaving] = useState(false);
  const [said, setSaid] = useState<{ ok: boolean; text: string } | null>(null);
  const campaignKey = block.doors.map((door) => door.campaignId ?? "").join(",");

  useEffect(() => {
    if (!actions) return;
    let live = true;
    const ids = campaignKey.split(",").filter(Boolean);
    void actions.choices(ids).then((answer) => {
      if (!live) return;
      setChoices(answer);
      setPercents((typed) => {
        const next: Record<number, string> = {};
        campaignKey.split(",").forEach((campaign, index) => {
          const kept = campaign ? answer.percents[campaign] : undefined;
          next[index + 1] = typed[index + 1] ?? (kept ? String(kept) : "");
        });
        return next;
      });
    });
    return () => {
      live = false;
    };
    // The campaigns are asked again only when the doors' campaigns change (after saving day prices).
  }, [actions, campaignKey]);

  const setDoor = (index: number, patch: Partial<AdventDoor>) => {
    onChange({ doors: block.doors.map((door, i) => (i === index ? { ...door, ...patch } : door)) });
    if (percents[index + 1]) setChanged(true);
  };

  const fill = () => {
    if (!choices) return;
    const used = new Set(block.doors.flatMap((door) => (door.productId ? [door.productId] : [])));
    const free = choices.products.filter((product) => !used.has(product.id));
    let next = 0;
    onChange({ doors: block.doors.map((door) => (door.productId || next >= free.length ? door : { ...door, productId: free[next++].id })) });
  };

  const savePrices = async () => {
    if (!actions) return;
    setSaving(true);
    setSaid(null);
    const asks = block.doors.map((door, index) => {
      const percent = Number.parseInt(percents[index + 1] ?? "", 10);
      return {
        door: index + 1,
        productId: door.productId,
        percent: Number.isFinite(percent) && percent >= 1 ? Math.min(ADVENT_PERCENT_MAX, percent) : null,
        ...(door.campaignId && { campaignId: door.campaignId }),
      };
    });
    const answer = await actions.prices(block.start ?? null, asks);
    setSaving(false);
    if (!answer.ok) {
      setSaid({ ok: false, text: answer.problems.join(" ") });
      return;
    }
    const byDoor = new Map(answer.doors.map((door) => [door.door, door.campaignId]));
    onChange({
      doors: block.doors.map((door, index) => {
        const campaignId = byDoor.has(index + 1) ? byDoor.get(index + 1) : door.campaignId;
        return campaignId ? { productId: door.productId, campaignId } : { productId: door.productId };
      }),
    });
    setChanged(false);
    setSaid({ ok: true, text: answer.message });
  };

  const w = choices?.words;
  // Until the store answers there is only a line: the settings' words come with its products.
  if (!choices || !w) {
    return (
      <p className="text-sm text-muted" role="status">
        {!actions ? handed.shopOff : (choices?.problem ?? handed.loading)}
      </p>
    );
  }

  const { products, canPrice } = choices;
  const start = labelStart(block);
  const look = block.look ?? "night";
  const layout = block.layout ?? "grid";
  const hidden = block.hide ?? [];
  const allOff = ADVENT_PARTS.every((part) => hidden.includes(part));
  const filled = block.doors.filter((door) => door.productId).length;
  const setHidden = (parts: readonly AdventPart[]) => onChange({ hide: parts.length ? ADVENT_PARTS.filter((part) => parts.includes(part)) : undefined });
  // How many doors show at once (D931): a coverflow's middle door with those either side, a carousel's count or 0, as many as fit.
  const inView = (value: number | undefined) => (layout === "coverflow" ? 2 * flowSides(value) + 1 : (rowDoors(value) ?? 0));

  return (
    <div className="flex flex-col gap-5">
      <p className="text-sm text-muted">{w.intro}</p>

      <section className="flex flex-col gap-3" aria-labelledby={`${id}-doors`}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 id={`${id}-doors`} className="text-sm font-medium">
            {w.doors} <span className="font-normal text-muted">({fillWords(handed.standInFilled, { count: filled })})</span>
          </h3>
          {products.length > 0 && filled < ADVENT_DAYS && (
            <Button kind="secondary" size="dense" onClick={fill} title={w.fillHint}>
              {w.fill}
            </Button>
          )}
        </div>
        {canPrice && <p className="text-xs text-muted">{w.percentHint}</p>}
        {products.length === 0 && <p className="text-sm text-muted">{w.noProducts}</p>}
        <ol className="flex flex-col gap-2">
          {block.doors.map((door, index) => {
            const number = index + 1;
            const label = fillWords(w.doorDate, { door: number, date: adminDay(doorDate(start, number), "short", lang) });
            const chosen = products.find((product) => product.id === door.productId);
            return (
              <li key={number} className="grid items-end gap-2" style={{ gridTemplateColumns: "2.5rem minmax(0,1fr) auto" }}>
                <span aria-hidden className="flex size-10 items-center justify-center overflow-hidden rounded-md bg-sunken text-sm font-medium">
                  {chosen?.picture ? (
                    // eslint-disable-next-line @next/next/no-img-element -- the library's small copy, beside the choice
                    <img src={chosen.picture} alt="" className="size-full object-cover" />
                  ) : (
                    number
                  )}
                </span>
                <Field label={label}>
                  {(control) => (
                    <Select {...control} dense full value={door.productId ?? ""} onChange={(event) => setDoor(index, { productId: event.target.value || null })}>
                      <option value="">{w.none}</option>
                      {/* A product no longer for sale stays chosen until the owner picks another. */}
                      {door.productId && !chosen && <option value={door.productId}>{door.productId.slice(0, 8)}</option>}
                      {products.map((product) => (
                        <option key={product.id} value={product.id}>
                          {product.title} · {product.price}
                        </option>
                      ))}
                    </Select>
                  )}
                </Field>
                {canPrice && (
                  <Field label={w.percentOff}>
                    {(control) => (
                      <TextInput
                        {...control}
                        dense
                        className="w-20"
                        type="number"
                        inputMode="numeric"
                        min={1}
                        max={ADVENT_PERCENT_MAX}
                        placeholder="–"
                        disabled={!door.productId}
                        value={door.productId ? (percents[number] ?? "") : ""}
                        onChange={(event) => {
                          setPercents((typed) => ({ ...typed, [number]: event.target.value }));
                          setChanged(true);
                        }}
                      />
                    )}
                  </Field>
                )}
              </li>
            );
          })}
        </ol>
        <div className="flex flex-col gap-2 rounded-md bg-sunken p-3">
          {canPrice ? (
            <>
              <p className="text-sm text-muted">{w.pricesHint}</p>
              {changed && <p className="text-sm font-medium">{w.pricesAgain}</p>}
              <div>
                <Button kind="main" size="dense" disabled={saving} onClick={() => void savePrices()}>
                  {saving ? w.saving : w.savePrices}
                </Button>
              </div>
            </>
          ) : (
            <p className="text-sm text-muted">{w.needsMarketing}</p>
          )}
          {said && (
            <p role="status" className={`text-sm ${said.ok ? "text-positive-text" : "text-warning-text"}`}>
              {said.text}
            </p>
          )}
        </div>
      </section>

      <Choices
        legend={w.layout}
        hint={w.layoutHints[layout]}
        options={ADVENT_LAYOUTS.map((value) => ({ value, label: w.layouts[value], picture: <LayoutPicture layout={value} look={look} /> }))}
        value={layout}
        // A number of doors in view belongs to one layout (seven in a coverflow is no carousel's), so it goes with a change.
        onChange={(value) => onChange({ layout: value === "grid" ? undefined : value, inView: undefined })}
      />
      <fieldset className="flex flex-col gap-3">
        <legend className="float-left mb-2 w-full text-sm font-medium">{w.show}</legend>
        {ADVENT_PARTS.map((part) => (
          <Check
            key={part}
            label={w.parts[part]}
            hint={w.partHints[part]}
            checked={!hidden.includes(part)}
            onChange={(on) => setHidden(on ? hidden.filter((other) => other !== part) : [...hidden, part])}
          />
        ))}
        <div>
          <Button kind="secondary" size="dense" onClick={() => setHidden(allOff ? [] : ADVENT_PARTS)}>
            {allOff ? w.showAll : w.justDoors}
          </Button>
        </div>
      </fieldset>
      {!hidden.includes("words") && (
        <>
          <TextField label={w.title} hint={w.wordsHint} value={block.title} max={300} placeholder={handed.titleExample} onChange={(title) => onChange({ title })} />
          <TextField label={w.text} value={block.text} max={300} placeholder={w.textExample} multiline onChange={(text) => onChange({ text })} />
        </>
      )}
      <Choices
        legend={w.look}
        options={ADVENT_LOOKS.map((value) => ({ value, label: w.looks[value], picture: <LookSwatch look={value} /> }))}
        value={look}
        onChange={(value) => onChange({ look: value === "night" ? undefined : value })}
      />

      <details className="group rounded-md border border-line">
        <summary className="flex min-h-11 cursor-pointer items-center px-3 text-sm font-medium">{w.customise}</summary>
        <div className="flex flex-col gap-4 border-t border-line p-3">
          <Field label={w.start} hint={w.startHint}>
            {(control) => (
              <TextInput
                {...control}
                type="date"
                value={block.start ?? ""}
                onChange={(event) => {
                  onChange({ start: event.target.value || undefined });
                  if (Object.values(percents).some(Boolean)) setChanged(true);
                }}
              />
            )}
          </Field>
          {layout !== "grid" && (
            <>
              <Choices
                legend={w.from}
                options={(["today", "first"] as const).map((value) => ({ value, label: w.froms[value] }))}
                value={block.from ? "first" : "today"}
                onChange={(value) => onChange({ from: value === "first" ? 1 : undefined })}
              />
              <Choices
                legend={w.inView}
                hint={layout === "carousel" ? w.inViewHint : undefined}
                options={ADVENT_IN_VIEW[layout].map((count) => ({ value: String(count), label: count ? String(count) : w.inViewFit }))}
                value={String(inView(block.inView))}
                onChange={(value) => onChange({ inView: Number(value) === inView(undefined) ? undefined : Number(value) })}
              />
            </>
          )}
          {layout === "grid" && (
            <Check label={w.inOrder} hint={w.inOrderHint} checked={block.inOrder === true} onChange={(on) => onChange({ inOrder: on ? true : undefined })} />
          )}
          <Check label={w.snow} checked={block.snow !== false} onChange={(on) => onChange({ snow: on ? undefined : false })} />
          <Check label={w.sound} hint={w.soundHint} checked={block.sound !== false} onChange={(on) => onChange({ sound: on ? undefined : false })} />
        </div>
      </details>
    </div>
  );
}

function LookSwatch({ look }: { look: AdventLook }) {
  const swatch = LOOK_SWATCH[look];
  return (
    <span aria-hidden className="grid grid-cols-2 gap-0.5 rounded-sm p-0.5" style={{ background: swatch.bg }}>
      {swatch.doors.map((colour, i) => (
        <span key={i} className="size-2 rounded-[2px]" style={{ background: colour }} />
      ))}
    </span>
  );
}

/** A layout's little picture (D930) in the chosen look's colours: a grid of doors, a door between two turned away, or a row running off. */
function LayoutPicture({ layout, look }: { layout: AdventLayout; look: AdventLook }) {
  const swatch = LOOK_SWATCH[look];
  const doors: CSSProperties[] =
    layout === "grid"
      ? [0, 1, 2, 3, 4, 5].map((i) => ({ left: 4 + (i % 3) * 12, top: 4 + Math.floor(i / 3) * 10, width: 9, height: 8 }))
      : layout === "coverflow"
        ? [
            { left: 3, top: 7, width: 10, height: 14, transform: "rotateY(40deg)" },
            { left: 31, top: 7, width: 10, height: 14, transform: "rotateY(-40deg)" },
            { left: 15, top: 4, width: 14, height: 20 },
          ]
        : [-5, 7, 19, 31].map((left) => ({ left, top: 5, width: 10, height: 18 }));
  return (
    <span aria-hidden className="relative block h-7 w-11 overflow-hidden rounded-sm" style={{ background: swatch.bg, perspective: 60 }}>
      {doors.map((style, i) => (
        <span key={i} className="absolute rounded-[2px]" style={{ ...style, background: swatch.doors[i % 4] }} />
      ))}
    </span>
  );
}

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
