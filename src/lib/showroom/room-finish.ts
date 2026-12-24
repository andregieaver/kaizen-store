// What the owner's choices of finish do to the room's materials: the walls' and the ceiling's shine and grain,
// the surface of the works, the floor with its colour and its mirror, the frames. Numbers and maps only: nothing
// is built again.
// Used by `room.ts`, which calls them when a choice changes.
import * as THREE from "three";
import { FRAMES } from "./hanging";
import { CANVAS_EDGES, CLOUD_SIZE, FLOOR_GRAIN, floorPolish, FLOORS, FRAME_LOOKS, GLASS_SHARE, TINTS } from "./options";
import { glassInOrdinary } from "./pictures";
import type { RoomBase } from "./room-base";
import * as paint from "./textures";

const { lerp, smoothstep } = THREE.MathUtils;

/** The finishes of one room: made once, of what the room is made of (`room-base.ts`). `glare` gives the glare of the lamps' lenses as it is hung now; `stale` says that the passage's picture is to be taken again. */
export function roomFinish(base: RoomBase, room: { glare: () => THREE.Object3D | null; stale: () => void }) {
  const { options, floorMaps, textureOf, sharp, grainMap, floorMat, gloss, floorLook, floorCloud, frameMat, frameJoint, lamp, ceil, surface, mirror, underfoot } = base;
  const edgeColour = new THREE.Color();

  // The colour of the floor taken as a whole: what it throws back at the room, and what a mirror shows of it.
  // A floor that is all mirror gives back what is over it, in its tint.
  function floorTone(into: THREE.Color) {
    return FLOORS[options.floor].mirror ? into.set(TINTS[options.floorTint].colour).multiplyScalar(0.7) : into.set(options.floorColour);
  }

  // The finish of the walls and the ceiling and the surface of the works.
  function applyFinish() {
    const shine = options.wallShine;
    lamp.uGrain.value = options.wallGrain;
    // A wall with more shine mirrors more of the room, and more sharply.
    lamp.uShine.value.set(shine, lerp(0.3, 0.035, shine));
    ceil.uCeilGrain.value = options.ceilingGrain;
    ceil.uCeilShine.value.set(options.ceilingShine, lerp(0.3, 0.035, options.ceilingShine));
    lamp.uGlow.value = options.glow ? 1 : 0;
    const frame = FRAMES[options.frames];
    // Without frames (D1074) every work is a canvas, whatever the room says a work is seen through: no glass
    // lies over a canvas.
    const glass = glassInOrdinary(options.surface, frame);
    surface.uGlass.value.set(glass ? GLASS_SHARE[0] : 0, glass ? GLASS_SHARE[1] : 0);
    surface.uCanvas.value = options.surface === "canvas" || !frame.bar ? 1 : 0;
    // A canvas's sides: the picture carried round them, or a colour of their own.
    const edge = CANVAS_EDGES[options.canvasEdge].colour;
    if (edge) surface.uEdge.value.set(edgeColour.set(edge).r, edgeColour.g, edgeColour.b, 1);
    else surface.uEdge.value.w = 0;
    // The shade of the frame's lip on the work: wide along the top, a hairline elsewhere. Round a mount it
    // is the mount that takes it, and the work only has the edge of the card's window. No frame, no lip.
    if (!frame.bar) surface.uLip.value.set(1e-6, 1e-6, 1e-6, surface.uLip.value.w);
    else if (frame.mat) surface.uLip.value.set(0.0035, 0.0018, 0.0015, surface.uLip.value.w);
    else surface.uLip.value.set(0.013, 0.0045, 0.003, surface.uLip.value.w);
    frameJoint.value = FRAME_LOOKS[options.frames].joint;
    const glare = room.glare();
    if (glare) glare.visible = options.glow;
    room.stale();
  }

  // Lays another floor: its picture is painted the first time the room is drawn with it.
  function applyFloor() {
    const floor = FLOORS[options.floor];
    if (!floorMaps[options.floor]) {
      floorMaps[options.floor] = textureOf(() => (floor.mirror ? paint.flat(floor.tone) : paint[floor.paint]()), { repeat: true, aniso: sharp });
    }
    const map = floorMaps[options.floor]!;
    map.repeat.set(1 / floor.tile, 1 / floor.tile);
    map.rotation = floor.turn ?? 0;
    floorMat.map = map;
    floorMat.needsUpdate = true;
    applyFloorFinish();
  }

  // The floor's colour, shine and grain, and its mirror's tint: numbers only.
  function applyFloorFinish() {
    const floor = FLOORS[options.floor];
    const polish = floorPolish(floor, options.floorShine);
    floorMat.roughness = polish.rough;
    floorMat.envMapIntensity = polish.env;
    gloss.value.set(polish.gloss[0], polish.gloss[1], polish.gloss[2]);
    floorCloud.value.set(floor.tile / CLOUD_SIZE, floor.cloud);
    floorLook.uFloorTone.value.set(floor.tone);
    floorLook.uFloorColour.value.set(floor.mirror ? floor.tone : options.floorColour);
    floorLook.uFloorGrain.value = floor.mirror ? FLOOR_GRAIN : options.floorGrain;
    const given = floorLook.uFloorColour.value;
    floorLook.uFloorVeins.value = floor.veins ? 1 - smoothstep(0.2126 * given.r + 0.7152 * given.g + 0.0722 * given.b, 0.08, 0.22) : 0;
    floorLook.uMirrorTint.value.set(floor.mirror ? TINTS[options.floorTint].colour : "#ffffff");
    floorLook.uMirrorFlip.value = floor.mirror ? 1 : 0;
    floorLook.uMirror.value = floor.mirror ? underfoot.texture : mirror.texture;
    room.stale();
  }

  function applyFrames() {
    const look = FRAME_LOOKS[options.frames];
    frameMat.color.set(look.colour);
    frameMat.map = look.grain ? grainMap : null;
    frameMat.emissiveMap = look.grain ? grainMap : null;
    frameMat.roughness = look.rough;
    frameMat.needsUpdate = true;
  }

  return { floorTone, applyFinish, applyFloor, applyFloorFinish, applyFrames };
}
