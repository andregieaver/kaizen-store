// Frames that differ from work to work (D1080, "As it suits the work"): mouldings with their gilding or their stain, thin bars of aluminium, and what a floating frame has round its canvas.
// Part of `works.ts`, and only of a room's programs whose works have frames of their own (`framing.ts`). Every bar is drawn by `barSeen` there, whatever it is made of: its wood, its mitres, its
// worn edges and the light on what leans are the same joinery. Here is only what a flat bar of wood has not: how a moulding is cut, its gold, and aluminium.

import type { Make } from "../framing";
import { f } from "./words";

/** How a frame is cut, as the shader counts it. */
export const CUTS: Record<Make, number> = { plain: 0, floating: 1, moulded: 2, metal: 3 };
/** Gold leaf is laid in squares of so many metres, each a little over the one before it. */
const LEAF = 0.079;

/** What is told of a work's own frame. */
export const OWN_FRAME = /* glsl */ `
uniform vec4 uStain;                 // what it throws back, of wood beside the scan of oak, and how rough it is
uniform vec4 uCut;                   // how it is cut (CUTS); how wide the gap of a floating one is, or the gilded slip of a dark one; its own number, from 0 to 1; how far behind its face the work lies
uniform vec4 uGilt;                  // the colour that its gold or its metal mirrors in, and whether all of it is gilded
vec3 barGloss = vec3(1.0);             // how much of what a bar mirrors is seen, by its colour
float barLit = 1.0;                  // how much of the lamps' light comes past the round along its outer edge
`;

export const MOULDINGS = /* glsl */ `
// A moulding from its outer edge (t 0) to the picture (1): a round, then a hollow, a broad round with a small hollow, or a flat frieze, then a small round and the edge that slants down to the picture.
// How far it leans is returned, to the outside (up to 1) or to the picture (-1); how deep it lies under its highest place, as a share of all it goes down; and which of the four parts it is.
vec3 moulded(float t) {
  float sort = floor(3.0 * uCut.z), own = 0.07 * (fract(3.0 * uCut.z) - 0.5);
  vec3 at = (sort < 1.0 ? vec3(0.15, 0.77, 0.90) : sort < 2.0 ? vec3(0.47, 0.76, 0.88) : vec3(0.19, 0.75, 0.90)) + own * vec3(1.0, 1.0, 0.3);
  vec3 field = sort < 1.0 ? vec3(-0.80, 0.45, 0.60) : sort < 2.0 ? vec3(-0.55, 0.50, 0.35) : vec3(-0.07, 0.03, 0.04);
  if (t < at.x) { float u = 2.0 * t / at.x - 1.0; return vec3(-0.96 * u, 0.28 * u * u, 0.0); }
  if (t < at.y) { float u = (t - at.x) / (at.y - at.x), m = field.x / (field.x - field.y); return vec3(mix(field.x, field.y, u), 0.28 + field.z * (1.0 - (u - m) * (u - m) / (m * m)), 1.0); }
  if (t < at.z) { float u = 2.0 * (t - at.y) / (at.z - at.y) - 1.0; return vec3(-0.94 * u, 0.42 + 0.25 * u * u, 2.0); }
  return vec3(-0.5, 0.7 + 0.3 * (t - at.z) / (1.0 - at.z), 3.0);
}

// The same from where one stands: what lies deeper is seen past what stands before it. And the lamp hangs high over the work: along the upper bar the outer round keeps its light off what lies under it.
vec3 cutAt(float run, bool front, bool upper, vec3 aside, vec3 V, float wide) {
  if (!front) return vec3(0.0, run < 0.0 ? 0.35 : 0.95, run < 0.0 ? 4.0 : 3.0);
  float goes = min(uCut.w, 0.24 * uBar), slant = clamp(dot(V, aside) / max(dot(V, uFacing), 0.2), -2.0, 2.0);
  vec3 cut = moulded(clamp((run + goes * moulded(clamp(run / uBar, 0.0, 1.0)).y * slant) / uBar, 0.0, 1.0));
  if (upper) barLit = mix(1.0, smoothstep(0.0, 1.0, (run - 0.16 * uBar) / (1.5 * goes)), cut.z == 1.0 ? 0.8 : 0.35);
  // On the move a round that is no wider than a dot or two has no light and dark side of its own.
  if (uRest < 0.5 && cut.z != 1.0) cut.x *= smoothstep(0.5, 2.5, 0.1 * uBar / wide);
  return cut;
}

// Drawn aluminium, brushed along its length: its lines throw what it mirrors across it.
void brushed(inout Face s, float run, float along, float board, vec3 aside, float wide) {
  float slow = uneven(vec2(along * 7.0, 23.0 * board), 4.0);
  s.n += 0.16 * (1.0 - smoothstep(0.0004, 0.0016, wide)) * aside * (uneven(vec2(run * 5200.0, along * 9.0 + 9.0 * board), 3.0) - 0.5);
  s.rough = 0.27 + 0.07 * slow;
  s.f0 = 0.55;
  barGloss = uGilt.rgb * (0.94 + 0.1 * slow);
}

// Gold leaf on a moulding. slip: it is only the narrow edge inside a dark one.
void gilded(inout Face s, vec3 cut, bool slip, float run, float along, float board, vec3 aside, vec3 down, float wide) {
  float slow = uneven(vec2(along * 7.0, 23.0 * board), 4.0), quick = uneven(vec2(along * 41.0, run * 260.0 + 9.0 * board), 7.0);
  bool field = cut.z == 1.0, plain = cut.z > 3.5;
  // A hollow sees less of the room, and dirt stays in it and in every crease.
  float hollow = slip ? 0.15 : smoothstep(0.2, 0.95, cut.y), dirt = clamp(0.62 * hollow + 0.5 * (quick - 0.5) * hollow + 0.25 * (slow - 0.5), 0.0, 1.0), dim = 1.0 - 0.42 * hollow;
  // Some have the frieze painted dark, and the sides of them all were given a wash of ochre.
  if (!slip && (plain || field && uCut.z > 0.667 && fract(9.0 * uCut.z) < 0.6)) {
    s.tone = (plain ? vec3(0.21, 0.135, 0.05) : vec3(0.028, 0.02, 0.016)) * (0.82 + 0.36 * slow) * dim;
    s.rough = 0.55;
    return;
  }
  // Each leaf of gold took the light a little differently, and where one lies over the next there is a fine line. Over the rounds it is rubbed, down to the red clay it was laid on.
  float leaf = along / ${f(LEAF)} + 5.0 * board, one = speck(vec3(floor(leaf), 40.0 * board + float(uWork), 11.0)), fine = 1.0 - smoothstep(0.0008, 0.003, wide);
  float high = cut.z < 2.5 && !field ? 1.0 - smoothstep(0.0, 0.42, abs(cut.x)) : 0.0;
  // Two in three have a rope or a row of beads pressed into one of their rounds, as wide as the round is, and dirt between them. From across the room it is only a trembling of the light.
  float sort = fract(5.0 * uCut.z), pitch = 0.0016 + (sort < 0.34 ? 0.12 : 0.17) * uBar, turn = fract((along + (sort < 0.34 ? 0.0 : 0.9 * run)) / pitch) * 2.0 - 1.0;
  float worked = !slip && uBar > 0.03 && sort < 0.67 && cut.z == (sort < 0.34 ? 2.0 : 0.0) ? 1.0 - smoothstep(0.22, 0.6, wide / pitch) : 0.0, between_ = worked * smoothstep(0.45, 1.0, abs(turn));
  float rubbed = high * smoothstep(0.6, 1.05, 0.7 * uneven(vec2(along * 9.0, 31.0 * board + 7.0 * cut.z), 3.0) + 0.62 * uneven(vec2(along * 330.0, run * 1100.0), 5.0));
  // The rounds were burnished with a stone, and mirror; what lies between them was left matt.
  s.f0 = 0.66 * (1.0 - 0.7 * rubbed);
  s.rough = clamp(uStain.a - (field ? 0.0 : 0.1) + 0.12 * hollow + 0.05 * (one - 0.5) + 0.06 * (quick - 0.5), 0.2, 0.6);
  s.tone = mix(0.6 * (slip ? vec3(0.2, 0.115, 0.04) : uStain.rgb), vec3(0.12, 0.042, 0.022), 0.6 * rubbed) * (1.0 - 0.6 * dirt) * dim * (1.0 - 0.6 * between_);
  barGloss = uGilt.rgb * (0.93 + 0.12 * one + 0.1 * (slow - 0.5)) * (1.0 - 0.62 * dirt) * dim * (1.0 - 0.75 * between_) * (1.0 + 0.25 * fine * (1.0 - smoothstep(0.0006, 0.0011 + wide, abs(fract(leaf) - 0.5) * ${f(LEAF)})));
  // It was laid on chalk and glue, smoothed by hand: nowhere quite level.
  s.n += 0.8 * worked * turn * down + 0.10 * (aside * (quick - 0.5) + down * (uneven(vec2(along * 60.0, run * 120.0), 8.0) - 0.5));
}
`;
