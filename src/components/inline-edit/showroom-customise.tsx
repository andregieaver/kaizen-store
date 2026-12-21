"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useEffectEvent, useId, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";

import { hasSessionCookie } from "@/lib/admin-return";
import { forgetEditPass, grantUrl, rememberEditAim, showroomAim } from "@/lib/edit-link";
import { fillWords, SHOWROOM_AS_IT_COMES, SHOWROOM_LAMPS, SHOWROOM_ROOMS, showroomRoomOf, STILL_FLOORS, STILL_WALLS, stillOf, type ShowroomEditAt, type ShowroomRoomKey } from "@/lib/showroom";
import {
  SHOWROOM_CEILINGS,
  SHOWROOM_FLOORS,
  SHOWROOM_FRAMES,
  SHOWROOM_MOODS,
  SHOWROOM_PASSAGES,
  SHOWROOM_SURFACES,
  SHOWROOM_TINTS,
  SHOWROOM_WALLS,
  type ShowroomLook,
} from "@/lib/showroom-choices";
import type { ShowroomLiveWords } from "@/lib/showroom-live-words";

import { STAFF_EVENT } from "../back-to-admin";

/**
 * *Customise* inside a showroom's room on the live site (D1067), for staff who may change the page's website: a chip beside Leave, and a
 * panel with the room's look as the page builder's Customise sets it (the room to start from, the light, the walls, the ceiling, the
 * floor, the frames, the lamps, a second room). Each choice is seen in the room at once (`onLook`), and nothing reaches visitors until
 * Save, which writes the look to that showroom of the published page (`/api/platform/editor/showroom`, where every call finds out again
 * whether the person may). Fetched by the room only for a browser that may be staff's, so a visitor's room never loads it; its words come
 * from the server in the person's admin language, and its styles are its own, not the room's.
 *
 * On a store's own domain the admin's session is out of reach: staff who came from the admin get the chip in English, and the press takes
 * them to the admin for a pass (D193) and back into the room with the panel open (`rememberEditAim`).
 */

export type ShowroomCustomiseProps = {
  at: ShowroomEditAt;
  /** `ask`: the server says whether this person may; `pass`: they ask the admin for a pass first. */
  staff: "ask" | "pass";
  open: boolean;
  onOpen: (open: boolean) => void;
  /** Where the chip goes: beside Leave, at the top of the room. */
  chips: HTMLElement | null;
  /** The look as it is being chosen: the room is set to it at once. */
  onLook: (look: ShowroomLook) => void;
  /** The panel as it stands on the screen, so the work in front stays clear of it. */
  onPanel: (panel: HTMLElement | null) => void;
};

const ENDPOINT = "/api/platform/editor/showroom";

type Answer =
  | { ok: true; look: ShowroomLook; rev: string; words: ShowroomLiveWords }
  | { ok: false; code?: string; message?: string; words?: ShowroomLiveWords };
type Saved = { ok: true; look: ShowroomLook; rev: string; draftKept: boolean } | { ok: false; message?: string };

/** A look with only the keys that say something, in one order: two looks that read the same are the same. */
function kept(look: ShowroomLook): ShowroomLook {
  const entries = Object.entries(look).filter(([, value]) => value !== undefined && value !== null);
  return Object.fromEntries(entries.sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))) as ShowroomLook;
}
const sameLook = (a: ShowroomLook, b: ShowroomLook) => JSON.stringify(kept(a)) === JSON.stringify(kept(b));

const CSS = `
.kfsc{position:absolute;z-index:6;left:0;right:0;bottom:0;display:flex;flex-direction:column;max-height:min(56dvh,34rem);padding-bottom:env(safe-area-inset-bottom);
border-width:1px 0 0;border-radius:18px 18px 0 0;background:rgba(24,21,18,.9);font-size:.9rem;line-height:1.4;outline:none}
.kfs-room .kfsc:focus-visible{outline:none}
.kfsc-head{display:flex;align-items:center;gap:.5rem;padding:.7rem .6rem .45rem 1.15rem}
.kfsc-head h2{flex:1;margin:0;font-family:inherit;font-size:1rem;font-weight:600;line-height:1.2;letter-spacing:normal;text-transform:none;color:var(--kfs-ink)}
.kfsc-body{flex:1;min-height:0;display:flex;flex-direction:column;gap:1rem;padding:.3rem 1.15rem 1.1rem;overflow-y:auto;overscroll-behavior:contain}
.kfsc-body p{margin:0;color:var(--kfs-soft);font-size:.84rem}
.kfsc-set{display:flex;flex-direction:column;gap:.5rem;min-width:0;margin:0;padding:0;border:0}
.kfsc-set>legend,.kfsc-name{padding:0;font-size:.66rem;font-weight:500;line-height:1.2;letter-spacing:.16em;text-transform:uppercase;color:var(--kfs-soft)}
.kfsc-set>legend{float:left;width:100%;margin-bottom:.5rem}
.kfsc-set>legend[data-quiet]{position:absolute;float:none;width:1px;height:1px;margin:0;overflow:hidden;clip-path:inset(50%);white-space:nowrap}
.kfsc-opts{display:flex;flex-wrap:wrap;gap:.4rem;clear:both}
.kfsc-opt{position:relative;display:inline-flex;align-items:center;gap:.45rem;min-height:40px;padding:.3rem .85rem;border:1px solid var(--kfs-line);border-radius:999px;cursor:pointer;font-size:.86rem}
.kfsc-opt input{position:absolute;inset:0;width:100%;height:100%;margin:0;opacity:0;cursor:pointer}
.kfsc-opt:hover{background:rgba(239,232,221,.08)}
.kfsc-opt:has(input:checked){background:var(--kfs-ink);border-color:var(--kfs-ink);color:#1c1916}
.kfsc-opt:has(input:focus-visible){outline:2px solid #f1c9a8;outline-offset:3px}
.kfsc-dot{flex:none;width:.85rem;height:.85rem;border:1px solid rgba(128,120,110,.7);border-radius:999px}
.kfsc-swatch{flex:none;display:flex;flex-direction:column;width:1.6rem;height:1.15rem;overflow:hidden;border:1px solid rgba(128,120,110,.7);border-radius:3px}
.kfsc-swatch i{flex:1;display:grid;place-items:center}
.kfsc-swatch i b{width:.5rem;height:.4rem;border:1px solid;background:#f6f3ec}
.kfsc-swatch u{height:.25rem}
.kfsc-row{display:flex;align-items:center;justify-content:space-between;gap:.75rem;min-height:40px}
.kfsc-row [data-value]{color:var(--kfs-soft);font-variant-numeric:tabular-nums}
.kfsc-slide{display:flex;flex-direction:column;gap:.1rem}
.kfsc-slide input{width:100%;min-height:32px;margin:0;accent-color:#f1c9a8;cursor:pointer}
.kfsc-colour{display:inline-flex;align-items:center;gap:.6rem}
.kfsc-colour input{width:3rem;height:2.25rem;padding:0;border:1px solid var(--kfs-line);border-radius:8px;background:none;cursor:pointer}
.kfsc-text{padding:.5rem .1rem;border:0;background:none;color:var(--kfs-ink);font:inherit;font-size:.84rem;text-decoration:underline;text-underline-offset:.22em;text-decoration-color:rgba(239,232,221,.4);cursor:pointer}
.kfsc-check{display:flex;align-items:center;gap:.65rem;min-height:40px;cursor:pointer}
.kfsc-check input{flex:none;width:1.15rem;height:1.15rem;margin:0;accent-color:#f1c9a8}
.kfsc-more{border-top:1px solid var(--kfs-line)}
.kfsc-more+.kfsc-more{margin-top:-1rem}
.kfsc-more>summary{display:flex;align-items:center;justify-content:space-between;min-height:46px;cursor:pointer;font-weight:600;list-style:none}
.kfsc-more>summary::-webkit-details-marker{display:none}
.kfsc-more>summary::after{content:"";width:.5rem;height:.5rem;margin-right:.3rem;border:solid var(--kfs-soft);border-width:0 1.5px 1.5px 0;transform:rotate(45deg);transition:transform .15s}
.kfsc-more[open]>summary::after{transform:rotate(-135deg)}
.kfsc-in{display:flex;flex-direction:column;gap:.9rem;padding:.2rem 0 1.1rem}
.kfsc-lamp{display:flex;flex-direction:column;gap:.35rem;padding:.65rem .8rem;border-radius:12px;background:rgba(239,232,221,.06)}
.kfsc-foot{display:flex;flex-wrap:wrap;align-items:center;justify-content:flex-end;gap:.5rem;padding:.65rem 1.15rem .75rem;border-top:1px solid var(--kfs-line)}
.kfsc-note{flex:1 1 100%;margin:0;font-size:.84rem;color:var(--kfs-ink)}
.kfsc-note[data-kind=problem]{color:#ffb9ad}
.kfsc-btn{min-height:44px;padding:.5rem 1.15rem;border:1px solid var(--kfs-line);border-radius:999px;background:transparent;color:var(--kfs-ink);font:inherit;font-size:.9rem;cursor:pointer}
.kfsc-btn:hover:not(:disabled){background:rgba(239,232,221,.08)}
.kfsc-btn[data-main]{background:var(--kfs-ink);border-color:var(--kfs-ink);color:#1c1916;font-weight:600}
.kfsc-btn[data-main]:hover:not(:disabled){background:#fff}
.kfsc-btn:disabled{opacity:.45;cursor:default}
.kfsc-x{display:grid;place-items:center;width:44px;height:44px;padding:0;border:0;border-radius:999px;background:transparent;color:var(--kfs-ink);cursor:pointer}
.kfsc-x:hover{background:rgba(239,232,221,.08)}
.kfsc-chip{margin-left:auto}
.kfsc-chip[aria-expanded=true]{background:var(--kfs-ink);color:#1c1916}
.kfsc-chip i{width:.45rem;height:.45rem;border-radius:999px;background:#f1c9a8}
@media (max-width:520px){.kfsc-chip span{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap}}
@media (min-width:900px) and (min-aspect-ratio:1/1){
.kfsc{left:auto;top:calc(4.6rem + env(safe-area-inset-top));right:calc(1.25rem + env(safe-area-inset-right));bottom:calc(1.25rem + env(safe-area-inset-bottom));width:21.5rem;max-height:none;padding-bottom:0;border-width:1px;border-radius:18px}
}
@media (prefers-reduced-motion:reduce){.kfsc-more>summary::after{transition:none}}
`;

/** Sliders: three faders, as a mixing desk's. */
const Sliders = () => (
  <svg width="15" height="15" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" aria-hidden="true">
    <path d="M3 2v4m0 3.5V14M8 2v6.5m0 3.5v2M13 2v2m0 3.5V14" />
    <circle cx="3" cy="7.7" r="1.6" />
    <circle cx="8" cy="10.3" r="1.6" />
    <circle cx="13" cy="5.7" r="1.6" />
  </svg>
);

/**
 * One choice of a few, as pills: radio buttons under them, so the arrow keys and a screen reader take them as such. `quiet` where the
 * part's own heading stands right over it and says the same: the group keeps its name, unseen.
 */
function Choices<T extends string>({
  legend,
  name,
  options,
  value,
  onChange,
  quiet,
}: {
  legend: string;
  name: string;
  quiet?: boolean;
  options: { value: T; label: string; picture?: ReactNode }[];
  value: T | null;
  onChange: (value: T) => void;
}) {
  return (
    <fieldset className="kfsc-set" data-setting={name}>
      <legend data-quiet={quiet ? "" : undefined}>{legend}</legend>
      <div className="kfsc-opts">
        {options.map((option) => (
          <label key={option.value} className="kfsc-opt">
            <input type="radio" name={name} value={option.value} checked={option.value === value} onChange={() => onChange(option.value)} />
            {option.picture}
            {option.label}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

/** A share from nothing to all of it, as a slider in per cent: unset while it is what the room comes with. */
function Share({ label, name, value, usual, onChange }: { label: string; name: string; value: number | undefined; usual: number; onChange: (value: number | undefined) => void }) {
  const id = useId();
  const percent = Math.round((value ?? usual) * 100);
  return (
    <div className="kfsc-slide" data-setting={name}>
      <span className="kfsc-row">
        <label htmlFor={id}>{label}</label>
        {/* The slider says its own value (`aria-valuetext`): the figure beside it is for the eye, and is not read a second time. */}
        <span data-value="" aria-hidden="true">
          {percent} %
        </span>
      </span>
      <input
        id={id}
        type="range"
        min={0}
        max={100}
        step={5}
        value={percent}
        aria-valuetext={`${percent} %`}
        onChange={(event) => {
          const next = Number(event.target.value) / 100;
          onChange(next === usual ? undefined : next);
        }}
      />
    </div>
  );
}

/** A colour of the person's own, from the browser's own picker: unset while it is the paint's, the floor's or the lamp's own. */
function Colour({
  label,
  name,
  value,
  usual,
  reset,
  onChange,
}: {
  label: string;
  name: string;
  value: string | undefined;
  usual: string;
  /** What the button that takes the person's own colour away says. */
  reset: string;
  onChange: (value: string | undefined) => void;
}) {
  const id = useId();
  return (
    <div className="kfsc-row" data-setting={name}>
      <label htmlFor={id}>{label}</label>
      <span className="kfsc-colour">
        {value !== undefined && (
          <button type="button" className="kfsc-text" onClick={() => onChange(undefined)}>
            {reset}
          </button>
        )}
        <input
          id={id}
          type="color"
          value={value ?? usual}
          onChange={(event) => {
            const next = event.target.value.toLowerCase();
            onChange(next === usual.toLowerCase() ? undefined : next);
          }}
        />
      </span>
    </div>
  );
}

function Check({ label, name, checked, onChange }: { label: string; name: string; checked: boolean; onChange: (on: boolean) => void }) {
  return (
    <label className="kfsc-check" data-setting={name}>
      <input type="checkbox" checked={checked} onChange={(event) => onChange(event.target.checked)} />
      {label}
    </label>
  );
}

/** One part of the room, shut until it is pressed: Lisa's settings, one press from Homer's. */
function Part({ name, title, children }: { name: string; title: string; children: ReactNode }) {
  return (
    <details className="kfsc-more" data-part={name}>
      <summary>{title}</summary>
      <div className="kfsc-in">{children}</div>
    </details>
  );
}

const Dot = ({ colour }: { colour: string }) => <span aria-hidden="true" className="kfsc-dot" style={{ backgroundColor: colour }} />;

/** A room's little picture: its wall over its floor with a frame on it, in the colours its still picture is painted in. */
function RoomSwatch({ look }: { look: ShowroomLook }) {
  const still = stillOf(look);
  return (
    <span aria-hidden="true" className="kfsc-swatch">
      <i style={{ backgroundColor: still.wall }}>
        <b style={{ borderColor: still.frame }} />
      </i>
      <u style={{ backgroundColor: still.floor }} />
    </span>
  );
}

export function ShowroomCustomise({ at, staff, open, onOpen, chips, onLook, onPanel }: ShowroomCustomiseProps) {
  const router = useRouter();
  const id = useId();
  const chip = useRef<HTMLButtonElement>(null);
  const [answer, setAnswer] = useState<Answer | null>(null);
  // The look as the page has it, the fingerprint it was read at, and the look as it is being chosen.
  const [saved, setSaved] = useState<ShowroomLook>({});
  const [rev, setRev] = useState("");
  const [look, setLookState] = useState<ShowroomLook>({});
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ kind: "done" | "problem"; text: string } | null>(null);
  const { store, page, block } = at;
  const show = useEffectEvent((next: ShowroomLook) => onLook(next));

  // Whether this person may, the look as the page has it now, and the panel's words in their language: asked once the room is seen.
  useEffect(() => {
    if (staff !== "ask") return;
    const controller = new AbortController();
    const query = new URLSearchParams({ page, block, ...(store ? { store } : {}) });
    fetch(`${ENDPOINT}?${query}`, { signal: controller.signal, cache: "no-store" })
      .then(async (response): Promise<Answer> => {
        const body = (await response.json().catch(() => null)) as Answer | null;
        return body ?? { ok: false };
      })
      .then((body) => {
        setAnswer(body);
        if (body.ok) {
          setSaved(body.look);
          setRev(body.rev);
          setLookState(body.look);
          // The page may have been drawn before the look last changed: the room is set to the look that is saved.
          show(body.look);
        } else if (body.code === "forbidden" && store && !hasSessionCookie(document.cookie)) {
          // A pass that is no longer one (ended, or the access with it): the note goes, and the chip can start another.
          forgetEditPass(store);
          window.dispatchEvent(new Event(STAFF_EVENT));
        }
      })
      .catch(() => {});
    return () => controller.abort();
  }, [staff, store, page, block]);

  const words = answer?.words ?? null;
  const shown = open && words !== null;
  // The panel takes the focus as it opens, so the keyboard and a screen reader are in it.
  const box = useRef<HTMLElement | null>(null);
  const placed = useCallback(
    (element: HTMLElement | null) => {
      box.current = element;
      onPanel(element);
    },
    [onPanel],
  );
  // And gives it back to the chip as it closes, by its own button or by Escape.
  const was = useRef(false);
  useEffect(() => {
    if (shown) box.current?.focus({ preventScroll: true });
    else if (was.current) chip.current?.focus({ preventScroll: true });
    was.current = shown;
  }, [shown]);

  if (!chips) return null;

  // Staff on a store's own domain without a pass: the press asks the admin for one, and comes back into the room with the panel open.
  if (staff === "pass") {
    if (!store) return null;
    const start = () => {
      rememberEditAim(showroomAim(block));
      window.location.assign(grantUrl(at.admin, store, `${window.location.pathname}${window.location.search}`));
    };
    return (
      <>
        <style href="kf-showroom-customise" precedence="medium">
          {CSS}
        </style>
        {createPortal(
          <button type="button" lang="en" className="kfs-chip kfs-glass kfsc-chip" data-showroom-customise="pass" onClick={start}>
            <Sliders />
            <span>Customise</span>
          </button>,
          chips,
        )}
      </>
    );
  }
  if (!words) return null;

  const w = words;
  const dirty = answer?.ok === true && !sameLook(look, saved);
  const setLook = (next: ShowroomLook) => {
    const clean = kept(next);
    setLookState(clean);
    setNotice(null);
    onLook(clean);
  };
  const change = (patch: Partial<ShowroomLook>) => setLook({ ...look, ...patch });

  const save = async () => {
    setBusy(true);
    setNotice(null);
    try {
      const response = await fetch(ENDPOINT, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        cache: "no-store",
        body: JSON.stringify({ store, page, block, rev, look }),
      });
      const body = (await response.json().catch(() => null)) as Saved | null;
      if (body?.ok) {
        setSaved(body.look);
        setRev(body.rev);
        setLookState(body.look);
        onLook(body.look);
        setNotice({ kind: "done", text: body.draftKept ? w.live.savedDraftKept : w.live.saved });
        // The page under the room is drawn again, so its still picture is the room as it now is.
        router.refresh();
      } else {
        setNotice({ kind: "problem", text: body?.message || w.live.failed });
      }
    } catch {
      setNotice({ kind: "problem", text: w.live.failed });
    } finally {
      setBusy(false);
    }
  };

  /**
   * One of the look's named choices as its pills take it: the room's own while it is unset, and unset again when the room's own is
   * chosen. `also` is what choosing takes away with it (a paint's own colour).
   */
  const named = <K extends "mood" | "walls" | "ceiling" | "ceilingTint" | "floor" | "floorTint" | "frames" | "surface" | "passage", U extends string>(
    key: K,
    usualName: U,
    also: Partial<ShowroomLook> = {},
  ) => {
    type Name = NonNullable<ShowroomLook[K]> | U;
    return {
      value: ((look[key] as Name | undefined) ?? usualName) as Name,
      onChange: (value: Name) => change({ ...also, [key]: value === usualName ? undefined : value }),
    };
  };
  const tints = SHOWROOM_TINTS.map((value) => ({ value, label: w.tints[value] }));
  const room = showroomRoomOf(look);
  const walls = look.walls ?? "chalk";
  const wallPaint = STILL_WALLS[walls];
  const ceiling = look.ceiling ?? "white";
  const ceilingPaint = ceiling === "mirror" ? null : SHOWROOM_AS_IT_COMES.ceilings[ceiling];
  const floor = look.floor ?? "concrete";
  const floorTone = STILL_FLOORS[floor];
  const usual = SHOWROOM_AS_IT_COMES;

  return (
    <>
      <style href="kf-showroom-customise" precedence="medium">
        {CSS}
      </style>
      {createPortal(
        <button
          ref={chip}
          type="button"
          lang={w.lang}
          className="kfs-chip kfs-glass kfsc-chip"
          data-showroom-customise=""
          aria-expanded={shown}
          aria-controls={shown ? id : undefined}
          onClick={() => onOpen(!open)}
        >
          <Sliders />
          <span>{w.customise}</span>
          {dirty && <i aria-hidden="true" />}
        </button>,
        chips,
      )}
      {shown && (
        <aside
          ref={placed}
          id={id}
          lang={w.lang}
          tabIndex={-1}
          className="kfsc kfs-glass"
          aria-label={w.customise}
          data-showroom-panel=""
        >
          <div className="kfsc-head">
            <h2>{w.customise}</h2>
            <button type="button" className="kfsc-x" aria-label={w.live.close} onClick={() => onOpen(false)}>
              <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" aria-hidden="true">
                <path d="m3.5 3.5 9 9m0-9-9 9" />
              </svg>
            </button>
          </div>
          {answer?.ok ? (
            <>
              <div className="kfsc-body">
                <p>{w.live.intro}</p>
                <Choices
                  legend={w.room}
                  name="room"
                  options={[
                    ...(Object.keys(SHOWROOM_ROOMS) as ShowroomRoomKey[]).map((key) => ({ value: key as ShowroomRoomKey | "own", label: w.rooms[key], picture: <RoomSwatch look={SHOWROOM_ROOMS[key]} /> })),
                    // A room of the person's own shows as chosen while it is one; it is made below, never picked here.
                    ...(room === null ? [{ value: "own" as const, label: w.rooms.own, picture: <RoomSwatch look={look} /> }] : []),
                  ]}
                  value={room ?? "own"}
                  onChange={(key) => {
                    if (key !== "own") setLook({ ...SHOWROOM_ROOMS[key] });
                  }}
                />
                <Choices legend={w.light} name="mood" options={SHOWROOM_MOODS.map((value) => ({ value, label: w.moods[value] }))} {...named("mood", "daylight")} />

                <Part name="walls" title={w.walls}>
                  {/* A paint is a colour to start from: choosing one takes the person's own colour away. */}
                  <Choices quiet legend={w.walls} name="walls" options={SHOWROOM_WALLS.map((value) => ({ value, label: w.wallKinds[value], picture: <Dot colour={STILL_WALLS[value]} /> }))} {...named("walls", "chalk", { wallColour: undefined })} />
                  <Colour label={fillWords(w.ownColour, { part: w.walls })} name="wallColour" value={look.wallColour} usual={wallPaint} reset={w.live.reset} onChange={(wallColour) => change({ wallColour })} />
                  <Share label={fillWords(w.shine, { part: w.walls })} name="wallShine" value={look.wallShine} usual={usual.wall.shine} onChange={(wallShine) => change({ wallShine })} />
                  <Share label={fillWords(w.grain, { part: w.walls })} name="wallGrain" value={look.wallGrain} usual={usual.wall.grain} onChange={(wallGrain) => change({ wallGrain })} />
                </Part>

                <Part name="ceiling" title={w.ceiling}>
                  <Choices quiet legend={w.ceiling} name="ceiling" options={SHOWROOM_CEILINGS.map((value) => ({ value, label: w.ceilings[value] }))} {...named("ceiling", "white", { ceilingColour: undefined })} />
                  {ceilingPaint ? (
                    <>
                      <Colour label={fillWords(w.ownColour, { part: w.ceiling })} name="ceilingColour" value={look.ceilingColour} usual={ceilingPaint} reset={w.live.reset} onChange={(ceilingColour) => change({ ceilingColour })} />
                      <Share label={fillWords(w.shine, { part: w.ceiling })} name="ceilingShine" value={look.ceilingShine} usual={usual.ceiling.shine} onChange={(ceilingShine) => change({ ceilingShine })} />
                      <Share label={fillWords(w.grain, { part: w.ceiling })} name="ceilingGrain" value={look.ceilingGrain} usual={usual.ceiling.grain} onChange={(ceilingGrain) => change({ ceilingGrain })} />
                    </>
                  ) : (
                    <Choices legend={w.tint} name="ceilingTint" options={tints} {...named("ceilingTint", "clear")} />
                  )}
                </Part>

                <Part name="floor" title={w.floor}>
                  {/* A floor comes with its own colour and shine: another floor starts from its own again. */}
                  <Choices quiet legend={w.floor} name="floor" options={SHOWROOM_FLOORS.map((value) => ({ value, label: w.floors[value], picture: <Dot colour={STILL_FLOORS[value]} /> }))} {...named("floor", "concrete", { floorColour: undefined, floorShine: undefined })} />
                  {floor === "mirror" ? (
                    <Choices legend={w.tint} name="floorTint" options={tints} {...named("floorTint", "clear")} />
                  ) : (
                    <>
                      <Colour label={fillWords(w.ownColour, { part: w.floor })} name="floorColour" value={look.floorColour} usual={floorTone} reset={w.live.reset} onChange={(floorColour) => change({ floorColour })} />
                      <Share label={fillWords(w.shine, { part: w.floor })} name="floorShine" value={look.floorShine} usual={usual.floorShine[floor]} onChange={(floorShine) => change({ floorShine })} />
                      <Share label={fillWords(w.grain, { part: w.floor })} name="floorGrain" value={look.floorGrain} usual={usual.floorGrain} onChange={(floorGrain) => change({ floorGrain })} />
                    </>
                  )}
                </Part>

                <Part name="frames" title={w.frames}>
                  <Choices quiet legend={w.frames} name="frames" options={SHOWROOM_FRAMES.map((value) => ({ value, label: w.frameKinds[value] }))} {...named("frames", "black")} />
                  <Choices legend={w.surface} name="surface" options={SHOWROOM_SURFACES.map((value) => ({ value, label: w.surfaces[value] }))} {...named("surface", "glass")} />
                </Part>

                <Part name="lamps" title={w.lamps}>
                  {SHOWROOM_LAMPS.map((lamp) => {
                    const colourKey = `${lamp}Colour` as const;
                    return (
                      <div key={lamp} className="kfsc-lamp">
                        <Share label={fillWords(w.dimmer, { lamp: w.lampNames[lamp] })} name={lamp} value={look[lamp]} usual={usual.lamps[lamp]} onChange={(level) => change({ [lamp]: level })} />
                        <Colour label={fillWords(w.lampColour, { lamp: w.lampNames[lamp] })} name={colourKey} value={look[colourKey]} usual={usual.lampColour} reset={w.live.reset} onChange={(colour) => change({ [colourKey]: colour })} />
                      </div>
                    );
                  })}
                  <Check label={w.glow} name="glow" checked={look.glow !== false} onChange={(on) => change({ glow: on ? undefined : false })} />
                  <Check label={w.lens} name="lens" checked={look.lens !== false} onChange={(on) => change({ lens: on ? undefined : false })} />
                </Part>

                <Part name="passage" title={w.passage}>
                  <Choices quiet legend={w.passage} name="passage" options={(["auto", ...SHOWROOM_PASSAGES] as const).map((value) => ({ value, label: w.passages[value] }))} {...named("passage", "auto")} />
                  <p>{w.passageHint}</p>
                </Part>

                {Object.keys(look).length > 0 && (
                  <div>
                    <button type="button" className="kfsc-text" data-setting="asItComes" onClick={() => setLook({})}>
                      {w.asItComes}
                    </button>
                  </div>
                )}
                <p>{w.live.builder}</p>
              </div>
              <div className="kfsc-foot">
                <p className="kfsc-note" role="status" data-kind={notice?.kind}>
                  {notice?.text ?? ""}
                </p>
                <button type="button" className="kfsc-btn" disabled={!dirty || busy} onClick={() => setLook(saved)}>
                  {w.live.undo}
                </button>
                <button type="button" className="kfsc-btn" data-main="" disabled={!dirty || busy} aria-busy={busy || undefined} onClick={() => void save()}>
                  {busy ? w.live.saving : w.live.save}
                </button>
              </div>
            </>
          ) : (
            // The person may change the page, but not this showroom now: the reason, as the server says it.
            <div className="kfsc-body">
              <p className="kfsc-note" role="status" data-kind="problem" lang="en">
                {answer?.message ?? ""}
              </p>
            </div>
          )}
        </aside>
      )}
    </>
  );
}
