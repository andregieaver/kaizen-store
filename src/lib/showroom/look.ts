// The room's look: what its light and its paints come to under a mood, as the colours and strengths the room's surfaces are drawn
// with. Worked out from the choices alone, and mixed from one look to the next while the room fades between them.

import * as THREE from "three";

import { CEILING_COLOUR, INK_ON_DARK, INK_ON_LIGHT, MOODS, SKYLIGHTS, TINTS, WALLS } from "./options";
import type { Look, LookValues, RoomOptions } from "./options";

const { lerp } = THREE.MathUtils;

const greyOf = (colour: THREE.Color) => colour.r * 0.2126 + colour.g * 0.7152 + colour.b * 0.0722;

// A paint in the light of a mood: dim light takes some of its colour out.
function washed(hex: string, wash: number) {
  const colour = new THREE.Color(hex);
  const grey = greyOf(colour);
  return colour.lerp(new THREE.Color(grey, grey, grey), wash);
}

// The ceiling's paint in a mood's light. The white the room's light was set by stays just as it was; any
// other colour loses to dim light what a wall's does.
function ceilingPaint(hex: string, wash: number) {
  const plain = new THREE.Color(CEILING_COLOUR);
  const plainWashed = washed(CEILING_COLOUR, wash);
  const made = washed(hex, wash);
  return made.setRGB((made.r * plain.r) / plainWashed.r, (made.g * plain.g) / plainWashed.g, (made.b * plain.b) / plainWashed.b);
}

export function lookOf(options: RoomOptions): Look {
  const mood = MOODS[options.mood];
  const preset = WALLS[options.walls];
  const mirrored = options.ceiling === "mirror";
  const roofGlass = SKYLIGHTS[options.skylight];
  // The lettering is the paint's own while the wall is that paint; on any other colour it is whichever reads.
  const ink = options.wallColour === preset.colour ? preset.ink : greyOf(new THREE.Color(options.wallColour)) < 0.3 ? INK_ON_DARK : INK_ON_LIGHT;
  return {
    sky: new THREE.Color(mood.sky),
    ground: new THREE.Color(mood.ground),
    // Tinted glass in the roof leaves the room a little less of the day.
    light: mood.light * lerp(1, roofGlass.room, mood.day),
    roofPass: roofGlass.pass,
    roofSun: roofGlass.sun,
    roofTone: new THREE.Color(roofGlass.tone),
    wall: washed(options.wallColour, mood.wash),
    wallPlain: washed(WALLS.chalk.colour, mood.wash), // the wall the room's own light was set by
    // Round a mirror ceiling the wells of the skylights are white plaster.
    ceiling: mirrored ? new THREE.Color(CEILING_COLOUR) : ceilingPaint(options.ceilingColour, mood.wash),
    ceilMirror: mirrored ? 1 : 0,
    ceilTint: new THREE.Color(TINTS[options.ceilingTint].colour),
    ink: new THREE.Color(ink),
    glass: new THREE.Color(mood.glass).multiplyScalar(mood.glassPower),
    glassTint: new THREE.Color(mood.glass),
    skyClear: new THREE.Color(mood.clear[0]).multiplyScalar(mood.clear[1]),
    skyCloud: new THREE.Color(mood.cloud[0]).multiplyScalar(mood.cloud[1]),
    skyLow: new THREE.Color(mood.low[0]).multiplyScalar(mood.low[1]),
    well: mood.well,
    envSky: mood.envSky,
    shadow: mood.shadow,
    glow: mood.glow,
    picture: mood.picture,
    day: mood.day,
  };
}

export function mixLooks(from: LookValues, to: LookValues, t: number): Look {
  const mixed: LookValues = {};
  for (const key of Object.keys(to)) {
    const a = from[key];
    const b = to[key];
    if (typeof b === "number") mixed[key] = lerp(a as number, b, t);
    else if (b.isColor) mixed[key] = new THREE.Color().lerpColors(a as THREE.Color, b, t);
    else mixed[key] = new THREE.Vector3().lerpVectors(a as THREE.Vector3, b, t);
  }
  return mixed as Look;
}
