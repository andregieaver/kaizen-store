// The service door (D1080): what of it is not in its pieces. Part of `photo-shaders.ts`.

import { HANDLE, LEAF, PIN } from "../solid";
import { f } from "./words";

const [HALF, HIGH, BROAD, OVER] = [LEAF.wide / 2, LEAF.high, LEAF.wide / 2 + LEAF.frame, LEAF.high + LEAF.frame];
/** The middle of the handle's bar, from the leaf's middle towards the lock (`doorHandle` in `solid.ts`). */
const BAR = HALF - LEAF.in - HANDLE.long / 2;

/**
 * What shoes, a trolley and things carried through have left low on its leaf, the same in every room: where a stroke begins and how thick half of it is, how far it goes, and how much of the
 * place it takes. One is broad and faint, the others are small and of different kinds, most of them in the lock's corner, where a foot holds the door open: marks of one size at even
 * distances looked placed on purpose.
 */
export const LEFT = [
  [-0.15, 0.214, 0.013, 0.37, 0.017, 0.13],
  [0.288, 0.046, 0.002, 0.036, 0.03, 0.7],
  [0.309, 0.03, 0.0014, 0.012, 0.009, 0.5],
  [-0.251, 0.583, 0.0006, 0.011, -0.088, 0.5],
] as const;

export const DOOR = /* glsl */ `
uniform vec4 uLeaf;                  // the service door: the middle of its leaf at the foot of its wall, and the way from there to its lever (leafNumbers; none: far off)

// Where at the service door a place is: from the leaf's middle towards the lever, and over the floor. What is returned is how far it lies off the wall's face, and tells the door's parts: the
// leaf hangs behind that, and the frame stands before it.
float atDoor(vec3 p, out vec2 at) {
  vec2 off = p.xz - uLeaf.xy;
  at = vec2(dot(off, uLeaf.zw), p.y);
  return abs(off.x * uLeaf.w - off.y * uLeaf.z);
}
// How far outside of its frame a place on its wall is; nothing on the door itself, and metres on any other wall.
float besideDoor(vec2 at, float deep) { return deep < ${f(LEAF.proud + 0.001)} ? max(max(abs(at.x) - ${f(BROAD)}, at.y - ${f(OVER)}), 0.0) : 9.0; }
#if defined(LETTERS) || defined(WORK) || defined(GROUND) || defined(THINGS)
// No word and no work hangs so close to a door that its frame could throw a shadow there, and neither the floor before it nor what is screwed to it has any of that.
float pastDoor(vec3 p, vec3 n, vec3 d, float wide) { return 1.0; }
#else
// How much light from the way d comes past the door's frame and past the bar of its handle, to the wall beside it and to the leaf: both faces are plain, so it is told by where that way leaves them.
// The handle's shadow is a soft one: with several lamps over it, sharp ones would lie side by side on the leaf like bars of their own. Its neck and its end, which come back to the leaf, are in it too:
// without them the bar's would lie on the leaf like a second bar.
float pastDoor(vec3 p, vec3 n, vec3 d, float wide) {
  vec2 on;
  float deep = atDoor(p, on), out_ = dot(d, n);
  if (max(abs(on.x) - ${f(BROAD + 0.1)}, on.y - ${f(OVER + 0.02)}) > 0.0 || deep > ${f(LEAF.back + 0.001)} || abs(dot(n.xz, uLeaf.zw)) + abs(n.y) > 0.5 || out_ < 0.02) return 1.0;
  vec2 slant = vec2(dot(d.xz, uLeaf.zw), d.y) / out_, to = on + (deep + ${f(LEAF.proud)}) * slant, far = ${f(HANDLE.off)} * slant, bar = on + (deep - ${f(LEAF.back)}) * slant + far - vec2(${f(BAR)}, ${f(LEAF.lever)});
  // How far the way passes from the bar, and from the nearer of the two sticks that go from its ends to the leaf: its neck, and the other one, which stops short of it.
  vec2 leg = bar - vec2(sign(bar.x) * ${f(HANDLE.long / 2)}, 0.0);
  float back = clamp(dot(leg, far) / dot(far, far), 0.0, bar.x > 0.0 ? 1.0 : ${f(1 - HANDLE.ends / HANDLE.off)}), rod = min(length(vec2(max(abs(bar.x) - ${f(HANDLE.long / 2)}, 0.0), bar.y * inversesqrt(1.0 + slant.y * slant.y))), length(leg - far * back));
  float soft = 0.0015 + 0.5 * wide, hidden = (1.0 - smoothstep(-soft, soft, max(abs(to.x) - ${f(BROAD)}, to.y - ${f(OVER)}))) * smoothstep(-soft, soft, max(abs(to.x) - ${f(HALF)}, to.y - ${f(HIGH)}));
  return 1.0 - max(0.94 * hidden, 0.75 * (1.0 - smoothstep(${f(HANDLE.round - 0.003)} - soft, ${f(HANDLE.round + 0.003)} + soft, rod)));
}
#endif
`;

/** What is on it, told where it is looked at. After the paint's own words, which it uses. */
export const DOOR_NEAR = /* glsl */ `
// How much of what a dot shows of a piece is taken by a line along the piece's edge. off: how far inside of it the dot's middle is; w: the line's breadth; blur: the dot's.
// A dot on the edge shows only a part of the piece, and the smaller that is, the more of it is line: told without that, a line thinner than a dot is a row of dashes on the move.
float line(float off, float w, float blur) { float half_ = 0.5 * blur + 1e-5; return max(min(w, off + half_) - max(off - half_, 0.0), 0.0) / (min(abs(off), half_) + half_); }
const mat2x3 LEFT[${LEFT.length}] = mat2x3[${LEFT.length}](${LEFT.map((one) => `mat2x3(${one.map(f).join(",")})`).join(",")});
// Sheet steel, painted where it stands: smoother than the wall, glossier and a shade off. Its paint is one even satin, as on photographs of such doors: strokes or clouds in it, however faint, look
// like a picture laid over it. on, deep: as atDoor tells them; thin: how broad a dot is, along the wall and up it.
void doorNear(inout Face s, vec3 p, vec3 n, vec2 on, float deep, vec2 thin, float wide) {
  vec3 a = vec3(n.z, 0.0, -n.x);
  s.tone *= vec3(0.968, 0.966, 0.96);
  s.rough = min(s.rough, 0.36);
  s.f0 = 0.04;
  s.n = n;
  // The sides of the frame, towards the leaf and towards the wall.
  if (abs(dot(n.xz, uLeaf.zw)) + abs(n.y) > 0.5) { s.tone *= 1.0 - 0.14 * exp(-p.y / 0.02); return; }
  float side = sign(on.x), toLever = sign(dot(a.xz, uLeaf.zw));
  vec2 in_ = vec2(${f(HALF)} - abs(on.x), ${f(HIGH)} - on.y);
  bool top = in_.y < in_.x, leaf = deep < ${f(LEAF.back + 0.001)};
  float rim = min(in_.x, in_.y), blur = top ? thin.y : thin.x;
  vec2 way = top ? vec2(0.0, 1.0) : vec2(side * toLever, 0.0), lean = vec2(0.0);
  if (leaf) {
    // It hangs in its frame as doors do, with more air over it than beside it, and least at the lock. There a seal of black rubber shows, pressed flatter here than there, and the leaf's edge is round.
    float seal = (top ? 0.0046 : side > 0.0 ? 0.0027 : 0.0036) + 0.009 * max(textureLod(uPlaster, vec2(top ? on.x : on.y, 0.2 + 0.3 * side) / 2.3, 3.0).a - 0.5, -0.1);
    // Hands that take it by its edge, over the handle, have left a grey that comes and goes there, and rubbed it shiny.
    vec4 worn = textureLod(uPlaster, on / vec2(0.31, 0.62), 2.0);
    vec2 bar = (on - vec2(${f(BAR)}, ${f(LEAF.lever - 0.042)})) / vec2(0.075, 0.034), plate = vec2(on.x - ${f(HALF - LEAF.in)}, abs(on.y - ${f(LEAF.lever - HANDLE.lock / 2 - 0.002)}) - ${f(HANDLE.lock / 2)});
    float above = (on.y - 1.25) / 0.14, rubs = uYears * step(0.0, side) * exp(-above * above - rim / 0.034) * smoothstep(0.30, 0.74, worn.b + 0.5 * (texture(uPlaster, on / vec2(0.7, 2.1)).g - 0.5));
    s.tone *= 1.0 - vec3(0.30, 0.31, 0.34) * rubs;
    s.rough -= 0.1 * rubs;
    // What the handle and its plates keep from the leaf of the light that comes from all over: the stored light knows it by two centimetres, and these are smaller.
    s.tone *= 1.0 - 0.14 * exp(-dot(bar * bar, bar * bar)) - 0.4 * exp(-max(length(plate) - ${f(HANDLE.plate)}, 0.0) / 0.004);
    // What was left low on it (LEFT).
    for (int i = 0; i < ${LEFT.length} && on.y < 0.7; i++) {
      vec2 q = on - LEFT[i][0].xy, d = LEFT[i][1].xy;
      float thick = LEFT[i][0].z, t = dot(q, d) / dot(d, d);
      s.tone = mix(s.tone, rubOff(s.tone), min(uYears * LEFT[i][1].z, 1.0) * clamp(3.0 * worn.r - 0.9, 0.05, 1.0) * smoothstep(-0.1, 0.3, min(t, 1.0 - t)) * smoothstep(thick + wide, 0.5 * thick, length(q - d * t)) * min(1.0, 2.0 * thick / wide));
    }
    lean -= 0.6 * way * line(rim - seal, 0.0018, blur);
    s.tone *= 1.0 - 0.94 * line(rim, seal, blur);
  } else {
    // The frame's face: folded round at both its edges, a little hollow between them. What was carried through has chipped it on the lock's side.
    vec2 hinge = abs(vec2(-on.x - ${f(HALF + PIN.out)}, abs(on.y - ${f(HIGH / 2)}) - ${f(HIGH / 2 - PIN.from)})) - vec2(${f(PIN.round)}, ${f(PIN.half)});
    float inner = line(-rim, 0.0022, blur);
    lean -= way * (0.6 * (line(${f(LEAF.frame)} + rim, 0.0022, blur) - inner) - 0.05 - ${f(0.1 / LEAF.frame)} * rim);
    s.tone = mix(s.tone, rubOff(s.tone), 0.6 * uYears * inner * step(0.0, side) * smoothstep(1.0, 0.6, min(abs(on.y - 0.243) / 0.011, abs(on.y - 0.264) / 0.0025)));
    // Its hinges are pieces of their own, of steel (PIN in solid.ts): here is only the shade they lay on the frame behind them.
    s.tone *= 1.0 - 0.5 * exp(-max(max(hinge.x, hinge.y), 0.0) / 0.0016);
  }
  s.n = normalize(n - lean.x * a - vec3(0.0, lean.y, 0.0));
}
`;
