// The works on the walls as one sees them close by (D1080): paint and its cloth, prints behind glass, the card round them, frames and plaques.
// Part of `photo-shaders.ts`, for the pieces that belong to a work only (its WORK half): each part says what its surface is made of, which way
// it leans there, and in the end its own colour. What only the nose can see fades out before a dot is too wide to show it.

import { BACKING, MOUNT } from "../solid";
import { f, id } from "./words";

/** How wide a thread of a canvas is, in metres. */
const THREAD = 0.00074;
/** The least a work's edges are taken off, in metres: a bar of a frame, and cloth turned round a stretcher. */
const ROUND = { bar: 0.0012, cloth: 0.0036 };
/** Inside the face of a black or an oak frame lies a lip, so wide and so much deeper, in metres. */
const LIP = { wide: 0.0065, deep: 0.005 };
/** Whether a frame painted white has lost a chip of its paint: one in six, so at most two in a room. batch: the number each frame is made of. */
export const CHIPPED = "fract(24.0 * batch) > 0.86";
/** The bars a canvas is stretched on are so wide, in metres: their inner edge presses through it. */
const BARS = 0.047;

/** The lamp over a work shines down so much for each metre it comes towards the wall. */
const STEEP = 1.86;
/** Whether a piece of a mount is the card at its back. */
export const AT_BACK = `vAt.x > ${f(BACKING / 2)}`;

/** How much of each of four dots in a row there is at t of the way from the second to the third: a curve through all four that is as light and as dark as they are. */
export const CURVED = "vec2 w0 = t * (-0.5 + t * (1.0 - 0.5 * t)), w1 = 1.0 + t * t * (-2.5 + 1.5 * t), w2 = t * (0.5 + t * (2.0 - 1.5 * t)), w3 = t * t * (-0.5 + 0.5 * t);";
/** How much paint leans for so great a change c of light and dark: a stroke's small one shows whole, a hard edge between two colours hardly. */
export const STROKE = "vec2 lean = -c / (1.0 + 7.0 * dot(c, c));";

/** How much is seen of the small marks on an edge, by how wide a dot is, in metres. */
export const NEAR_BY = "1.0 - smoothstep(0.0012, 0.0024, wide)";
/** What is left there of a painting's gloss, which gleams in its bend as a hair's breadth of white: from further off that is spread over the whole dot, and lost in it. turned: how much the cloth bends, hand: how much is seen of small marks (nearBy). */
export const DULLED = "s.rough = mix(s.rough, 0.62, min(1.6 * turned, 1.0) * (1.0 - hand));";

export const WORKS = /* glsl */ `
// What the dice's field() tells, a smooth patch from 0 to 1 for each whole place, found in the plaster's bumps with one look: a program that has twenty of them is a third shorter for it.
float uneven(vec2 p, float k) { return 1.5 * textureLod(uPlaster, (p + k * vec2(37.0, 71.0)) / 230.0, 0.0).r - 0.25; }
// How much a surface turns away so near its edge, and how much of that a dot as wide as this one still shows.
float turnsAt(float far, float round_, float wide) {
  float reach = max(round_, 1.2 * wide);
  return (1.0 - smoothstep(0.0, reach, far)) * min(1.0, 1.4 * round_ / reach);
}
vec2 turnsAt2(vec2 far, float round_, float wide) { return vec2(turnsAt(far.x, round_, wide), turnsAt(far.y, round_, wide)); }
// What only who is near sees of an edge: where it was struck, rubbed and pulled. Such marks are a millimetre or two wide. In a dot as wide as they are one look finds them and the next does not, and
// the edge would be a row of single bright dots: so from there on it is one even line, a little lighter than what lies beside it.
float nearBy(float wide) { return ${NEAR_BY}; }
// Cloth goes round its bar in a bow, here a little wider and there less. along: where on that edge, in metres; fine: how much is seen of that (nearBy).
float roundOf(float along, float fine) { return ${f(ROUND.cloth)} * mix(1.0, max(0.45, 0.45 + 1.1 * uneven(vec2(along * 26.0, uWork), 3.0)), fine); }
// The shade along the foot of a frame's lip: too narrow for the sheet of light to hold. lip: how far off that is, sideways and up.
float shadeInside(vec2 lip) {
  vec2 a = exp(-max(lip, 0.0) / 0.0045), b = exp(-max(lip, 0.0) / 0.0011);
  return (1.0 - 0.32 * a.x) * (1.0 - 0.32 * a.y) * (1.0 - 0.3 * b.x) * (1.0 - 0.3 * b.y);
}
// A painting lies deeper in its frame than a print behind its pane, and the light comes from over the works and from the room's middle: the upper bar keeps some of it off a strip under it, and
// the bar on that side off a narrower one. It is darkest in the corner between them. q: metres from its middle, side: on which side of it the room's middle is, much: how much of the light that is.
float shadeUnder(vec2 q, float side, float much) {
  vec2 off = max(uHalf - uBar - vec2(side * q.x, q.y), 0.0), far = 0.7 * exp(-off / vec2(0.006, 0.01)) + 0.45 * exp(-off / vec2(0.018, 0.03));
  return (1.0 - much * far.y) * (1.0 - 0.6 * much * far.x);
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
vec2 ridges(vec2 q, vec2 across, vec2 per, float own) { return across * (uneven(vec2(dot(q, across) * per.x, dot(q, vec2(-across.y, across.x)) * per.y), own) - 0.5); }

// Paint on its cloth. own: its colour, q: metres from its middle, aside: how far one stands to its right, for each metre off. Two shares are returned: of a lamp's light, what comes to it past the
// strokes above it; and of what a varnish mirrors, what is seen of it here.
vec2 paintSeen(inout Face s, vec3 own, vec3 X, vec2 at, vec2 size, float aside, float wide) {
  float left = 1.0, light = dot(own, vec3(0.3, 0.6, 0.1));
  vec2 q = (at - 0.5) * size, in_ = 0.5 * size - abs(q), swell = texture(uPlaster, q / 2.3 + 0.17 * float(uWork)).ba - 0.5, lean = 0.08 * swell;
  float seen = uPainted * (1.0 - smoothstep(0.0012, 0.0042, wide)), dark = 1.0 - smoothstep(0.0, 0.25, light), dots = float(textureSize(uPicture, 0).x) / size.x;
  float close = 1.0 - smoothstep(0.0003, 0.00062, uRest > 0.5 ? wide : 1.8 * wide), thin = uPainted > 0.0 ? uneven(q * 21.0, float(uWork)) - 0.55 : 0.2;
  // Few places of a painting are thick: its lights, and where a stroke was set down or ran out. The rest is as flat as its cloth.
  float thick = smoothstep(0.55, 1.05, uneven(q * 19.0, float(uWork) + 2.0) + 0.5 * sqrt(light));
  // A varnish shines as one: most near the top, where it looks up at the roof and the lamps, and on the side further off, that one sees the most aslant, and so it thins out over half a metre
  // and more. Anything smaller would lie on the picture like a smear. One painting was given more of it than the next.
  float shiny = uPainted * (0.6 + 0.8 * fract(0.618034 * float(uWork) + 0.1)) * smoothstep(0.45, 1.25, 0.8 * at.y + 0.3 * (0.5 - clamp(3.0 * aside, -1.0, 1.0) * (at.x - 0.5)) + 0.3 * uneven(q * 0.9, float(uWork) + 5.0));
  if (seen > 0.0) {
    float fine = max(0.9 / dots, wide), level = max(log2(fine * dots), 0.0);
    lean += seen * mix(0.16, 0.7, thick) * (strokesAt(at, size, fine, level) + 0.8 * strokesAt(at, size, 3.2 * fine, level + 1.4));
    // A lamp shines down steeply: what lies thick throws a little shadow on what is under it.
    float over = max(weight(at + vec2(0.0, 2.0 * fine / size.y), level + 0.5) - weight(at, level + 0.5), 0.0);
    left -= 1.6 * thick * seen * over / (1.0 + 7.0 * over * over);
    if (uRest > 0.5 || close > 0.0 && thin < 0.0) {
      // Each stroke runs one of eight ways and ends where the next begins: turned by every small change in the picture its tracks would swirl. In an even ground they run as the painter's arm went.
      vec2 run = strokesAt(at, size, 0.007, log2(0.006 * dots)) + 0.1 * vec2(cos(9.0 * swell.x), sin(9.0 * swell.x));
      float turned = atan(run.y, run.x) * 2.5464791 + 0.8 * uneven(q * 90.0, 3.0), way = floor(turned), turn = way * 0.3926991;
      vec2 across = vec2(cos(turn), sin(turn)) * smoothstep(0.0, 0.12, 0.5 - abs(turned - way - 0.5));
      // What the brush pushed aside stands up in crests along the stroke, few of them steep. They stand where the picture has strokes. From close by their own slopes are seen instead. For who stands still only: on the move so small a light would flicker. Black
      // paint has no colour for a relief to shade, only the lamp's gleam, and that would make an engraving of it: so it gets less.
      if (uRest > 0.5) {
        vec2 crest = ridges(q, across, vec2(310.0, 34.0), 50.0 + mod(way, 8.0));
        lean += 1.5 * seen * thick * smoothstep(0.0007, 0.0018, wide) * smoothstep(0.02, 0.1, length(lean)) * length(crest) * crest;
      }
      // Its hairs' own tracks, from near by.
      if (thin < 0.0) lean += 0.36 * close * uPainted * (1.0 - 0.6 * dark) * smoothstep(0.0, 0.3, -thin) * ridges(q, across, vec2(1500.0, 60.0), 40.0 + mod(way, 8.0));
    }
  }
  // Where the paint is thin the cloth shows through it: threads over and under, softened by size and ground.
  if (close > 0.0 && thin > 0.0) lean += 0.19 * close * (1.0 - 0.6 * dark) * smoothstep(0.0, 0.3, thin) * (ridges(q, vec2(1.0, 0.0), vec2(${f(1 / THREAD)}, ${f(0.42 / THREAD)}), 31.0) + ridges(q, vec2(0.0, 1.0), vec2(${f(1 / THREAD)}, ${f(0.42 / THREAD)}), 32.0));
  // Some of its threads are thicker than the next, and press through all paint: long and faint, along it and across.
  if (uRest > 0.5) lean += 0.045 * (1.0 - 0.6 * thick) * (ridges(q, vec2(1.0, 0.0), vec2(270.0, 24.0), 33.0) + ridges(q, vec2(0.0, 1.0), vec2(270.0, 24.0), 34.0));
  // The cloth is no plane: the inner edges of its bars press through it, and at its corners, where it was pulled tight and folded, it lies in faint rays.
  vec2 bar = (in_ - ${f(BARS)}) / 0.01;
  float far = length(in_) + 1e-4;
  lean += sign(q) * (0.08 * bar * exp(-bar * bar) + 0.03 * exp(-far / 0.06) * sin(17.0 * atan(in_.y, in_.x) + float(uWork)) * vec2(in_.y, -in_.x) / far);
  s.rough = mix(0.45, 0.27, min(shiny, 1.0));
  s.n = normalize(s.n + X * lean.x + vec3(0.0, lean.y, 0.0));
  // On the move there is one picture a moment: what glints would flicker, so its light is spread instead.
  if (uRest < 0.5) s.rough = min(0.45, s.rough + 0.25 * length(lean));
  s.f0 = 0.04;
  return vec2(left, shiny);
}

// A print behind its glass: a sheet held at its upper edge is never quite flat.
void paperSeen(inout Face s, vec3 X, vec2 at, vec2 size) {
  vec2 lean = 0.18 * (texture(uPlaster, (at - 0.5) * size / 3.1 + 0.29 * float(uWork)).ba - 0.5);
  s.n = normalize(s.n + X * lean.x + vec3(0.0, lean.y, 0.0));
}

// The sides of a canvas. own: the picture there, which goes on over the edge the other way round, as whoever prints and stretches one has it. deep: how far back from its
// front, over: how far from the end of this side. Cloth is folded over at the corners.
vec3 clothSeen(inout Face s, vec3 own, vec2 at, vec2 size, float deep, float over, float wide) {
  bool lying = abs(s.n.y) > 0.5, white = uSides.a > 0.5 && dot(uSides.rgb, vec3(1.0)) > 1.0;
  s.rough = 0.6;
  s.f0 = 0.03;
  if (uSides.a > 0.5) own = uSides.rgb;
  float along = lying ? at.x * size.x : at.y * size.y, back = (lying ? vSize.y : vSize.x) - deep;
  if (white || uPainted > 0.0 && uSides.a < 0.5) {
    // Primed white, a little dirty, and the paint of the front ends a few millimetres past the edge, in one slow line that is ragged in two or three places. Or painted like the front, but in a hurry and by whoever thought
    // nobody looks there: duller, and dragged round the edge.
    vec3 round_ = textureLod(uPicture, lying ? vec2(at.x, step(0.5, at.y)) : vec2(step(0.5, at.x), at.y), white ? 2.0 : 3.0).rgb;
    float past_ = 0.001 + 0.011 * uneven(vec2(along * 3.1, uWork), 2.0);
    if (uRest > 0.5) past_ += 0.009 * smoothstep(0.6, 0.85, uneven(vec2(along * 4.7, uWork), 3.0)) * (uneven(vec2(along * 61.0, uWork), 4.0) - 0.4);
    own = white ? mix(own * mix(vec3(1.0), vec3(0.86, 0.84, 0.79), uneven(vec2(along * 9.0, deep * 40.0), 1.0)), round_, 0.85 * (1.0 - smoothstep(past_ - wide, past_ + wide, deep))) : 0.95 * mix(own, round_, 0.6);
  }
  // The light runs out along it, and in the crack between cloth and wall there is hardly any. It was pulled tight by hand, here more and there less, and its thick threads show.
  float pulled = 0.0;
  if (uRest > 0.5) pulled = uneven(vec2(along * 6.0, uWork), 5.0) + 0.25 * uneven(vec2(along * 30.0, deep * 330.0), 6.0) + 0.25 * uneven(vec2(along * 330.0, deep * 30.0), 7.0) - 0.75;
  own *= (1.0 - 0.3 * smoothstep(0.0, 0.03, deep)) * (1.0 - 0.45 * exp(-back / 0.005)) * (1.0 + (white ? 0.16 : 0.5) * pulled);
  // At its corners it is folded over: a dark crease runs from the corner to the back, what lies on top is a hair higher, and along its edge the paint is cracked.
  float fold = (over - 0.003 - (0.75 + 0.3 * pulled) * deep) / max(0.0011, wide), thin = min(1.0, 0.0016 / wide);
  return own * (1.0 - 0.7 * thin * exp(-fold * fold)) * (1.0 - 0.12 * step(fold, 0.0)) + (0.3 * own + 0.02) * thin * exp(-(fold - 1.8) * (fold - 1.8));
}

// What lies on a pane, and how much of the light on it that throws back: dust along its foot and in its corners, where no cloth comes. q: metres from its middle, lip: how far off the frame's lip is,
// sideways and up.
float onPane(vec2 q, vec2 lip) { return 0.02 * exp(-(lip.x + lip.y) / 0.011) + (q.y < 0.0 ? 0.014 * exp(-lip.y / 0.0035) : 0.0); }

// One of a frame's bars. in_: how far in from the frame's outer edges, sideways and up; run: the same across this bar, from its outer side (under 0)
// over its front to the lip inside (over uBar).
void barSeen(inout Face s, vec3 N, vec3 X, vec2 in_, vec3 V, float wide) {
  bool front = dot(N, uFacing) > 0.9, lying = front ? in_.y < in_.x : abs(N.y) > 0.5, black = uWood < 0.5 && s.tone.g < 0.1, wood = black || uWood > 0.5;
  float run = lying ? in_.y : in_.x, along = lying ? vAt.x : vAt.y;
  // Each of the four bars is cut from another board, and the next frame's from another batch of wood: no two frames in the room are alike, and those that hang side by side least of all (0.618).
  // What else differs from frame to frame is drawn from the same number, times 4, 7, 9, 12 and 17: times 5 or 13 it would hardly change from one to the next.
  // used: how much a frame has been through. figure: how its wood was sawn, on the quarter into fine straight lines (0), or through the middle of the tree into broad and quiet ones (1).
  float board = speck(vec3(float(uWork), lying ? (vAt.y > 0.0 ? 1.0 : 2.0) : (vAt.x > 0.0 ? 3.0 : 4.0), 5.0)), batch = fract(0.618034 * float(uWork) + 0.35), used = fract(7.0 * batch), figure = fract(4.0 * batch);
  vec3 aside = lying ? vec3(0.0, sign(vAt.y), 0.0) : X * sign(vAt.x);
  // A real frame is no plain box: its face ends in a step, and inside that a lip lies deeper. Its pieces know nothing of it, so what one sees past the face's edge is reckoned here, from where one
  // stands, and no two were planed alike. ends: how wide the lip is. part: 0 the face, or an outer side; 1 the side of the step; 2 the lip; 3 the dark between that and the work. bar: how wide what is seen is, from run 0 on.
  float bar = uBar, foot = 1.0, ends = ${f(LIP.wide)} * (0.75 + 0.65 * used), left = ${f(LIP.deep)} * (0.8 + 0.6 * fract(3.0 * batch)) - (front ? 0.0 : run - uBar), past = min(run, uBar) - uBar + ends;
  int part = 0;
  if (wood && run > 0.0 && left > 0.0) {
    if (past > 0.0) {
      float lean = left * dot(V, aside) / max(dot(V, uFacing), 0.2), deep = 0.0;
      past += lean;
      part = past < 0.0 ? 1 : past < ends ? 2 : 3;
#ifndef STILL
      // Seen nearly straight on, the step's side and the dark at the lip's foot are a hair each. One look finds such a hair or not, and on a walk it flashed all along the bar: so the first is only
      // told where it is as wide as a dot, and the second as far as it fills one.
      part = past < 0.0 && -lean > wide ? 1 : 2;
      deep = min(past + 0.5 * wide, ends + lean);
      deep = max(deep - max(ends, past - 0.5 * wide), 0.0) / (deep - past + 0.5 * wide);
#endif
      run = max(past, 0.0);
      bar = ends;
      front = part == 2;
      s.n = part == 1 ? -aside : uFacing;
      // The lamp hangs over the work: the upper bar's step takes it from the lip under it. And in the corner at its foot it is always darker.
      foot = part == 1 ? 0.8 : part == 3 ? 0.12 : mix((lying && vAt.y > 0.0 ? 0.42 : 0.92) * (1.0 - 0.45 * exp(-run / 0.0016)), 0.12, deep);
    } else bar -= ends;
  }
  // Its edges were taken off by hand, here more and there less, and what was sanded is never flat to its very edge. arris: how far off the next edge is, the outer one or the lip's.
  bool lip = run > 0.5 * bar;
  float round_ = ${f(ROUND.bar)} * (0.7 + 0.8 * uneven(vec2(along * 11.0, 17.0 * board), 6.0)), over = part > 0 ? 0.0 : 2.0 * run / bar - 1.0, arris = part == 0 || lip ? abs(lip ? run - bar : run) : 1.0, sharp = wide;
  // Who stands still and near sees an edge as it is: flattened here and there where something struck it. fine: how near he is.
  float fine = nearBy(wide);
  if (uRest > 0.5) {
    round_ *= part > 0 ? 0.6 : 1.2 + 0.5 * uWood + (wood ? 1.1 : 0.0) * fine * smoothstep(0.78, 1.0, uneven(vec2(along * 31.0, 23.0 * board + (lip ? 9.0 : 0.0)), 5.0));
    sharp *= 1.0 - fine;
  }
  float bends = part == 1 ? 0.0 : turnsAt(arris, round_, sharp);
  // A white one has no step: its face slopes, on one towards the wall and on the next towards the picture, so the bar on top of it is a little lighter or darker than the one below.
  if (front) s.n += aside * ((lip ? -bends : bends) - 0.11 * over * over * over + (wood ? 0.0 : 0.34 * (figure - 0.5)));
  else if (part == 0) s.n += uFacing * bends;
  // One bar in twenty has a knot, and the grain goes round it.
  vec2 knot = vec2(run - 0.6 * bar, (along - 0.5 * fract(37.0 * board) + 0.25) * 0.6) / 0.0042;
  float eye = board > 0.95 && part == 0 ? exp(-dot(knot, knot)) : 0.0;
  vec2 q = vec2(run + 0.005 * eye * sign(knot.x) + 0.41 * board + 0.23 * batch, (board > 0.5 ? along : -along) + 1.7 * board + 2.9 * batch) / (0.6 + 1.2 * figure + 0.2 * fract(7.0 * board));
  // On one the grain stands out, on the next it is hardly seen.
  vec3 grain = max(mix(vec3(0.28, 0.193, 0.124), texture(uOak, q, uRest > 0.5 ? -0.4 : 0.0).rgb, 0.35 + fract(12.0 * batch)), 0.02);
  // Pores: short dark lines along the grain, open where the wood was sanded across them.
  float close = 1.0 - smoothstep(0.0003, 0.0009, wide), pore = close <= 0.0 || uWood < 0.5 && !black ? 0.0
    : close * smoothstep(0.62, 0.86, uneven(vec2((run + 0.41 * board) * 2300.0, along * 95.0 + 9.0 * board), 4.0)) * smoothstep(0.35, 0.6, uneven(vec2(run * 260.0, along * 14.0), 7.0));
  if (uWood > 0.5) {
    // The four bars of one frame were picked to go together, and the next frame was made another year: lighter or darker, redder or greyer, oiled or waxed.
    // Hands have darkened it where they take hold of it: along its sides, half way up.
    s.tone *= grain * (0.92 + 0.16 * board) * (0.8 + 0.55 * batch) * (1.0 - 0.6 * eye) * (lying ? 1.0 : 1.0 - 0.2 * exp(-abs(along) / 0.14 - abs(run) / 0.009)) * mix(vec3(1.02, 1.0, 0.96), vec3(0.98, 1.0, 1.04), fract(13.0 * board)) * mix(vec3(1.1, 0.985, 0.83), vec3(0.93, 1.0, 1.08), fract(9.0 * batch)) * (1.0 - 0.42 * pore);
    s.rough = 0.3 + 0.14 * used + 0.14 * (1.0 - grain.r) + 0.2 * pore;
  } else if (black) {
    // Ash stained black and waxed: the stain went deeper into one stick than into the next, on one the grain still shows and on another hardly, and no two frames are of the same black.
    float vein = grain.g / 0.193;
    s.tone *= (0.8 + 2.3 * batch) * (0.85 + 0.3 * board) * mix(1.0, vein * vein * vein, 0.15 + 0.4 * fract(5.0 * board)) * (1.0 - 0.4 * pore) * mix(vec3(1.18, 1.0, 0.82), vec3(0.92, 1.0, 1.12), fract(9.0 * batch));
    s.rough = clamp(0.3 + 0.1 * (board - 0.5) + 0.35 * (1.0 - vein) + 0.2 * pore, 0.2, 0.42);
    s.f0 *= 0.4 + 0.9 * fract(17.0 * batch);  // one is waxed, the next quite matt
    // Its fibres lie along the stick and throw light across it: so a bar that lies shines under its lamp, and one that stands does not, and where the two meet one sees the mitre.
    if (uRest > 0.5) {
      s.n += aside * 0.55 * fine * (uneven(vec2((run + 0.41 * board) * 3100.0, along * 55.0 + 9.0 * board), 4.0) - 0.5);
      s.rough = max(s.rough, 0.41 - 0.21 * fine);
    }
  } else {
    // Sprayed lacquer over wood, nowhere quite level; or, on every second one, a duller paint laid on along the bar with a brush, whose hairs one sees from near by.
    vec2 wave = texture(uPlaster, vec2(run / 0.05, along / 1.9) + board).rg - 0.5;
    float brushed = step(0.5, fract(17.0 * batch));
    s.n += (0.02 * wave.x + 0.24 * brushed * uRest * fine * (uneven(vec2((run + 0.41 * board) * 900.0, along * 8.0), 4.0) - 0.5)) * aside + 0.02 * wave.y * (lying ? X : vec3(0.0, 1.0, 0.0));
    s.rough *= 0.82 + 0.4 * brushed + 0.2 * wave.x;
    // White paint is never as white as the paper within it, nor as the wall behind in the same light. One has yellowed like ivory, the next was mixed colder; and where hands take hold it has greyed.
    s.tone *= (0.97 + 0.05 * board) * mix(1.0, 0.77 + 0.17 * fract(12.0 * batch), smoothstep(0.2, 0.6, s.tone.g)) * mix(vec3(1.03, 0.99, 0.9), vec3(0.95, 0.975, 0.995), fract(9.0 * batch))
      * (1.0 - vec3(0.09, 0.11, 0.14) * used * (lying ? 0.0 : exp(-abs(along) / 0.14 - abs(run) / 0.012)));
  }
  // Hands and years have rubbed its edges, here more and there less, and its corners most: paler there, and smoother. From under a stain the wood shows again.
  float corner = front ? 1.0 - smoothstep(0.002, 0.02, length(in_)) : 0.0;
  float worn = (1.0 - smoothstep(0.0003, max(0.0014, 1.3 * sharp), arris)) * min(1.0, 0.0011 / max(sharp, 0.0011));
  // Paint does not go in pieces: along its edges it is only a little greyer, in one line that comes and goes over a hand's breadth.
  worn *= wood ? mix(0.35, smoothstep(0.38, 0.72, 0.35 * corner + uneven(vec2(along * 17.0, 31.0 * board), 3.0)), fine) : 0.3 + 0.7 * uneven(vec2(along * 5.0, 31.0 * board), 3.0);
  if (uRest > 0.5) {
    // The light runs unevenly along the wood, and in pieces along its edges: no hand planes a bar as flat as a drawing. What is filled, sanded and painted white shows little of that.
    s.tone *= mix(1.0, 0.86 + 0.28 * wave(along * 5.0 + 31.0 * board, 41.0), wood ? 1.0 : 0.3);
    if (wood) s.tone *= 1.0 + (0.6 - 0.45 * figure) * (uneven(vec2((run + 0.41 * board) * mix(230.0, 90.0, figure), along * 7.0 + 9.0 * board), 9.0) - 0.5);
    if (wood) s.n += (lying ? X : vec3(0.0, 1.0, 0.0)) * bends * 0.7 * fine * (uneven(vec2(along * 140.0, 50.0 * board), 7.0) - 0.5) * smoothstep(0.55, 0.95, uneven(vec2(along * 12.0, 9.0 * board), 1.0));
    s.rough = mix(s.rough, 0.47 - 0.09 * fine, 0.8 * bends);
    if (wood) {
      // Where it was taken hold of and set down again its colour is rubbed through, up to a finger's breadth long here and there, and most near its lower corners: on a frame that has been about, not on a new one.
      float rubbed = uneven(vec2(along * 46.0, 31.0 * board), 2.0) + 0.8 * uneven(vec2(along * 7.0, 17.0 * board), 8.0) + 0.15 * uneven(vec2(along * 330.0, 5.0 * board), 9.0) - (vAt.y < 0.0 && max(in_.x, in_.y) < 0.1 ? 1.52 : 1.78) + 0.7 * used;
      float gone = lip || part > 0 || rubbed <= 0.0 ? 0.0 : 1.6 * fine * (1.0 - smoothstep(0.6, 1.0, arris / (0.0005 + 0.0065 * rubbed)));
      // One frame in three was once set down too hard on one of its lower corners.
      if (used > 0.66 && front && vAt.y < 0.0 && (vAt.x > 0.0) == (batch > 0.5)) gone = max(gone, 1.5 * fine * (1.0 - smoothstep(0.0024, 0.0042, length((in_ - 0.0012) * vec2(1.0, 1.4)))));
      worn = max(worn, gone);
    } else if (${CHIPPED} && !lip && vAt.y < 0.0 && lying == (used > 0.5) && (vAt.x > 0.0) == (figure > 0.5)) {
      // White paint chips off one frame in six, and there once: a millimetre or two, a finger's breadth from one of its lower corners. One sees the grey primer, and only in the middle of it a little of the wood.
      float off = length(vec2(arris / 0.0011, ((lying ? in_.x : in_.y) - 0.014 - 0.02 * figure) / 0.0019)) + 0.7 * (uneven(vec2(along, run) * 700.0, 3.0) - 0.5), soft = 0.25 + 0.5 * wide / 0.0011;
      s.tone = mix(mix(s.tone, vec3(0.4, 0.34, 0.27), 0.6 * fine * (1.0 - smoothstep(0.35 - soft, 0.35 + soft, off))), 0.82 * s.tone, fine * smoothstep(0.35 - soft, 0.35 + soft, off) * (1.0 - smoothstep(1.0 - soft, 1.0 + soft, off)));
    }
  }
  if (uRest > 0.5 && wood && part == 0 && !front) {
    // Its corners are pinned from the side, two pins each, and the holes are filled with a paste that never has quite the wood's colour.
    vec2 pin = vec2(run + 0.013 + 0.012 * step(0.5, fract(7.0 * board)), (lying ? in_.x : in_.y) - 0.009 - 0.006 * board);
    s.tone *= 1.0 - (0.75 * fract(9.0 * board) - 0.15) * (1.0 - smoothstep(0.0009, 0.0014 + 0.5 * wide, length(pin)));
  }
  s.n = normalize(s.n);
  s.tone = mix(s.tone, black ? vec3(0.16, 0.128, 0.1) : wood ? 1.3 * s.tone + 0.02 : 0.88 * s.tone, min(0.6 * worn, 0.9));
  s.rough -= 0.07 * worn;
  // Its edges face more of the light that comes from above, or less.
  if (uRest > 0.5 && part != 1) s.tone *= 1.0 + (s.n.y > N.y ? 1.0 : 0.5) * (s.n.y - (part > 1 ? 0.0 : N.y));
  s.tone *= foot;
  // Dust lies on what faces up.
  if (N.y > 0.5) s.tone += black ? 0.025 : 0.01;
  if (front) {
    // The mitre: a hairline, and a little of its shade on either side where the two bars were filled and sanded.
    float mitre = abs(in_.x - in_.y) * 0.7071, thin = max(0.00035, 0.8 * wide);
    if (max(in_.x, in_.y) < uBar) {
      // Each of the four has opened as it will, most by nothing one sees and one by a hair, as wood does; what is painted white was filled first, and opens less.
      float open = fract(29.0 * batch + (vAt.x > 0.0 ? 0.27 : 0.0) + (vAt.y > 0.0 ? 0.55 : 0.0));
      open *= open * (0.3 + 0.7 * used) * (wood ? 1.0 : 0.6);
      float joint = (1.0 - smoothstep(0.0, thin + 0.001 * open, mitre)) * min(1.0, (0.0008 + 0.0014 * open) / thin);
      s.tone *= 1.0 - (uWood > 0.5 ? 0.75 : 0.5 + 0.4 * open) * joint;
      // On black lacquer no darker line is seen, but the lacquer sinks a little into the joint, and its sheen breaks there.
      if (uWood < 0.5) s.n = normalize(s.n + 0.2 * joint * sign(in_.x - in_.y) * (X * sign(vAt.x) - vec3(0.0, sign(vAt.y), 0.0)));
    }
  }
}
`;

/** The wall beside a work: for the room's own programs. */
export const BESIDE = /* glsl */ `
// Close by a frame a wall sees half as much of the room, and the sheet of light is too coarse for all of that shade: so it is darkest right beside the frame, and less and less so for
// a hand's breadth. By day most of the light comes from the sky, and the sheet has more of it already. works: which stand close by, as spotsAt has them.
float besideWorks(vec3 p, int works) {
  float left = 1.0, much = uSunLit.g > 0.0 ? 0.18 : 0.36;
  for (int j = 0; j < 3; j++) {
    int work = ((works >> (8 * j)) & 255) - 1;
    if (work < 0) break;
    vec4 at = texelFetch(uHung, ivec2(3, work), 0), x = texelFetch(uHung, ivec2(4, work), 0), own = texelFetch(uHung, ivec2(6, work), 0);
    vec2 q = vec2(dot(p.xz - at.xz, x.xy), p.y - at.y);
    float far = length(max(abs(q) - vec2(at.w, x.z), 0.0));
    left *= 1.0 - much * (exp(-far / 0.016) + 0.4 * exp(-far / 0.06));
    // And a label keeps from it what would come in past its edge: under it nearly all the light, for most of that comes from above, half of it at its sides, and little over it. Right at the edge it is
    // all but dark, and three times as far off as the card is from its wall nothing is seen of it: no even line, but one that grows towards the card's loose end.
    vec2 on = clamp(q -= own.xy, -own.zw, own.zw);
    float off = length(q -= on) + 0.00001;
    left *= 1.0 - (0.5 - 0.4 * q.y / off) * exp(-1.2 * off / offWall(on.x, work));
  }
  return left;
}
`;

/** What of a work lies behind its glass, where it has one. */
export const GLAZED = `(OF == ${id("work")} || OF == ${id("mount")})`;
