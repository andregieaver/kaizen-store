"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useEffectEvent, useId, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";

import { hasSessionCookie } from "@/lib/admin-return";
import { forgetEditPass, grantUrl, rememberEditAim, showroomAim } from "@/lib/edit-link";
import { hangKey, hangRoom, toldOf, type ArrangeScene } from "@/lib/showroom-arrange";
import {
  fillWords,
  blindsHang,
  hasCornerWindow,
  hasWindowWall,
  photographedOutside,
  hungAnew,
  withBlinds,
  SHOWROOM_AS_IT_COMES,
  SHOWROOM_GLASS,
  SHOWROOM_GLASS_BY_ROOM,
  SHOWROOM_LAMPS,
  SHOWROOM_ROOMS,
  showroomPassage,
  showroomRoomOf,
  startFrom,
  STILL_FLOORS,
  STILL_WALLS,
  stillOf,
  withGlass,
  type LetGo,
  type ShowroomEditAt,
  type ShowroomRoomKey,
} from "@/lib/showroom";
import {
  SHOWROOM_BENCHES,
  SHOWROOM_CANVAS_EDGES,
  SHOWROOM_CEILINGS,
  SHOWROOM_FLOORS,
  SHOWROOM_FRAMES,
  SHOWROOM_HANGINGS,
  SHOWROOM_MOODS,
  SHOWROOM_PASSAGES,
  SHOWROOM_PLAQUES,
  SHOWROOM_ROOFS,
  SHOWROOM_OUTSIDE_USUAL,
  SHOWROOM_OUTSIDES,
  SHOWROOM_SEASONS,
  SHOWROOM_SKYLIGHTS,
  SHOWROOM_SURFACES,
  SHOWROOM_TINTS,
  SHOWROOM_WALLS,
  type ShowroomHanging,
  type ShowroomHangingName,
  type ShowroomLook,
} from "@/lib/showroom-choices";
import { suitedFrames } from "@/lib/showroom-frames";
import type { ShowroomLiveWords } from "@/lib/showroom-live-words";
import type { Made } from "@/lib/showroom/made";
import type { LightState } from "@/lib/showroom/options";

import { STAFF_EVENT } from "../back-to-admin";
import { ShowroomArrange } from "./showroom-arrange";
import { SHOWROOM_PANEL_CSS } from "./showroom-panel-css";

/**
 * *Customise* inside a showroom's room on the live site (D1067), for staff who may change the page's website: a chip beside Leave, and a
 * panel with the room's look as the page builder's Customise sets it (the room to start from, the light, the walls, the ceiling, the
 * floor, the frames, the lamps, the windows on a garden (D1069), a second room). Each choice is seen in the room at once (`onLook`), and nothing reaches visitors until
 * Save, which writes the look to that showroom of the published page (`/api/platform/editor/showroom`, where every call finds out again
 * whether the person may). Fetched by the room only for a browser that may be staff's, so a visitor's room never loads it; its words come
 * from the server in the person's admin language, and its styles are its own, not the room's.
 *
 * Its second view, *The works*, hangs the works by hand (D1068, `showroom-arrange.tsx`): each is dragged to its place and pulled to its
 * size on the wall, and Save keeps that hanging with the look.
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
  onLook: (look: ShowroomLook, frames: ReturnType<typeof suitedFrames>) => void;
  /** How the light of its photoreal look stands (D1080), and what shows the look on a device that is too weak for it. */
  light: LightState;
  onLightAnyway: () => void;
  /** The open room and the works it hangs, for hanging them by hand (D1068); null while there is none. */
  scene: ArrangeScene | null;
  /** The works as they are being hung by hand, which the room has already; null: the room hangs them. */
  onHang: (hang: ShowroomHanging | null) => void;
  /** The panel as it stands on the screen, so the work in front stays clear of it. */
  onPanel: (panel: HTMLElement | null) => void;
};

const ENDPOINT = "/api/platform/editor/showroom";

type Answer =
  | { ok: true; look: ShowroomLook; hang: ShowroomHanging | null; rev: string; words: ShowroomLiveWords; /** What the works are made of, for the frames that suit them. */ made?: Record<string, Made> }
  | { ok: false; code?: string; message?: string; words?: ShowroomLiveWords };
type Saved = { ok: true; look: ShowroomLook; hang: ShowroomHanging | null; rev: string; draftKept: boolean } | { ok: false; message?: string };

/** A look with only the keys that say something, in one order: two looks that read the same are the same. */
function kept(look: ShowroomLook): ShowroomLook {
  const entries = Object.entries(look).filter(([, value]) => value !== undefined && value !== null);
  return Object.fromEntries(entries.sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))) as ShowroomLook;
}
const sameLook = (a: ShowroomLook, b: ShowroomLook) => JSON.stringify(kept(a)) === JSON.stringify(kept(b));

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
function Share({ label, name, value, usual, step = 5, onChange }: { label: string; name: string; value: number | undefined; usual: number; step?: number; onChange: (value: number | undefined) => void }) {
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
        step={step}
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

/** How long a light may be worked on before the panel says that it takes longer than usual. */
const LIGHT_SLOW_MS = 8 * 60_000;

/**
 * What the photoreal look (D1080) says for itself: what it is, what it waits for, or how its light stands. Keyed by that, so its clock starts with it.
 * On a device too weak for it the room keeps the ordinary look, and `onAnyway` shows the other all the same.
 */
function PhotoNote({ notes, says, onAnyway }: { notes: ShowroomLiveWords["photoNotes"]; says: keyof ShowroomLiveWords["photoNotes"]; onAnyway: () => void }) {
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    if (says !== "working") return;
    const timer = window.setTimeout(() => setSlow(true), LIGHT_SLOW_MS);
    return () => window.clearTimeout(timer);
  }, [says]);
  return (
    <>
      <p role="status" data-photo={says}>
        {notes[slow ? "slow" : says]}
      </p>
      {says === "weak" && (
        <button type="button" className="kfsc-text" onClick={onAnyway}>
          {notes.anyway}
        </button>
      )}
    </>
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
        <b style={still.frameless ? { borderColor: still.frame, backgroundColor: still.frame } : { borderColor: still.frame }} />
      </i>
      <u style={{ backgroundColor: still.floor }} />
    </span>
  );
}

export function ShowroomCustomise({ at, staff, open, onOpen, chips, onLook, light, onLightAnyway, onPanel, scene, onHang }: ShowroomCustomiseProps) {
  const router = useRouter();
  const id = useId();
  const chip = useRef<HTMLButtonElement>(null);
  const [answer, setAnswer] = useState<Answer | null>(null);
  // The look as the page has it, the fingerprint it was read at, and the look as it is being chosen.
  const [saved, setSaved] = useState<ShowroomLook>({});
  const [rev, setRev] = useState("");
  const [look, setLookState] = useState<ShowroomLook>({});
  // The same for the works hung by hand (D1068), and which of the panel's two views is shown.
  const [savedHang, setSavedHang] = useState<ShowroomHanging | null>(null);
  const [hang, setHangState] = useState<ShowroomHanging | null>(null);
  // The places given by hand that the last choice of a hanging let go of (`hungAnew()`), until a work is moved or the room is saved.
  const [letGo, setLetGo] = useState<LetGo | null>(null);
  // Another way to hang the works, chosen while places given by hand would be lost by it: it waits for an answer.
  const [asked, setAsked] = useState<ShowroomHangingName | null>(null);
  const [view, setView] = useState<"room" | "works">("room");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ kind: "done" | "problem"; text: string } | null>(null);
  const { store, page, block, market } = at;
  // What the works are made of, which comes with the answer and is needed in the same breath: the look as saved is shown at once.
  const made = useRef<Record<string, Made>>({});
  /** The room in a look, with the frame that suits each work where the look asks for that (D1080). */
  const wear = (next: ShowroomLook) => onLook(next, scene ? suitedFrames(next, toldOf(scene, made.current).all, scene.sideCm) : {});
  /** The room hung as a hanging says (and in the look that changes with it), and that hanging kept as the one being chosen. */
  const rehang = (next: ShowroomHanging | null, worn?: ShowroomLook) => {
    if (scene) hangRoom(toldOf(scene, made.current), next, worn);
    setHangState(next);
    onHang(next);
  };
  const show = useEffectEvent((next: ShowroomLook, hung: ShowroomHanging | null) => {
    wear(next);
    rehang(hung);
  });

  // Whether this person may, the look as the page has it now, and the panel's words in their language: asked once the room is seen.
  useEffect(() => {
    if (staff !== "ask") return;
    const controller = new AbortController();
    const query = new URLSearchParams({ page, block, ...(store ? { store } : {}), ...(market ? { market } : {}) });
    fetch(`${ENDPOINT}?${query}`, { signal: controller.signal, cache: "no-store" })
      .then(async (response): Promise<Answer> => {
        const body = (await response.json().catch(() => null)) as Answer | null;
        return body ?? { ok: false };
      })
      .then((body) => {
        setAnswer(body);
        if (body.ok) {
          made.current = body.made ?? {};
          setSaved(body.look);
          setRev(body.rev);
          setLookState(body.look);
          setSavedHang(body.hang);
          // The page may have been drawn before the look last changed: the room is set to the look that is saved, and hung as is saved.
          show(body.look, body.hang);
        } else if (body.code === "forbidden" && store && !hasSessionCookie(document.cookie)) {
          // A pass that is no longer one (ended, or the access with it): the note goes, and the chip can start another.
          forgetEditPass(store);
          window.dispatchEvent(new Event(STAFF_EVENT));
        }
      })
      .catch(() => {});
    return () => controller.abort();
  }, [staff, store, page, block, market]);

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
          {SHOWROOM_PANEL_CSS}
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
  const dirty = answer?.ok === true && (!sameLook(look, saved) || hangKey(hang) !== hangKey(savedHang));
  const setLook = (next: ShowroomLook) => {
    const clean = kept(next);
    // Another way to hang the works hangs them all anew.
    const anew = hungAnew(clean, { look, hang }, letGo);
    if (anew) {
      rehang(anew.hang, clean);
      setLetGo(anew.letGo);
    }
    setAsked(null);
    setLookState(clean);
    setNotice(null);
    wear(clean);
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
        body: JSON.stringify({ store, page, block, rev, look, hang }),
      });
      const body = (await response.json().catch(() => null)) as Saved | null;
      if (body?.ok) {
        setSaved(body.look);
        setRev(body.rev);
        setLookState(body.look);
        wear(body.look);
        setSavedHang(body.hang);
        rehang(body.hang);
        setLetGo(null);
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
  const named = <K extends "mood" | "bench" | "walls" | "ceiling" | "ceilingTint" | "skylight" | "roof" | "floor" | "floorTint" | "frames" | "surface" | "canvasEdge" | "plaques" | "hanging" | "passage" | "season" | "outside", U extends string>(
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
  const hanging = named("hanging", "even");
  const room = showroomRoomOf(look);
  const walls = look.walls ?? "chalk";
  const wallPaint = STILL_WALLS[walls];
  const ceiling = look.ceiling ?? "white";
  const ceilingPaint = ceiling === "mirror" ? null : SHOWROOM_AS_IT_COMES.ceilings[ceiling];
  const floor = look.floor ?? "concrete";
  const floorTone = STILL_FLOORS[floor];
  const usual = SHOWROOM_AS_IT_COMES;
  // A second room's own glass is offered while the works fill two rooms (the room is open: it knows how many hang).
  const twoRooms = !scene || showroomPassage(look, scene.works.length) !== "none";
  // What the photoreal look (D1080) says for itself: how the light stands. Saved and not there: it is being worked out.
  const photoSays =
    look.photo !== true
      ? "off"
      : light === "on" || light === "failed" || light === "weak"
        ? light
        : light === "waiting" || light === "coming"
          ? "working"
          : dirty
            ? "save"
            : light === "other"
              ? "other"
              : "working";
  // A canvas's sides (D1076) are a choice while a work hangs without a frame: every work in a room without frames, else a product that
  // comes unframed (the open room knows), or one that suits no frame. One already made stays in reach.
  const canvasHangs = look.frames === "canvas" || look.frames === "suited" || look.canvasEdge !== undefined || !scene || scene.works.some((work) => work.bare);

  return (
    <>
      <style href="kf-showroom-customise" precedence="medium">
        {SHOWROOM_PANEL_CSS}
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
                {scene && (
                  <Choices
                    quiet
                    legend={w.hang.views}
                    name="view"
                    options={[
                      { value: "room" as const, label: w.hang.room },
                      { value: "works" as const, label: w.hang.works },
                    ]}
                    value={view}
                    onChange={setView}
                  />
                )}
                {scene && view === "works" ? (
                  <ShowroomArrange
                    scene={scene}
                    hang={hang}
                    inGroups={look.hanging === "groups"}
                    words={w.hang}
                    onHang={(next) => {
                      setHangState(next);
                      if (next) setLetGo(null);
                      setAsked(null);
                      setNotice(null);
                      onHang(next);
                    }}
                  />
                ) : (
                  <>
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
                    if (key !== "own") setLook(startFrom(key, look, hang));
                  }}
                />
                <Choices legend={w.light} name="mood" options={SHOWROOM_MOODS.map((value) => ({ value, label: w.moods[value] }))} {...named("mood", "daylight")} />
                <div className="kfsc-set">
                  <Check label={w.photo} name="photo" checked={look.photo === true} onChange={(on) => change({ photo: on ? true : undefined })} />
                  <PhotoNote key={photoSays} notes={w.photoNotes} says={photoSays} onAnyway={onLightAnyway} />
                </div>
                {/* Only the photoreal look draws it, so it is offered with that. */}
                {look.photo && (
                  <>
                    <Choices legend={w.bench} name="bench" options={SHOWROOM_BENCHES.map((value) => ({ value, label: w.benches[value] }))} {...named("bench", "none")} />
                    <p>{w.benchHint}</p>
                  </>
                )}

                <Part name="walls" title={w.walls}>
                  {/* A paint is a colour to start from: choosing one takes the person's own colour away. */}
                  <Choices quiet legend={w.walls} name="walls" options={SHOWROOM_WALLS.map((value) => ({ value, label: w.wallKinds[value], picture: <Dot colour={STILL_WALLS[value]} /> }))} {...named("walls", "chalk", { wallColour: undefined })} />
                  <Colour label={fillWords(w.ownColour, { part: w.walls })} name="wallColour" value={look.wallColour} usual={wallPaint} reset={w.live.reset} onChange={(wallColour) => change({ wallColour })} />
                  <Share label={fillWords(w.shine, { part: w.walls })} name="wallShine" value={look.wallShine} usual={usual.wall.shine} onChange={(wallShine) => change({ wallShine })} />
                  <Share label={fillWords(w.grain, { part: w.walls })} name="wallGrain" value={look.wallGrain} usual={usual.wall.grain} onChange={(wallGrain) => change({ wallGrain })} />
                  {/* What the walls have been through, down to none as if painted this morning: the photoreal look alone shows it. */}
                  {look.photo ? <Share label={w.worn} name="worn" value={look.worn} usual={usual.worn} onChange={(worn) => change({ worn })} /> : null}
                  {/* The service door, the beam and the small things a real gallery has: that look alone draws them. */}
                  {look.photo ? (
                    <>
                      <Check label={w.building} name="building" checked={look.building !== false} onChange={(on) => change({ building: on ? undefined : false })} />
                      <p>{w.buildingHint}</p>
                    </>
                  ) : null}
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
                  <Choices legend={w.skylight} name="skylight" options={SHOWROOM_SKYLIGHTS.map((value) => ({ value, label: w.skylights[value] }))} {...named("skylight", "clear")} />
                  <Choices legend={w.roof} name="roof" options={SHOWROOM_ROOFS.map((value) => ({ value, label: w.roofs[value] }))} {...named("roof", "large")} />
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
                  {look.frames === "suited" && <p>{w.framesHint}</p>}
                  {/* A canvas without a frame has no glass to choose (D1074). */}
                  {look.frames !== "canvas" && (
                    <>
                      <Choices legend={w.surface} name="surface" options={SHOWROOM_SURFACES.map((value) => ({ value, label: w.surfaces[value] }))} {...named("surface", "suits")} />
                      <p>{w.surfaceHint}</p>
                    </>
                  )}
                  {canvasHangs && (
                    <Choices legend={w.canvasEdge} name="canvasEdge" options={SHOWROOM_CANVAS_EDGES.map((value) => ({ value, label: w.canvasEdges[value] }))} {...named("canvasEdge", "picture")} />
                  )}
                  {/* How the room hangs them (D1080). In groups every plaque hangs under its work, so there is no place left to choose for it. */}
                  <Choices
                    legend={w.hanging}
                    name="hanging"
                    options={SHOWROOM_HANGINGS.map((value) => ({ value, label: w.hangingNames[value] }))}
                    value={asked ?? hanging.value}
                    onChange={(value) => (value === hanging.value ? setAsked(null) : hang ? setAsked(value) : hanging.onChange(value))}
                  />
                  {asked ? (
                    <>
                      <p role="alert" style={{ color: "var(--kfs-ink)" }}>
                        {w.hangingAsk}
                      </p>
                      <div className="kfsc-row">
                        <button type="button" className="kfsc-btn" data-main="" data-setting="hangingAnew" onClick={() => hanging.onChange(asked)}>
                          {w.hangingAnew}
                        </button>
                        <button type="button" className="kfsc-text" data-setting="hangingKeep" onClick={() => setAsked(null)}>
                          {w.hangingKeep}
                        </button>
                      </div>
                    </>
                  ) : (
                    <p>
                      {w.hangingHints[hanging.value]}
                      {letGo && ` ${w.hangingBack}`}
                    </p>
                  )}
                  {/* Where the plaques hang (D1077): under the works, those that belong together can hang close. */}
                  {look.hanging !== "groups" && (
                    <>
                      <Choices legend={w.plaques} name="plaques" options={SHOWROOM_PLAQUES.map((value) => ({ value, label: w.plaqueNames[value] }))} {...named("plaques", "beside")} />
                      <p>{w.plaquesHint}</p>
                    </>
                  )}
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

                <Part name="windows" title={w.windows}>
                  <p>{w.windowsHint}</p>
                  {/* Each room's own glass (D1070): the second room's is offered while the works fill two rooms. */}
                  {SHOWROOM_GLASS_BY_ROOM.slice(0, twoRooms ? 2 : 1).map((glasses, n) => (
                    <fieldset key={glasses[0]} className="kfsc-set" data-glass-room={n + 1}>
                      {twoRooms && <legend>{n === 0 ? w.glass.first : w.glass.second}</legend>}
                      {glasses.map((glass) => (
                        <Check key={glass} label={w.glass[glass]} name={glass} checked={look[glass] === true} onChange={(on) => setLook(withGlass(look, glass, on))} />
                      ))}
                    </fieldset>
                  ))}
                  {/* The photoreal look alone shows a photograph (D1080), and that has a season of its own: the one chosen for the drawn garden is kept meanwhile. */}
                  {SHOWROOM_GLASS.some((glass) => look[glass]) && (
                    <>
                      {look.photo && <Choices legend={w.outside} name="outside" options={SHOWROOM_OUTSIDES.map((value) => ({ value, label: w.outsides[value] }))} {...named("outside", SHOWROOM_OUTSIDE_USUAL)} />}
                      <p>{look.photo ? w.outsideHint : w.outsideOff}</p>
                    </>
                  )}
                  {SHOWROOM_GLASS.some((glass) => look[glass]) && !photographedOutside(look) && (
                    <Choices legend={w.season} name="season" options={SHOWROOM_SEASONS.map((value) => ({ value, label: w.seasons[value] }))} {...named("season", "summer")} />
                  )}
                  {/* Blinds hang at a window wall, and the corner windows have their own (D1072): each offered with its glass and turned by itself. */}
                  {hasWindowWall(look) && <Check label={w.blindsOn} name="blinds" checked={look.blinds === "vertical"} onChange={(on) => setLook(withBlinds(look, "blinds", on))} />}
                  {hasWindowWall(look) && look.blinds === "vertical" && (
                    <Share label={w.blindTurn} name="blindTurn" value={look.blindTurn} usual={usual.blinds.turn} step={1} onChange={(blindTurn) => change({ blindTurn })} />
                  )}
                  {hasCornerWindow(look) && (
                    <Check label={w.cornerBlindsOn} name="cornerBlinds" checked={look.cornerBlinds === "vertical"} onChange={(on) => setLook(withBlinds(look, "cornerBlinds", on))} />
                  )}
                  {hasCornerWindow(look) && look.cornerBlinds === "vertical" && (
                    <Share label={w.cornerBlindTurn} name="cornerBlindTurn" value={look.cornerBlindTurn} usual={usual.blinds.turn} step={1} onChange={(cornerBlindTurn) => change({ cornerBlindTurn })} />
                  )}
                  {/* One cloth for every row that hangs. */}
                  {blindsHang(look) && (
                    <>
                      <Colour label={fillWords(w.ownColour, { part: w.blinds })} name="blindColour" value={look.blindColour} usual={usual.blinds.colour} reset={w.live.reset} onChange={(blindColour) => change({ blindColour })} />
                      <Share label={w.blindSheer} name="blindSheer" value={look.blindSheer} usual={usual.blinds.sheer} onChange={(blindSheer) => change({ blindSheer })} />
                    </>
                  )}
                </Part>

                <Part name="passage" title={w.passage}>
                  <Choices quiet legend={w.passage} name="passage" options={(["auto", ...SHOWROOM_PASSAGES] as const).map((value) => ({ value, label: w.passages[value] }))} {...named("passage", "auto")} />
                  <p>{w.passageHint}</p>
                </Part>

                {room !== "gallery" && (
                  <div>
                    <button type="button" className="kfsc-text" data-setting="asItComes" onClick={() => setLook(startFrom("gallery", look, hang))}>
                      {w.asItComes}
                    </button>
                  </div>
                )}
                <p>{w.live.builder}</p>
                  </>
                )}
              </div>
              <div className="kfsc-foot">
                <p className="kfsc-note" role="status" data-kind={notice?.kind}>
                  {notice?.text ?? ""}
                </p>
                <button
                  type="button"
                  className="kfsc-btn"
                  disabled={!dirty || busy}
                  onClick={() => {
                    setLook(saved);
                    rehang(savedHang);
                    setLetGo(null);
                  }}
                >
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
