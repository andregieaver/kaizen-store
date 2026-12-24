// What the passage's black lacquer shows before the program is there that looks for it with rays (D1080). Part of `photo-shaders.ts`.

import { id } from "./words";

export const PASSAGE = /* glsl */ `
#if defined(LACQUER) && (defined(THINGS) || defined(GLOSS))
uniform samplerCube uPassage;        // the rooms from the middle of the passage, as the programs draw them that follow no ray; its fourth number: how far they are open to the sky there
uniform bool uLined;                 // there is such a picture
// The ray goes through the passage, which is a plain box, from panel to panel, and by one of its mouths on to the walls, the floor or the ceiling of the room there, another box.
// Where it ends is looked up from where the picture was taken, so things are seen where they are.
vec3 passageSeen(vec3 p, vec3 way) {
  vec3 low = vec3(-uDoor.x, 0.0, uDoor.w), high = uDoor.xyz, middle = 0.5 * (low + high), share = vec3(1.0);
  way = mix(way, vec3(1e-5), lessThan(abs(way), vec3(1e-5)));
  for (int i = 0; i < 3; i++) {
    vec3 to = (mix(low, high, step(0.0, way)) - p) / way;
    float far = max(min(to.x, min(to.y, to.z)), 0.0);
    p += way * far;
    if (to.z <= far) {
      vec4 walls = way.z < 0.0 ? uWalls[1] : uWalls[0];
      to = (mix(vec3(walls.x, 0.0, walls.z), vec3(walls.y, uHigh.y, walls.w), step(0.0, way)) - p) / way;
      p += way * max(min(to.x, min(to.y, to.z)), 0.0);
      break;
    }
    if (to.y <= far) break;
    // Another panel: black itself, and it mirrors in its turn.
    share *= fresnel(uFine[${id("lacquer")}].x, abs(way.x));
    way.x = -way.x;
  }
  vec4 rooms = textureLod(uPassage, p - middle, 0.0);
  return share * (released(rooms.rgb) + max(rooms.a, 0.0) * uSkyLit);
}
#endif
// What is matt or satin in the passage shows how light it is, all blurred, in the room the look comes out into. Takes p along to that room's doorway; and how much of the look gets there, past
// the sides, the floor and the ceiling of the passage. All of it, from a place in a room.
float outOf(inout vec3 p, vec3 way) {
  if (uDoor.x <= 0.0 || p.z > uDoor.z - 0.01 || p.z < uDoor.w + 0.01) return 1.0;
  p += way * 1.001 * abs((way.z < 0.0 ? uDoor.w : uDoor.z) - p.z) / max(abs(way.z), 1e-3);
  return smoothstep(-0.3, 0.3, min(uDoor.x - abs(p.x), min(p.y, uDoor.y + 0.3 - p.y)));
}
`;
