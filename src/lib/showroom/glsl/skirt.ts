// The skirting at the foot of every wall, and how what stands on the floor meets it (D1080). Part of `glsl/paint.ts`.

import { LEAF, SKIRT } from "../solid";
import { f } from "./words";

/** Boards come so long, and their upper edge is rounded by so much. */
const BOARD = { long: 2.44, round: 0.003 };

export const SKIRTING = /* glsl */ `
const float SKIRT_HIGH = ${f(SKIRT.high)}, SKIRT_THICK = ${f(SKIRT.thick)};
// No floor is level and no board straight: where one stands on the other there is a crack, a hair wide here and three or four millimetres there. It never quite ends, and from across the room
// one sees no more than how it is over the length of a step: what changes from one hand's breadth to the next would be a row of dashes there. along: along the wall; blur: how broad a dot is on it.
float crack(float along, float y, float blur, float wide) {
  float near_ = textureLod(uPlaster, vec2(along / 3.1, 0.83), clamp(900.0 * wide, 1.0, 6.0)).b, far = textureLod(uPlaster, vec2(along / 9.0, 0.83), 3.5).b;
  return 0.85 * line(y, 0.0002 + 0.0026 * smoothstep(0.46, 0.58, near_) + 0.0016 * smoothstep(0.46, 0.56, far), blur);
}
// Painted with the wall, but with a harder paint, and with a brush along it: smoother than the wall, glossier and a shade off.
// to, far: which way the nearest corner's wall faces and how far off it is; on the board's upper side that is the wall it stands at. blur: how broad a dot is along the wall, and up it.
void skirtNear(inout Face s, vec3 p, vec3 n, vec3 to, float far, vec2 blur) {
  bool top = n.y > 0.5;
  vec3 out_ = top ? to : n;
  float side = dot(out_, vec3(1.0, 3.0, 5.0)) + (p.z < uDoor.w ? 20.0 : 9.0);
  vec2 q = vec2(dot(p, vec3(out_.z, 0.0, -out_.x)) + 1.7 * side, top ? SKIRT_HIGH + far : p.y);
  if (top) blur.y = blur.x;
  // Boards of two metres and a half, each from another tin. Where two meet, and in a corner, the filler has shrunk: a thin line, plainer here than there.
  float board = q.x / ${f(BOARD.long)}, k = floor(board), beside = ${f(BOARD.long)} * (0.5 - abs(board - k - 0.5)), lot = speck(vec3(k, side, 5.0));
  if (!top) beside = min(beside, abs(far - SKIRT_THICK));
  // Into a painted passage it goes on round the corner: there two of them meet in a mitre, its edge eased as the wall's is.
  if (!LINED && !top && abs(p.x) < uDoor.x + 0.05 && p.z < uDoor.z + 0.02 && p.z > uDoor.w - 0.02) {
    bool within_ = abs(n.x) > 0.5, south = p.z > 0.5 * (uDoor.z + uDoor.w);
    float edge_ = SKIRT_THICK + (within_ ? south ? uDoor.z - p.z : p.z - uDoor.w : abs(p.x) - uDoor.x);
    s.n += line(edge_, ${f(BOARD.round)}, blur.x) * (within_ ? vec3(0.0, 0.0, south ? 1.0 : -1.0) : vec3(-sign(p.x), 0.0, 0.0));
    beside = min(beside, edge_);
  }
  vec4 rubbed = texture(uPlaster, q / vec2(1.9, 0.31) + 0.37 * side);
  s.tone *= (0.955 + 0.03 * lot + 0.06 * (rubbed.b - 0.5)) * (1.0 - 0.6 * lot * line(beside, 0.0004 + 0.015 * lot * p.y, blur.x));
  s.rough = min(s.rough, 0.44) * (0.92 + 0.16 * rubbed.r);
  s.f0 = mix(s.f0, 0.04, 0.6);
  // Its upper edge is round, and catches the light from over it.
  s.n += line(top ? SKIRT_THICK - far : SKIRT_HIGH - p.y, ${f(BOARD.round)}, blur.y) * (top ? out_ : vec3(0.0, 1.0, 0.0));
  s.n.y += 0.06 * (texture(uPlaster, q / vec2(2.7, 0.06) + 0.11 * side).r - 0.5);
  if (top) {
    // Dust lies on it, grey on white paint and hardly paler than the paint on dark: it gets the most light there is, and would glow. Against the wall is a bead of filler, thick here and thin there.
    s.tone = mix(s.tone, min(sqrt(vec3(0.30, 0.29, 0.27) * s.tone), 1.5 * s.tone + 0.012), uYears * (0.08 + 0.32 * rubbed.g)) * (1.0 - 0.4 * line(far, 0.0008 + 0.0025 * rubbed.a, blur.y));
  } else {
    // Mops leave a grey haze along the floor, more of it here than there. The marks of shoes and hoovers are on it before this is asked (paintNear).
    float dirt = smoothstep(0.42, 0.60, textureLod(uPlaster, vec2(q.x / 2.7, 0.21 + 0.1 * side), 4.0).a);
    s.tone = mix(s.tone, min(vec3(0.24, 0.225, 0.20), 1.3 * s.tone), uYears * (0.08 + 0.40 * dirt) * exp(-p.y / (0.005 + 0.010 * dirt)));
  }
  s.n = normalize(s.n);
}
// What a ray needs to know of a wall beside its pieces, so that both stand in a floor that mirrors: the black seal round the service door's leaf and the edge of its frame, and of the
// skirting the crack under it and the light on its upper edge.
void wallMet(inout Face s, vec3 p, float wide) {
  vec2 on;
  float deep = atDoor(p, on), rim = min(${f(LEAF.wide / 2)} - abs(on.x), ${f(LEAF.high)} - on.y), under = SKIRT_HIGH - p.y;
#ifdef GARDEN
  // On the move no ray from a pane stops in the dark under the leaf (PHOTO_FRAGMENT): there the leaf has a line at its foot instead.
  if (uRest < 0.5) rim = min(rim, on.y - ${f(LEAF.air - 0.0005)});
#endif
  // The nearest line: how far off it is, how broad, and how much of the light it takes, or gives.
  vec3 edge_;
  if (rim > ${f(-LEAF.frame)} && deep > 0.0004 && deep < ${f(LEAF.proud + 0.001)}) edge_ = rim > 0.0002 ? vec3(rim, 0.0040, 0.94) : vec3(rim + ${f(LEAF.frame)}, 0.0022, 0.3);
  else if (under > -0.0005) edge_ = p.y < under ? vec3(p.y, 0.0022, 0.8) : vec3(under, ${f(BOARD.round)}, -0.3);
  else return;
  s.tone *= 0.96 * (1.0 - edge_.z * line(edge_.x, edge_.y, wide));
}
`;
