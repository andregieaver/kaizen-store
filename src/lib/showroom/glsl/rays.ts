// The room as rays go through it (D1080): the boxes and pieces of `rays.ts`, looked through for what a ray meets first. Part of `photo-shaders.ts`.

import { BOX_DOTS, BOX_ROW, PIECE_DOTS, RAY_WIDTH } from "../rays";

const across = Math.floor(RAY_WIDTH / PIECE_DOTS);

/** The pieces come after the last row of boxes (rays.ts, numbersOf). uPieceRow: their first. */
export const PIECE_DOT = /* glsl */ `uniform int uPieceRow; vec4 pieceDot(int piece, int dot) { return texelFetch(uPieces, ivec2((piece % ${across}) * ${PIECE_DOTS} + dot, uPieceRow + piece / ${across}), 0); }`;
export const RAYS = /* glsl */ `
vec4 boxDot(int i) { return texelFetch(uPieces, ivec2(i % ${RAY_WIDTH}, ${BOX_ROW} + i / ${RAY_WIDTH}), 0); }
${PIECE_DOT}

struct Met { float far; int piece; float info; vec2 st; vec3 n; };

// How near a box is along a ray, or FAR where the ray goes past it.
float boxAt(int box, vec3 o, vec3 inv, float most, out vec4 low, out vec4 high) {
  low = boxDot(box * ${BOX_DOTS});
  high = boxDot(box * ${BOX_DOTS} + 1);
  vec3 a = (low.xyz - o) * inv, b = (high.xyz - o) * inv;
  vec3 p = min(a, b), q = max(a, b);
  float near = max(max(p.x, p.y), max(p.z, 0.0)), far = min(min(q.x, q.y), min(q.z, most));
  return near <= far + 1e-5 ? near : FAR;
}

// The first piece a ray meets, looked for in the nearer of two boxes first. any: whichever it meets will do.
// All of it is one loop, and each turn does one thing: it asks one piece, or it takes up the next box, or it looks into one. A loop of its own for each of them, one in the other,
// is what Direct3D's compiler takes longest over: a quarter of its time for a whole program.
bool meets(vec3 o, vec3 d, float most, bool any, out Met met) {
  d += vec3(equal(d, vec3(0.0))) * 1e-7;
  vec3 inv = 1.0 / d;
  int stack[24];
  float nears[24];
  int height = 0, k = 0, last = 0;  // k: the next piece to ask, and before which one to stop
  met.far = most;
  met.piece = -1;
  vec4 low = boxDot(0), high = boxDot(1);  // the box about everything: a ray that goes past it goes past both that lie in it
  bool in_ = true;  // whether low and high are a box to look into
  for (int step = 0; step < 900; step++) {
    if (k < last) {
      vec4 corner = pieceDot(k, 0), u = pieceDot(k, 1), v = pieceDot(k, 2);
      vec3 n = cross(u.xyz, v.xyz);
      float away = dot(corner.xyz - o, n) / dot(n, d);
      if (away > 1e-5 && away < met.far) {
        vec3 q = o + d * away - corner.xyz;
        // A piece reaches a hair beyond its edges, or a ray slips through where two of them meet.
        vec2 st = vec2(dot(q, u.xyz), dot(q, v.xyz)), hair = 0.0004 * vec2(length(u.xyz), length(v.xyz));
        if (st.x >= -hair.x && st.x <= 1.0 + hair.x && st.y >= -hair.y && st.y <= 1.0 + hair.y) {
          st = clamp(st, 0.0, 1.0);
          float r = length(st * 2.0 - 1.0);
          if (u.w < 0.0 || r <= 1.0 && r >= u.w) {
            met = Met(away, k, corner.w, st, n);
            if (any) break;
          }
        }
      }
      k++;
    } else if (!in_) {
      if (height == 0) break;
      height--;
      if (nears[height] < met.far) { int box = stack[height] * ${BOX_DOTS}; low = boxDot(box); high = boxDot(box + 1); in_ = true; }
    } else if (high.w > 0.5) {
      k = int(low.w + 0.5);
      last = k + int(high.w + 0.5);
      in_ = false;
    } else {
      int a = int(low.w + 0.5);
      vec4 lowA, highA, lowB, highB;
      float nearA = boxAt(a, o, inv, met.far, lowA, highA), nearB = boxAt(a + 1, o, inv, met.far, lowB, highB);
      bool left = nearA <= nearB;
      if (max(nearA, nearB) < FAR && height < 24) { stack[height] = left ? a + 1 : a; nears[height] = max(nearA, nearB); height++; }
      in_ = min(nearA, nearB) < FAR;
      low = left ? lowA : lowB;
      high = left ? highA : highB;
    }
  }
  return met.piece >= 0;
}
`;
