// The works on the walls as one sees them close by (D1080): paint and its cloth, prints behind glass, the card round them, frames and plaques.
// Part of `photo-shaders.ts`, for the pieces that belong to a work only (its WORK half): each part says what its surface is made of, which way
// it leans there, and in the end its own colour. What only the nose can see fades out before a dot is too wide to show it.

import { BACKING, MOUNT } from "../solid";
import { f, id } from "./words";

/** How wide a thread of a canvas is, in metres. */
const THREAD = 0.00074;
/** The least a work's edges are taken off, in metres: a bar of a frame, and cloth turned round a stretcher. */
const ROUND = { bar: 0.0009, cloth: 0.0022 };

/** The lamp over a work shines down so much for each metre it comes towards the wall. */
const STEEP = 1.86;
/** Whether a piece of a mount is the card at its back. */
export const AT_BACK = `vAt.x > ${f(BACKING / 2)}`;

/** How much of each of four dots in a row there is at t of the way from the second to the third: a curve through all four that is as light and as dark as they are. */
export const CURVED = "vec2 w0 = t * (-0.5 + t * (1.0 - 0.5 * t)), w1 = 1.0 + t * t * (-2.5 + 1.5 * t), w2 = t * (0.5 + t * (2.0 - 1.5 * t)), w3 = t * t * (-0.5 + 0.5 * t);";
/** How much paint leans for so great a change c of light and dark: a stroke's small one shows whole, a hard edge between two colours hardly. */
export const STROKE = "vec2 lean = -c / (1.0 + 7.0 * dot(c, c));";

export const WORKS = /* glsl */ `
// How much a surface turns away so near its edge, and how much of that a dot as wide as this one still shows.
float turnsAt(float far, float round_, float wide) {
  float reach = max(round_, 1.2 * wide);
  return (1.0 - smoothstep(0.0, reach, far)) * min(1.0, 1.4 * round_ / reach);
}
vec2 turnsAt2(vec2 far, float round_, float wide) { return vec2(turnsAt(far.x, round_, wide), turnsAt(far.y, round_, wide)); }
const float ROUND_CLOTH = ${f(ROUND.cloth)};
// The shade along the foot of a frame's lip: too narrow for the sheet of light to hold. lip: how far off that is, sideways and up.
float shadeInside(vec2 lip) {
  vec2 a = exp(-max(lip, 0.0) / 0.0045), b = exp(-max(lip, 0.0) / 0.0011);
  return (1.0 - 0.32 * a.x) * (1.0 - 0.32 * a.y) * (1.0 - 0.3 * b.x) * (1.0 - 0.3 * b.y);
}
// The card at the back of a mount, of which a narrow strip is seen round the sheet that lies free before it. q: metres from the work's middle. A room's light comes from over the works:
// above the sheet the mount's edge throws its shade there, below it the sheet does. How much of the lamps' light is left is returned.
float behindSheet(inout vec3 L, vec2 q, float wide) {
  vec2 off = abs(q) - uSheet;
  float far = max(off.x, off.y), soft = max(0.0004, 0.5 * wide);
  L *= (1.0 - 0.3 * exp((far - ${f(MOUNT.clear)}) / 0.0012)) * (1.0 - 0.3 * exp(-max(far, 0.0) / 0.0008));
  return q.y > 0.0 ? edge(${f(MOUNT.clear - STEEP * MOUNT.card + MOUNT.card)} - off.y, soft) : 1.0 - edge(${f(STEEP * MOUNT.lifted)} - off.y, soft) * edge(-off.x, soft);
}

// The work's file. Where it has fewer dots than the screen they are joined by a curve through four of them each way: straight lines from one to the next would show as squares.
vec3 fileAt(vec2 at, vec2 size, float wide) {
  at = clamp(at, 0.0, 1.0);
  // At rest many pictures add up, each a little beside the last: every one of them may be sharper than one alone.
  vec3 plain = texture(uPicture, at, uRest > 0.5 ? -0.9 : -0.25).rgb;
  vec2 dots = vec2(textureSize(uPicture, 0));
  float curved = smoothstep(1.0, 1.5, size.x / (dots.x * wide));
  if (curved <= 0.0) return plain;
  vec2 p = at * dots, c = floor(p - 0.5) + 0.5, t = p - c;
  ${CURVED}
  vec2 w = w1 + w2, a = (c - 1.0) / dots, b = (c + w2 / w) / dots, d = (c + 2.0) / dots;
  vec3 sum = textureLod(uPicture, b, 0.0).rgb * w.x * w.y
    + textureLod(uPicture, vec2(a.x, b.y), 0.0).rgb * w0.x * w.y + textureLod(uPicture, vec2(d.x, b.y), 0.0).rgb * w3.x * w.y
    + textureLod(uPicture, vec2(b.x, a.y), 0.0).rgb * w.x * w0.y + textureLod(uPicture, vec2(b.x, d.y), 0.0).rgb * w.x * w3.y;
  return mix(plain, max(sum / (w.x * w.y + (w0.x + w3.x) * w.y + w.x * (w0.y + w3.y)), 0.0), curved);
}

// Counted from a dark grey, not from black: in a near-black ground a file has little but its own noise, and paint made of that looks like crumpled leather.
float weight(vec2 at, float level) { return 1.15 * log(dot(textureLod(uPicture, at, level).rgb, vec3(0.3, 0.6, 0.1)) + 0.2); }
// Which way paint leans that a brush put on, told by the file's own light and dark: light paint lies thicker than dark. A small change from one
// dot to the next is a stroke; where a colour ends sharply at another it may lie as flat as a print, and nothing is made of it.
vec2 strokesAt(vec2 at, vec2 size, float reach, float level) {
  vec2 e = reach / size;
  vec2 c = vec2(weight(at + vec2(e.x, 0.0), level) - weight(at - vec2(e.x, 0.0), level), weight(at + vec2(0.0, e.y), level) - weight(at - vec2(0.0, e.y), level));
  ${STROKE}
  return lean;
}

// Long low ridges side by side, none like the next nor the same for long: the threads of a cloth, or the tracks of a brush's hairs. across: which way it is over them, per: how many there are in
// a metre across, and how often each changes along.
vec2 ridges(vec2 q, vec2 across, vec2 per, float own) { return across * (field(vec2(dot(q, across) * per.x, dot(q, vec2(-across.y, across.x)) * per.y), own) - 0.5); }

// Paint on its cloth. q: metres from its middle. Its own colour is returned.
vec3 paintSeen(inout Face s, vec3 X, vec2 at, vec2 size, float wide) {
  vec3 own = fileAt(at, size, wide);
  vec2 q = (at - 0.5) * size, swell = texture(uPlaster, q / 2.3 + 0.17 * float(uWork)).ba - 0.5, lean = 0.08 * swell;
  float seen = 1.0 - smoothstep(0.0012, 0.0042, wide), dark = 1.0 - smoothstep(0.0, 0.25, dot(own, vec3(0.3, 0.6, 0.1)));
  if (seen > 0.0) {
    float dot_ = size.x / float(textureSize(uPicture, 0).x), fine = max(0.9 * dot_, wide), level = max(log2(fine / dot_), 0.0);
    if (uPainted > 0.0) lean += seen * uPainted * (0.6 * strokesAt(at, size, fine, level) + 0.32 * strokesAt(at, size, 3.2 * fine, level + 1.4));
  }
  // Varnish: a broad soft sheen, a little sharper on dark paint, and nowhere the same for long.
  s.rough = mix(0.43, 0.35, dark) + 0.2 * (texture(uPlaster, q / 1.4 + 0.3).b - 0.5);
  // Where a stroke ends the paint has a rim, steeper than all between, and there the varnish gathers: a rim that faces a steep lamp glints, but only here and there, for none is
  // whole, and mostly near the top of a work. For who stands still only: on the move so small a light would flicker.
  // In a dark ground a file has no strokes to show, but the brush left them there too: from where the tracks of its hairs run together, a few of them, slanting as a hand moves, still
  // find the lamp, in some places more than in others. Single dots strewn evenly would be dust.
  float rim = 0.0;
  if (uRest > 0.5 && seen * uPainted > 0.0) {
    float here = field(q * 120.0, 2.0 + float(uWork)), some = dark * smoothstep(0.0005, 0.001, wide) * smoothstep(0.44, 0.78, field(q * 22.0, 9.0 + float(uWork)));
    if (some > 0.0) lean += some * smoothstep(0.62, 1.0, field(vec2(100.0 * q.x + 40.0 * q.y, 820.0 * q.y - 260.0 * q.x), 8.0)) * vec2(0.8 * swell.x, 0.24);
    rim = seen * uPainted * smoothstep(0.07, 0.17, length(lean)) * smoothstep(0.52, 0.76, here);
    lean *= 1.0 + 1.8 * rim;
    s.rough = mix(s.rough, 0.3, 0.8 * rim);
  }
  // Where the paint is thin the cloth shows through it: threads over and under, softened by size and ground. Where it is thick the brush's hairs have left their tracks, along the stroke.
  // Each stroke runs one of eight ways and ends where the next begins: turned by every small change in the picture its tracks would swirl. In an even ground they run as the painter's arm went.
  // Black paint has no colour for a relief to shade, only the lamp's gleam, and that would make an engraving of it: so it gets less.
  float close = 1.0 - smoothstep(0.0003, 0.00062, uRest > 0.5 ? wide : 1.8 * wide);
  if (close > 0.0) {
    float thin = uPainted > 0.0 ? field(q * 21.0, float(uWork)) - 0.55 : 0.2, much = close * (1.0 - rim) * (1.0 - 0.6 * dark) * smoothstep(0.0, 0.3, abs(thin));
    if (thin > 0.0) lean += 0.19 * much * (ridges(q, vec2(1.0, 0.0), vec2(${f(1 / THREAD)}, ${f(0.42 / THREAD)}), 31.0) + ridges(q, vec2(0.0, 1.0), vec2(${f(1 / THREAD)}, ${f(0.42 / THREAD)}), 32.0));
    else {
      vec2 run = strokesAt(at, size, 0.007, log2(0.006 * float(textureSize(uPicture, 0).x) / size.x)) + 0.1 * vec2(cos(9.0 * swell.x), sin(9.0 * swell.x));
      float turned = atan(run.y, run.x) * 2.5464791 + 0.8 * field(q * 90.0, 3.0), way = floor(turned), turn = way * 0.3926991;
      lean += 0.36 * much * uPainted * smoothstep(0.0, 0.12, 0.5 - abs(turned - way - 0.5)) * ridges(q, vec2(cos(turn), sin(turn)), vec2(1500.0, 60.0), 40.0 + mod(way, 8.0));
    }
  }
  s.n = normalize(s.n + X * lean.x + vec3(0.0, lean.y, 0.0));
  // On the move there is one picture a moment: what glints would flicker, so its light is spread instead.
  if (uRest < 0.5) s.rough = min(0.45, s.rough + 0.25 * length(lean));
  s.f0 = 0.03;
  return own;
}

// A print behind its glass: a sheet held at its upper edge is never quite flat.
vec3 paperSeen(inout Face s, vec3 X, vec2 at, vec2 size, float wide) {
  vec2 lean = 0.18 * (texture(uPlaster, (at - 0.5) * size / 3.1 + 0.29 * float(uWork)).ba - 0.5);
  s.n = normalize(s.n + X * lean.x + vec3(0.0, lean.y, 0.0));
  return fileAt(at, size, wide);
}

// The sides of a canvas. deep: how far back from its front, over: how far from the end of this side. Cloth is folded over at the corners.
vec3 clothSeen(inout Face s, vec2 at, vec2 size, float deep, float over, float wide) {
  vec3 own = uSides.rgb;
  bool lying = abs(s.n.y) > 0.5;
  s.rough = 0.6;
  if (uSides.a < 0.5) {
    // Painted round by hand: the colours at the picture's edge go on over the side, drawn out, run together and a shade darker. Were the picture itself turned
    // over like a page, it would meet its own mirror image along the edge, and make a butterfly at the corner, as no canvas does.
    float run = lying ? at.x * size.x : at.y * size.y, high = lying ? size.y : size.x, gone = smoothstep(0.0, 0.009, deep), w = float(uWork);
    float in_ = (0.2 * deep + 0.003 * gone * wave(run * 60.0, w)) / high, along = (run + 0.18 * deep * (field(vec2(run * 30.0, deep * 25.0), 5.0 + w) - 0.5)) / (lying ? size.x : size.y);
    in_ = (lying ? at.y : at.x) > 0.5 ? 1.0 - in_ : in_;
    own = textureLod(uPicture, clamp(lying ? vec2(along, in_) : vec2(in_, along), 0.0, 1.0), max(log2(max(wide, 0.0036 * gone) * float(textureSize(uPicture, 0).x) / size.x), 0.0)).rgb;
    // The brush was drawn over the edge, and its hairs left their tracks; a print has none there either.
    own *= 1.0 - gone * (0.12 + 0.34 * uPainted * (1.0 - smoothstep(0.0006, 0.0022, wide)) * (field(vec2(run * 640.0, deep * 38.0), w) * 0.6 + 0.4 * field(vec2(run * 210.0, deep * 60.0), w) - 0.5));
    s.rough = 0.66;
  } else if (dot(uSides.rgb, vec3(1.0)) > 1.0) {
    // Primed white, and here and there a stroke that went on past the edge.
    vec2 lies = lying ? vec2(at.x, step(0.5, at.y)) : vec2(step(0.5, at.x), at.y);
    float along = dot(at * size, vec2(1.0)), past_ = 0.0035 * smoothstep(0.45, 0.9, wave(along * 38.0, 3.0 + float(uWork))) + 0.0012 * wave(along * 260.0, 90.0 + float(uWork));
    own = mix(own * (0.97 + 0.04 * field(vec2(along * 90.0, deep * 300.0), 1.0)), textureLod(uPicture, lies, 2.0).rgb, 0.85 * (1.0 - smoothstep(past_ - 0.0004 - wide, past_ + 0.0004 + wide, deep)));
  }
  float fold = abs(over - 0.004 - 0.55 * deep);
  own *= 1.0 - 0.4 * (1.0 - smoothstep(0.0, max(0.0006, wide), fold)) * min(1.0, 0.0006 / max(wide, 0.0006));
  s.f0 = 0.03;
  return own;
}

// One of a frame's bars. in_: how far in from the frame's outer edges, sideways and up; run: the same across this bar, from its outer side (under 0)
// over its front to the lip inside (over uBar).
void barSeen(inout Face s, vec3 N, vec3 X, vec2 in_, float wide) {
  bool front = dot(N, uFacing) > 0.9, lying = front ? in_.y < in_.x : abs(N.y) > 0.5;
  float run = lying ? in_.y : in_.x, along = lying ? vAt.x : vAt.y;
  // Each of the four bars is cut from another board, and the next frame's from another batch of wood: no two frames in the room are alike.
  float board = speck(vec3(float(uWork), lying ? (vAt.y > 0.0 ? 1.0 : 2.0) : (vAt.x > 0.0 ? 3.0 : 4.0), 5.0)), batch = speck(vec3(float(uWork), 7.0, 5.0));
  vec3 aside = lying ? vec3(0.0, sign(vAt.y), 0.0) : X * sign(vAt.x);
  if (front) s.n += aside * (turnsAt(run, ${f(ROUND.bar)}, wide) - turnsAt(uBar - run, ${f(ROUND.bar)}, wide));
  else s.n += uFacing * turnsAt(run < 0.5 * uBar ? -run : run - uBar, ${f(ROUND.bar)}, wide);
  if (uWood > 0.5) {
    vec2 q = vec2(run + 0.41 * board + 0.23 * batch, (board > 0.5 ? along : -along) + 1.7 * board + 2.9 * batch) / (0.85 + 0.5 * fract(7.0 * board));
    vec3 grain = texture(uOak, q, uRest > 0.5 ? -0.8 : 0.0).rgb;
    s.tone *= grain * (0.84 + 0.22 * board) * (0.88 + 0.22 * batch) * mix(vec3(1.03, 1.0, 0.94), vec3(0.98, 1.0, 1.05), fract(13.0 * board));
    s.rough = 0.36 + 0.14 * (1.0 - grain.r);
    float close = 1.0 - smoothstep(0.0003, 0.0009, wide);
    if (close > 0.0) {
      // Pores: short dark lines along the grain, open where the wood was sanded across them.
      float pore = smoothstep(0.62, 0.86, field(vec2((run + 0.41 * board) * 2300.0, along * 95.0 + 9.0 * board), 4.0)) * smoothstep(0.35, 0.6, field(vec2(run * 260.0, along * 14.0), 7.0));
      s.tone *= 1.0 - 0.42 * close * pore;
      s.rough += 0.2 * close * pore;
    }
  } else {
    // Sprayed lacquer over wood: a trace of its grain, and nowhere quite level.
    vec2 wave = texture(uPlaster, vec2(run / 0.05, along / 1.9) + board).rg - 0.5;
    s.n += 0.02 * (aside * wave.x + (lying ? X : vec3(0.0, 1.0, 0.0)) * wave.y);
    s.rough *= 0.92 + 0.2 * wave.x;
    // White lacquer is never as white as the paper within it, nor as the wall behind in the same light.
    s.tone *= (0.985 + 0.03 * board) * mix(1.0, 0.86, smoothstep(0.2, 0.6, s.tone.g));
  }
  s.n = normalize(s.n);
  // Hands and years have rubbed its edges, here more and there less: paler there, and smoother.
  float arris = front ? min(run, uBar - run) : min(abs(run), abs(run - uBar)), worn = (1.0 - smoothstep(0.0003, max(0.0014, 1.3 * wide), arris)) * min(1.0, 0.0011 / max(wide, 0.0011)) * smoothstep(0.38, 0.72, field(vec2(along * 17.0, 31.0 * board), 3.0));
  s.tone = mix(s.tone, 1.3 * s.tone + 0.02, 0.6 * worn);
  s.rough -= 0.07 * worn;
  if (front) {
    // The mitre: a hairline, and a little of its shade on either side where the two bars were filled and sanded.
    float mitre = abs(in_.x - in_.y) * 0.7071, thin = max(0.00035, 0.8 * wide);
    if (max(in_.x, in_.y) < uBar) {
      float joint = (1.0 - smoothstep(0.0, thin, mitre)) * min(1.0, 0.0008 / thin);
      s.tone *= 1.0 - (uWood > 0.5 ? 0.75 : 0.5) * joint;
      // On black lacquer no darker line is seen, but the lacquer sinks a little into the joint, and its sheen breaks there.
      if (uWood < 0.5) s.n = normalize(s.n + 0.2 * joint * sign(in_.x - in_.y) * (X * sign(vAt.x) - vec3(0.0, sign(vAt.y), 0.0)));
    }
  }
}
`;

/** What of a work lies behind its glass, where it has one. */
export const GLAZED = `(OF == ${id("work")} || OF == ${id("mount")})`;
