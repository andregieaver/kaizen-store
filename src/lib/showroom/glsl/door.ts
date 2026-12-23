// The service door (D1080): what of it is not in its pieces. Part of `photo-shaders.ts`.

import { LEAF } from "../solid";
import { f } from "./words";

const [HALF, HIGH, BROAD, OVER] = [LEAF.wide / 2, LEAF.high, LEAF.wide / 2 + LEAF.frame, LEAF.high + LEAF.frame];
/** The lever's bar, as it stands before the leaf: its middle from the leaf's (towards the lever, over the floor), half its size, and how far off the leaf it is (`fittings` in `solid.ts`). */
const BAR = { at: [HALF - LEAF.in - 0.0575, LEAF.lever], half: [0.0675, 0.009], off: 0.049 };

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
#if defined(LETTERS) || defined(WORK) || defined(GROUND)
// No word and no work hangs so close to a door that its frame could throw a shadow there, and the floor before it has none of it.
float pastDoor(vec3 p, vec3 n, vec3 d, float wide) { return 1.0; }
#else
// How much light from the way d comes past the door's frame and past its lever, to the wall beside it and to the leaf: both faces are plain, so it is told by where that way leaves them.
float pastDoor(vec3 p, vec3 n, vec3 d, float wide) {
  vec2 on;
  float deep = atDoor(p, on), out_ = dot(d, n);
  if (max(abs(on.x) - ${f(BROAD + 0.1)}, on.y - ${f(OVER + 0.02)}) > 0.0 || deep > ${f(LEAF.back + 0.001)} || abs(dot(n.xz, uLeaf.zw)) + abs(n.y) > 0.5 || out_ < 0.02) return 1.0;
  vec2 slant = vec2(dot(d.xz, uLeaf.zw), d.y) / out_, to = on + (deep + ${f(LEAF.proud)}) * slant, bar = abs(on + (deep + ${f(BAR.off - LEAF.back)}) * slant - vec2(${f(BAR.at[0])}, ${f(BAR.at[1])})) - vec2(${f(BAR.half[0])}, ${f(BAR.half[1])});
  float soft = 0.0008 + 0.5 * wide, hidden = (1.0 - smoothstep(-soft, soft, max(abs(to.x) - ${f(BROAD)}, to.y - ${f(OVER)}))) * smoothstep(-soft, soft, max(abs(to.x) - ${f(HALF)}, to.y - ${f(HIGH)}));
  return 1.0 - 0.94 * max(hidden, (1.0 - smoothstep(-soft, soft + 0.0008, max(bar.x, bar.y))));
}
#endif
`;

/** What is on it, told where it is looked at. After the paint's own words, which it uses. */
export const DOOR_NEAR = /* glsl */ `
// How much of what a dot shows of a piece is taken by a line along the piece's edge. off: how far inside of it the dot's middle is; w: the line's breadth; blur: the dot's.
// A dot on the edge shows only a part of the piece, and the smaller that is, the more of it is line: told without that, a line thinner than a dot is a row of dashes on the move.
float line(float off, float w, float blur) { float half_ = 0.5 * blur + 1e-5; return max(min(w, off + half_) - max(off - half_, 0.0), 0.0) / (min(abs(off), half_) + half_); }
// Sheet steel, sprayed with the wall's paint: smoother than that, glossier and a shade off. on, deep: as atDoor tells them; thin: how broad a dot is, along the wall and up it.
void doorNear(inout Face s, vec3 p, vec3 n, vec2 on, float deep, vec2 thin, float wide) {
  vec3 a = vec3(n.z, 0.0, -n.x);
  vec2 q = vec2(dot(p, a), p.y), cloud = textureLod(uPlaster, q / 1.9 + 0.37, 3.0).ba - 0.5;
  s.tone *= vec3(0.968, 0.966, 0.96) * (1.0 + 0.06 * cloud.x);
  s.rough = min(s.rough, 0.36 + 0.10 * cloud.y);
  s.f0 = 0.04;
  s.n = n;
  // The sides of the frame, towards the leaf and towards the wall.
  if (abs(dot(n.xz, uLeaf.zw)) + abs(n.y) > 0.5) { s.tone *= 1.0 - 0.14 * exp(-p.y / 0.02); return; }
  float side = sign(on.x), toLever = sign(dot(a.xz, uLeaf.zw));
  vec2 in_ = vec2(${f(HALF)} - abs(on.x), ${f(HIGH)} - on.y), lean = 0.03 * cloud;
  bool top = in_.y < in_.x;
  bool leaf = deep < ${f(LEAF.back + 0.001)};
  float rim = min(in_.x, in_.y), blur = top ? thin.y : thin.x;
  // Shoes and trolleys have marked the foot of both.
  s.tone = mix(s.tone, vec3(0.17, 0.165, 0.16), 0.32 * mark(on, vec2(0.23, 0.11), leaf ? 0.75 : 0.4, 50, 0.0016, wide) * smoothstep(leaf ? 0.46 : 1.2, 0.12, on.y));
  if (leaf) {
    // The leaf. Where it lies against the frame a seal of black rubber shows, pressed flatter here than there; hands have greyed it about the lever, and there is a band at the height of a kick.
    float seal = 0.0034 + 0.012 * max(textureLod(uPlaster, vec2(top ? on.x : on.y, 0.2 + 0.3 * side) / 2.3, 3.0).a - 0.5, -0.1), kick = (on.y - 0.17) / 0.075;
    vec2 hand = (on - vec2(0.33, 1.14)) / vec2(0.10, 0.20), dent = (on - vec2(0.12, 0.74)) / 0.021;
    s.tone *= 1.0 - 0.07 * exp(-dot(hand, hand)) * (0.6 + 4.0 * abs(cloud.x));
    s.tone = mix(s.tone, vec3(0.17, 0.165, 0.16), 0.13 * exp(-kick * kick) * (0.4 + 5.0 * max(cloud.x, 0.0)));
    // What a sticker left when it was taken off.
    float label = max(abs(on.x + 0.05) - 0.044, abs(on.y - 1.56) - 0.029);
    s.tone *= 1.0 + 0.018 * (1.0 - edge(label, 0.0006 + blur)) - 0.07 * (1.0 - smoothstep(0.0004, 0.001 + blur, abs(label))) * min(1.0, 0.0012 / max(blur, 0.0012));
    lean += 0.05 * dent * exp(-dot(dent, dent));
    s.tone *= 1.0 - 0.94 * line(rim, seal, blur);
  } else {
    // The frame's face: folded over at both its edges, joined on the slant in its corners, and rubbed where things are carried through. It turns the leaf on two hinges, each a pin in three rounds.
    vec2 way = top ? vec2(0.0, 1.0) : vec2(side * toLever, 0.0), pin = vec2(-on.x - ${f(HALF + 0.0085)}, abs(on.y - ${f(HIGH / 2)}) - ${f(HIGH / 2 - 0.24)});
    float bare = max(abs(pin.x) - 0.0075, abs(pin.y) - 0.045);
    lean -= 0.5 * way * (line(${f(LEAF.frame)} + rim, 0.0016, blur) - line(-rim, 0.0016, blur));
    s.tone *= 1.0 - 0.35 * (1.0 - smoothstep(0.0002, 0.0005 + thin.x, abs(in_.x - in_.y) * 0.71)) * step(max(in_.x, in_.y), 0.0) * min(1.0, 0.0007 / max(thin.x, 0.0007));
    s.tone *= 1.0 - 0.16 * exp(-p.y / 0.02);
    if (bare < 0.0) {
      s = Face(vec3(0.17, 0.167, 0.16) * (1.0 - 0.85 * (1.0 - edge(abs(abs(pin.y) - 0.015) - 0.0004, 0.7 * thin.y)) * min(1.0, 0.0008 / max(thin.y, 0.0008))), 0.34, 0.4, n);
      lean = vec2(toLever * 1.6 * pin.x / 0.0075, 0.0);
    } else s.tone *= 1.0 - 0.4 * exp(-bare / 0.005);
  }
  s.n = normalize(n - lean.x * a - vec3(0.0, lean.y, 0.0));
}
`;
