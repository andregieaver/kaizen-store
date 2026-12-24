// How a visitor moves through the room (D1080): how long a step, a walk and a turn take, how their speed comes and goes, what is left of it
// in whoever is sent elsewhere halfway, how the look comes to rest after the finger that turned it, and what closing in turns it to. Plain numbers, no three.js.

/** Metres a second in the middle of a walk. In a gallery people take 1 to 1.4: this is brisk, and calm still. */
const TOP = 2.3;
/** Radians a second in the middle of a turn: a wide screen's lens shows seventy degrees across, and the room would rush by in a quicker one. */
const TURN = 1.75;
/** Milliseconds to get up to speed, and as many to stop. */
const RAMP = 800;
/** No walk takes longer than this, in milliseconds: a longer way is gone faster. */
const LONGEST = 6000;
/** How long the look goes on after the finger that turned it, in milliseconds. */
export const COAST = 300;

/** The milliseconds it takes to go so many metres and to turn by so many radians on the way. */
export const timeFor = (metres: number, turn: number): number => Math.min(LONGEST, RAMP + 1000 * Math.max(metres / TOP, turn / TURN));

/** What a speed that rises gently from nothing to one has covered after the share `u` of its time. */
const rising = (u: number) => u * u * u * (1 - u / 2);
/** The share of the way that is behind the visitor after the share `t` of its time: up to speed, steady, and slowing down. */
export function stride(t: number, time: number): number {
  const ramp = Math.min(0.5, RAMP / time);
  if (t < ramp) return (ramp * rising(t / ramp)) / (1 - ramp);
  if (t > 1 - ramp) return 1 - (ramp * rising((1 - t) / ramp)) / (1 - ramp);
  return (t - ramp / 2) / (1 - ramp);
}

/**
 * How far somebody who was moving when they were sent elsewhere is still carried that way so many milliseconds later, for a speed of one: it
 * ebbs away while the new walk, which takes `time`, comes up to speed, so that nothing stops dead and starts again.
 */
export function carried(ms: number, time: number): number {
  const ebb = Math.min(RAMP, time);
  return ms > 0 && ms < ebb ? ms * (1 - ms / ebb) ** 2 : 0;
}

/** The share of its last bit the look has turned at the share `t` of `COAST`: at first as fast as the finger that let go, three times that bit in the time, then coming to rest. */
export const coasting = (t: number): number => 1 - (1 - t) ** 3;

/** The steepest a finger turns the look up or down. */
export const STEEPEST = 1.05;
/** So many times larger a pinch or the wheel makes the picture at most. */
const CLOSEST = 4;
/**
 * The look with another `zoom`, turned so that what lies (x, y) points off the middle of the picture stays there: who closes in on a work means that one, wherever in the
 * picture it hangs. About the middle, whoever has just come in, and looks up a little, closed in on the wall over the works. `fov`: the lens at a zoom of one, in degrees.
 */
export function closer(eye: { yaw: number; pitch: number; zoom: number }, view: { h: number; fov: number }, x: number, y: number, zoom: number): { yaw: number; pitch: number; zoom: number } {
  const next = Math.min(CLOSEST, Math.max(1, zoom));
  const point = Math.tan((view.fov * Math.PI) / 360) / (view.h / 2);
  const turn = (off: number) => Math.atan((off * point) / eye.zoom) - Math.atan((off * point) / next);
  return { yaw: eye.yaw - turn(x), pitch: Math.min(STEEPEST, Math.max(-STEEPEST, eye.pitch - turn(y))), zoom: next };
}
