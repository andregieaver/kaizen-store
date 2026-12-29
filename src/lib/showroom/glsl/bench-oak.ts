// What draws the oak bench a visitor sees (D1080): `bench-oak.ts` makes its mesh. Part of `photo-shaders.ts`, and a program of its own: a room without one never makes it.

import { CORNERS, TIMBER } from "../bench-oak";
import { OAK_BENCH } from "../solid";
import { ABOUT, BEGUN, TURNED } from "./bench";
import { f, id } from "./words";

const three = (v: readonly number[]) => `vec3(${v.map(f).join(", ")})`;

export const OAK_VERTEX = /* glsl */ `${TURNED[0]}
centroid out vec3 vOn;
void main() {
  vec3 p = position;
  vPart = ${CORNERS.slice(1).map((first) => `int(gl_VertexID >= ${first})`).join(" + ")};
  vOn = on;${TURNED[1]}`;

/** `common`: what every program of the look knows (PHOTO_COMMON); `out_`: where its picture goes, and what shines in it on a walk (glsl/dull.ts). */
export const oakFragment = (common: string, out_: string) => /* glsl */ `
${common}
centroid in vec3 vPlace;
in vec3 vFaces;
centroid in vec3 vOn;
flat in int vPart;
uniform sampler2D uBoards;           // the eight scanned boards of the wooden floors
${out_}${ABOUT}
// Oak's pores: short dark strokes along the grain, in bands, finer than the scan holds them. at: along the grain and across it. Seen from further off they are gone, and the wood is as light as it was.
float pores(vec2 at, float seed, float wide) {
  float much = 1.0 - smoothstep(0.00035, 0.0012, wide);
  if (much <= 0.0) return 1.0;
  float band = field(vec2(at.x * 4.0, at.y * 170.0), seed), dash = field(vec2(at.x * 190.0, at.y * 2300.0), seed + 5.0);
  return 1.0 + much * (0.03 - 0.42 * smoothstep(0.58, 0.82, dash) * smoothstep(0.35, 0.65, band));
}
// The years' rings where a board is cut across. c: where on that end, from the middle of the board; heart: where in the tree its middle was.
float rings(vec2 c, vec2 heart, float own, float wide) {
  vec2 d = c - heart;
  float r = length(d), round_ = atan(d.x, d.y), ring = fract(r / (0.0030 + 0.0022 * own) + 2.2 * textureLod(uPlaster, c / 2.4 + own, 2.0).b);
#ifdef STILL
  float fine = 1.0 - smoothstep(0.0020, 0.0050, wide);
#else
  float fine = 1.0 - smoothstep(0.0010, 0.0030, wide);
#endif
  // Fat years and lean ones lie in bands, and those are seen from across a room.
  float years = 1.0 + 2.4 * (textureLod(uPlaster, vec2(r * 7.0 + own, 0.07 * round_ + own), 2.0).r - 0.5) + 1.0 * (textureLod(uPlaster, vec2(0.6 * round_ + own, r * 0.5), 1.0).g - 0.5);
  return clamp(years, 0.55, 1.5) * (1.0 + fine * (0.14 - 0.55 * exp(-3.5 * ring) * smoothstep(0.0, 0.1, ring) + 0.8 * max(texture(uPlaster, vec2(round_ * 0.32, r * 0.4)).g - 0.55, 0.0)));
}
void main() {${BEGUN}
  bool board = vPart < 2;
  vec3 middle[4] = vec3[4](${TIMBER.map(({ middle }) => three(middle)).join(", ")}), c = vOn - middle[vPart];
  // Its wood by the wood's own ways: along the grain, across it, and through the board.
  vec3 size = board ? ${three([TIMBER[0].half[2], TIMBER[0].half[0], TIMBER[0].half[1]])} : ${three([TIMBER[2].half[1], TIMBER[2].half[0], TIMBER[2].half[2]])};
  vec3 g = board ? c.zxy : c.yxz, m = board ? n.zxy : n.yxz, gx = dFdx(vOn), gy = dFdy(vOn);
  gx = board ? gx.zxy : gx.yxz;
  gy = board ? gy.zxy : gy.yxz;
  bool cut = abs(m.x) > 0.75, flank = !cut && abs(m.y) > 0.75;
  // A slab is glued from two staves, each of a board of its own.
  float stave = board ? 0.0 : step(0.0, g.y), half_ = board ? size.y : 0.5 * size.y, over = board ? g.y : g.y - (stave - 0.5) * size.y;
  int cutAs = board ? vPart : 2 + 2 * (vPart - 2) + int(stave);
  vec2 luck = specks(vec2(float(cutAs), float(vBench)), 7), lucky = specks(vec2(float(cutAs) + 11.0, float(vBench)), 7);
  // Round an edge the grain goes on, as if the face were folded down there.
  float across = flank ? sign(g.y) * (half_ - (size.z - g.z)) : over;
  // Which of the scan's boards each was sawn from, where along it, and whether turned over: one of the two with broad tongues all its length, the other close and calm, with a knot at its end.
  vec3 from = vec3[6](vec3(4.0, 0.012, 1.0), vec3(0.0, 0.1, -1.0), vec3(7.0, 0.06, 1.0), vec3(3.0, 0.62, -1.0), vec3(5.0, 0.03, 1.0), vec3(1.0, 0.3, -1.0))[cutAs];
  vec2 per = vec2(1.0 / 1.85, from.z * 236.0 / (2.0 * half_ * 2048.0)), dx = vec2(gx.x, flank ? gx.z : gx.y) * per, dy = vec2(gy.x, flank ? gy.z : gy.y) * per;
  vec2 at = vec2(from.y, (from.x + 0.5) / 8.0) + vec2(g.x + size.x, across) * per;
#ifdef STILL
  dx *= 0.4; dy *= 0.4;
#endif
  vec3 a = 2.0 * textureGrad(uBoards, at, dx, dy).rgb;
  a /= mix(vec3(1.0), 2.0 * textureLod(uBoards, vec2(at.x, (from.x + 0.5) / 8.0), 8.0).rgb, 0.8);
  // What is dark in oak is brown, and what is pale is yellow: the scan has hardly any colour of its own. One tree is paler and yellower than the next.
  vec3 tone = uTone[${id("seat")}].rgb * pow(max(a, vec3(0.05)), vec3(1.05, 1.22, 1.44)) * (vPart == 1 ? 1.2 : 1.06) * (0.94 + 0.12 * luck.y) * mix(vec3(1.03, 1.0, 0.95), vec3(0.97, 1.0, 1.05), lucky.x);
  tone *= pores(vec2(g.x, across), 40.0 * luck.x, wide);
  vec4 cloudy = textureLod(uPlaster, vec2(g.x * 0.5, over * 1.7) + luck, 3.5), fine = texture(uPlaster, vec2(g.x, across + g.z) * 3.1 + luck);
  // Oiled long ago: darker and yellower here, and there nearly dry.
  tone *= mix(vec3(0.86, 0.83, 0.78), vec3(1.1, 1.1, 1.12), smoothstep(0.3, 0.7, cloudy.r));
  float rough = 0.46 * mix(0.85, 1.2, 1.0 - 0.5 * a.r) * (0.75 + 0.5 * cloudy.b), open = 1.0, f0 = 0.04;
  // Where in the tree its heart lay: under the board or over it, and a little aside. That way it splits as it dries, and that way it cups.
  float side = lucky.y > 0.5 ? 1.0 : -1.0;
  vec3 lean = vec3(0.0), in_ = size - abs(g);
  if (cut) {
    tone = uTone[${id("seat")}].rgb * vec3(0.62, 0.57, 0.50) * rings(vec2(over, g.z), vec2(0.08 * (luck.x - 0.5), side * (0.05 + 0.05 * luck.y)), luck.x, wide);
    rough = 0.6;
    // It has split there a little, towards its heart.
    float thin = 0.0009 * (1.0 - (g.z + size.z) / (0.02 + 0.03 * luck.y));
    if (thin > 0.0) tone *= 1.0 - 0.8 * (1.0 - smoothstep(0.5 * thin, thin + wide, abs(over - 0.05 * (luck.x - 0.5) - 0.12 * side * (g.z + size.z) * (luck.y - 0.5)))) * min(1.0, thin / max(wide, thin));
    in_.x = 9.0;
  } else {
    // No board stays flat: it is a little hollow or round across, and was sanded by hand.
    lean.y += (flank ? 0.0 : 0.16 * side * over) + 0.025 * (cloudy.r - 0.5) + 0.03 * (fine.r - 0.5) * (1.0 - smoothstep(0.0008, 0.003, wide));
    lean.x += 0.016 * (cloudy.g - 0.5);
    if (flank) in_.y = 9.0; else in_.z = 9.0;
  }
  float rim = min(in_.x, min(in_.y, in_.z)), close_ = 1.0 - smoothstep(0.0015, 0.004, wide);
  if (board && n.y > 0.5) {
    // Where people sit it is rubbed: the oil is off, the wood greyer and smooth, and its edge dark from hands.
    float sat = smoothstep(0.75, 0.2, abs(abs(g.x + 0.05) - 0.36) * 2.4) * clamp(0.7 + 2.0 * (cloudy.a - 0.5), 0.2, 1.1);
    tone *= mix(vec3(1.0), vec3(0.84, 0.85, 0.88), sat);
    rough *= 1.0 - 0.28 * sat;
    tone *= 1.0 - 0.22 * sat * exp(-max(in_.y - 0.006, 0.0) / 0.012) * step(0.0, g.y * (vPart == 0 ? -1.0 : 1.0));
    // Somebody has stood a wet glass on it once.
    float ring = length(vOn.xz - vec2(0.118, -0.52)) - 0.034;
    tone *= 1.0 - 0.2 * exp(-ring * ring / 0.0000045) * smoothstep(0.35, 0.6, texture(uPlaster, vOn.xz * 5.0).g);
    // Here and there something hard fell on it, and keys and buckles have drawn thin lines, mostly along it.
    vec2 on = vec2(g.x + 1.7 * float(vPart), over), cell = on / vec2(0.17, 0.1), lot = specks(cell, 40), off = (fract(cell) - 0.2 - 0.6 * fract(lot * 57.0)) * vec2(0.17, 0.1);
    float hit = lot.x < 0.35 ? exp(-dot(off, off) / pow(0.0016 + 0.003 * lot.y, 2.0)) * close_ : 0.0, turned = 2.4 * (lot.y - 0.5), line = off.y * cos(turned) - off.x * sin(turned) + 0.3 * off.x * off.x, along = off.x * cos(turned) + off.y * sin(turned);
    lean += 0.4 * hit * vec3(off / 0.003, 0.0);
    tone *= 1.0 - 0.22 * hit;
    if (lot.x > 0.45) tone *= 1.0 + (lot.y > 0.6 ? 0.3 : -0.25) * exp(-line * line / (0.00000009 + 0.3 * wide * wide)) * min(1.0, 0.0006 / max(wide, 0.0006)) * smoothstep(0.05, 0.02, abs(along));
  }
  if (!board) {
    // Shoes and mops leave a grey hem along its foot.
    float hem = exp(-vOn.y / 0.035) * smoothstep(0.2, 0.65, texture(uPlaster, vec2(over + vOn.z, vOn.y * 0.6) * 0.9 + luck).r);
    tone = mix(tone, vec3(0.13, 0.115, 0.095), 0.6 * hem);
    rough += 0.15 * hem;
    // The seam between its two staves.
    if (!cut) tone *= 1.0 - 0.3 * (1.0 - smoothstep(0.0002, 0.0005 + wide, abs(g.y))) * min(1.0, 0.0007 / max(wide, 0.0007));
  }
  // Hands and coats rub its edges, here more and there less: paler and smoother there, dark in the grain, and in a few places dented or chipped.
  float much_ = smoothstep(0.3, 0.7, texture(uPlaster, vec2(g.x * 0.11, 0.16 * g.y + 0.3 * float(vPart))).r), band = 0.003 + 0.014 * much_;
  float rubbed = 1.0 - smoothstep(0.25 * band, band, rim + 0.003 * (fine.g - 0.5));
  tone = mix(tone, tone * vec3(1.32, 1.3, 1.24) + 0.012, rubbed * (0.35 + 0.65 * much_) * (cut ? 0.4 : 1.0));
  rough *= 1.0 - 0.2 * rubbed;
  vec2 nick = vec2(g.x + 3.1 * sign(g.y) + 1.3 * float(vPart), 0.0) / 0.11, had = specks(vec2(floor(nick.x), 9.0), 41);
  float gone = (fract(nick.x) - 0.2 - 0.6 * had.y) * 0.11 / (0.003 + 0.008 * fract(31.0 * had.y));
  if (had.x < 0.4 && !cut) tone *= mix(1.0, had.y > 0.55 ? 1.35 : 0.55, smoothstep(-0.5 * wide - 0.0006, 0.5 * wide + 0.0006, 0.0062 * (0.4 + had.y) * (1.0 - gone * gone) - rim) * close_);
  // Between the two boards, and under them where they lie on the slabs, hardly any light gets in.
  float slot = board ? abs(vOn.x) - ${f(OAK_BENCH.air / 2)} : 9.0;
  if (board && flank && g.y * (vPart == 0 ? 1.0 : -1.0) > 0.0) open *= smoothstep(-0.03, 0.004, g.z - size.z);
  if (!board) open *= 0.55 + 0.45 * smoothstep(0.0, 0.03, ${f(OAK_BENCH.high - OAK_BENCH.thick)} - vOn.y);
  n = normalize(n + (board ? lean.yzx : lean.yxz));
  vec3 faces = own * n;
  // What lies within the round of an edge lies within the sharp one of the flat thing that stands in for it: a look starts outside that.
  p += faces * 0.0045;
  vec3 L = litFrom(vPart, vPlace, normalize(vFaces)) * open;
  float straight;
  vec3 sun = uSunLit * sunHere(p, faces, wide, turn, true, straight);
  L += sun;
  vec3 sum = tone * L;
  faces = normalize(faces + V * max(0.0, 0.06 - dot(faces, V)));
  vec3 d = reflect(-V, faces);
#ifdef STILL
  float w, most = 5.0 * uUsual;
  vec3 h = facet(V, faces, rough, r, w);
  d = reflect(-V, h);
  if (dot(d, faces) > 0.0) sum += fresnel(f0, max(dot(V, h), 0.0)) * w * open * roomAlong(p, d, wide, rough, sheen(V, d, faces, rough * rough, 1.0), most, turn);
  sum += held(gleam(p, V, faces, clamp(rough, 0.05, 0.36), f0, fract(r.yx + 0.29)), most) * open;
  sum += roofGleam(p, V, faces, rough, f0, fract(turn + 0.41)) * open;
#else
  sum += roundSeen(p, d + 0.14 * faces, 1.0, 0.62 * min(L, vec3(uUsual)), 0.0) * open * sends(f0, rough, clamp(dot(faces, V), 0.0, 1.0));
  sum += gleams(p, V, faces, clamp(rough, 0.1, 0.36), f0, wide) * open;
#endif
  outColor = vec4(pressed(clamp(sum, vec3(0.0), vec3(200.0))), 0.0);
}`;
