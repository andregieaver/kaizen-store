// Finger, mouse and wheel on the room's canvas: a drag looks around, a pinch or the wheel zooms, a tap on a work steps up to it, a tap on
// the floor walks there, a tap on bare wall steps back, and a mouse over the floor shows where a press would lead.

import * as THREE from "three";

import { floorAt, onFloor, workAt } from "./hanging";
import type { HangingPlan } from "./hanging";
import type { AimHit, Drag, Eye } from "./options";

const { clamp, degToRad } = THREE.MathUtils;

/** The steepest a finger turns the look up or down. */
export const STEEPEST = 1.05;
/** A finger's speed as it lets go is that of its last so many milliseconds, and it had none if it rested for so many before it was lifted. */
const LAST = 60;
const RESTED = 50;
/** The milliseconds from one picture to the next. */
const PICTURE = 17;

/** So many times larger a pinch or the wheel makes the picture at most. */
const CLOSEST = 4;
/**
 * The look with another `zoom`, turned so that what lies (x, y) points off the middle of the picture stays there: who closes in on a work means that one, wherever in the
 * picture it hangs. About the middle, whoever has just come in, and looks up a little, closed in on the wall over the works.
 */
export function closer(eye: Eye, view: { h: number; fov: number }, x: number, y: number, zoom: number): Pick<Eye, "yaw" | "pitch" | "zoom"> {
  const next = clamp(zoom, 1, CLOSEST);
  const point = Math.tan(degToRad(view.fov) / 2) / (view.h / 2);
  const turn = (off: number) => Math.atan((off * point) / eye.zoom) - Math.atan((off * point) / next);
  return { yaw: eye.yaw - turn(x), pitch: clamp(eye.pitch - turn(y), -STEEPEST, STEEPEST), zoom: next };
}

/**
 * Listens on the canvas until `dispose()`. The room hands over what the visitor's hand moves (the eye, and the ring that marks a place on
 * the floor) and what a tap asks of it; `plan`, `gliding` and `flashing` are read as they stand when a finger moves.
 */
export function pointerInput(
  canvas: HTMLCanvasElement,
  room: {
    camera: THREE.PerspectiveCamera;
    eye: Eye;
    view: { h: number; fov: number };
    ringMesh: THREE.Object3D;
    ringMat: THREE.Material;
    /** The rooms as they are hung; null before the first hanging. */
    plan: () => HangingPlan | null;
    /** The visitor is being moved. */
    gliding: () => boolean;
    /** The ring is showing where a walk leads. */
    flashing: () => boolean;
    stopGlide: () => void;
    placeCamera: () => void;
    invalidate: () => void;
    focus: (index: number) => unknown;
    walkTo: (x: number, z: number) => unknown;
    stepBack: () => unknown;
    /** The finger that turned the look has let go, at this speed in radians a millisecond and at this time. */
    letGo: (yaw: number, pitch: number, start: number) => void;
  },
) {
  const { camera, eye, view, ringMesh, ringMat, stopGlide, placeCamera, invalidate, focus, walkTo, stepBack, letGo } = room;
  const ray = new THREE.Vector3();
  const touches = new Map<number, { x: number; y: number }>();
  let drag: Drag | null = null;
  let turned: { time: number; yaw: number; pitch: number }[] = []; // where the look was in the last moments of a drag
  let pinch: { apart: number; zoom: number } | null = null;

  function closeIn(clientX: number, clientY: number, zoom: number) {
    const box = canvas.getBoundingClientRect();
    Object.assign(eye, closer(eye, view, clientX - box.left - box.width / 2 - eye.ox, clientY - box.top - box.height / 2 - eye.oy, zoom));
    placeCamera();
    invalidate();
  }

  function aimAt(clientX: number, clientY: number): AimHit {
    const plan = room.plan();
    const box = canvas.getBoundingClientRect();
    camera.updateMatrixWorld();
    ray.set(((clientX - box.left) / box.width) * 2 - 1, -((clientY - box.top) / box.height) * 2 + 1, 0.5).unproject(camera).sub(camera.position).normalize();
    const work = workAt(plan!, camera.position, ray);
    const floor = floorAt(plan!, camera.position, ray);
    if (work && (!floor || work.t < floor.t)) return { work: work.index };
    if (floor) return { floor };
    return {};
  }

  function onDown(event: PointerEvent) {
    if (!room.plan()) return;
    canvas.setPointerCapture?.(event.pointerId);
    touches.set(event.pointerId, { x: event.clientX, y: event.clientY });
    if (touches.size === 1) {
      drag = { x: event.clientX, y: event.clientY, startX: event.clientX, startY: event.clientY, moved: false, time: performance.now() };
    } else if (touches.size === 2) {
      const [a, b] = [...touches.values()];
      pinch = { apart: Math.hypot(a.x - b.x, a.y - b.y), zoom: eye.zoom };
      if (drag) drag.moved = true;
      stopGlide();
    }
  }

  function onMove(event: PointerEvent) {
    if (!room.plan()) return;
    const touch = touches.get(event.pointerId);
    if (!touch) {
      if (event.pointerType === "mouse") hover(event);
      return;
    }
    touch.x = event.clientX;
    touch.y = event.clientY;
    if (pinch && touches.size >= 2) {
      const [a, b] = [...touches.values()];
      closeIn((a.x + b.x) / 2, (a.y + b.y) / 2, (pinch.zoom * Math.hypot(a.x - b.x, a.y - b.y)) / Math.max(1, pinch.apart));
      return;
    }
    if (!drag) return;
    const dx = event.clientX - drag.x;
    const dy = event.clientY - drag.y;
    drag.x = event.clientX;
    drag.y = event.clientY;
    if (!drag.moved && Math.hypot(event.clientX - drag.startX, event.clientY - drag.startY) < 7) return;
    if (!drag.moved) {
      drag.moved = true;
      stopGlide();
      canvas.style.cursor = "grabbing";
      ringMesh.visible = false;
    }
    // The room follows the finger: one screen height of dragging turns the view by its own field of view.
    const perPoint = (2 * Math.atan(Math.tan(degToRad(view.fov) / 2) / eye.zoom)) / view.h;
    eye.yaw += dx * perPoint;
    eye.pitch = clamp(eye.pitch + dy * perPoint, -STEEPEST, STEEPEST);
    turned = [...turned.filter(({ time }) => event.timeStamp - time < LAST), { time: event.timeStamp, yaw: eye.yaw, pitch: eye.pitch }];
    placeCamera();
    invalidate();
  }

  function onUp(event: PointerEvent) {
    const had = touches.delete(event.pointerId);
    if (!had || !room.plan()) return;
    if (touches.size < 2) pinch = null;
    if (touches.size > 0) {
      // One finger left after a pinch: carry on dragging from where it is.
      const [rest] = [...touches.values()];
      if (drag) Object.assign(drag, { x: rest.x, y: rest.y });
      return;
    }
    const wasTap = drag && !drag.moved && performance.now() - drag.time < 600 && event.type === "pointerup";
    const wasDrag = drag && drag.moved;
    drag = null;
    canvas.style.cursor = "";
    if (wasTap) {
      const hit = aimAt(event.clientX, event.clientY);
      if (hit.work !== undefined) focus(hit.work);
      else if (hit.floor) walkTo(hit.floor.x, hit.floor.z);
      else stepBack(); // bare wall or ceiling: away from the work, if there is one in front of the visitor
    } else if (wasDrag) {
      const [from, to] = [turned[0], turned.at(-1)];
      // Two moves with nearly the same time are no sudden rush: no speed is taken over less than a picture's time.
      const took = to && event.timeStamp - to.time < RESTED && to.time > from.time ? Math.max(PICTURE, to.time - from.time) : 0;
      // The look has stood still since the finger's last move: it goes on from there, so that no picture is without a turn, nor any with two.
      if (to && took > 0) letGo((to.yaw - from.yaw) / took, (to.pitch - from.pitch) / took, Math.max(to.time, event.timeStamp - PICTURE));
      else letGo(0, 0, event.timeStamp);
    }
    turned = [];
  }

  function hover(event: PointerEvent) {
    if (room.gliding()) return;
    const hit = aimAt(event.clientX, event.clientY);
    canvas.style.cursor = hit.work !== undefined || hit.floor ? "pointer" : "";
    const before = ringMesh.visible;
    if (hit.floor && !room.flashing()) {
      const stand = onFloor(hit.floor.x, hit.floor.z, room.plan()!);
      ringMesh.position.set(stand.x, 0.006, stand.z);
      ringMat.opacity = 0.5;
      ringMesh.visible = true;
      invalidate();
    } else if (before && !room.flashing()) {
      ringMesh.visible = false;
      invalidate();
    }
  }

  function onLeave() {
    if (ringMesh.visible && !room.flashing()) {
      ringMesh.visible = false;
      invalidate();
    }
  }

  function onWheel(event: WheelEvent) {
    if (!room.plan()) return;
    event.preventDefault();
    stopGlide();
    closeIn(event.clientX, event.clientY, eye.zoom * Math.exp(-event.deltaY * 0.0015));
  }

  canvas.addEventListener("pointerdown", onDown);
  canvas.addEventListener("pointermove", onMove);
  canvas.addEventListener("pointerup", onUp);
  canvas.addEventListener("pointercancel", onUp);
  canvas.addEventListener("pointerleave", onLeave);
  canvas.addEventListener("wheel", onWheel, { passive: false });

  return {
    /** A finger or a button is down on the canvas. */
    held: () => touches.size > 0,
    dispose() {
      canvas.removeEventListener("pointerdown", onDown);
      canvas.removeEventListener("pointermove", onMove);
      canvas.removeEventListener("pointerup", onUp);
      canvas.removeEventListener("pointercancel", onUp);
      canvas.removeEventListener("pointerleave", onLeave);
      canvas.removeEventListener("wheel", onWheel);
    },
  };
}
