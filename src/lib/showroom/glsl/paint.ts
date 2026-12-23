// Painted plaster, and the white plastic of what is screwed to it (D1080). Part of `photo-shaders.ts`.

export const PAINT = /* glsl */ `
void paintFace(inout Face s, int stuff, vec3 p, vec3 n, float wide, bool near) {
  // Paint put on with a roller, seen close by, and a wall skimmed by hand, which is nowhere quite flat: only light that comes along it shows that.
  if (near) {
    vec2 q = abs(n.y) > 0.5 ? p.xz : vec2(dot(p, vec3(n.z, 0.0, -n.x)), p.y);
    vec2 close = texture(uPlaster, q / 0.61).rg - 0.5, broad = texture(uPlaster, q.yx / 5.3).rg - 0.5;
    vec2 lean = uFine[stuff].y * (0.125 * close + (abs(n.y) > 0.5 ? 0.012 : 0.035) * broad);
    vec3 a = abs(n.y) > 0.5 ? vec3(1.0, 0.0, 0.0) : vec3(n.z, 0.0, -n.x), b = abs(n.y) > 0.5 ? vec3(0.0, 0.0, 1.0) : vec3(0.0, 1.0, 0.0);
    s.n = normalize(n - lean.x * a - lean.y * b);
    s.tone *= 1.0 - 0.06 * uFine[stuff].y * close.y;
  }
  s.tone *= 0.982 + 0.036 * noise(p * 1.7);
}
void plateFace(inout Face s, vec3 n, vec2 at, float wide) {
  float kind = floor(at.x / 10.0 + 0.5);
  vec2 q = at - vec2(10.0 * kind, 0.0);
  float blur = max(0.0007, wide);
  if (kind == 1.0) {
    // Two sockets, each a round well with its two holes.
    q.x = abs(q.x) - 0.0355;
    float well = length(q);
    s.tone *= 1.0 - 0.35 * between(well, vec2(0.0195, 0.0215), blur) - (0.10 + 0.22 * smoothstep(-0.02, 0.02, q.y)) * (1.0 - edge(well - 0.0195, blur));
    s.tone *= 1.0 - 0.9 * (1.0 - edge(length(vec2(abs(q.x) - 0.0095, q.y)) - 0.0026, blur));
    s.tone *= 1.0 - 0.3 * (1.0 - edge(abs(at.x - 10.0) - 0.0004, blur));
  } else if (kind == 2.0) {
    // A switch: its rocker stands in a frame.
    float rocker = within(q, vec2(0.0275));
    s.tone *= 1.0 - 0.45 * between(rocker, vec2(-0.0009, 0.0), blur);
    if (rocker > 0.0) s.n = normalize(n + vec3(0.0, 0.05, 0.0));
  } else if (kind == 3.0) {
    // A small window with dark figures.
    float glass = within(q - vec2(0.0, 0.018), vec2(0.022, 0.013));
    s.tone *= mix(1.0, 0.55, edge(glass, blur));
    s.tone *= 1.0 - 0.6 * edge(glass - 0.004, blur) * step(0.5, fract(q.x * 210.0)) * step(abs(q.y - 0.018), 0.005);
  }
}
`;
