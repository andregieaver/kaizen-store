// What draws the leather bench a visitor sees (D1080): `bench.ts` makes its mesh. Part of `photo-shaders.ts`, and a program of its own: a room without one never makes it.

import { BUTTON, FACE_DOTS, LEATHER, PARTS, RUBBED, SEAMS, TOP } from "../bench";
import { BENCH } from "../solid";
import { f, id } from "./words";

/** How far a stand's own numbers go along it (`standNumbers`). */
const REACH = f(BENCH.legs[1]);
const SHEET = `vec2(${f(2 * TOP.half[0])}, ${f(2 * TOP.half[1])})`;

/** All of a room's benches are one drawing. How the drawing of either kind begins, and how it ends: each turned the way it stands. */
export const TURNED = [
  /* glsl */ `
in vec3 position;
in vec3 normal;
in vec3 on;
uniform mat4 projectionMatrix, viewMatrix;
uniform vec4 uStands[4];
#ifdef NOTES
uniform highp ivec4 uTops;           // the flat piece that stands for the top of each of them
flat out highp int vPiece;
#endif
centroid out vec3 vPlace;
out vec3 vFaces;                     // the way it faces: across the bench, up, and along it
flat out int vPart;
flat out int vBench;
invariant gl_Position;`,
  /* glsl */ `
  vec4 stand = uStands[gl_InstanceID];
#ifdef NOTES
  vPiece = uTops[gl_InstanceID];
#endif
  vec2 to = stand.zw / ${REACH};
  vPlace = vec3(stand.x + p.x * to.y + p.z * to.x, p.y, stand.y - p.x * to.x + p.z * to.y);
  vFaces = normal;
  vBench = gl_InstanceID;
  gl_Position = projectionMatrix * viewMatrix * vec4(vPlace, 1.0);
}`,
] as const;
export const BENCH_VERTEX = /* glsl */ `${TURNED[0]}
uniform highp sampler2D uLeather;
centroid out vec2 vOn;
void main() {
  vec3 p = position;
  vPart = int(on.z + 0.5);
  if (vPart == ${PARTS.top}) p.y += textureLod(uLeather, on.xy, 0.0).b;
  if (vPart == ${PARTS.button}) {
    // A button sits where its thread has drawn the leather down: hardly ever quite where the squares were marked out, and lower where all of it has sunk.
    vec2 crossing = floor((p.xz / ${SHEET} + 0.5) * vec2(${f(BENCH.squares[0])}, ${f(BENCH.squares[1])}) + 0.5) / vec2(${f(BENCH.squares[0])}, ${f(BENCH.squares[1])}), at = crossing;
    float low = 1.0;
    for (int i = 0; i < 49; i++) {
      vec2 to_ = crossing + (vec2(i % 7, i / 7) - 3.0) * 0.0025 / ${SHEET};
      float high = textureLod(uLeather, to_, 0.0).b;
      if (high < low) { low = high; at = to_; }
    }
    p += vec3((at.x - crossing.x) * ${f(2 * TOP.half[0])}, low + ${f(BUTTON.under)}, (at.y - crossing.y) * ${f(2 * TOP.half[1])});
  }
  vOn = on.xy;${TURNED[1]}`;

/** What both kinds of bench know of the room about them: the light the flat pieces have that stand in for them, and what lies along a way from them. */
export const ABOUT = /* glsl */ `
flat in int vBench;
uniform sampler2D uBenchLit;         // for each side of what the light knows the bench as: how to tell where on it a place is, and where its light lies
uniform float uBlack;                // by day how far leather holds against a camera that is open for dark walls: beside them the roof is so bright that black would pass for silver
vec3 litBy(int side, vec3 p) {
  int at = ${FACE_DOTS} * side;
  vec4 lit = texelFetch(uBenchLit, ivec2(at + 2, vBench), 0), w = vec4(p, 1.0);
  return lightAt(lit.xy + lit.zw * clamp(vec2(dot(texelFetch(uBenchLit, ivec2(at, vBench), 0), w), dot(texelFetch(uBenchLit, ivec2(at + 1, vBench), 0), w)), 0.0, 1.0));
}
// The light on something round that faces n, a way of the bench's own: of what lies on the three sides of the flat thing in its place that face that way, each as far as it does.
vec3 litFrom(int thing, vec3 p, vec3 n) {
  int side = 6 * thing;
  vec3 much = n * n;
  return much.x * litBy(side + (n.x > 0.0 ? 1 : 0), p) + much.y * litBy(side + (n.y > 0.0 ? 3 : 2), p) + much.z * litBy(side + (n.z > 0.0 ? 5 : 4), p);
}
// The sky as a bench shows it. Of its blue only a trace: the eye that looks round a white room takes that light for white.
vec3 skyTone(vec3 c) { return uBlack * mix(c, dot(c, vec3(0.2126, 0.7152, 0.0722)) * vec3(1.03, 1.0, 0.95), 0.8); }
vec3 skyIn(vec3 d) { return skyTone(skyAt(d)); }
vec4 roofBy(vec3 p) { return uRoof[1].z > 0.0 && abs(p.z - uRoof[1].y) < abs(p.z - uRoof[0].y) ? uRoof[1] : uRoof[0]; }
#ifdef STILL
// The glass in the roof as leather mirrors it is found in two ways: by the scattered rays, and at one place of it for each picture (roofGleam). In the middle of a gleam the rays find it often, and at its rim hardly
// ever, while places on the glass are there mostly for nothing. Each way counts by as much as it finds a place more often than the other: either alone leaves grains.
// How often a place of the glass that lies along d is chosen, by its own breadth on the eye's round; one: that glass.
float chosen(vec4 one, float far, vec3 d) { return far * far / (4.0 * one.z * one.w * max(d.y, 1e-3)); }
vec3 roofGleam(vec3 p, vec3 v, vec3 n, float rough, float f0, vec2 r) {
  vec4 one = roofBy(p);
  if (one.z <= 0.0) return vec3(0.0);
  vec3 d = vec3(one.x + (2.0 * r.x - 1.0) * one.z, uHigh.x, one.y + (2.0 * r.y - 1.0) * one.w) - p;
  float far = length(d);
  d /= far;
  float much = sheen(v, d, n, rough * rough, f0) / (chosen(one, far, d) + sheen(v, d, n, rough * rough, 1.0));
  Met met;
  return much < 1e-5 || meets(p + n * 0.0008, d, far - 0.03, true, met) ? vec3(0.0) : much * skyIn(d);
}
// What of the room is seen along d. The lamps are left to be reckoned (gleam). often: how often leather sends a look along d, or none for steel.
vec3 roomAlong(vec3 o, vec3 d, float wide, float rough, float often, float most) {
  Met met;
  if (!meets(o, d, 60.0, false, met)) return vec3(0.0);
  int stuff = int(mod(met.info, 64.0) + 0.5), work = int(floor(met.info / 64.0)) - 1;
  if (shines(stuff)) return vec3(0.0);
  if (stuff == ${id("pane")}) return often > 0.0 ? skyIn(d) * often / (often + chosen(roofBy(o), met.far, d)) : min(skyAt(d), vec3(most));
  vec3 q = o + d * met.far, n = normalize(met.n);
  if (dot(n, d) > 0.0) n = -n;
#ifdef GARDEN
  if (stuff == ${id("window")}) return min(gardenAt(q, d, max(rough * rough, uDot)), vec3(most));
#endif
  vec4 lit = pieceDot(met.piece, 4), at = pieceDot(met.piece, 3);
  vec3 light = lightAt(lit.xy + lit.zw * met.st);
  // A mirror sends the look on: what it finds there is told as a walk tells it.
  if (mirrorOf(stuff, q, n) >= 0) return min(roundSeen(q, reflect(d, n), 0.0, 0.62 * light, 0.0), vec3(most));
  float cone = wide + met.far * rough * rough * 1.6;
  // What falls straight on it lies ready, as for every ray (falls.ts).
  vec4 falling = textureLod(uFalls, lit.xy + lit.zw * met.st, 0.0);
  light += sunFell(falling, false) + lampsFell(falling);
  vec2 on = at.xy + at.zw * met.st;
  Face s = surface(stuff, q, n, on, cone, false);
  if (stuff == ${id("work")} || stuff == ${id("side")} && uFine[${id("side")}].y > 0.5) s.tone = textureLod(uSmall, vec3(on, float(work)), max(log2(max(cone / 0.9 * float(textureSize(uSmall, 0).x), 1e-4)), 0.0)).rgb;
  if (work >= 0 || stuff == ${id("plate")}) light *= uHeld;
  return min(s.tone * light, vec3(most));
}
#endif`;
/** How the program of either begins: where the eye is, which way the bench stands, and its chance. */
export const BEGUN = /* glsl */ `
  float far = distance(uEye, vPlace), wide = far * uDot;
  vec3 V = (uEye - vPlace) / far, p = vPlace, n = normalize(vFaces);
  vec2 to = uStands[vBench].zw / ${REACH};
  mat3 own = mat3(to.y, 0.0, -to.x, 0.0, 1.0, 0.0, to.x, 0.0, to.y);  // from the bench's own ways to the room's
#ifdef STILL
  vec2 shift = chance(uvec2(AT_DOT)), turn = fract(shift.yx + mod(uFrame + 1.0, 4096.0) * vec2(0.7548776662, 0.5698402910));
  vec2 r = fract(shift + mod(uFrame + 1.0, 4096.0) * vec2(0.6287067210, 0.5385972572));
#else
  const vec2 turn = vec2(0.5);  // a walk leaves nothing to chance
#endif`;
/** And how it ends. */
export const ENDED = /* glsl */ `
  sum = clamp(sum, vec3(0.0), vec3(200.0));
#ifdef NOTES
  // It has followed its rays itself: there is nothing left to do but to take it over.
  note(sum);
#else
  outColor = vec4(pressed(sum), 0.0);
#endif
}`;

/** `common`: what every program of the look knows (PHOTO_COMMON); `out_`: where its picture goes, and what shines in it on a walk (glsl/dull.ts). */
export const benchFragment = (common: string, out_: string) => /* glsl */ `
${common}
centroid in vec3 vPlace;
in vec3 vFaces;
centroid in vec2 vOn;
flat in int vPart;
uniform sampler2D uLeather;          // how the leather leans across the bench and along it, how high it lies over its crown, and how much of what is overhead it sees
${out_}${ABOUT}
#ifndef STILL
// The same glass on a walk, which leaves nothing to chance: how much of what leather mirrors is sky. What it sends back is spread about the way straight back (GGX), and a part of that falls on the glass. Up
// there the spread is so and so wide in the plane the look comes in, and aside; how much of it lies on a stretch of one line is known, and a glass is two such lines. Where the look goes far past the glass
// that comes out too dark, and there it counts as a lamp in its middle. (Against two hundred thousand scattered rays a slope this is right on the whole, and 0.03 off either way.)
float roofShare(vec3 p, vec3 v, vec3 n, float rough) {
  vec4 one = roofBy(p);
  vec3 l = vec3(one.x, uHigh.x, one.y) - p, back = reflect(-v, n), aside = normalize(cross(n, back + 1e-4)), over = cross(back, aside);
  float c = max(dot(v, n), 0.03), up = max(back.y, 0.05), a = rough * rough;
  vec2 at = back.xz * l.y / up - l.xz, x = over.xz - back.xz * over.y / up, y = c * (aside.xz - back.xz * aside.y / up), leans = 2.0 * a * l.y / up * sqrt(x * x + y * y) + 0.001;
  vec2 from = (at - one.zw) / leans, to = (at + one.zw) / leans, part = to / sqrt(1.0 + to * to) - from / sqrt(1.0 + from * from);
  float much = 0.25 * part.x * part.y * smoothstep(0.0, 0.1, back.y), far = dot(l, l), lean = dot(n, normalize(v + l / sqrt(far))), lamp = a / (lean * lean * (a * a - 1.0) + 1.0);
  lamp *= lamp * l.y * one.z * one.w * step(0.0, dot(n, l)) / (PI * c * far * sqrt(far));
  return much + (1.0 - min(much / 0.3, 1.0)) * lamp / (1.0 + 4.0 * lamp);
}
#endif
// How much of what comes along d gets to a place on the leather past the pillows about it. y: how high it lies there; d: a way of the bench's own.
float clearOf(vec2 on, float y, vec3 d, float luck) {
  float flat_ = length(d.xz), clear = 1.0;
  if (abs(d.y) > 2.5 * flat_) return step(0.0, d.y);
  for (int i = 0; i < 6; i++) {
    float far = 0.004 * pow(1.75, float(i) + luck);
    vec2 to = on + d.xz / flat_ * far / ${SHEET};
    if (min(min(to.x, to.y), min(1.0 - to.x, 1.0 - to.y)) < 0.0) break;
    clear = min(clear, smoothstep(-0.0022, 0.0004, y + d.y / flat_ * far - textureLod(uLeather, to, 0.0).b));
  }
  return clear;
}
void main() {${BEGUN}
  bool leather = vPart < ${PARTS.edge}, top = vPart == ${PARTS.top}, glide = vPart >= ${PARTS.glide};
  int thing = leather ? 0 : vPart == ${PARTS.edge} ? 1 : 2 + (vPart - ${PARTS.leg}) % 4;
  // The steel is chromed: it has no colour of its own, and mirrors so clearly that it does not pass for the wood it stands on.
  float open = 1.0, high = 0.0, rough = 0.07, f0 = 0.56;  // open: how much of what is about it the folds leave
  vec3 tone = vec3(0.0), tint = vec3(0.98, 1.0, 1.0);
  if (leather) {
    tint = vec3(1.0);
    f0 = 0.05;
    vec2 q = vOn;
    if (top) {
#ifdef STILL
      vec4 lies = texture(uLeather, vOn, -2.0);
#else
      vec4 lies = texture(uLeather, vOn);
#endif
      n = normalize(vec3(-lies.x, 1.0, -lies.y));
      high = lies.b;
      open = lies.a;
      q = (vOn - 0.5) * ${SHEET};
    } else if (vPart == ${PARTS.button}) q = vOn * 0.01 + float(vBench);
    q += 3.7 * float(vBench);
    // Hides are nowhere quite of one tone or one shine: what is touched is polished, and what is not stays dull. That goes over in hands' breadths and across the seams, and only a little of it changes from
    // square to square: a bench whose squares each have a shine of their own is taken for a drawing. The grain of leather is far finer: stretched over the top of a square it is all but gone, and it gathers in the seams. Seen from a step off there is none: whatever lies between the two makes cloth of it.
    vec4 cloudy = textureLod(uPlaster, q * vec2(0.9, 0.7) + 0.31, 4.5), fine = texture(uPlaster, q * 11.0);
    vec2 lot = top ? chance(uvec2(vOn * vec2(${f(BENCH.squares[0])}, ${f(BENCH.squares[1])})) + uint(vBench) * 31u + 5u) : vec2(0.3, 0.5), sat = (vOn.yy - vec2(0.3, 0.71)) / 0.12;
    float worn = top ? (0.35 + 0.65 * max(exp(-sat.x * sat.x), exp(-sat.y * sat.y)) * exp(-9.0 * (vOn.x - 0.5) * (vOn.x - 0.5))) * smoothstep(0.3, 0.6, cloudy.b) * smoothstep(0.7, 1.0, open) : 0.0;
    float close = (1.0 - smoothstep(0.0002, 0.0008, wide)) * (1.2 - 0.8 * smoothstep(-0.014, 0.0, high));
    tone = uTone[${id("seat")}].rgb * vec3(0.88, 0.98, 1.08) * (0.93 + 0.14 * lot.y + 0.4 * worn);  // under warm lamps the light's own brown is enough
    // Dust lies on what faces up, in the folds most, and nowhere that somebody has just sat; close by there are a few hairs and crumbs in it.
    float dust = top ? smoothstep(0.42, 0.62, textureLod(uPlaster, q * 0.55 + 0.13, 4.0).r + 0.12 * (1.0 - open) - 0.1 * worn) * (0.55 + 0.9 * fine.b) : 0.0;
    vec2 crumb = q * 34.0, cell = chance(uvec2(ivec2(floor(crumb)) + 4096)), lies_ = fract(crumb) - 0.25 - 0.5 * cell, turned = vec2(cos(40.0 * cell.y), sin(40.0 * cell.y));
    if (top && cell.x < 0.12) dust += 7.0 * smoothstep(1.0, 0.6, length(vec2(dot(lies_, turned) / (0.02 + 0.9 * cell.x), dot(lies_, vec2(-turned.y, turned.x)) / 0.013))) * min(1.0, 0.0008 / max(wide, 0.0008));
    tone += vec3(0.0095, 0.0091, 0.0086) * dust;
    rough = 0.37 + 0.03 * lot.x + 0.1 * cloudy.r - 0.05 * worn + 0.12 * close * (fine.b - 0.5) + 0.1 * (1.0 - open);
    vec2 lean = (top ? 0.14 : 0.05) * (cloudy.rg - 0.5) + 0.16 * close * (fine.rg - 0.5);
    if (vPart == ${PARTS.side}) {
      // The side is stretched from cord to cord, and gathered right where it is sewn to them. by: how far off the nearer one is. Beside it runs a row of stitches, one every four millimetres.
      float by = min(vOn.y - ${f(TOP.under)}, ${f(BENCH.thick - TOP.cord)} - vOn.y), sewn = close * (1.0 - smoothstep(0.0004, 0.0009, abs(by - 0.0065)));
      lean.x += 0.8 * (textureLod(uPlaster, vec2(q.x * 0.6, vOn.y > ${f(BENCH.thick / 2)} ? 0.7 : 0.2), 0.0).r - 0.5) * exp(-max(by, 0.0) / 0.009);
      open *= (0.25 + 0.75 * smoothstep(-0.002, 0.012, by)) * (1.0 - 0.7 * sewn * step(0.7, fract(vOn.x / 0.004)));
      // Its strips are sewn together upright: there both roll in to a line as thin as a thread, puckered by the stitches.
      vec4 off = vOn.x - vec4(${SEAMS.map(f).join(", ")}), beside = abs(off);
      float seam = min(min(beside.x, beside.y), min(beside.z, beside.w)), rolled = exp(-seam / 0.0035) * (1.0 - smoothstep(0.002, 0.006, wide));
      // Shoes and heels have been along it: dull grey strokes, most of them low down.
      float kicked = smoothstep(0.6, 0.72, texture(uPlaster, vec2(q.x * 0.7, vOn.y * 3.1 + 0.02 * sin(9.0 * q.x)) + 0.4).g) * smoothstep(0.17, 0.03, vOn.y) * smoothstep(0.45, 0.6, textureLod(uPlaster, vec2(q.x * 0.35, 0.6), 3.0).b);
      tone += vec3(0.03, 0.028, 0.025) * kicked;
      rough += 0.12 * kicked;
      lean += vec2(0.55 * sign(dot(off, step(beside, vec4(seam)))), 0.8 * (textureLod(uPlaster, vec2(0.13, vOn.y * 1.9 + 0.4), 0.0).g - 0.5)) * rolled;
      open *= 1.0 - 0.9 * (1.0 - smoothstep(0.0004, 0.0016 + wide, seam)) * min(1.0, 0.0024 / (0.0012 + wide));
    }
    // Everybody brushes against the same corner: there the black is rubbed off its cord, and off the leather just under it.
    if (vPart == ${PARTS.side} || vPart == ${PARTS.cord}) {
      vec2 by = vec2((vOn.x - ${f(RUBBED)}) / 0.04, vPart == ${PARTS.side} ? (vOn.y - ${f(TOP.under)}) / 0.014 : 0.0);
      float rub = exp(-dot(by, by)) * smoothstep(0.35, 0.6, texture(uPlaster, q * 2.3 + 0.17).b);
      tone += vec3(0.075, 0.062, 0.05) * rub;
      rough += 0.15 * rub;
    }
    vec3 a = normalize(cross(abs(n.y) > 0.7 ? vec3(0.0, 0.0, 1.0) : vec3(0.0, 1.0, 0.0), n)), b = cross(n, a);
    n = normalize(n + lean.x * a + lean.y * b);
    // Where a cord and the leather meet no light gets in.
    if (vPart == ${PARTS.cord}) open *= 0.7 + 0.3 * n.y * n.y;
    if (vPart == ${PARTS.button}) open *= mix(0.2, 0.55, n.y);
    if (top) { vec2 rim = min(vOn, 1.0 - vOn) * ${SHEET}; open *= 0.35 + 0.65 * smoothstep(0.0, 0.007, min(rim.x, rim.y)); }
  } else if (glide) { tone = vec3(0.012); f0 = 0.04; rough = 0.5; tint = vec3(1.0); }
#ifndef STILL
  // On a walk a dot sees but one place of what lies in it. From afar a cord is dull and lost in its dark seams, and the steel's broken edges in its flat: or they would sparkle.
  float lost = smoothstep(0.0008, 0.003, wide);
  rough = max(rough, 0.24);
  if (vPart == ${PARTS.cord}) { open *= 1.0 - 0.5 * lost; rough += 0.3 * lost; }
  if (vPart == ${PARTS.edge}) n = normalize(n * vec3(1.0, 1.0 - 0.96 * lost, 1.0));
#endif
  vec3 faces = own * n;
  // A place low in a fold lies under the top of the flat thing that stands in for the cushion, and one on a round corner within its sides: what goes out from them starts outside it.
  if (top || vPart == ${PARTS.button}) p.y = max(p.y, ${f(BENCH.high - BENCH.sunk + 0.001)});
  else if (vPart <= ${PARTS.edge}) {
    vec2 off = p.xz - uStands[vBench].xy, q = vec2(dot(off, vec2(to.y, -to.x)), dot(off, to)), in_ = vec2(${f(BENCH.half[0] - Math.min(BENCH.within, BENCH.inset) + 0.001)}, ${f(BENCH.half[1] - Math.min(BENCH.within, BENCH.inset) + 0.001)}) - abs(q);
    if (min(in_.x, in_.y) > 0.0) p.xz += in_.x < in_.y ? sign(q.x) * in_.x * vec2(to.y, -to.x) : sign(q.y) * in_.y * to;
  }
  vec3 L = litFrom(thing, vPlace, n) * open;
  float straight;
  vec3 sun = uSunLit * sunHere(p, faces, wide, turn, true, straight);
#ifdef STILL
  if (top && sun.g > 0.0) sun *= clearOf(vOn, high, uSunWay * own, 0.5);
#else
  sun *= open;  // near enough on a walk: a seam that sees little of the sky sees little of the sun
#endif
  L += sun;
  vec3 sum = tone * L;
  // What a seam's own two sides mirror is each other.
  float shown = leather ? smoothstep(0.1, 0.62, open) : 1.0;
  // Seen from very far aside a dot shows the sides of folds that face away.
  faces = normalize(faces + V * max(0.0, 0.06 - dot(faces, V)));
  vec3 d = reflect(-V, faces);
#ifdef STILL
  float w, most = leather ? 5.0 * uUsual : 14.0 * uUsual, way = top ? clearOf(vOn, high, reflect(-V, faces) * own, 0.5) : open;
  vec3 h = facet(V, faces, rough, r, w);
  d = reflect(-V, h);
  if (dot(d, faces) > 0.0) {
    float clear = top ? clearOf(vOn, high, d * own, fract(r.x * 7.0 + r.y)) : leather ? min(1.0, 1.4 * open) : 1.0;
    // The flat thing that stands in for a leg is square: from its round side a look starts past the corners of that.
    vec3 got = clear > 0.0 ? roomAlong(p + faces * (leather ? 0.0008 : 0.0035), d, wide, rough, leather ? sheen(V, d, faces, rough * rough, 1.0) : 0.0, most) : vec3(0.0);
    sum += tint * fresnel(f0, max(dot(V, h), 0.0)) * w * mix(2.5 * tone * L, got, clear) * shown;
  }
  sum += tint * held(gleam(p, V, faces, clamp(rough, 0.05, 0.36), f0, fract(r.yx + 0.29)), most) * way * shown;
  if (leather) sum += roofGleam(p, V, faces, rough, f0, fract(turn + 0.41)) * way * shown;
#else
  float shut = (top ? clearOf(vOn, high, d * own, 0.5) : open) * shown;
  // The room as its picture has it: leather shows it without the opening in the roof, which is reckoned for each place by itself.
  vec3 about = roundSeen(p, d + 0.14 * faces, leather ? 1.0 : 0.3, 0.62 * min(L, vec3(uUsual)), leather ? 0.01 : 0.0) * (leather ? mix(1.0, uBlack, smoothstep(0.0, 0.5, d.y)) : 1.0);
  // Whoever looks at steel from above sees the floor in it, right beside it, with the shade that the bench throws there. The picture from the middle of the room knows nothing of that, and a leg
  // without it is one of painted wood.
  if (!leather && d.y < -0.02) {
    vec3 q = p - d * (p.y / d.y);
    about = mix(uTone[${id("floor")}].rgb * litBy(${6 * LEATHER.lit.length}, q), about, smoothstep(1.0, 2.5, distance(p, q)));
  }
  if (leather) about = mix(about, skyTone(0.41 * uSkyLit), roofShare(p, V, faces, rough));  // straight up the sky has two fifths of its light
  sum += tint * mix(2.5 * tone * L, about, shut) * sends(f0, rough, clamp(dot(faces, V), 0.0, 1.0));
  sum += tint * gleams(p, V, faces, clamp(rough, 0.1, 0.36), f0, wide) * shut;
#endif
  if (leather) sum *= uBlack;${ENDED}`;
