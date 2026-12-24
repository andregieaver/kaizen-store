"use client";

import { useEffect, useEffectEvent, useId, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import { createPortal } from "react-dom";

import { fillWords } from "@/lib/showroom";
import { cornersOf, hangingOf, hangRoom, onPlane, onWall, quadMatrix, runOf, scaleLimits, scalesOf, startOf, wallAt, type ArrangeScene, type WallPlace } from "@/lib/showroom-arrange";
import type { ShowroomHanging, ShowroomHung } from "@/lib/showroom-choices";
import type { ShowroomLiveWords } from "@/lib/showroom-live-words";
import { floorAt, handWall, HANGING, sees, workAt, type HangingRun } from "@/lib/showroom/hanging";

/**
 * Hanging a showroom's works by hand (D1068), in an open room: a work is dragged along its wall or onto another, and made larger or
 * smaller by a corner, directly on the wall; under it the same as fields (the work, its size, its wall and its exact place), which is
 * how a keyboard does it. While it is drawn, a press on a work moves that work; a press anywhere else is the room's own (looking
 * around, walking). The first change hangs every work shown where it hangs now (`hangingOf`), so what is seen is what is kept, and
 * *Hang them all evenly again* (*in groups again*, D1080) gives the hanging back to the room.
 *
 * It only says what the hanging is (`onHang`); who keeps it (the live site's Customise, the page builder) is its owner's to say. The
 * room is set before `onHang` is called, and the hanging handed over is read back from the room, so works that made room for the one
 * moved are kept where they went. Fetched with its owner, never by a visitor's room.
 */

export type ShowroomArrangeProps = {
  scene: ArrangeScene;
  /** The works as they hang by hand now; null while the room hangs them. */
  hang: ShowroomHanging | null;
  onHang: (hang: ShowroomHanging | null) => void;
  /** The room hangs works in groups (D1080), so that is how it hangs them all again. */
  inGroups?: boolean;
  words: ShowroomLiveWords["hang"];
};

/** A press that became a move of a work, or a pull at one of its corners. */
type Drag = {
  kind: "move" | "size";
  pointer: number;
  index: number;
  startX: number;
  startY: number;
  moved: boolean;
  /** The work's size on the wall, frame and all, as the drag began. */
  w: number;
  h: number;
  /** A move: where on the work it was taken, from its middle. */
  grab: { s: number; y: number };
  /** A pull at a corner: the work's middle, how far from it the corner was taken, its size then, and how small and large it may be. */
  centre: WallPlace;
  reach: number;
  scale: number;
  limits: { min: number; max: number };
  /** The wall it is over, and where it would hang if it were let go now, at `ratio` times the size it had. */
  run: HangingRun;
  at: (WallPlace & { ratio: number }) | null;
};

/** How wide the picture that follows the finger is laid out, in points, before it is laid on the wall. */
const GHOST = 320;
/** A work this small on the screen shows no corners to pull: they would cover it. */
const CORNERS_FROM = 56;

const CSS = `
.kfsa{position:fixed;inset:0;z-index:3;overflow:hidden;pointer-events:none}
.kfsa svg{position:absolute;inset:0;width:100%;height:100%}
.kfsa polygon{fill:rgba(241,201,168,.1);stroke:#f1c9a8;stroke-width:2;stroke-linejoin:round}
.kfsa-ghost{position:absolute;left:0;top:0;width:${GHOST}px;transform-origin:0 0;background:#2a2622 center/cover no-repeat;opacity:.9;outline:4px solid #f1c9a8;will-change:transform}
.kfsa-corner{position:absolute;left:0;top:0;width:44px;height:44px;margin:-22px 0 0 -22px;pointer-events:auto;touch-action:none;cursor:nwse-resize}
.kfsa-corner[data-corner="1"],.kfsa-corner[data-corner="3"]{cursor:nesw-resize}
.kfsa-corner::after{content:"";position:absolute;inset:13px;border:2px solid #1c1916;border-radius:999px;background:#f1c9a8;box-shadow:0 1px 5px rgba(0,0,0,.55)}
.kfsa [hidden]{display:none}
.kfsa-field{display:flex;flex-direction:column;gap:.3rem;min-width:0}
.kfsa-field select,.kfsa-field input[type=number]{width:100%;min-height:40px;padding:.35rem .6rem;border:1px solid var(--kfs-line);border-radius:10px;background:rgba(239,232,221,.06);color:var(--kfs-ink);font:inherit;font-size:.9rem}
.kfsa-field select option{color:#1c1916;background:#fff}
.kfsa-said{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap}
`;

const tenth = (value: number) => Math.round(value * 10) / 10;
const within = (value: number, low: number, high: number) => Math.min(high, Math.max(low, value));

export function ShowroomArrange({ scene, hang, onHang, inGroups, words }: ShowroomArrangeProps) {
  const { room, stage, works } = scene;
  const fieldId = useId();
  // The work the visitor stood before as the tool opened is the one it starts with.
  const [chosen, setChosen] = useState<string | null>(() => {
    const before = room.focused();
    return before === null ? null : (works[before]?.id ?? null);
  });
  const [said, setSaid] = useState("");
  // A size as its slider is being pulled: the room follows a moment after the hand stops.
  const [pulled, setPulled] = useState<{ id: string; percent: number } | null>(null);
  const later = useRef(0);
  const overlay = useRef<HTMLDivElement>(null);
  const outline = useRef<SVGPolygonElement>(null);
  const ghost = useRef<HTMLDivElement>(null);
  const corners = useRef<(HTMLSpanElement | null)[]>([]);
  const drag = useRef<Drag | null>(null);
  const drawn = useRef({ outline: "", ghost: "", corners: "" });
  // The walks to a chosen work that are still on their way.
  const [walks, setWalks] = useState(0);

  const ids = works.map((work) => work.id);
  const index = chosen === null ? -1 : ids.indexOf(chosen);
  const plan = room.plan();
  const placed = index >= 0 ? plan?.placements[index] : undefined;
  const run = plan && placed ? runOf(plan, placed) : undefined;
  const scale = chosen !== null && hang && Object.hasOwn(hang.works, chosen) ? (hang.works[chosen].scale ?? 1) : 1;
  const own = index >= 0 ? room.workAtIndex(index) : undefined;
  const limits = plan && run && own ? scaleLimits(own.width / scale, own.height / scale, run, plan.rooms[run.room]?.h ?? 3.6, plan.hand) : null;

  const wallName = (wall: HangingRun) => (wall.room === 1 ? fillWords(words.second, { wall: words.walls[handWall(wall)] }) : words.walls[handWall(wall)]);

  /**
   * Stands in the middle of a work's room, looking at it: far enough to see its wall and what hangs beside it, and a fixed place to
   * watch from while it is moved and resized (standing right before a work, the room would step back as the work grew).
   */
  const walkBack = (at: number): Promise<void> | null => {
    const made = room.plan();
    const work = made?.placements[at];
    const home = work && made?.rooms[work.room];
    if (!work || !home) return null;
    const [dx, dz] = [work.x - home.cx, work.z - home.cz];
    return room.stand({ x: home.cx, z: home.cz, yaw: Math.atan2(-dx, -dz), pitch: Math.atan2(work.y - HANGING.eyeHeight, Math.hypot(dx, dz)) });
  };
  /** The same for a work that was just chosen or changed: the overlay says while the room walks there (`data-walking`). */
  const standBack = (at: number) => {
    const walk = walkBack(at);
    if (!walk) return;
    setWalks((n) => n + 1);
    void walk.then(() => setWalks((n) => n - 1));
  };
  const opened = useEffectEvent(() => {
    const before = room.focused();
    if (before !== null) void walkBack(before);
  });
  useEffect(() => opened(), []);

  /** The room hung as `next` says, and the hanging as the room then has it. */
  const put = (next: ShowroomHanging | null, about: string | null) => {
    hangRoom(scene, next);
    const made = room.plan();
    const settled = next && made ? hangingOf(made, ids, scalesOf(next, ids), next) : null;
    onHang(settled);
    const at = about !== null ? ids.indexOf(about) : -1;
    const now = at >= 0 ? made?.placements[at] : undefined;
    const wall = made && now && runOf(made, now);
    if (!settled || !wall || about === null) {
      setSaid("");
      return;
    }
    const size = Math.round((Object.hasOwn(settled.works, about) ? (settled.works[about].scale ?? 1) : 1) * 100);
    setSaid(fillWords(words.said, { title: works[at].title, wall: wallName(wall), size }));
  };

  /**
   * One work's place or size changed: every work shown is hung where it hangs now, and this one as asked. `walk`: the room then turns
   * to it, for a place that was typed and not dragged, which may be on a wall out of sight.
   */
  const change = (id: string, patch: Partial<ShowroomHung>, walk = false) => {
    const made = room.plan();
    if (!made) return;
    const base = hangingOf(made, ids, scalesOf(hang, ids), hang ?? startOf(room, ids.length));
    const one: ShowroomHung = { ...base.works[id], ...patch };
    if (one.scale === undefined || one.scale === 1) delete one.scale;
    put({ ...base, works: { ...base.works, [id]: one } }, id);
    if (walk) standBack(ids.indexOf(id));
  };

  // ------------------------------------------------------------------ on the wall

  const press = useEffectEvent((event: PointerEvent) => {
    if (drag.current) {
      // Another finger while a work is held: the room does not get it either.
      event.stopPropagation();
      return;
    }
    if (event.target !== stage || !event.isPrimary || event.button !== 0) return;
    const made = room.plan();
    const ray = room.rayAt(event.clientX, event.clientY);
    if (!made || !ray) return;
    const hit = workAt(made, ray.origin, ray.direction);
    const floor = floorAt(made, ray.origin, ray.direction);
    if (!hit || (floor && floor.t <= hit.t)) return;
    const work = made.placements[hit.index];
    const wall = work && runOf(made, work);
    if (!work || !wall) return;
    // A press on a work is this tool's: the room neither looks around nor walks up to it.
    event.stopPropagation();
    const on = onPlane(wall, ray.origin, ray.direction);
    drag.current = {
      kind: "move",
      pointer: event.pointerId,
      index: hit.index,
      startX: event.clientX,
      startY: event.clientY,
      moved: false,
      w: work.w,
      h: work.h,
      grab: on ? { s: on.s - work.s, y: on.y - work.y } : { s: 0, y: 0 },
      centre: { s: work.s, y: work.y },
      reach: 1,
      scale: 1,
      limits: { min: 1, max: 1 },
      run: wall,
      at: null,
    };
    if (ghost.current) ghost.current.style.backgroundImage = `url(${JSON.stringify(works[hit.index]?.picture ?? "")})`;
    try {
      stage.setPointerCapture(event.pointerId);
    } catch {
      // A pointer that is already gone: the drag ends with its next event.
    }
  });

  /** A corner of the chosen work is taken: pulling it away from the work's middle makes the work larger. */
  const grip = (event: ReactPointerEvent<HTMLSpanElement>) => {
    if (drag.current || !plan || !placed || !run || !limits || !event.isPrimary || event.button !== 0) return;
    const ray = room.rayAt(event.clientX, event.clientY);
    const on = ray && onPlane(run, ray.origin, ray.direction);
    const reach = on ? Math.hypot(on.s - placed.s, on.y - placed.y) : 0;
    if (!(reach > 0.02)) return;
    event.preventDefault();
    event.stopPropagation();
    drag.current = {
      kind: "size",
      pointer: event.pointerId,
      index,
      startX: event.clientX,
      startY: event.clientY,
      moved: false,
      w: placed.w,
      h: placed.h,
      grab: { s: 0, y: 0 },
      centre: { s: placed.s, y: placed.y },
      reach,
      scale,
      limits,
      run,
      at: null,
    };
    if (ghost.current) ghost.current.style.backgroundImage = `url(${JSON.stringify(works[index]?.picture ?? "")})`;
    try {
      event.currentTarget.setPointerCapture(event.pointerId);
    } catch {
      // As above.
    }
  };

  const move = useEffectEvent((event: PointerEvent) => {
    const now = drag.current;
    if (!now || event.pointerId !== now.pointer) return;
    event.stopPropagation();
    if (!now.moved && Math.hypot(event.clientX - now.startX, event.clientY - now.startY) < 6) return;
    now.moved = true;
    const made = room.plan();
    const ray = room.rayAt(event.clientX, event.clientY);
    if (!made || !ray) return;
    if (now.kind === "size") {
      const on = onPlane(now.run, ray.origin, ray.direction);
      if (!on) return;
      const asked = (now.scale * Math.hypot(on.s - now.centre.s, on.y - now.centre.y)) / now.reach;
      now.at = { ...now.centre, ratio: within(asked, now.limits.min, now.limits.max) / now.scale };
      return;
    }
    // Over a wall that takes works it goes to that wall; anywhere else it follows along the wall it is on.
    const over = wallAt(made, ray.origin, ray.direction);
    const wall = over?.run ?? now.run;
    const on = over ?? onPlane(wall, ray.origin, ray.direction);
    if (!on) return;
    now.run = wall;
    now.at = { ...onWall(wall, made.rooms[wall.room]?.h ?? 3.6, now.w, now.h, { s: on.s - now.grab.s, y: on.y - now.grab.y }, made.hand), ratio: 1 };
  });

  const lift = useEffectEvent((event: PointerEvent) => {
    const now = drag.current;
    if (!now || event.pointerId !== now.pointer) return;
    event.stopPropagation();
    drag.current = null;
    const id = ids[now.index];
    if (id === undefined) return;
    setChosen(id);
    // A press that never moved chooses the work; one that was taken away by the browser changes nothing.
    if (event.type !== "pointerup" || !now.moved || !now.at) return;
    if (now.kind === "size") change(id, { scale: Math.round(now.scale * now.at.ratio * 1000) / 1000 });
    else change(id, { at: { room: now.run.room === 1 ? 1 : 0, wall: handWall(now.run), x: tenth((now.at.s - now.run.length / 2) * 100), y: tenth(now.at.y * 100) } });
  });

  /** Escape lets a work that is held go back where it was. */
  const key = useEffectEvent((event: KeyboardEvent) => {
    if (event.key !== "Escape" || !drag.current) return;
    event.preventDefault();
    event.stopPropagation();
    drag.current = null;
  });

  useEffect(() => {
    const layer = stage.parentElement;
    if (!layer) return;
    const down = (event: PointerEvent) => press(event);
    const moved = (event: PointerEvent) => move(event);
    const up = (event: PointerEvent) => lift(event);
    const pressed = (event: KeyboardEvent) => key(event);
    // Before the room's own listeners on its canvas, so a work that is held is not also a look around.
    layer.addEventListener("pointerdown", down, true);
    window.addEventListener("pointermove", moved, true);
    window.addEventListener("pointerup", up, true);
    window.addEventListener("pointercancel", up, true);
    window.addEventListener("keydown", pressed, true);
    return () => {
      layer.removeEventListener("pointerdown", down, true);
      window.removeEventListener("pointermove", moved, true);
      window.removeEventListener("pointerup", up, true);
      window.removeEventListener("pointercancel", up, true);
      window.removeEventListener("keydown", pressed, true);
      drag.current = null;
    };
  }, [stage]);

  // The chosen work's outline and corners, and the picture that follows the finger, are laid on the wall as it is seen now: the visitor
  // may be looking around, so they are placed again with every picture the screen draws, and written only when they moved.
  const draw = useEffectEvent(() => {
    const [box, lines, shade] = [overlay.current?.getBoundingClientRect(), outline.current, ghost.current];
    const made = room.plan();
    if (!box || !lines || !shade || !made) return;
    const onScreen = (wall: HangingRun, place: WallPlace, w: number, h: number) => {
      const points = cornersOf(wall, place, w, h).map((corner) => room.screenOf(corner));
      return points.every((point) => point !== null) ? points.map((point) => ({ x: point!.x - box.left, y: point!.y - box.top })) : null;
    };
    const now = drag.current;
    // The picture under the finger.
    let ghostNow = "";
    if (now?.moved && now.at) {
      const [w, h] = [now.w * now.at.ratio, now.h * now.at.ratio];
      const points = onScreen(now.run, now.at, w, h);
      const matrix = points && quadMatrix(GHOST, (GHOST * h) / w, points);
      if (matrix) ghostNow = `${Math.round((GHOST * h) / w)}|${matrix}`;
    }
    if (ghostNow !== drawn.current.ghost) {
      drawn.current.ghost = ghostNow;
      shade.hidden = ghostNow === "";
      if (ghostNow) {
        const [high, matrix] = ghostNow.split("|");
        shade.style.height = `${high}px`;
        shade.style.transform = matrix;
      }
    }
    // The chosen work, where it can be seen from here and nothing is being held.
    let points: { x: number; y: number }[] | null = null;
    const work = !now?.moved && index >= 0 ? made.placements[index] : undefined;
    const wall = work && runOf(made, work);
    if (work && wall) {
      const eye = room.rayAt(box.left + box.width / 2, box.top + box.height / 2)?.origin;
      const face = { x: work.x + work.nx * 0.05, y: work.y, z: work.z + work.nz * 0.05 };
      if (eye && sees(made, eye, face)) points = onScreen(wall, work, work.w, work.h);
    }
    const outlineNow = points ? points.map((point) => `${point.x.toFixed(1)},${point.y.toFixed(1)}`).join(" ") : "";
    if (outlineNow !== drawn.current.outline) {
      drawn.current.outline = outlineNow;
      lines.setAttribute("points", outlineNow);
      lines.style.display = outlineNow ? "" : "none";
    }
    const side = points ? Math.min(...points.map((point, n) => Math.hypot(point.x - points![(n + 1) % 4].x, point.y - points![(n + 1) % 4].y))) : 0;
    const cornersNow = points && side >= CORNERS_FROM ? outlineNow : "";
    if (cornersNow !== drawn.current.corners) {
      drawn.current.corners = cornersNow;
      corners.current.forEach((corner, n) => {
        if (!corner) return;
        corner.hidden = cornersNow === "";
        if (cornersNow && points) corner.style.transform = `translate(${points[n].x.toFixed(1)}px,${points[n].y.toFixed(1)}px)`;
      });
    }
  });
  useEffect(() => {
    let frame = 0;
    const tick = () => {
      draw();
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, []);

  useEffect(() => () => window.clearTimeout(later.current), []);

  // ------------------------------------------------------------------ as fields

  const percent = pulled && pulled.id === chosen ? pulled.percent : Math.round(scale * 100);
  const least = limits ? Math.ceil(limits.min * 100) : 25;
  const most = limits ? Math.max(least, Math.floor(limits.max * 100)) : 400;
  const resize = (id: string, next: number) => {
    setPulled({ id, percent: next });
    window.clearTimeout(later.current);
    later.current = window.setTimeout(() => {
      setPulled(null);
      change(id, { scale: next / 100 });
    }, 180);
  };
  const walls = plan?.runs ?? [];
  const along = placed && run ? Math.round((placed.s - run.length / 2) * 100) : 0;
  const high = placed ? Math.round(placed.y * 100) : 0;
  /**
   * A number typed into a field, said when the field is left or Enter is pressed: nothing while it is no number. `exact` is where the work hangs,
   * which the field shows without its millimetres: Enter means the number that stands there.
   */
  const typed = (exact: number, commit: (value: number) => void) => ({
    onBlur: (event: { currentTarget: HTMLInputElement }) => {
      const value = Number(event.currentTarget.value);
      if (event.currentTarget.value.trim() !== "" && Number.isFinite(value) && value !== Number(event.currentTarget.defaultValue)) commit(value);
    },
    onKeyDown: (event: { key: string; currentTarget: HTMLInputElement }) => {
      if (event.key !== "Enter") return;
      const { value, defaultValue } = event.currentTarget;
      if (value === defaultValue && Number(value) !== exact) commit(Number(value));
      event.currentTarget.blur();
    },
  });

  return (
    <>
      <style href="kf-showroom-arrange" precedence="medium">
        {CSS}
      </style>
      <p>{words.intro}</p>
      <div className="kfsa-field" data-setting="work">
        <label htmlFor={`${fieldId}-work`}>{words.work}</label>
        <select
          id={`${fieldId}-work`}
          value={chosen ?? ""}
          onChange={(event) => {
            const id = event.target.value || null;
            setChosen(id);
            // The room turns to the work that is chosen here, so what is changed next is seen.
            if (id !== null) standBack(ids.indexOf(id));
          }}
        >
          <option value="">{words.none}</option>
          {works.map((work, n) => (
            <option key={work.id} value={work.id}>
              {n + 1}. {work.title}
            </option>
          ))}
        </select>
      </div>
      {chosen !== null && placed && run && (
        <>
          <div className="kfsc-slide" data-setting="scale">
            <span className="kfsc-row">
              <label htmlFor={`${fieldId}-size`}>{words.size}</label>
              <span className="kfsc-colour">
                {scale !== 1 && (
                  <button type="button" className="kfsc-text" onClick={() => change(chosen, { scale: 1 })}>
                    {words.ownSize}
                  </button>
                )}
                <span data-value="" aria-hidden="true">
                  {percent} %
                </span>
              </span>
            </span>
            <input id={`${fieldId}-size`} type="range" min={least} max={most} step={1} value={within(percent, least, most)} aria-valuetext={`${percent} %`} onChange={(event) => resize(chosen, Number(event.target.value))} />
          </div>
        </>
      )}
      {hang !== null && (
        <div data-hung-by-hand="">
          <p>{words.byHand}</p>
          <button type="button" className="kfsc-text" data-setting="even" onClick={() => put(null, null)}>
            {inGroups ? words.groups : words.even}
          </button>
        </div>
      )}
      {chosen !== null && placed && run && (
        <>
          <details className="kfsc-more" data-part="exact">
            <summary>{words.exact}</summary>
            <div className="kfsc-in">
              <div className="kfsa-field" data-setting="wall">
                <label htmlFor={`${fieldId}-wall`}>{words.wall}</label>
                <select
                  id={`${fieldId}-wall`}
                  value={`${run.room}:${run.name}`}
                  onChange={(event) => {
                    const wall = walls.find((one) => `${one.room}:${one.name}` === event.target.value);
                    // In the wall's middle, or in the middle of the wall at the right of the passage.
                    if (wall) change(chosen, { at: { room: wall.room === 1 ? 1 : 0, wall: handWall(wall), x: tenth((wall.hole?.[1] ?? 0) * 50), y: tenth(placed.y * 100) } }, true);
                  }}
                >
                  {walls.map((wall) => (
                    <option key={`${wall.room}:${wall.name}`} value={`${wall.room}:${wall.name}`}>
                      {wallName(wall)}
                    </option>
                  ))}
                </select>
              </div>
              <div className="kfsa-field" data-setting="along">
                <label htmlFor={`${fieldId}-along`}>{words.along}</label>
                <input
                  key={`${chosen}:${run.room}:${run.name}:${along}`}
                  id={`${fieldId}-along`}
                  type="number"
                  inputMode="decimal"
                  step={1}
                  defaultValue={along}
                  {...typed(tenth((placed.s - run.length / 2) * 100), (x) => change(chosen, { at: { room: run.room === 1 ? 1 : 0, wall: handWall(run), x: within(x, -3000, 3000), y: tenth(placed.y * 100) } }, true))}
                />
              </div>
              <div className="kfsa-field" data-setting="height">
                <label htmlFor={`${fieldId}-height`}>{words.height}</label>
                <input
                  key={`${chosen}:${high}`}
                  id={`${fieldId}-height`}
                  type="number"
                  inputMode="decimal"
                  min={0}
                  step={1}
                  defaultValue={high}
                  {...typed(tenth(placed.y * 100), (y) => change(chosen, { at: { room: run.room === 1 ? 1 : 0, wall: handWall(run), x: tenth((placed.s - run.length / 2) * 100), y: within(y, 0, 1000) } }, true))}
                />
              </div>
            </div>
          </details>
        </>
      )}
      <p className="kfsa-said" role="status">
        {said}
      </p>
      {stage.parentElement &&
        createPortal(
          <div ref={overlay} className="kfsa" data-showroom-arrange="" data-walking={walks > 0 ? "" : undefined}>
            <svg aria-hidden="true">
              <polygon ref={outline} style={{ display: "none" }} />
            </svg>
            <div ref={ghost} className="kfsa-ghost" hidden aria-hidden="true" />
            {[0, 1, 2, 3].map((n) => (
              <span
                key={n}
                ref={(element) => {
                  corners.current[n] = element;
                }}
                className="kfsa-corner"
                data-corner={n}
                hidden
                aria-hidden="true"
                title={chosen !== null && index >= 0 ? fillWords(words.corner, { title: works[index].title }) : undefined}
                onPointerDown={grip}
              />
            ))}
          </div>,
          stage.parentElement,
        )}
    </>
  );
}
