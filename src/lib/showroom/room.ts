// The room: draws the hanging plan in 3D, moves the visitor through it and keeps it smooth on a phone.
// It knows nothing of the store: it is handed a list of works (a key, a size in metres, picture addresses)
// and tells the page which work the visitor stands before.


import * as THREE from "three";

import { arrival, BARE, FRAMES, HANGING, inRoom, matWidth, onFloor, outerSize, planHanging, regionOf, roundedPath, route, standpoint, wallSegments, wallsOf } from "./hanging";
import type { Frame, HangingPlan, Point, Vec3, Work } from "./hanging";
import { lookOf, mixLooks } from "./look";
import { fittingMaterials } from "./materials";
import { BAR_COLOUR, BOUNCE, CEILING_COLOUR, CEILING_FINISH, CEILINGS, CLOUD_SIZE, DAY_SHARE, EYE_LIFT, FINISH_KEYS, finishChoices, FLOOR_GRAIN, FLOOR_REFERENCE, floorPolish, hangChoices, FLOORS, FRAME_LOOKS, FRAME_SINK, GLASS_SHARE, HEAD_BACK, HEAD_PROFILE, HEAD_RADIUS, LACQUER_COLOUR, LAMP_NAMES, LAMP_POWER, lampChoices, LAMPS, LEVELS, LOOK_AHEAD, MOODS, MOUNT_CARD, MOUNT_COLOUR, PANEL_WIDTH, PASSAGE_PICTURE, PASSAGES, PICTURE_GAP, PLAQUE, PROUD, RAIL_HIGH, RAIL_OFFSET, RAIL_WIDE, REVEAL, RoomError, SEEN_BRIGHT, SHARP_SHARE, STICKER, TINTS, WALL_FINISH, WALLS, WELL_DEEP } from "./options";
import type { Choice, Disposable, Eye, FloorKey, Glide, LampColourKey, LampKey, Look, LookFade, MoveOptions, OpeningKey, Picture, Room, RoomBench, RoomChoices, RoomMeasure, RoomOptions, RoomSetup, RoomStats, RoomWork, SafeArea, TextureOptions } from "./options";
import { pictureLoader } from "./pictures";
import { pointerInput } from "./pointer";
import { CEILING_PAINT, CEILING_PARS, DECAL_VERTEX, FLOOR_MIRROR, FLOOR_PAINT, FLOOR_PARS, GLARE_FRAGMENT, GLARE_VERTEX, GLASS_FRAGMENT, GLASS_VERTEX, LACQUER_FRAGMENT, LACQUER_VERTEX, LAMP_ON, LAMP_PARS, LAMP_PLACE, ROOM_SEEN, SHADOW_FRAGMENT, WALL_PAINT } from "./shaders";
import type { LampSurface } from "./shaders";
import { shapeTools } from "./shapes";
import * as paint from "./textures";
import type { WallSkylight } from "./textures";

const { clamp, lerp, degToRad, smoothstep } = THREE.MathUtils;
const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);
// A long walk: up to speed over the first third, steady, then slowing over the last third.
const stride = (t: number) => {
  const ramp = 0.32;
  const top = 1 / (1 - ramp);
  if (t < ramp) return (top * t * t) / (2 * ramp);
  if (t > 1 - ramp) return 1 - (top * (1 - t) * (1 - t)) / (2 * ramp);
  return top * (t - ramp / 2);
};
const shortTurn = (angle: number) => Math.atan2(Math.sin(angle), Math.cos(angle));

/**
 * Opens the room on a canvas.
 * @param setup {{works: {key: string, title: string, width: number, height: number, sizes: number[],
 *   src: (px: number) => string, lines: string[]}[], name: string, line?: string,
 *   fonts: {display: string, body: string}, reducedMotion?: boolean,
 *   onFocus?: Function, onStats?: Function, onLevel?: Function, onLost?: Function}}
 */
export function createRoom(canvas: HTMLCanvasElement, setup: RoomSetup): Room {
  const options = {
    mood: "daylight",
    walls: "chalk",
    wallColour: WALLS.chalk.colour,
    wallShine: WALL_FINISH.shine,
    wallGrain: WALL_FINISH.grain,
    ceiling: "white",
    ceilingColour: CEILINGS.white.colour,
    ceilingShine: CEILING_FINISH.shine,
    ceilingGrain: CEILING_FINISH.grain,
    ceilingTint: "clear",
    floor: "concrete",
    floorColour: FLOORS.concrete.tone,
    floorShine: FLOORS.concrete.shine,
    floorGrain: FLOOR_GRAIN,
    floorTint: "clear",
    frames: "black",
    surface: "glass",
    passage: "black",
    count: setup.works.length,
    quality: "auto",
    stats: false,
    glow: true,
    hang: [] as RoomOptions["hang"],
    atLeast: 0,
  } satisfies Omit<RoomOptions, LampKey | LampColourKey> as RoomOptions;
  // Each lamp's dimmer under its own name ("strips") and its colour beside it ("stripsColour").
  for (const name of LAMP_NAMES) {
    options[name] = LAMPS[name].level;
    options[`${name}Colour`] = LAMPS[name].colour;
  }
  // The choices to open with, when the page remembers some. Whatever it does not know keeps its default,
  // so choices saved by an older version of the page can never break the room.
  const asked = setup.options ?? {};
  for (const [key, table] of Object.entries({ mood: MOODS, frames: FRAMES, passage: PASSAGES }) as [OpeningKey, Record<string, Choice>][]) {
    if (typeof asked[key] === "string" && Object.hasOwn(table, asked[key])) (options as Record<OpeningKey, string>)[key] = asked[key];
  }
  Object.assign(options, finishChoices(asked));
  if (Number.isInteger(asked.count) && asked.count! >= 1 && asked.count! <= 60) options.count = asked.count!;
  if (["auto", "high", "low"].includes(asked.quality!)) options.quality = asked.quality!;
  if (typeof asked.stats === "boolean") options.stats = asked.stats;
  Object.assign(options, lampChoices(asked), hangChoices(asked));

  let renderer: THREE.WebGLRenderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" });
  } catch (error) {
    throw new RoomError("no-webgl", error);
  }
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.setClearColor(0x14120f);
  renderer.info.autoReset = false; // one frame is two drawings (the mirror picture, then the room): count both

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(50, 1, 0.25, 90);
  camera.rotation.order = "YXZ";
  const hemisphere = new THREE.HemisphereLight(0xffffff, 0xffffff, 1);
  scene.add(hemisphere);

  const shell = new THREE.Group(); // walls, floor, ceiling, rails
  const hanging = new THREE.Group(); // the works and what belongs to them
  // The room again, upside down under the floor. It is drawn first, small, into a picture of its own;
  // the floor then lays that picture over itself, blurred, which is all a mirror floor is.
  const below = new THREE.Group();
  below.scale.y = -1;
  below.visible = false;
  scene.add(shell, hanging, below);
  const mirror = new THREE.WebGLRenderTarget(2, 2);
  mirror.texture.colorSpace = THREE.SRGBColorSpace;
  mirror.texture.generateMipmaps = true;
  mirror.texture.minFilter = THREE.LinearMipmapLinearFilter;
  const mirrorWall = new THREE.Color(); // what the mirror picture shows where there is nothing: the wall's tone
  const roomDark = new THREE.Color(0x14120f);
  // A mirror that has to be sharp is not shown that copy but the room itself, from the far side of the
  // mirror: an eye as far behind it as the visitor's is in front of it sees just what the mirror shows, the
  // other way up. One such picture for a mirror ceiling, one for a mirror floor; each is only given its size
  // while its mirror is there.
  const sharpPicture = () => {
    const made = new THREE.WebGLRenderTarget(2, 2, { samples: 4 });
    made.texture.colorSpace = THREE.SRGBColorSpace;
    return made;
  };
  const overhead = sharpPicture();
  const underfoot = sharpPicture();
  const beyond = new THREE.PerspectiveCamera(50, 1, 0.25, 90); // the eye behind a mirror
  beyond.rotation.order = "YXZ";
  const mirrorSize = { value: new THREE.Vector2(2, 2) }; // the pixels the room itself is drawn with

  // ---------------------------------------------------------------- surfaces

  const sharp = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  const textureOf = (source: HTMLCanvasElement, { colour = true, repeat = false, aniso = 1 }: TextureOptions = {}) => {
    const made = new THREE.CanvasTexture(source);
    if (colour) made.colorSpace = THREE.SRGBColorSpace;
    if (repeat) made.wrapS = made.wrapT = THREE.RepeatWrapping;
    made.anisotropy = aniso;
    return made;
  };

  const plasterMap = textureOf(paint.plaster(), { repeat: true, aniso: Math.min(4, sharp) });
  plasterMap.repeat.set(1 / 3.2, 1 / 3.2);
  const grainMap = textureOf(paint.oakStrip(), { repeat: true, aniso: Math.min(4, sharp) });
  const plankMap = textureOf(paint.plank(), { aniso: Math.min(4, sharp) });
  const detailMap = textureOf(paint.detail(), { colour: false, repeat: true, aniso: Math.min(4, sharp) });
  const ringMap = textureOf(paint.ring());
  const floorMaps: Partial<Record<FloorKey, THREE.CanvasTexture>> = {};

  // What the lamps give, for every surface they light: a colour times a strength. The shaders are handed
  // these very objects, so a dimmer or a colour wheel only writes numbers here.
  const lamp = {
    uStrip: { value: new THREE.Vector3() }, // the LED strips' light on what is beside them
    uStripLine: { value: new THREE.Vector3() }, // the strips themselves
    uHalo: { value: new THREE.Vector3() }, // the strips behind the frames
    uSpot: { value: new THREE.Vector3() }, // the ceiling spots
    uRoom: { value: new THREE.Vector3(1, 1, 1) }, // one room: across, high, deep
    uPassage: { value: new THREE.Vector2(1, 1) }, // the passage: half across, high
    uDetail: { value: detailMap }, // what makes a surface uneven
    uDay: { value: 0 }, // how much of the daylight has a direction
    uBounce: { value: new THREE.Color(0, 0, 0) }, // what the floor throws back up the walls, beyond what any floor does
    uWallBounce: { value: new THREE.Color(0, 0, 0) }, // the same from the walls onto the ceiling
    uSkyGlow: { value: new THREE.Color(0, 0, 0) }, // the glare round the skylight
    uGlow: { value: 1 }, // whether bright things have a halo
    uGrain: { value: WALL_FINISH.grain }, // how coarse the walls' plaster is
    uShine: { value: new THREE.Vector2(0, 0.2) }, // how much a wall mirrors, and how blurred
  };
  // What a mirror shows of the room (ROOM_SEEN), for the glass over the works and for walls with a shine.
  const seen = {
    uSeenSky: { value: new THREE.Color() },
    uSeenLine: { value: new THREE.Color() },
    uSeenWash: { value: new THREE.Color() },
    uSeenWall: { value: new THREE.Color() },
    uSeenCeiling: { value: new THREE.Color() },
    uSeenFloor: { value: new THREE.Color() },
    uSeenRoom: lamp.uRoom,
    uRooms: { value: new THREE.Vector2(-1e5, 0) }, // where the second room starts (north of this) and the middle of its floor
  };
  // A work's surface, the same for every work: the glass or the canvas, the shade of the frame's lip, the
  // sheen of its spot, and how far the eye has opened up.
  const surface = {
    uGlass: { value: new THREE.Vector2(0, 0) },
    uCanvas: { value: 0 },
    uLip: { value: new THREE.Vector4(0.012, 0.004, 0.003, 0.4) },
    uSheen: { value: new THREE.Color(0, 0, 0) },
    uWorkGain: { value: 1 },
    uWorkOn: { value: 1 },
  };

  // The ceiling's own finish and, when it is a mirror, what it shows.
  const ceil = {
    uCeilGrain: { value: CEILING_FINISH.grain }, // how coarse its plaster is
    uCeilShine: { value: new THREE.Vector2(0, 0.2) }, // how much its paint mirrors, and how blurred
    uCeilMirror: { value: 0 }, // how much of it is mirror: 0 paint, 1 mirror, in between while one fades into the other
    uCeilTint: { value: new THREE.Color(1, 1, 1) }, // what the mirror is tinted with
    uCeilPicture: { value: 0 }, // whether the picture taken from above the ceiling is there to be shown
    uOverhead: { value: overhead.texture },
    uMirrorSize: mirrorSize,
  };

  // Gives one of three.js's own materials the lamps: `kind` says which surface it is.
  function lamplit<M extends THREE.Material>(material: M, kind: LampSurface, more: Record<string, THREE.IUniform> = {}): M {
    const wall = kind === "wall";
    const well = kind === "ceiling"; // a ceiling carries the wells of its skylights
    material.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, lamp, wall || well ? seen : {}, more);
      shader.vertexShader = shader.vertexShader
        .replace("#include <common>", `#include <common>\nvarying vec3 vLampAt;\nvarying vec3 vLampFace;${well ? "\nattribute vec3 aWell;\nvarying vec3 vWell;" : ""}`)
        .replace("#include <project_vertex>", `#include <project_vertex>\n${LAMP_PLACE}${well ? "\nvWell = aWell;" : ""}`);
      shader.fragmentShader = shader.fragmentShader
        .replace("#include <common>", `#include <common>\n${wall || well ? ROOM_SEEN : ""}\n${LAMP_PARS}${well ? `\n${CEILING_PARS}` : ""}`)
        .replace("#include <aomap_fragment>", `#include <aomap_fragment>\n${LAMP_ON[kind]}`);
      if (wall) shader.fragmentShader = shader.fragmentShader.replace("#include <map_fragment>", `#include <map_fragment>\n${WALL_PAINT}`);
      if (well) shader.fragmentShader = shader.fragmentShader.replace("#include <map_fragment>", `#include <map_fragment>\n${CEILING_PAINT}`);
    };
    material.customProgramCacheKey = () => `lamps on a ${kind}`;
    return material;
  }

  // Every wall has a material of its own, because each has its own picture of what the lamps throw on it.
  // They are made once and kept from one build of the room to the next, so no shader is compiled twice.
  const wallMats: THREE.MeshLambertMaterial[] = [];
  function wallMaterial(index: number) {
    while (wallMats.length <= index) {
      const lamps: THREE.IUniform<THREE.Texture | null> = { value: null };
      const made = lamplit(new THREE.MeshLambertMaterial({ map: plasterMap, dithering: true }), "wall", { uLamps: lamps });
      made.userData.lamps = lamps;
      wallMats.push(made);
    }
    return wallMats[index];
  }
  const skyWell = { value: new THREE.Color(0, 0, 0) }; // what of the sky lights the sides of a skylight's well
  const ceilingMat = lamplit(new THREE.MeshLambertMaterial({ map: plasterMap, color: CEILING_COLOUR, dithering: true }), "ceiling", { uSkyWell: skyWell, ...ceil });
  const floorMat = new THREE.MeshStandardMaterial({ metalness: 0, dithering: true });
  const gloss = { value: new THREE.Vector3(0.04, 0.8, 2) };
  const mirrorOn = { value: 0 }; // whether the floor's mirror picture is there to be shown
  // A floor's own look and its mirror: the colour it is given and the colour it is as it comes, how strongly
  // its pattern shows, whether the room's plain tones stand in where it has no picture to show, whether its
  // picture is the sharp one (which is the other way up), and what its mirror is tinted with.
  const floorLook = {
    uFloorColour: { value: new THREE.Color(FLOORS.concrete.tone) },
    uFloorTone: { value: new THREE.Color(FLOORS.concrete.tone) },
    uFloorGrain: { value: FLOOR_GRAIN },
    uFloorVeins: { value: 0 },
    uMirrorStand: { value: 0 },
    uMirrorFlip: { value: 0 },
    uMirrorTint: { value: new THREE.Color(1, 1, 1) },
    uMirror: { value: mirror.texture },
  };
  // The floor shows more of the mirrored room the flatter it is looked along, as a polished floor does:
  // next to nothing at the visitor's feet, most of it far down the room.
  // `floorCloud` is how big one repeat of the floor's cloudiness is, counted in repeats of its own pattern,
  // and how much of it this floor has.
  const floorCloud = { value: new THREE.Vector2(1, 1) };
  floorMat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, seen, floorLook);
    shader.uniforms.uGloss = gloss;
    shader.uniforms.uMirrorOn = mirrorOn;
    shader.uniforms.uMirrorSize = mirrorSize;
    shader.uniforms.uStrip = lamp.uStrip;
    shader.uniforms.uDay = lamp.uDay;
    shader.uniforms.uDetail = lamp.uDetail;
    shader.uniforms.uFloorCloud = floorCloud;
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vFloorAt;")
      .replace("#include <project_vertex>", "#include <project_vertex>\nvFloorAt = ( modelMatrix * vec4( transformed, 1.0 ) ).xyz;");
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", `#include <common>\n${ROOM_SEEN}\n${FLOOR_PARS}`)
      .replace("#include <map_fragment>", `#include <map_fragment>\n${FLOOR_PAINT}`)
      .replace("#include <aomap_fragment>", `#include <aomap_fragment>\n${LAMP_ON.floor}`)
      .replace("#include <opaque_fragment>", `${FLOOR_MIRROR}\n#include <opaque_fragment>`);
  };
  floorMat.customProgramCacheKey = () => "a floor";
  // A skylight's glass: the sky by the way the visitor looks, and what the glass mirrors of the room.
  const skyGlass = {
    uSkyClear: { value: new THREE.Color() },
    uSkyCloud: { value: new THREE.Color() },
    uSkyLow: { value: new THREE.Color() },
    uSeenWell: { value: new THREE.Color() },
    uWellDeep: { value: WELL_DEEP },
    uDetail: lamp.uDetail,
  };
  const glassMat = new THREE.ShaderMaterial({ uniforms: { ...seen, ...skyGlass }, vertexShader: GLASS_VERTEX, fragmentShader: GLASS_FRAGMENT });
  const barMat = new THREE.MeshLambertMaterial({ color: BAR_COLOUR });
  // The lamp rails and the spots, a frame's bars and a mount (`materials.ts`).
  const { trackMat, headGlow, headMat, frameMat, frameJoint, mountMat } = fittingMaterials(lamp.uStrip);
  const plaqueMat = new THREE.MeshLambertMaterial({ emissive: "#ffffff", emissiveIntensity: 0 });
  // A sold work's sticker (D1052): one small picture, painted once, hung over the plaque of each work that is sold and lit as a plaque is.
  const stickerPicture = setup.sticker ? paint.sticker(setup.sticker.text, setup.sticker.colour, setup.fonts) : null;
  const stickerMap = stickerPicture ? textureOf(stickerPicture.canvas, { aniso: Math.min(4, sharp) }) : null;
  const stickerMat = new THREE.MeshLambertMaterial({ map: stickerMap, emissiveMap: stickerMap, emissive: "#ffffff", emissiveIntensity: 0, transparent: true, depthWrite: false });
  const benchTopMat = new THREE.MeshStandardMaterial({ map: plankMap, roughness: 0.5, metalness: 0 });
  // The plaster of a wall where the doorway cuts through it: darker the deeper in, painted on its corners.
  const revealMat = new THREE.MeshLambertMaterial({ map: plasterMap, vertexColors: true, dithering: true });
  const glare = { uColour: { value: new THREE.Color(0, 0, 0) }, uSize: { value: 0.5 } };
  const glareMat = new THREE.ShaderMaterial({ uniforms: glare, vertexShader: GLARE_VERTEX, fragmentShader: GLARE_FRAGMENT, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
  const benchLegMat = new THREE.MeshStandardMaterial({ color: "#1a1918", roughness: 0.5, metalness: 0.35 });
  const letterMat = new THREE.MeshLambertMaterial({ transparent: true, depthWrite: false });
  const ringMat = new THREE.MeshBasicMaterial({ map: ringMap, transparent: true, depthWrite: false, opacity: 0, toneMapped: false });
  const stripMat = new THREE.MeshBasicMaterial(); // an LED strip seen bare: the one under each bench

  // The lining of the passage: oak slats, or black lacquer that mirrors a picture of what is around it.
  let slatMap: THREE.CanvasTexture | null = null;
  const slatMat = lamplit(new THREE.MeshLambertMaterial({ dithering: true }), "lining");
  const pictureOptions = { generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, colorSpace: THREE.SRGBColorSpace };
  let passagePicture: THREE.WebGLCubeRenderTarget | null = null;
  let passageStale = false; // the picture is to be taken again
  let pictureCamera: THREE.CubeCamera | null = null; // made with the picture it takes, the first time a passage is lined in lacquer
  const lacquer = {
    uPicture: { value: null as THREE.Texture | null },
    uBoxLow: { value: new THREE.Vector3() },
    uBoxHigh: { value: new THREE.Vector3() },
    uNorthLow: { value: new THREE.Vector3() },
    uNorthHigh: { value: new THREE.Vector3() },
    uSouthLow: { value: new THREE.Vector3() },
    uSouthHigh: { value: new THREE.Vector3() },
    uTakenAt: { value: new THREE.Vector3() },
    uBody: { value: new THREE.Color() },
    uPanel: { value: PANEL_WIDTH },
    uFlat: { value: 0 },
    uLed: lamp.uStrip,
    uLedLine: lamp.uStripLine,
    uGlow: lamp.uGlow,
  };
  const lacquerOf = (side: number) => new THREE.ShaderMaterial({ uniforms: { ...lacquer, uSide: { value: side } }, vertexShader: LACQUER_VERTEX, fragmentShader: LACQUER_FRAGMENT });
  const lacquerMat = lacquerOf(1);
  const lacquerMatBelow = lacquerOf(-1);

  const decal = { transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 };
  const shadowStrength = { value: 0.3 };
  const shadowShare = { value: new THREE.Vector2(1, 1) };
  const shadowMat = new THREE.ShaderMaterial({ ...decal, uniforms: { uStrength: shadowStrength, uShare: shadowShare, uSide: { value: 1 } }, vertexShader: DECAL_VERTEX, fragmentShader: SHADOW_FRAGMENT });

  const unitPlane = new THREE.PlaneGeometry(1, 1);
  const unitBox = new THREE.BoxGeometry(1, 1, 1);
  const headShape = new THREE.LatheGeometry(HEAD_PROFILE.map(([radius, along]) => new THREE.Vector2(radius, along)), 18);
  headShape.setAttribute("aGlow", new THREE.BufferAttribute(Float32Array.from({ length: headShape.attributes.position.count }, (_, n) => HEAD_PROFILE[n % HEAD_PROFILE.length][2]), 1));
  const ringMesh = new THREE.Mesh(unitPlane, ringMat);
  ringMesh.rotation.x = -Math.PI / 2;
  ringMesh.scale.setScalar(0.46);
  ringMesh.renderOrder = 30;
  ringMesh.visible = false;
  scene.add(ringMesh);

  // ---------------------------------------------------------------- what the shiny things reflect

  const pmrem = new THREE.PMREMGenerator(renderer);
  const around = new THREE.Scene();
  const aroundMats = {
    wall: new THREE.MeshBasicMaterial({ side: THREE.BackSide }),
    ceiling: new THREE.MeshBasicMaterial({ side: THREE.BackSide }),
    floor: new THREE.MeshBasicMaterial({ side: THREE.BackSide }),
    glass: new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }),
  };
  const aroundBox = new THREE.Mesh(unitBox, [aroundMats.wall, aroundMats.wall, aroundMats.ceiling, aroundMats.floor, aroundMats.wall, aroundMats.wall]);
  const aroundGlass = new THREE.Mesh(unitPlane, aroundMats.glass);
  aroundGlass.rotation.x = Math.PI / 2;
  around.add(aroundBox, aroundGlass);
  let aroundTarget: THREE.WebGLRenderTarget | null = null;

  // Only the glossy things (floor, frames, rails, benches) are given these surroundings, for their sheen.
  // three.js would also light the matte walls from `scene.environment`, on top of the room's own light, so
  // it is handed to those materials one by one instead. The room in it is kept dim and the skylight bright:
  // it is there for highlights, not to light anything twice.
  const glossy = [floorMat, frameMat, trackMat, headMat, benchTopMat, benchLegMat];

  // The colour of the floor taken as a whole: what it throws back at the room, and what a mirror shows of it.
  // A floor that is all mirror gives back what is over it, in its tint.
  function floorTone(into: THREE.Color) {
    return FLOORS[options.floor].mirror ? into.set(TINTS[options.floorTint].colour).multiplyScalar(0.7) : into.set(options.floorColour);
  }

  function paintSurroundings(look: Look) {
    const fall = (look.light / Math.PI) * 0.3;
    aroundMats.wall.color.copy(look.sky).add(look.ground).multiplyScalar(0.5 * fall).multiply(look.wall);
    floorTone(aroundMats.floor.color).multiply(look.sky).multiplyScalar(fall);
    // A mirror ceiling gives back the floor and the walls under it.
    aroundMats.ceiling.color
      .copy(look.ceiling)
      .multiply(look.ground)
      .multiplyScalar(fall)
      .lerp(toned.copy(aroundMats.floor.color).lerp(aroundMats.wall.color, 0.4).multiply(look.ceilTint), look.ceilMirror);
    aroundMats.glass.color.copy(look.glassTint).multiplyScalar(look.envSky);
    const made = pmrem.fromScene(around, 0.03, 0.1, 100, { position: new THREE.Vector3(0, 1.4, 0) });
    for (const material of glossy) {
      if (material.envMap === null) material.needsUpdate = true;
      material.envMap = made.texture;
    }
    if (aroundTarget) aroundTarget.dispose();
    aroundTarget = made;
  }

  // ---------------------------------------------------------------- the look, and fading between looks

  const toned = new THREE.Color();

  const pictures = new Map<string, Picture>(); // key -> { work, material, textures: Map(width -> texture), want, shown, loading: Set }

  const around2 = new THREE.Color(); // the light from all round: half sky, half ground

  function applyLook(look: Look) {
    for (const material of wallMats) material.color.copy(look.wall);
    revealMat.color.copy(look.wall);
    ceilingMat.color.copy(look.ceiling);
    ceil.uCeilMirror.value = look.ceilMirror;
    ceil.uCeilTint.value.copy(look.ceilTint);
    skyGlass.uSkyClear.value.copy(look.skyClear);
    skyGlass.uSkyCloud.value.copy(look.skyCloud);
    skyGlass.uSkyLow.value.copy(look.skyLow);
    skyWell.value.copy(look.skyClear).add(look.skyCloud).multiplyScalar(0.5 * look.well);
    letterMat.color.copy(look.ink);
    shadowStrength.value = look.shadow;
    const fall = look.light / Math.PI;
    around2.copy(look.sky).add(look.ground).multiplyScalar(0.5 * fall);
    mirrorWall.copy(around2).multiply(look.wall);
    // What little light the lacquer's own black gives back; the rest of what it shows is mirrored.
    lacquer.uBody.value.set(LACQUER_COLOUR).multiply(look.ground).multiplyScalar(0.6 * fall);

    // Daylight with a direction, and the colour each surface throws on the next: the floor's up the walls,
    // the walls' onto the ceiling. Both are counted from the floor and the wall the room's light was set
    // by, which throw back no colour to speak of.
    lamp.uDay.value = DAY_SHARE * look.day;
    const floorNow = floorTone(toned);
    const plainFloor = new THREE.Color(FLOOR_REFERENCE);
    lamp.uBounce.value.setRGB(floorNow.r - plainFloor.r, floorNow.g - plainFloor.g, floorNow.b - plainFloor.b).multiply(look.sky).multiplyScalar(BOUNCE * fall);
    lamp.uWallBounce.value.setRGB(look.wall.r - look.wallPlain.r, look.wall.g - look.wallPlain.g, look.wall.b - look.wallPlain.b).multiply(around2).multiplyScalar(BOUNCE);
    lamp.uSkyGlow.value.copy(look.glass).multiplyScalar(options.glow ? 0.2 : 0);

    // What a mirror shows of the room. The skylight is far brighter than anything it lights, more so than a
    // screen can show: in a mirror that only gives back a hundredth it is what is still seen.
    seen.uSeenSky.value.copy(look.glass).multiplyScalar(SEEN_BRIGHT.sky);
    seen.uSeenWall.value.copy(mirrorWall);
    floorTone(seen.uSeenFloor.value).multiply(look.sky).multiplyScalar(0.8 * fall);
    // A mirror ceiling, seen in another mirror, gives back the floor and the walls under it.
    seen.uSeenCeiling.value
      .copy(look.ceiling)
      .multiply(look.ground)
      .multiplyScalar(fall)
      .lerp(toned.copy(seen.uSeenFloor.value).lerp(mirrorWall, 0.4).multiply(look.ceilTint), look.ceilMirror);
    // A single spot throws a harder shadow from the frame's lip than light from all round does.
    surface.uLip.value.w = 0.3 + 0.35 * look.glow;
    applyLamps(look);
  }

  // The finish of the walls and the ceiling and the surface of the works: numbers only, nothing is built again.
  function applyFinish() {
    const shine = options.wallShine;
    lamp.uGrain.value = options.wallGrain;
    // A wall with more shine mirrors more of the room, and more sharply.
    lamp.uShine.value.set(shine, lerp(0.3, 0.035, shine));
    ceil.uCeilGrain.value = options.ceilingGrain;
    ceil.uCeilShine.value.set(options.ceilingShine, lerp(0.3, 0.035, options.ceilingShine));
    lamp.uGlow.value = options.glow ? 1 : 0;
    const glass = options.surface === "glass";
    surface.uGlass.value.set(glass ? GLASS_SHARE[0] : 0, glass ? GLASS_SHARE[1] : 0);
    surface.uCanvas.value = options.surface === "canvas" ? 1 : 0;
    const frame = FRAMES[options.frames];
    // The shade of the frame's lip on the work: wide along the top, a hairline elsewhere. Round a mount it
    // is the mount that takes it, and the work only has the edge of the card's window.
    if (frame.mat) surface.uLip.value.set(0.0035, 0.0018, 0.0015, surface.uLip.value.w);
    else surface.uLip.value.set(0.013, 0.0045, 0.003, surface.uLip.value.w);
    frameJoint.value = FRAME_LOOKS[options.frames].joint;
    if (glareMesh) glareMesh.visible = options.glow;
    retakePassage();
  }

  const lampWhite = new THREE.Color(LAMPS.spots.colour); // the white every lamp starts out as
  const stripsNow = new THREE.Color();
  const haloNow = new THREE.Color();
  const spotsNow = new THREE.Color();
  const spotTint = new THREE.Color();
  const stripTint = new THREE.Color();
  const mixing = new THREE.Color();

  // A dimmer is felt evenly when the light itself goes by its square: half way up is a quarter of the light.
  const powerOf = (name: LampKey) => options[name] ** 2;

  // What a lamp's colour does to something it lights, counted from the lamps' own white: under that white a
  // work shows its true colours, under a red lamp it turns red, under a cooler white a little cooler.
  function tintOf(colour: THREE.Color, into: THREE.Color) {
    const r = colour.r / lampWhite.r;
    const g = colour.g / lampWhite.g;
    const b = colour.b / lampWhite.b;
    const most = Math.max(r, g, b, 1e-6);
    return into.setRGB(Math.sqrt(r / most), Math.sqrt(g / most), Math.sqrt(b / most));
  }

  // Sets the three lamps to their dimmers and colours, in the light the room has now.
  function applyLamps(look: Look) {
    stripsNow.set(options.stripsColour);
    haloNow.set(options.haloColour);
    spotsNow.set(options.spotsColour);
    const strips = powerOf("strips");
    const spots = powerOf("spots");
    lamp.uStrip.value.set(stripsNow.r, stripsNow.g, stripsNow.b).multiplyScalar(strips * LAMP_POWER.wash);
    lamp.uStripLine.value.set(stripsNow.r, stripsNow.g, stripsNow.b).multiplyScalar(strips * LAMP_POWER.line);
    lamp.uHalo.value.set(haloNow.r, haloNow.g, haloNow.b).multiplyScalar(powerOf("halo") * LAMP_POWER.halo);
    lamp.uSpot.value.set(spotsNow.r, spotsNow.g, spotsNow.b).multiplyScalar(spots * LAMP_POWER.spot);
    stripMat.color.copy(stripsNow).multiplyScalar(strips * LAMP_POWER.line);
    seen.uSeenLine.value.copy(stripsNow).multiplyScalar(strips * LAMP_POWER.line * SEEN_BRIGHT.line);
    seen.uSeenWash.value.copy(stripsNow).multiplyScalar(strips * LAMP_POWER.wash * 0.85);

    // The strips also fill the whole room a little, in their own colour.
    hemisphere.intensity = 1;
    hemisphere.color.copy(look.sky).multiplyScalar(look.light).add(mixing.copy(stripsNow).multiplyScalar(strips * LAMP_POWER.fill));
    hemisphere.groundColor.copy(look.ground).multiplyScalar(look.light).add(mixing.copy(stripsNow).multiplyScalar(strips * LAMP_POWER.fill * 0.6));

    // A strip behind a frame, or under a bench, takes most of its shadow away.
    shadowShare.value.set(1 - 0.8 * Math.min(1, powerOf("halo") * 3), 1 - 0.9 * Math.min(1, strips * 3));

    // The spots: their lenses, and their share of the light on each work, its mount, its frame and its plaque.
    const gain = spots / LAMPS.spots.level ** 2;
    const lift = Math.min(gain, 1.25);
    tintOf(spotsNow, spotTint);
    tintOf(stripsNow, stripTint);
    headGlow.value.copy(spotsNow).multiplyScalar((0.35 + 1.3 * spots) * clamp(options.spots * 4, 0, 1));
    // The side of a skylight's well as the glass over it mirrors it: lit from the room below, a little by
    // the sky and by the strips.
    skyGlass.uSeenWell.value
      .copy(seen.uSeenCeiling.value)
      .multiplyScalar(0.6)
      .add(mixing.copy(skyWell.value).multiplyScalar(0.3))
      .add(mixing.copy(stripsNow).multiplyScalar(strips * LAMP_POWER.wash * 0.05));
    glare.uColour.value.copy(spotsNow).multiplyScalar(0.55 * spots);
    // The sheen of the spot on a varnished canvas.
    surface.uSheen.value.copy(spotsNow).multiplyScalar(0.3 * spots + 0.03 * look.day);
    mountMat.emissive.set(MOUNT_COLOUR).multiply(spotTint);
    mountMat.emissiveIntensity = look.glow * 0.9 * lift;
    // A plaque hangs in the lower edge of its work's pool and in the glow from behind the frame.
    plaqueMat.emissiveIntensity = 1;
    plaqueMat.emissive
      .copy(spotTint)
      .multiplyScalar(look.glow * 0.5 * lift)
      .add(mixing.copy(spotsNow).multiplyScalar(spots * LAMP_POWER.spot * 0.3))
      .add(mixing.copy(haloNow).multiplyScalar(powerOf("halo") * LAMP_POWER.halo * 0.12));
    stickerMat.emissiveIntensity = 1;
    stickerMat.emissive.copy(plaqueMat.emissive);
    frameMat.emissive.set(FRAME_LOOKS[options.frames].colour).multiply(spotTint);
    frameMat.emissiveIntensity = look.glow * 0.5 * lift;
    // A work is a photograph, not a lit surface: it is given the share of its light that comes from the room
    // and the share that comes from its spot, counted from what it is with every lamp as it starts out.
    const lit = Math.max(look.glow, 0.12);
    const fill = Math.min(0.7, 0.2 / look.light);
    const usual = (1 - lit) * (1 + fill * LAMPS.strips.level ** 2) + lit;
    const shareOf = (key: "r" | "g" | "b") => look.picture * Math.min(1.12, ((1 - lit) * (1 + fill * strips * stripTint[key]) + lit * gain * spotTint[key]) / usual);
    mixing.setRGB(shareOf("r"), shareOf("g"), shareOf("b"));
    for (const picture of pictures.values()) picture.material.color.copy(mixing);
    retakePassage();
  }

  // Asks for the picture the lacquer mirrors to be taken again, when the next frame is drawn.
  function retakePassage() {
    passageStale = true;
  }

  let lookNow = lookOf(options);
  let lookFade: LookFade | null = null;

  function changeLook(instant: boolean) {
    const to = lookOf(options);
    paintSurroundings(to);
    if (instant || setup.reducedMotion) {
      lookNow = to;
      lookFade = null;
      applyLook(lookNow);
    } else {
      lookFade = { from: lookNow, to, start: performance.now(), length: 650 };
    }
    invalidate();
  }

  // Lays another floor: its picture is painted the first time it is asked for.
  function applyFloor() {
    const floor = FLOORS[options.floor];
    if (!floorMaps[options.floor]) {
      floorMaps[options.floor] = textureOf(floor.mirror ? paint.flat(floor.tone) : paint[floor.paint](), { repeat: true, aniso: sharp });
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
    retakePassage();
  }

  function applyFrames() {
    const look = FRAME_LOOKS[options.frames];
    frameMat.color.set(look.colour);
    frameMat.map = look.grain ? grainMap : null;
    frameMat.emissiveMap = look.grain ? grainMap : null;
    frameMat.roughness = look.rough;
    frameMat.needsUpdate = true;
  }

  // ---------------------------------------------------------------- the pictures, loaded by nearness

  const { pictureOf, want } = pictureLoader({
    pictures,
    uniforms: [seen, surface, { uDetail: lamp.uDetail }],
    sharp,
    appeared: () => retakePassage(), // a work has appeared on a wall: the lacquer shows it too
    changed: () => invalidate(),
    firstDone: () => firstPictureDone(),
  });

  // ---------------------------------------------------------------- building the room from the plan

  let plan: HangingPlan | null = null;
  let shown: RoomWork[] = [];
  let benches: RoomBench[] = [];
  let glareMesh: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial> | null = null; // the glare of the lamps' lenses, made with each hanging
  let stickers: THREE.InstancedMesh | null = null; // the stickers of the works that are sold, made with each hanging
  let outer: Work[] = []; // each work with its frame, as it was hung
  let plaqueTop = 0; // how high a plaque's upper edge hangs
  const sold = new Set<string>(); // the works that are sold, by key (`setSold()`)
  let floorMesh: THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial> | null = null; // the floor, which is not in the picture a mirror floor shows
  let overCeiling: THREE.Object3D[] = []; // the ceilings, the glass over them and its bars, which are not in a mirror ceiling's
  const built: Disposable[] = []; // what one build made and the next must throw away

  const keep = <T extends Disposable>(thing: T): T => {
    built.push(thing);
    return thing;
  };

  function clearBuild() {
    for (const group of [shell, hanging, below]) group.clear();
    for (const thing of built.splice(0)) thing.dispose();
  }

  // The makers of the room's shapes (`shapes.ts`); `placed` is the place of the work being hung.
  const { sheet, trimmed, placed, local, spot, turn, size, noTurn, quarterRound, at, instanced, gathered, frameBars, band, seatShape, doorway, ceilings, doorwayPlaster } = shapeTools(keep);

  function addBoth(mesh: THREE.Object3D, mirrored: THREE.Object3D) {
    hanging.add(mesh);
    if (mirrored) below.add(mirrored);
  }

  function buildShell() {
    const { rooms, passage, placements } = plan!;
    const first = rooms[0];
    lamp.uRoom.value.set(first.x, first.h, first.z);
    if (passage) lamp.uPassage.value.set(passage.x / 2, passage.h);
    seen.uRooms.value.set(passage ? (passage.south + passage.north) / 2 : -1e5, rooms[1] ? rooms[1].cz : 0);

    // Benches, for a sense of the rooms' size: a wooden seat on two thin steel frames, with an LED strip
    // under the seat. A single room has them down its middle. With a passage they stand against the wall on
    // either side of it, clear of the walk from room to room.
    benches = [];
    if (passage) {
      const aside = (first.x + passage.x) / 4;
      for (const [z, out] of [[passage.south, 1], [passage.north, -1]]) {
        for (const x of [-aside, aside]) benches.push({ x, z: z + out * 0.36, turned: true, inTheWay: false });
      }
    } else {
      for (const z of first.z > 13 ? [-first.z / 5, first.z / 5] : [0]) benches.push({ x: first.cx, z: first.cz + z, turned: false, inTheWay: true });
    }

    // How the room's light falls on a wall: one picture for the two walls that run across the room and one
    // for the two that run its depth, since the skylight (0.36 of the room across, 0.62 of its depth, in the
    // middle of the ceiling) lies differently to each.
    const shadeOf = (length: number, glass: WallSkylight) => {
      const made = keep(textureOf(paint.wallShade(length, first.h, glass), { colour: false }));
      made.channel = 1;
      return made;
    };
    const shadeAcross = shadeOf(first.x, { s0: 0.32 * first.x, s1: 0.68 * first.x, out0: 0.19 * first.z, out1: 0.81 * first.z });
    const shadeDeep = shadeOf(first.z, { s0: 0.19 * first.z, s1: 0.81 * first.z, out0: 0.32 * first.x, out1: 0.68 * first.x });
    let walled = 0;
    for (const room of rooms) {
      for (const wall of wallsOf(room)) {
        // What the lamps throw on this wall: the works that hang on it, and a bench that stands against it.
        const along = (x: number, z: number) => (x - wall.ox) * wall.dx + (z - wall.oz) * wall.dz;
        const out = (x: number, z: number) => (x - wall.ox) * wall.nx + (z - wall.oz) * wall.nz;
        const hung = placements.filter((p) => p.room === room.index && p.nx === wall.nx && p.nz === wall.nz).map((p) => ({ s: along(p.x, p.z), y: p.y, w: p.w, h: p.h }));
        const seated = benches
          .filter((bench) => bench.turned === (wall.dz === 0) && out(bench.x, bench.z) > 0 && out(bench.x, bench.z) < 0.6 && along(bench.x, bench.z) > 0 && along(bench.x, bench.z) < wall.length)
          .map((bench) => along(bench.x, bench.z));
        const material = wallMaterial(walled);
        walled += 1;
        material.userData.lamps.value = keep(textureOf(paint.wallLamps(wall.length, room.h, hung, seated), { colour: false }));
        material.aoMap = wall.dz === 0 ? shadeAcross : shadeDeep;
        material.needsUpdate = true;
        // The wall the passage goes through is built round its doorway.
        const opened = passage && wall.dz === 0 && (Math.abs(wall.oz - passage.south) < 1e-6 || Math.abs(wall.oz - passage.north) < 1e-6);
        // The sheet laps half a millimetre over the plaster in the doorway: two shapes that only met edge to
        // edge would let the dark behind them show through as a dotted hairline.
        const jamb = opened ? (wall.length - passage.x) / 2 + PROUD + 0.0005 : 0;
        const shape = opened ? doorway(wall.length, room.h, jamb, wall.length - jamb, passage.h - PROUD - 0.0005) : sheet(wall.length, room.h);
        for (const group of [shell, below]) {
          const mesh = new THREE.Mesh(shape, material);
          mesh.position.set(wall.ox + (wall.dx * wall.length) / 2, room.h / 2, wall.oz + (wall.dz * wall.length) / 2);
          mesh.rotation.y = Math.atan2(wall.nx, wall.nz);
          group.add(mesh);
        }
      }
    }

    // One floor under everything: the rectangle around all the rooms. The part of it beside the passage lies
    // behind walls and is never seen.
    const west = Math.min(...rooms.map((room) => room.cx - room.x / 2));
    const east = Math.max(...rooms.map((room) => room.cx + room.x / 2));
    const north = Math.min(...rooms.map((room) => room.cz - room.z / 2));
    const south = Math.max(...rooms.map((room) => room.cz + room.z / 2));
    const floorShade = keep(textureOf(paint.floorShade(rooms, passage, wallSegments(plan!), 0.56, 1.6, benches), { colour: false }));
    floorShade.channel = 1;
    floorMat.aoMap = floorShade;
    floorMat.needsUpdate = true;
    const floor = new THREE.Mesh(sheet(east - west, south - north), floorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.position.set((west + east) / 2, 0, (north + south) / 2);
    shell.add(floor);
    floorMesh = floor;

    const ceilingShade = keep(textureOf(paint.slabShade(first.x, first.z, 0.72, 1.2), { colour: false }));
    ceilingShade.channel = 1;
    ceilingMat.aoMap = ceilingShade;
    ceilingMat.needsUpdate = true;
    // Every room's ceiling in one shape, the glass over it, and where its glazing bars lie (`shapes.ts`).
    const { slabShape, panesShape, barList } = ceilings(rooms, first);
    overCeiling = [];
    for (const group of [shell, below]) {
      const parts = [new THREE.Mesh(slabShape, ceilingMat), new THREE.Mesh(panesShape, glassMat)];
      group.add(...parts);
      if (group === shell) overCeiling.push(...parts);
    }
    const glazing = instanced(unitBox, barMat, barList.length);
    overCeiling.push(glazing);
    barList.forEach(([x, y, z, sx, sy, sz], n) => {
      local.compose(spot.set(x, y, z), noTurn, size.set(sx, sy, sz));
      glazing.setMatrixAt(n, local);
    });
    shell.add(glazing);

    aroundBox.scale.set(first.x, first.h, first.z);
    aroundBox.position.set(first.cx, first.h / 2, first.cz);
    aroundGlass.scale.set(first.x * 0.36, first.z * 0.62, 1);
    aroundGlass.position.set(first.cx, first.h - 0.05, first.cz);

    // The passage: two walls and a ceiling, lower than the rooms, in oak slats or in black lacquer.
    if (passage) {
      const middle = (passage.south + passage.north) / 2;
      const slatted = options.passage === "slats";
      if (slatted) {
        slatMap ??= textureOf(paint.slats(), { repeat: true, aniso: sharp });
        slatMap.repeat.set(1 / 0.48, 1 / 0.96);
        const liningShade = keep(textureOf(paint.liningShade(passage.length), { colour: false }));
        liningShade.channel = 1;
        slatMat.map = slatMap;
        slatMat.aoMap = liningShade;
        slatMat.needsUpdate = true;
      } else {
        const [south, north] = rooms;
        lacquer.uBoxLow.value.set(-passage.x / 2, 0, passage.north);
        lacquer.uBoxHigh.value.set(passage.x / 2, passage.h, passage.south);
        lacquer.uNorthLow.value.set(north.cx - north.x / 2, 0, north.cz - north.z / 2);
        lacquer.uNorthHigh.value.set(north.cx + north.x / 2, north.h, passage.north);
        lacquer.uSouthLow.value.set(south.cx - south.x / 2, 0, passage.south);
        lacquer.uSouthHigh.value.set(south.cx + south.x / 2, south.h, south.cz + south.z / 2);
        lacquer.uTakenAt.value.set(0, passage.h / 2, middle);
        passagePicture ??= new THREE.WebGLCubeRenderTarget(PASSAGE_PICTURE, pictureOptions);
        pictureCamera ??= new THREE.CubeCamera(0.05, 90, passagePicture);
        pictureCamera.position.copy(lacquer.uTakenAt.value);
        pictureCamera.updateMatrixWorld();
        lacquer.uPicture.value = passagePicture.texture;
        retakePassage();
      }
      // A wall is thick: the plaster seen in each doorway before the lining starts (`shapes.ts`).
      const plasterShape = doorwayPlaster(passage);
      for (const group of [shell, below]) group.add(new THREE.Mesh(plasterShape, revealMat));

      // The lining starts behind the plaster, half way into it: an edge of it lying in the very face of the
      // wall would flicker there as a dotted line.
      const sideShape = trimmed(passage.length, passage.h, REVEAL / 2);
      const lidShape = trimmed(passage.length, passage.x, REVEAL / 2);
      // The floor blurs its mirror picture, and beside a wall the blur reaches up into the wall itself: the
      // passage's walls are drawn into that picture the right way up as well, or the bright colour the
      // picture is cleared to would shine along the foot of the dark lining.
      const upright = new THREE.Group();
      upright.scale.y = -1;
      below.add(upright);
      [shell, below, upright].forEach((group, n) => {
        const lining = slatted ? slatMat : n === 1 ? lacquerMatBelow : lacquerMat;
        const westSide = new THREE.Mesh(sideShape, lining);
        westSide.position.set(-passage.x / 2, passage.h / 2, middle);
        westSide.rotation.y = Math.PI / 2;
        const eastSide = new THREE.Mesh(sideShape, lining);
        eastSide.position.set(passage.x / 2, passage.h / 2, middle);
        eastSide.rotation.y = -Math.PI / 2;
        group.add(westSide, eastSide);
        if (group === upright) return;
        const lid = new THREE.Mesh(lidShape, lining);
        lid.position.set(0, passage.h, middle);
        lid.rotation.set(Math.PI / 2, 0, Math.PI / 2); // facing down, its length along the passage
        group.add(lid);
      });
    }

    // The benches themselves. The strip under each seat is hidden from above; the polished floor shows it.
    const seat = seatShape(0.42, 0.05, 1.6, 0.006);
    for (const group of [shell, below]) {
      const seats = instanced(seat, benchTopMat, benches.length);
      const legs = instanced(unitBox, benchLegMat, benches.length * 6);
      const strips = instanced(unitBox, stripMat, benches.length);
      benches.forEach((bench, n) => {
        placed.compose(spot.set(bench.x, 0, bench.z), bench.turned ? quarterRound : noTurn, size.set(1, 1, 1));
        seats.setMatrixAt(n, at(0, 0.425, 0, 1, 1, 1));
        strips.setMatrixAt(n, at(0, 0.397, 0, 0.07, 0.006, 1.48));
        [-0.6, 0.6].forEach((end, e) => {
          const leg = n * 6 + e * 3;
          legs.setMatrixAt(leg, at(-0.175, 0.2, end, 0.026, 0.4, 0.026));
          legs.setMatrixAt(leg + 1, at(0.175, 0.2, end, 0.026, 0.4, 0.026));
          legs.setMatrixAt(leg + 2, at(0, 0.013, end, 0.376, 0.026, 0.026));
        });
      });
      group.add(seats, legs, strips);
    }
  }

  function buildHanging(items: Work[], frame: Frame) {
    const { rooms, placements } = plan!;
    const first = rooms[0];
    const count = placements.length;
    const hungSouth = placements.some((p) => p.run === "south");
    const lampsFirst = 8 * rooms.length; // each room's four rails and their slots come before what the lamps hang by

    const bars = gathered({ aMitre: 2, aLit: 1 });
    // A mount's card, and the sides of a work that hangs without a frame, are one shape of painted card.
    const card = gathered({ color: 3 });
    const framedSunk = frame.depth - FRAME_SINK; // how far off the wall a framed work lies, or the face of its mount
    const toLamp = new THREE.Vector3();
    const glareAt = new Float32Array(count * 3);
    const glareAim = new Float32Array(count * 3);
    // The rails and what hangs from them, all of it boxes drawn in one go: for each room four rails with
    // the slot along their underside, for each lamp the adapter in the rail, the stem down from it and the
    // joint the head turns on. `shade` is how light a part is beside the rail itself.
    const fixtures = instanced(unitBox, trackMat, lampsFirst + 3 * count);
    const heads = instanced(headShape, headMat, count);
    const tone = new THREE.Color();
    const fixture = (n: number, matrix: THREE.Matrix4, shade: number) => {
      fixtures.setMatrixAt(n, matrix);
      fixtures.setColorAt(n, tone.setScalar(shade));
    };

    const shadowShape = keep(new THREE.PlaneGeometry(1, 1));
    const shadowQuad = new Float32Array((count + benches.length) * 2);
    const shadowForm = new Float32Array((count + benches.length) * 4);
    const shadows = instanced(shadowShape, shadowMat, count + benches.length);
    shadows.renderOrder = 10;

    const plaqueSheet = paint.plaques(shown.map((work) => ({ title: work.title, lines: work.lines })), setup.fonts);
    const plaqueMap = keep(textureOf(plaqueSheet.canvas, { aniso: Math.min(4, sharp) }));
    plaqueMat.map = plaqueMap;
    plaqueMat.emissiveMap = plaqueMap;
    plaqueMat.needsUpdate = true;
    const plaquePoints = new Float32Array(count * 12);
    const plaqueNormals = new Float32Array(count * 12);
    const plaqueUv = new Float32Array(count * 8);
    const plaqueIndex: number[] = [];
    const corner = new THREE.Vector3();

    const aim = new THREE.Vector3();
    const down = new THREE.Vector3(0, -1, 0);

    placements.forEach((p, i) => {
      const work = shown[i];
      const item = items[i];
      const mat = work.bare ? 0 : matWidth(work.width, work.height, frame);
      const sunk = work.bare ? BARE.depth : framedSunk;
      placed.makeRotationY(p.yaw).setPosition(p.x, p.y, p.z);
      const room = rooms[p.room];
      const hy = room.h - 0.21; // the height of the lamp over this work

      // The frame: four bars cut on the mitre, each face shaded by how it lies to the lamp.
      const b = frame.bar;
      toLamp.set(0, hy - p.y, RAIL_OFFSET).normalize();
      if (work.bare) {
        // Sold without a frame (D1050): the work as it is, a canvas on its stretcher. Its sides catch the light from above.
        const face = { l: -item.w / 2, r: item.w / 2, b: -item.h / 2, t: item.h / 2, z: sunk };
        band(card, face, { ...face, z: 0 }, { top: [1, 0.94], side: [0.8, 0.72], foot: [0.52, 0.44] }, true);
      } else {
        frameBars(bars, item.w, item.h, frame, sunk, toLamp, i);
      }

      // The mount: card with a window cut on the slant. The frame's lip shades its edge, most along the top;
      // the slant shows the card's white core, lit from above.
      if (mat) {
        const opening = { l: -item.w / 2 + b - 0.001, r: item.w / 2 - b + 0.001, b: -item.h / 2 + b - 0.001, t: item.h / 2 - b + 0.001, z: sunk };
        const shade = { l: opening.l + 0.0045, r: opening.r - 0.0045, b: opening.b + 0.003, t: opening.t - 0.013, z: sunk };
        const cut = { l: -work.width / 2 - MOUNT_CARD, r: work.width / 2 + MOUNT_CARD, b: -work.height / 2 - MOUNT_CARD, t: work.height / 2 + MOUNT_CARD, z: sunk };
        const back = { l: -work.width / 2, r: work.width / 2, b: -work.height / 2, t: work.height / 2, z: sunk - MOUNT_CARD };
        band(card, opening, shade, { top: [0.56, 1], side: [0.8, 1], foot: [0.88, 1] });
        band(card, shade, cut, { top: [1, 1], side: [1, 1], foot: [1, 1] });
        band(card, cut, back, { top: [0.74, 0.74], side: [0.9, 0.9], foot: [1, 1] });
      }

      // The picture itself, with a copy under the floor.
      const picture = pictureOf(work);
      for (const group of [hanging, below]) {
        const mesh = new THREE.Mesh(unitPlane, picture.material);
        at(0, 0, mat ? sunk - MOUNT_CARD : sunk, work.width, work.height, 1).decompose(mesh.position, mesh.quaternion, mesh.scale);
        group.add(mesh);
      }

      // The shadow of the frame on the wall.
      const margin = 0.42;
      shadows.setMatrixAt(i, at(0, 0, 0.004, item.w + margin * 2, item.h + margin * 2, 1));
      shadowQuad.set([item.w + margin * 2, item.h + margin * 2], i * 2);
      shadowForm.set([item.w / 2, item.h / 2, -0.007, -0.045], i * 4);

      // The lamp: an adapter in the rail, a stem down from it and a head turned to the work. (Its pool of
      // light is the wall's own.)
      const hx = p.x + p.nx * RAIL_OFFSET;
      const hz = p.z + p.nz * RAIL_OFFSET;
      aim.set(p.x - hx, p.y - hy, p.z - hz).normalize();
      glareAt.set([hx + aim.x * 0.05, hy + aim.y * 0.05, hz + aim.z * 0.05], i * 3);
      glareAim.set([aim.x, aim.y, aim.z], i * 3);
      turn.setFromUnitVectors(down, aim);
      local.compose(spot.set(hx, hy, hz), turn, size.set(1, 1, 1));
      heads.setMatrixAt(i, local);
      // The stem meets the head where the head is highest: on its side, or on its back when it hangs steeply.
      const steep = -aim.y;
      const joint = hy + Math.min(HEAD_RADIUS / Math.max(Math.sqrt(1 - steep * steep), 1e-3), HEAD_BACK / Math.max(steep, 1e-3));
      const under = room.h - RAIL_HIGH - 0.026; // the underside of the adapter
      fixture(lampsFirst + i * 3, at(0, under + 0.013 - p.y, RAIL_OFFSET, 0.11, 0.026, RAIL_WIDE - 0.004), 0.9);
      fixture(lampsFirst + i * 3 + 1, at(0, (under + joint) / 2 - p.y, RAIL_OFFSET, 0.012, under - joint + 0.006, 0.012), 1);
      fixture(lampsFirst + i * 3 + 2, at(0, joint - p.y, RAIL_OFFSET, 0.04, 0.018, 0.02), 1.15);

      // The plaque to the right of the work, all plaques in one shape.
      const cell = plaqueSheet.cells[i];
      const pw = PLAQUE.wide;
      const ph = pw / plaqueSheet.aspect;
      const px = item.w / 2 + PLAQUE.off;
      const py = PLAQUE.y - p.y;
      [
        [px - pw / 2, py - ph / 2, cell.u0, cell.v0],
        [px + pw / 2, py - ph / 2, cell.u1, cell.v0],
        [px - pw / 2, py + ph / 2, cell.u0, cell.v1],
        [px + pw / 2, py + ph / 2, cell.u1, cell.v1],
      ].forEach(([x, y, u, v], n) => {
        corner.set(x, y, 0.005).applyMatrix4(placed);
        plaquePoints.set([corner.x, corner.y, corner.z], i * 12 + n * 3);
        plaqueNormals.set([p.nx, 0, p.nz], i * 12 + n * 3);
        plaqueUv.set([u, v], i * 8 + n * 2);
      });
      plaqueIndex.push(i * 4, i * 4 + 1, i * 4 + 3, i * 4, i * 4 + 3, i * 4 + 2);
    });

    // The rails: in each room a rectangle under the ceiling, the same distance from every wall.
    rooms.forEach((room, r) => {
      const rx = room.x / 2 - RAIL_OFFSET;
      const rz = room.z / 2 - RAIL_OFFSET;
      [
        [-rx, 0, RAIL_WIDE, rz * 2 + RAIL_WIDE],
        [rx, 0, RAIL_WIDE, rz * 2 + RAIL_WIDE],
        [0, -rz, rx * 2 + RAIL_WIDE, RAIL_WIDE],
        [0, rz, rx * 2 + RAIL_WIDE, RAIL_WIDE],
      ].forEach(([x, z, sx, sz], n) => {
        // A rail lies against the ceiling, and a hair into it. The slot the adapters go in runs along its underside.
        local.compose(spot.set(room.cx + x, room.h - RAIL_HIGH / 2 + 0.002, room.cz + z), noTurn, size.set(sx, RAIL_HIGH + 0.004, sz));
        fixture(r * 8 + n, local, 1);
        local.compose(spot.set(room.cx + x, room.h - RAIL_HIGH, room.cz + z), noTurn, size.set(sx > sz ? sx : 0.013, 0.0006, sx > sz ? 0.013 : sz));
        fixture(r * 8 + 4 + n, local, 0.22);
      });
    });

    // The shadow under each bench, with the same soft shape laid on the floor.
    const flat = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -Math.PI / 2);
    const flatTurned = quarterRound.clone().multiply(flat);
    benches.forEach((bench, n) => {
      local.compose(spot.set(bench.x, 0.004, bench.z), bench.turned ? flatTurned : flat, size.set(1.5, 2.7, 1));
      shadows.setMatrixAt(count + n, local);
      shadowQuad.set([1.5, 2.7], (count + n) * 2);
      shadowForm.set([0.19, 0.78, 0, 0], (count + n) * 4);
    });

    shadowShape.setAttribute("aQuad", new THREE.InstancedBufferAttribute(shadowQuad, 2));
    shadowShape.setAttribute("aShape", new THREE.InstancedBufferAttribute(shadowForm, 4));

    const plaqueShape = keep(new THREE.BufferGeometry());
    plaqueShape.setAttribute("position", new THREE.BufferAttribute(plaquePoints, 3));
    plaqueShape.setAttribute("normal", new THREE.BufferAttribute(plaqueNormals, 3));
    plaqueShape.setAttribute("uv", new THREE.BufferAttribute(plaqueUv, 2));
    plaqueShape.setIndex(plaqueIndex);

    // Every frame is one shape and all the card another, each drawn once in the room and once under the floor.
    if (shown.some((work) => !work.bare)) {
      const barsShape = bars.shape();
      addBoth(new THREE.Mesh(barsShape, frameMat), new THREE.Mesh(barsShape, frameMat));
    }
    if (frame.mat || shown.some((work) => work.bare)) {
      const cardShape = card.shape();
      addBoth(new THREE.Mesh(cardShape, mountMat), new THREE.Mesh(cardShape, mountMat));
    }
    // The glare of each lamp's lens: a disc that turns to the visitor.
    const glareShape = keep(new THREE.InstancedBufferGeometry().copy(unitPlane as THREE.BufferGeometry as THREE.InstancedBufferGeometry));
    glareShape.instanceCount = count;
    glareShape.setAttribute("aAt", new THREE.InstancedBufferAttribute(glareAt, 3));
    glareShape.setAttribute("aAim", new THREE.InstancedBufferAttribute(glareAim, 3));
    glareMesh = new THREE.Mesh(glareShape, glareMat);
    glareMesh.frustumCulled = false;
    glareMesh.renderOrder = 20;
    glareMesh.visible = options.glow;
    hanging.add(shadows, fixtures, heads, new THREE.Mesh(plaqueShape, plaqueMat), glareMesh);

    // The stickers of the works that are sold: one shape, drawn once however many there are.
    outer = items;
    plaqueTop = PLAQUE.y + PLAQUE.wide / plaqueSheet.aspect / 2;
    stickers = stickerPicture ? instanced(unitPlane, stickerMat, count) : null;
    if (stickers) {
      stickers.renderOrder = 12;
      hanging.add(stickers);
      hangStickers();
    }

    // The store's name on the wall a visitor arrives by, unless works hang there.
    if (!hungSouth) {
      const words = paint.lettering(setup.name, setup.line, setup.fonts);
      const map = keep(textureOf(words.canvas, { aniso: Math.min(4, sharp) }));
      letterMat.map = map;
      letterMat.needsUpdate = true;
      const width = Math.min(first.x * 0.5, 3.6);
      const sign = new THREE.Mesh(keep(new THREE.PlaneGeometry(width, width / words.aspect)), letterMat);
      sign.position.set(first.cx, 1.82, first.cz + first.z / 2 - 0.005);
      sign.rotation.y = Math.PI;
      sign.renderOrder = 12;
      hanging.add(sign);
    }
  }

  // A sold work's sticker hangs on the wall over its plaque, from the plaque's left edge.
  function hangStickers() {
    const mesh = stickers;
    if (!mesh || !stickerPicture || !plan) return;
    const wide = Math.min(STICKER.wide, STICKER.high * stickerPicture.aspect);
    const high = wide / stickerPicture.aspect;
    let hung = 0;
    plan.placements.forEach((p, i) => {
      if (!sold.has(shown[i].key)) return;
      placed.makeRotationY(p.yaw).setPosition(p.x, p.y, p.z);
      const left = outer[i].w / 2 + PLAQUE.off - PLAQUE.wide / 2;
      mesh.setMatrixAt(hung, at(left + wide / 2, plaqueTop + STICKER.gap + high / 2 - p.y, 0.006, wide, high, 1));
      hung += 1;
    });
    mesh.count = hung;
    mesh.instanceMatrix.needsUpdate = true;
  }

  function build() {
    // A work the owner made larger or smaller (D1068) is that size from here on: its frame, its lamp and its plaque follow.
    const hungBy = (i: number) => options.hang[i % setup.works.length] ?? null;
    shown = Array.from({ length: options.count }, (_, i) => {
      const work = setup.works[i % setup.works.length];
      const scale = hungBy(i)?.scale ?? 1;
      return scale === 1 ? work : { ...work, width: work.width * scale, height: work.height * scale };
    });
    const frame = FRAMES[options.frames];
    const items = shown.map((work, i): Work => ({ ...outerSize(work.width, work.height, work.bare ? BARE : frame), pin: hungBy(i)?.pin }));
    plan = planHanging(items, { rooms: PASSAGES[options.passage].rooms, atLeast: options.atLeast });
    clearBuild();
    buildShell();
    buildHanging(items, frame);
  }

  // ---------------------------------------------------------------- the visitor

  // Where the visitor is and how they look: turned `yaw` about the upright axis (0 is north), tilted `pitch`,
  // zoomed, with the middle of the picture moved (ox, oy) screen points to clear the label.
  const eye: Eye = { x: 0, y: HANGING.eyeHeight, z: 0, yaw: 0, pitch: 0, zoom: 1, ox: 0, oy: 0 };
  const view = { w: 1, h: 1, fov: 50 };
  let safe: SafeArea = { left: 0, right: 0, top: 0, bottom: 0 };
  let focused: number | null = null;
  let glide: Glide | null = null;

  function facing(from: Vec3, to: Vec3) {
    const dx = to.x - from.x;
    const dy = to.y - from.y;
    const dz = to.z - from.z;
    return { yaw: Math.atan2(-dx, -dz), pitch: Math.atan2(dy, Math.hypot(dx, dz)) };
  }

  function placeCamera() {
    camera.position.set(eye.x, eye.y, eye.z);
    camera.rotation.set(eye.pitch, eye.yaw, 0);
    camera.zoom = eye.zoom;
    if (Math.abs(eye.ox) > 0.5 || Math.abs(eye.oy) > 0.5) camera.setViewOffset(view.w, view.h, -eye.ox, -eye.oy, view.w, view.h);
    else camera.clearViewOffset();
    camera.updateProjectionMatrix();
  }

  // A visitor never stands in a bench in the middle of a room: they stop at its edge, on the side of the work
  // they came to see. (A bench against a wall is out of reach as it is.)
  function awayFromBenches(x: number, z: number, nx = 0, nz = 0): Point {
    const reachX = 0.21 + 0.5;
    const reachZ = 0.8 + 0.5;
    for (const bench of benches) {
      if (!bench.inTheWay || Math.abs(x - bench.x) >= reachX || Math.abs(z - bench.z) >= reachZ) continue;
      if (nx !== 0) return { x: bench.x - nx * reachX, z };
      if (nz !== 0) return { x, z: bench.z - nz * reachZ };
      return { x: bench.x + (x < bench.x ? -1 : 1) * reachX, z };
    }
    return { x, z };
  }

  function viewOfWork(index: number): Eye {
    const p = plan!.placements[index];
    const focal = view.h / (2 * Math.tan(degToRad(view.fov) / 2));
    const stand = standpoint(p, plan!.rooms[p.room], {
      focal,
      safeWidth: Math.max(120, view.w - safe.left - safe.right),
      safeHeight: Math.max(120, view.h - safe.top - safe.bottom),
    });
    const clear = awayFromBenches(stand.x, stand.z, p.nx, p.nz);
    const look = facing({ x: clear.x, y: stand.y, z: clear.z }, { x: stand.tx, y: stand.ty, z: stand.tz });
    return { x: clear.x, y: stand.y, z: clear.z, yaw: look.yaw, pitch: look.pitch, zoom: 1, ox: (safe.left - safe.right) / 2, oy: (safe.top - safe.bottom) / 2 };
  }

  // On a phone the label covers the foot of the screen: the room is centred in what is left above it.
  const restOy = () => (safe.top - safe.bottom) / 2;

  function viewOfArrival(): Eye {
    const start = arrival(plan!.rooms[0]);
    const look = facing(start, { x: start.tx, y: start.ty, z: start.tz });
    return { x: start.x, y: start.y, z: start.z, yaw: look.yaw, pitch: look.pitch, zoom: 1, ox: 0, oy: restOy() };
  }

  // Takes the visitor to a place and a way of looking. A short step is one straight glide. A long walk, or
  // one that has to go round by the passage, keeps a steady pace and looks where it is going on the way.
  function moveTo(target: Eye, { instant = false, length = null }: MoveOptions = {}): Promise<void> {
    return new Promise<void>((resolve) => {
      if (glide) glide.resolve();
      const from = { ...eye };
      const to = { ...target };
      if (instant || setup.reducedMotion) {
        to.yaw = from.yaw + shortTurn(to.yaw - from.yaw);
        Object.assign(eye, to);
        glide = null;
        placeCamera();
        settle();
        invalidate();
        resolve();
        return;
      }
      const via = route(plan!, from, to);
      const path = via.length > 0 ? roundedPath([from, ...via, to]) : null;
      const far = path ? path.length : Math.hypot(to.x - from.x, to.z - from.z);
      // Turn the short way round. With a walk to follow, its headings are counted on from the way the visitor
      // faces now, and the last turn is the short way from where the walk ends up heading.
      let heading = 0;
      if (path) {
        const first = path.at(0).yaw;
        heading = from.yaw + shortTurn(first - from.yaw) - first;
        const last = path.at(path.length).yaw + heading;
        to.yaw = last + shortTurn(to.yaw - last);
      } else {
        to.yaw = from.yaw + shortTurn(to.yaw - from.yaw);
      }
      const swing = Math.abs(to.yaw - from.yaw);
      const walk = path !== null || far > 7.5;
      const time = walk ? clamp((far / 2.7) * 1000 + swing * 120, 1700, 4600) : clamp(520 + far * 150 + swing * 260, 620, 1900);
      glide = { from, to, path, heading, walk, start: performance.now(), length: length ?? time, resolve };
      invalidate();
    });
  }

  function stepGlide(now: number) {
    const t = clamp((now - glide!.start) / glide!.length, 0, 1);
    const pace = glide!.walk ? stride : ease;
    const k = pace(t);
    const kTurn = pace(Math.min(1, t * 1.2));
    for (const key of ["x", "y", "z", "zoom", "ox", "oy"] as const) eye[key] = lerp(glide!.from[key], glide!.to[key], k);
    eye.yaw = lerp(glide!.from.yaw, glide!.to.yaw, kTurn);
    eye.pitch = lerp(glide!.from.pitch, glide!.to.pitch, kTurn);
    if (glide!.path) {
      const along = k * glide!.path.length;
      const spot = glide!.path.at(along);
      eye.x = spot.x;
      eye.z = spot.z;
      // Through the middle of the walk the visitor looks level and a few steps ahead, so a turn is looked
      // into before it is taken, as people do; at the walk's two ends, as asked.
      const ahead = glide!.path.at(Math.min(glide!.path.length, along + LOOK_AHEAD));
      const far = Math.hypot(ahead.x - spot.x, ahead.z - spot.z);
      const way = far > 0.3 ? spot.yaw + shortTurn(Math.atan2(spot.x - ahead.x, spot.z - ahead.z) - spot.yaw) : spot.yaw;
      const follow = smoothstep(k, 0, 0.3) * (1 - smoothstep(k, 0.62, 0.97));
      eye.yaw = lerp(eye.yaw, way + glide!.heading, follow);
      eye.pitch *= 1 - follow;
    }
    if (t >= 1) {
      const done = glide!;
      glide = null;
      settle();
      done.resolve();
    }
  }

  function stopGlide() {
    if (!glide) return;
    const done = glide;
    glide = null;
    done.resolve();
  }

  function focus(index: number, how: MoveOptions = {}) {
    if (!plan || index < 0 || index >= plan.placements.length) return Promise.resolve();
    focused = index;
    setup.onFocus?.(index, shown[index]);
    return moveTo(viewOfWork(index), how);
  }

  function overview(how: MoveOptions = {}) {
    focused = null;
    setup.onFocus?.(null, null);
    return moveTo(viewOfArrival(), how);
  }

  function walkTo(x: number, z: number) {
    const stand = onFloor(x, z, plan!);
    const clear = awayFromBenches(stand.x, stand.z);
    focused = null;
    setup.onFocus?.(null, null);
    ringFlash = { start: performance.now(), x: clear.x, z: clear.z };
    return moveTo({ ...eye, x: clear.x, z: clear.z, y: HANGING.eyeHeight, pitch: eye.pitch * 0.3, zoom: 1, ox: 0, oy: restOy() });
  }

  // Back from the work in front of the visitor, far enough to see its wall, still facing it.
  function stepBack(how: MoveOptions = {}) {
    if (focused === null || !plan) return Promise.resolve();
    const p = plan.placements[focused];
    const room = plan.rooms[p.room];
    const across = p.nx !== 0 ? room.x : room.z;
    const reach = Math.min(across - HANGING.wallClearance, 4.6);
    const stand = inRoom(p.x + p.nx * reach, p.z + p.nz * reach, room);
    const clear = awayFromBenches(stand.x, stand.z, p.nx, p.nz);
    const look = facing({ x: clear.x, y: HANGING.eyeHeight, z: clear.z }, { x: p.x, y: HANGING.eyeHeight - 0.05, z: p.z });
    focused = null;
    setup.onFocus?.(null, null);
    return moveTo({ x: clear.x, y: HANGING.eyeHeight, z: clear.z, yaw: look.yaw, pitch: look.pitch, zoom: 1, ox: 0, oy: restOy() }, how);
  }

  // Once the visitor stands still: ask for sharper pictures of what is near, let go of what is far.
  function settle() {
    if (!plan) return;
    const here = regionOf(plan, eye.x, eye.z);
    const need = new Map();
    plan.placements.forEach((p, i) => {
      const work = shown[i];
      const far = Math.hypot(p.x - eye.x, p.z - eye.z);
      const inFront = (eye.x - p.x) * p.nx + (eye.z - p.z) * p.nz > 0.2;
      // A work in the other room is seen through the passage at most, too far off to need more than the smallest picture.
      const near = far < 6.5 && inFront && (here === p.room || here === -1);
      const level = i === focused ? 2 : near ? 1 : 0;
      need.set(work.key, Math.max(need.get(work.key) ?? 0, level));
    });
    for (const [key, level] of need) want(pictures.get(key)!, level);
  }

  // ---------------------------------------------------------------- finger, mouse and keys

  let ringFlash: { start: number; x: number; z: number } | null = null;
  const pointer = pointerInput(canvas, {
    camera,
    eye,
    view,
    ringMesh,
    ringMat,
    plan: () => plan,
    gliding: () => glide !== null,
    flashing: () => ringFlash !== null,
    stopGlide,
    placeCamera,
    invalidate,
    focus,
    walkTo,
    stepBack,
    settle,
  });

  function onLost(event: Event) {
    event.preventDefault();
    active = false;
    setup.onLost?.();
  }
  canvas.addEventListener("webglcontextlost", onLost);

  // ---------------------------------------------------------------- drawing, only when something changed

  let active = true;
  let frameAsked = 0;
  let lastFrame = 0;
  let level = options.quality === "low" ? LEVELS.length - 1 : 0;
  let recent: number[] = []; // the lengths of the last frames drawn one after another, in milliseconds
  let measuring: { frames: number[]; start: number } | null = null;
  let autoBefore: number | null = null; // the frame length before the last automatic step down
  let autoHeld = false; // "Auto" has stopped stepping
  let statsSent = 0;
  let firstDrawn = false;
  let firstPictures = 0;
  let afterPicture = false; // the last frame took the passage's picture as well
  let pictureTaken = 0; // when
  let eyeOpen = 1; // how far the visitor's eye has opened up: 1 in a room, more in the dark of the passage
  let aroundStale = false; // what the shiny things reflect is to be painted again
  let aroundPainted = 0; // when it last was
  let resolveReady: () => void;
  const ready = new Promise<void>((resolve) => {
    resolveReady = resolve;
  });

  function invalidate() {
    if (!frameAsked && active) frameAsked = requestAnimationFrame(frame);
  }

  function firstPictureDone() {
    firstPictures += 1;
    if (firstPictures >= setup.works.length && !firstDrawn) {
      firstDrawn = true;
      invalidate();
      requestAnimationFrame(() => requestAnimationFrame(resolveReady));
    }
  }

  function applyLevel() {
    const step = LEVELS[level];
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, step.ratio));
    renderer.setSize(view.w, view.h, false);
    sizeMirror();
    setup.onLevel?.(describe());
    invalidate();
  }

  function sizeMirror() {
    renderer.getDrawingBufferSize(mirrorSize.value);
    mirror.setSize(Math.max(2, Math.round(mirrorSize.value.x / 2)), Math.max(2, Math.round(mirrorSize.value.y / 2)));
    sizeSharp();
  }

  // Which mirror pictures this frame needs: the small blurred one of the room upside down for a floor with a
  // shine, a sharp one from under the floor for a floor that is all mirror, a sharp one from over the ceiling
  // for a mirror ceiling (also while it fades in or out). None on a phone that has stepped down for speed.
  function mirrorsNow() {
    const on = LEVELS[level].mirror;
    const allMirror = FLOORS[options.floor].mirror === true;
    return {
      floorCopy: on && !allMirror && gloss.value.y > 0.001,
      floorSharp: on && allMirror,
      ceiling: on && ceil.uCeilMirror.value > 0.001,
    };
  }

  // The sharp pictures are given their size while a mirror shows them, and next to none otherwise.
  function sizeSharp() {
    const needed = mirrorsNow();
    const w = Math.max(2, Math.round(mirrorSize.value.x * SHARP_SHARE));
    const h = Math.max(2, Math.round(mirrorSize.value.y * SHARP_SHARE));
    overhead.setSize(needed.ceiling ? w : 2, needed.ceiling ? h : 2);
    underfoot.setSize(needed.floorSharp ? w : 2, needed.floorSharp ? h : 2);
    return needed;
  }

  // Takes the picture the lacquer mirrors: all six ways from the middle of the passage, with the panels
  // themselves left plain black in it.
  function takePassagePicture() {
    if (!pictureCamera || !passagePicture) return;
    const ringShown = ringMesh.visible;
    const mirrored = mirrorOn.value;
    ringMesh.visible = false;
    mirrorOn.value = 0; // the floor's mirror picture belongs to the visitor's own view, not to this one
    floorLook.uMirrorStand.value = FLOORS[options.floor].mirror ? 1 : 0;
    ceil.uCeilPicture.value = 0; // and so does a mirror ceiling's
    lacquer.uFlat.value = 1;
    lacquer.uPicture.value = null; // a picture cannot be looked at while it is being taken
    pictureCamera.update(renderer, scene);
    lacquer.uPicture.value = passagePicture.texture;
    lacquer.uFlat.value = 0;
    mirrorOn.value = mirrored;
    ringMesh.visible = ringShown;
  }

  // Takes the picture a sharp mirror shows: the room as an eye as far behind the mirror as the visitor's is
  // in front of it sees it. The mirror lies flat at `height`; `hidden` is the mirror itself and whatever lies
  // behind it, which that eye must look through. The picture comes out the other way up, and the surface
  // that shows it reads it so.
  function takeBeyond(target: THREE.WebGLRenderTarget, height: number, hidden: THREE.Object3D[]) {
    beyond.fov = camera.fov;
    beyond.aspect = camera.aspect;
    beyond.zoom = camera.zoom;
    beyond.position.set(eye.x, 2 * height - eye.y, eye.z);
    beyond.rotation.set(-eye.pitch, eye.yaw, 0);
    if (Math.abs(eye.ox) > 0.5 || Math.abs(eye.oy) > 0.5) beyond.setViewOffset(view.w, view.h, -eye.ox, eye.oy, view.w, view.h);
    else beyond.clearViewOffset();
    beyond.updateProjectionMatrix();
    const ringShown = ringMesh.visible;
    ringMesh.visible = false;
    for (const thing of hidden) thing.visible = false;
    renderer.setClearColor(mirrorWall);
    renderer.setRenderTarget(target);
    renderer.render(scene, beyond);
    renderer.setRenderTarget(null);
    renderer.setClearColor(roomDark);
    for (const thing of hidden) thing.visible = true;
    ringMesh.visible = ringShown;
  }

  function draw() {
    renderer.info.reset();
    const needed = sizeSharp();
    const allMirror = FLOORS[options.floor].mirror === true;
    // In a picture taken for one mirror, any other mirror shows the room's plain tones: a mirror in a mirror
    // would go on for ever.
    mirrorOn.value = 0;
    ceil.uCeilPicture.value = 0;
    if (needed.ceiling) {
      floorLook.uMirrorStand.value = 1;
      takeBeyond(overhead, plan!.rooms[0].h, overCeiling);
    }
    floorLook.uMirrorStand.value = allMirror ? 1 : 0;
    if (needed.floorSharp) {
      takeBeyond(underfoot, 0, [floorMesh!]);
    } else if (needed.floorCopy) {
      const ringShown = ringMesh.visible;
      shell.visible = false;
      hanging.visible = false;
      ringMesh.visible = false;
      below.visible = true;
      surface.uWorkOn.value = 0; // the floor blurs what it mirrors: what the glass over a work mirrors would be lost in it
      renderer.setClearColor(mirrorWall);
      renderer.setRenderTarget(mirror);
      renderer.render(scene, camera);
      renderer.setRenderTarget(null);
      renderer.setClearColor(roomDark);
      surface.uWorkOn.value = 1;
      below.visible = false;
      shell.visible = true;
      hanging.visible = true;
      ringMesh.visible = ringShown;
    }
    mirrorOn.value = needed.floorSharp || needed.floorCopy ? 1 : 0;
    ceil.uCeilPicture.value = needed.ceiling ? 1 : 0;
    renderer.render(scene, camera);
  }

  // How far the eye wants to open where the visitor stands: all the way a metre inside the passage.
  function eyeWanted() {
    const passage = plan!.passage;
    if (!passage || Math.abs(eye.x) > passage.x / 2 + 0.2) return 1;
    const inside = Math.min(passage.south - eye.z, eye.z - passage.north);
    return 1 + (EYE_LIFT[options.passage] ?? 0) * smoothstep(inside, -0.5, 0.9);
  }

  function frame(now: number) {
    frameAsked = 0;
    if (!active || !plan) return;
    // `lastFrame` is cleared whenever the room comes to rest, so a gap here is one frame after another.
    const gap = lastFrame ? now - lastFrame : 0;
    lastFrame = now;
    if (afterPicture) {
      afterPicture = false; // the frame before this one also took the passage's picture: not a fair count
    } else if (gap > 0 && gap < 1000) {
      recent.push(gap);
      if (recent.length > 90) recent.shift();
      if (measuring) measuring.frames.push(gap);
    } else {
      recent = [];
    }

    let moving = false;
    if (glide) {
      stepGlide(now);
      moving = true;
    }
    if (lookFade) {
      const t = clamp((now - lookFade.start) / lookFade.length, 0, 1);
      lookNow = mixLooks(lookFade.from, lookFade.to, ease(t));
      applyLook(lookNow);
      if (t >= 1) lookFade = null;
      moving = true;
    }
    if (ringFlash) {
      const t = (now - ringFlash.start) / 700;
      ringMesh.visible = t < 1;
      ringMesh.position.set(ringFlash.x, 0.006, ringFlash.z);
      ringMat.opacity = 0.85 * (1 - t);
      ringMesh.scale.setScalar(0.46 * (1 + t * 0.5));
      if (t >= 1) {
        ringFlash = null;
        ringMesh.scale.setScalar(0.46);
      }
      moving = true;
    }

    // The eye adjusts: it opens up over half a second in the dark of the passage and closes down again,
    // faster, in the light of a room.
    const wanted = eyeWanted();
    if (setup.reducedMotion || Math.abs(wanted - eyeOpen) <= 0.003) {
      eyeOpen = wanted;
    } else {
      const step = gap > 0 ? Math.min(gap, 120) : 16;
      eyeOpen += (wanted - eyeOpen) * (1 - Math.exp(-step * (wanted > eyeOpen ? 0.0034 : 0.0065)));
      moving = true;
    }
    renderer.toneMappingExposure = eyeOpen;
    surface.uWorkGain.value = 1 + (eyeOpen - 1) * 0.75;

    // While a colour is dragged, what the shiny things reflect is painted again a few times a second.
    if (aroundStale) {
      if (now - aroundPainted >= 150) {
        paintSurroundings(lookFade ? lookFade.to : lookNow);
        aroundPainted = now;
        aroundStale = false;
      } else {
        moving = true;
      }
    }

    if (passageStale && plan.passage && options.passage === "black") {
      // While a light is changing (a fade, or a dimmer being dragged) the picture is taken some twenty times a
      // second at most, and once more when the light has settled.
      if (now - pictureTaken >= PICTURE_GAP) {
        takePassagePicture();
        pictureTaken = now;
        afterPicture = true;
        passageStale = false;
      } else {
        moving = true;
      }
    } else {
      passageStale = false;
    }

    placeCamera();
    draw();

    // "Auto" gives up sharpness when the room stutters while it moves. When a step down does not make it
    // faster the limit is somewhere else (a phone saving power draws 30 frames a second whatever it is
    // shown), so the step is taken back and "Auto" leaves the room alone.
    if (options.quality === "auto" && !autoHeld && !measuring && moving && recent.length >= 40) {
      const mean = recent.reduce((sum, value) => sum + value, 0) / recent.length;
      if (autoBefore !== null) {
        if (mean > autoBefore * 0.85) {
          level -= 1;
          autoHeld = true;
          recent = [];
          applyLevel();
        }
        autoBefore = null;
      }
      if (!autoHeld && mean > 24 && level < LEVELS.length - 1) {
        autoBefore = mean;
        level += 1;
        recent = [];
        applyLevel();
      }
    }
    if (options.stats && now - statsSent > 250) {
      statsSent = now;
      setup.onStats?.(describe());
    }
    if (moving || measuring || pointer.held()) invalidate();
    else lastFrame = 0;
  }

  function describe(): RoomStats {
    const info = renderer.info.render;
    const mean = recent.length >= 5 ? recent.reduce((sum, value) => sum + value, 0) / recent.length : null;
    const held: Record<number, number> = { 0: 0, 1: 0, 2: 0 };
    for (const picture of pictures.values()) if (picture.shown >= 0) held[picture.shown] += 1;
    return {
      fps: mean ? 1000 / mean : null,
      ratio: renderer.getPixelRatio(),
      level: LEVELS[level].name,
      mirror: LEVELS[level].mirror && gloss.value.y > 0.001,
      mirrorCeiling: LEVELS[level].mirror && options.ceiling === "mirror",
      quality: options.quality,
      draws: info.calls,
      triangles: info.triangles,
      pixels: [canvas.width, canvas.height],
      works: plan ? plan.placements.length : 0,
      rooms: plan ? plan.rooms.map((room) => ({ x: room.x, z: room.z, h: room.h })) : [],
      passage: plan && plan.passage ? { x: plan.passage.x, h: plan.passage.h, length: plan.passage.length } : null,
      eye: { x: eye.x, z: eye.z, yaw: eye.yaw, open: eyeOpen },
      pictures: held,
    };
  }

  function cardName() {
    const gl = renderer.getContext();
    const names = gl.getExtension("WEBGL_debug_renderer_info");
    return String(names ? gl.getParameter(names.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER));
  }

  // A fixed walk past five works, counting every frame: the same test on every device.
  async function measure(): Promise<RoomMeasure | null> {
    if (measuring || !plan) return null;
    const before = { ...eye };
    const beforeFocus = focused;
    const count = plan.placements.length;
    const stops = [0, 0.22, 0.5, 0.75, 0.97].map((share) => Math.min(count - 1, Math.round(share * (count - 1))));
    await moveTo(viewOfArrival(), { instant: true });
    measuring = { frames: [], start: performance.now() };
    recent = [];
    lastFrame = 0;
    const still = setup.reducedMotion;
    setup.reducedMotion = false;
    for (const index of stops) await moveTo(viewOfWork(index), { length: 1300 });
    await moveTo(viewOfArrival(), { length: 1300 });
    setup.reducedMotion = still;
    const frames = measuring.frames.slice().sort((a, b) => a - b);
    const seconds = (performance.now() - measuring.start) / 1000;
    measuring = null;
    focused = beforeFocus;
    await moveTo(before, { instant: true });
    const total = frames.reduce((sum, value) => sum + value, 0);
    const part = (share: number) => (frames.length ? frames[Math.min(frames.length - 1, Math.floor(share * frames.length))] : 0);
    return {
      ...describe(),
      frames: frames.length,
      seconds,
      average: frames.length ? 1000 / (total / frames.length) : 0,
      usual: part(0.5),
      slow: part(0.95),
      slowest: frames.length ? frames[frames.length - 1] : 0,
      card: cardName(),
      screenRatio: window.devicePixelRatio || 1,
    };
  }

  // ---------------------------------------------------------------- size, settings, lifetime

  function resize() {
    const w = Math.max(1, canvas.clientWidth);
    const h = Math.max(1, canvas.clientHeight);
    if (w === view.w && h === view.h) return;
    view.w = w;
    view.h = h;
    // A tall phone screen gets a wider upright field of view, so the room does not feel like a slot.
    view.fov = w >= h ? 50 : Math.min(72, 50 + (h / w - 1) * 19);
    camera.fov = view.fov;
    camera.aspect = w / h;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, LEVELS[level].ratio));
    renderer.setSize(w, h, false);
    sizeMirror();
    if (plan) {
      if (focused !== null) Object.assign(eye, viewOfWork(focused));
      placeCamera();
    }
    invalidate();
  }

  function set(asked: RoomChoices) {
    // A lamp's dimmer or colour that is not one is left out, so the lamp stays as it was.
    const patch = { ...asked };
    for (const name of LAMP_NAMES) {
      delete patch[name];
      delete patch[`${name}Colour`];
    }
    // The same for the colour and finish of the walls, the ceiling and the floor, the works' surface and the glow.
    for (const key of FINISH_KEYS) delete patch[key];
    delete patch.hang;
    delete patch.atLeast;
    Object.assign(patch, lampChoices(asked), finishChoices(asked), hangChoices(asked));
    const changed = (key: keyof RoomOptions) => patch[key] !== undefined && patch[key] !== options[key];
    const rebuild = changed("count") || changed("frames") || changed("passage");
    // The works hung another way (D1068): the room is built again round a visitor who stays where they stand.
    const rehang = !rebuild && ((patch.hang !== undefined && JSON.stringify(patch.hang) !== JSON.stringify(options.hang)) || changed("atLeast"));
    // Another paint, another light, a mirror or another tint for it fades in. A colour set by hand is being
    // dragged: it follows the finger.
    const relight = changed("mood") || changed("walls") || changed("ceiling") || changed("ceilingTint");
    const repaint = (changed("wallColour") || changed("ceilingColour")) && !relight;
    const refinish = (["wallShine", "wallGrain", "ceilingShine", "ceilingGrain", "surface", "glow", "frames"] as const).some(changed);
    const refloor = changed("floor");
    const repolish = !refloor && (["floorColour", "floorShine", "floorGrain", "floorTint"] as const).some(changed);
    const requality = changed("quality");
    const relamp = LAMP_NAMES.some((name) => changed(name) || changed(`${name}Colour`));
    Object.assign(options, patch);
    if (refinish) applyFinish();
    if (rebuild) {
      applyFrames();
      stopGlide();
      build();
      if (focused !== null && focused >= plan!.placements.length) focused = null;
      // The label counts the works, so it is told again even when the same work stays in front.
      setup.onFocus?.(focused, focused !== null ? shown[focused] : null);
      Object.assign(eye, focused !== null ? viewOfWork(focused) : viewOfArrival());
      applyLook(lookNow);
      paintSurroundings(lookNow);
      settle();
    }
    if (rehang) {
      stopGlide();
      build();
      // The rooms may have grown or shrunk under them.
      Object.assign(eye, onFloor(eye.x, eye.z, plan!));
      placeCamera();
      applyLook(lookNow);
      paintSurroundings(lookNow);
      settle();
    }
    if (refloor) {
      applyFloor();
      paintSurroundings(lookFade ? lookFade.to : lookNow);
    }
    if (repolish) {
      applyFloorFinish();
      aroundStale = true;
    }
    if (repaint) {
      lookNow = lookOf(options);
      lookFade = null;
      aroundStale = true;
    }
    if (repaint || refloor || repolish || refinish) applyLook(lookNow);
    if (relight) changeLook(false);
    // A dimmer or a colour takes hold at once: it is being dragged, and follows the finger.
    if (relamp) applyLamps(lookNow);
    if (requality) {
      level = options.quality === "low" ? LEVELS.length - 1 : 0;
      autoBefore = null;
      autoHeld = false;
      recent = [];
      applyLevel();
    }
    if (patch.stats !== undefined) setup.onStats?.(describe());
    invalidate();
  }

  function setSafeArea(next: Partial<SafeArea>) {
    const same = (["left", "right", "top", "bottom"] as const).every((side) => Math.abs((next[side] ?? 0) - safe[side]) < 1);
    if (same) return;
    safe = { left: next.left ?? 0, right: next.right ?? 0, top: next.top ?? 0, bottom: next.bottom ?? 0 };
    if (!plan || measuring) return;
    if (focused !== null) moveTo(viewOfWork(focused), { length: 420 });
    else if (!glide) moveTo({ ...eye, oy: restOy() }, { length: 420 });
  }

  function setActive(on: boolean) {
    active = on;
    if (on) {
      lastFrame = 0;
      invalidate();
    } else if (frameAsked) {
      cancelAnimationFrame(frameAsked);
      frameAsked = 0;
    }
  }

  function dispose() {
    setActive(false);
    pointer.dispose();
    canvas.removeEventListener("webglcontextlost", onLost);
    clearBuild();
    for (const picture of pictures.values()) {
      for (const held of picture.textures.values()) held.dispose();
      picture.material.dispose();
    }
    for (const material of wallMats) material.dispose();
    stickerMat.dispose();
    stickerMap?.dispose();
    for (const map of [plasterMap, grainMap, plankMap, detailMap, ringMap, ...Object.values(floorMaps)]) map.dispose();
    if (aroundTarget) aroundTarget.dispose();
    if (passagePicture) passagePicture.dispose();
    if (slatMap) slatMap.dispose();
    mirror.dispose();
    overhead.dispose();
    underfoot.dispose();
    pmrem.dispose();
    renderer.dispose();
  }

  // Where a place in the room is on the page, in its points; null when it is behind the visitor.
  function screenOf(place: Vec3) {
    placeCamera();
    camera.updateMatrixWorld();
    const spot = new THREE.Vector3(place.x, place.y, place.z).project(camera);
    if (spot.z > 1) return null;
    const box = canvas.getBoundingClientRect();
    return { x: box.left + ((spot.x + 1) / 2) * box.width, y: box.top + ((1 - spot.y) / 2) * box.height };
  }

  // ---------------------------------------------------------------- opening

  resize();
  applyFloor();
  applyFrames();
  build();
  applyFinish();
  applyLook(lookNow);
  paintSurroundings(lookNow);
  Object.assign(eye, viewOfArrival());
  placeCamera();
  for (const work of setup.works) want(pictureOf(work), 0);

  return {
    ready,
    set,
    focus,
    overview,
    // Stands the visitor anywhere, looking any way: { x, z, yaw, pitch } in metres and radians (yaw 0 is north).
    stand: (pose, how) => {
      focused = null;
      setup.onFocus?.(null, null);
      return moveTo({ ...eye, y: HANGING.eyeHeight, zoom: 1, ox: 0, oy: restOy(), ...pose }, how);
    },
    back: stepBack,
    // Where the middle of a work is on the screen, in the page's points; null when it is behind the visitor.
    pointOf: (index) => {
      const p = plan?.placements[index];
      return p ? screenOf(p) : null;
    },
    screenOf,
    rayAt: (clientX, clientY) => {
      if (!plan) return null;
      const box = canvas.getBoundingClientRect();
      placeCamera();
      camera.updateMatrixWorld();
      const direction = new THREE.Vector3(((clientX - box.left) / box.width) * 2 - 1, -((clientY - box.top) / box.height) * 2 + 1, 0.5).unproject(camera).sub(camera.position).normalize();
      return { origin: { x: camera.position.x, y: camera.position.y, z: camera.position.z }, direction: { x: direction.x, y: direction.y, z: direction.z } };
    },
    next: () => focus(focused === null ? 0 : (focused + 1) % plan!.placements.length),
    previous: () => focus(focused === null ? plan!.placements.length - 1 : (focused - 1 + plan!.placements.length) % plan!.placements.length),
    setSafeArea,
    resize,
    measure,
    describe,
    setActive,
    dispose,
    options: () => ({ ...options }),
    focused: () => focused,
    count: () => (plan ? plan.placements.length : 0),
    rooms: () => (plan ? plan.rooms.length : 0),
    workAtIndex: (index) => shown[index],
    setSold: (keys) => {
      sold.clear();
      for (const key of keys) sold.add(key);
      hangStickers();
      invalidate();
    },
    redraw: invalidate,
    plan: () => plan,
  };
}
