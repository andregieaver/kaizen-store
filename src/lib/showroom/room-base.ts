// What the room is made of, before anything is built in it: the choices it opens with, the drawing surface,
// the scene and its eyes, the pictures the mirrors take, and every material with the numbers its shaders are
// handed. `room.ts` opens a room on these and `room-build.ts` builds its walls and hangs its works with them.

import * as THREE from "three";
import { FRAMES } from "./hanging";
import { fittingMaterials, windowMaterials } from "./materials";
import { CEILING_COLOUR, GLAZING, CEILING_FINISH, CEILINGS, finishChoices, FLOOR_GRAIN, hangChoices, FLOORS, HEAD_PROFILE, LAMP_NAMES, lampChoices, LAMPS, MOODS, PANEL_WIDTH, PASSAGES, RoomError, WALL_FINISH, WALLS, WELL_DEEP, BLIND, BLIND_LOOK, blindChoices, gardenChoices, WINDOW } from "./options";
import type { Choice, FloorKey, LampColourKey, LampKey, OpeningKey, RoomOptions, RoomSetup, Shader, TextureOptions } from "./options";
import { CEILING_PAINT, CEILING_PARS, DECAL_VERTEX, FLOOR_MIRROR, FLOOR_PAINT, FLOOR_PARS, GLARE_FRAGMENT, GLARE_VERTEX, GLASS_FRAGMENT, GLASS_VERTEX, LACQUER_FRAGMENT, LACQUER_VERTEX, LAMP_ON, LAMP_PARS, LAMP_PLACE, ROOF_PARS, ROOM_SEEN, SHADOW_FRAGMENT, SUN_ON, SUN_PLACE, WALL_PAINT, WINDOW_PARS } from "./shaders";
import type { LampSurface } from "./shaders";
import * as paint from "./textures";

/** One pane of a corner window, as the box round it, and the way it looks out. */
type PaneBox = THREE.Box3 & { faces: "south" | "north" | "west" | "east" };

/** Makes all of that for one canvas. The names are the room's own: `createRoom` takes them apart again. */
export function roomBase(canvas: HTMLCanvasElement, setup: RoomSetup) {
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
    skylight: "clear",
    floor: "concrete",
    floorColour: FLOORS.concrete.tone,
    floorShine: FLOORS.concrete.shine,
    floorGrain: FLOOR_GRAIN,
    floorTint: "clear",
    frames: "black",
    surface: "glass",
    canvasEdge: "picture",
    passage: "black",
    count: setup.works.length,
    quality: "auto",
    stats: false,
    glow: true,
    hang: [] as RoomOptions["hang"],
    plaques: "beside",
    atLeast: 0,
    garden: false,
    cornerWest: false,
    cornerEast: false,
    garden2: false,
    corner2West: false,
    corner2East: false,
    season: "summer",
    blinds: "none",
    blindTurn: BLIND_LOOK.turn,
    blindColour: BLIND_LOOK.colour,
    blindSheer: BLIND_LOOK.sheer,
    cornerBlinds: "none",
    cornerBlindTurn: BLIND_LOOK.turn,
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
  Object.assign(options, lampChoices(asked), hangChoices(asked), gardenChoices(asked), blindChoices(asked));

  let renderer: THREE.WebGLRenderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" });
  } catch (error) {
    throw new RoomError("no-webgl", error);
  }
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.setClearColor(0x14120f);
  renderer.info.autoReset = false; // one frame is two drawings (the mirror picture, then the room): count both // one frame is two drawings (the mirror picture, then the room): count both

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(50, 1, 0.25, 90);
  camera.rotation.order = "YXZ";
  const hemisphere = new THREE.HemisphereLight(0xffffff, 0xffffff, 1);
  scene.add(hemisphere);

  const shell = new THREE.Group(); // walls, floor, ceiling, rails // walls, floor, ceiling, rails
  const hanging = new THREE.Group(); // the works and what belongs to them // the works and what belongs to them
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
  const mirrorWall = new THREE.Color(); // what the mirror picture shows where there is nothing: the wall's tone // what the mirror picture shows where there is nothing: the wall's tone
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
  const beyond = new THREE.PerspectiveCamera(50, 1, 0.25, 90); // the eye behind a mirror // the eye behind a mirror
  beyond.layers = camera.layers; // it sees the parts of the garden the visitor's own eye does (gardenParts) // it sees the parts of the garden the visitor's own eye does (gardenParts)
  beyond.rotation.order = "YXZ";
  const mirrorSize = { value: new THREE.Vector2(2, 2) }; // the pixels the room itself is drawn with // where the blinds hang in this build of the room, when it has a window wall
  const blindParts: THREE.Object3D[] = []; // their slats, rail and wand, in the room and in its copy under the floor // how much of the sky's light gets between the slats as they are turned now
  const cornerBlindParts: THREE.Object3D[] = []; // the same for the corner windows' own blinds
  const roomGlowFull = new THREE.Color(0, 0, 0); // the room's light on the terrace with nothing before the glass
  const cornerBoxes: PaneBox[] = []; // each corner window's two panes, for asking whether any is in the picture
  // How much of the room the window's glass is seen to mirror: little against a sunlit garden, as a camera
  // set for the daylight outside would show it, and all there is to see once it is dark out there.
  const glassVeil = { value: 0.16 };
  // What the room's lamps send out through the window wall onto the terrace, for the garden to light itself by.
  const roomGlow = { value: new THREE.Color(0, 0, 0) };
  const windowBoxes: THREE.Box3[] = []; // each window wall, for asking the same
  const gapBox = new THREE.Box3(); // one gap between two slats of the blinds, floor to rail
  const inView = new THREE.Frustum();
  const seenThrough = new THREE.Matrix4();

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
  // The blinds before the window wall (BLIND_PARS). None hang while half a slat's width is 0.
  const blind = {
    uBlind: { value: new THREE.Vector4(0, 0, BLIND.apart, 0) },
    uBlindTurn: { value: new THREE.Vector4(1, 0, BLIND_LOOK.sheer, 3) },
    uBlindLight: { value: new THREE.Vector4(1, 1, 0, 0) },
    uBlindTint: { value: new THREE.Color(1, 1, 1) },
    uBlindSeen: { value: new THREE.Color(0, 0, 0) },
    // The corner windows' own blinds (D1072): none hang while half a slat's width is 0.
    uCornerBlind: { value: new THREE.Vector4(1, 0, 0, 0) },
    uCornerRows: { value: new THREE.Vector4(0, BLIND.apart, 0, BLIND.apart) },
    uCornerDim: { value: 0 },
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
    uRooms: { value: new THREE.Vector2(-1e5, 0) }, // the middle of the passage (the second room lies north of it) and the middle of the second room's floor
    uSeenOutHigh: { value: new THREE.Color() }, // the garden as a mirror shows it through the window wall: its sky
    uSeenOutLow: { value: new THREE.Color() }, // and its ground
    uSeenOut: { value: new THREE.Vector2(0, 0) }, // whether the first room's east wall is a window, and the second room's
    uSeenGarden: { value: null as THREE.Texture | null }, // the garden's own picture of itself (GARDEN_SEEN), once it has taken one
    uSeenGardenAt: { value: new THREE.Vector4(0, 0, 0, 0) },
    uSeenGlass: { value: new THREE.Vector4(0, 0, 0, 0) },
    uSeenBars: { value: new THREE.Vector3(1.5, 0.03, 0.1) },
    ...blind,
  };
  // The window wall and what comes in through it (WINDOW_PARS). The garden keeps the light's numbers up to date.
  const win = {
    uRooms: seen.uRooms,
    uWindow: { value: new THREE.Vector4(0, 0, 0, 0) },
    uWinBars: { value: new THREE.Vector4(WINDOW.pane, WINDOW.shadow, WINDOW.head, 0) },
    uGlass2: { value: new THREE.Vector4(0, 0, 0, 1) }, // the second room's glass, which stands as the first room's does seen in a mirror (ROOMS_PARS)
    uWinSunWay: { value: new THREE.Vector3(0.6, 0.6, -0.4) },
    uWinSun: { value: new THREE.Color(0, 0, 0) },
    uWinSky: { value: new THREE.Color(0, 0, 0) },
    uWinGround: { value: new THREE.Color(0, 0, 0) },
    uWinBounce: { value: new THREE.Color(0, 0, 0) },
    uWinShade: { value: null as THREE.Texture | null },
    uWinShadeSize: { value: new THREE.Vector2(1, 0) },
    uWinShadeOn: { value: new THREE.Vector2(0, 1) },
    uWinWind: { value: new THREE.Vector4(1, 0, 0, 0) },
    uWinTime: { value: 0 },
    uCorners: { value: new THREE.Vector4(0, 0, 0, 0) },
    uCornerWide: { value: new THREE.Vector4(0, 0, 0, 0) },
    uCornerWide2: { value: new THREE.Vector4(0, 0, 0, 0) },
    ...blind,
  };
  // The sun through the glass in the roof (ROOF_PARS), on whatever it reaches.
  const roof = {
    uRoofSunWay: { value: new THREE.Vector3(0.25, 0.85, 0.47) },
    uRoofSun: { value: new THREE.Color(0, 0, 0) },
    uRoofGlass: { value: new THREE.Vector4(1, 1, 3.6, WELL_DEEP) },
    uRoofBars: { value: new THREE.Vector4(1.3, GLAZING.flange / 2, GLAZING.flange / 2, GLAZING.edge) },
    uRoofRooms: { value: new THREE.Vector4(-1e5, 0, 1e5, 0) },
    uRoofDoor: { value: new THREE.Vector2(0, 0) },
    uRoofBench: { value: [0, 1, 2, 3].map(() => new THREE.Vector4(0, 0, 0, 0)) },
  };
  // Gives one of three.js's own materials that sun, on top of the light it has.
  function sunlit(shader: Shader) {
    Object.assign(shader.uniforms, roof);
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vSunAt;\nvarying vec3 vSunFace;")
      .replace("#include <project_vertex>", `#include <project_vertex>\n${SUN_PLACE}`);
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", `#include <common>\nvarying vec3 vSunAt;\nvarying vec3 vSunFace;\n${ROOF_PARS}`)
      .replace("#include <aomap_fragment>", `#include <aomap_fragment>\n${SUN_ON}`);
  }
  // A work's surface, the same for every work: the glass or the canvas, the shade of the frame's lip, the
  // sheen of its spot, and how far the eye has opened up.
  const surface = {
    uGlass: { value: new THREE.Vector2(0, 0) },
    uCanvas: { value: 0 },
    uEdge: { value: new THREE.Vector4(0, 0, 0, 0) }, // the colour a canvas's sides are painted, and (w) whether they are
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
      Object.assign(shader.uniforms, lamp, roof, wall || well ? seen : {}, wall || well ? win : {}, more);
      shader.vertexShader = shader.vertexShader
        .replace("#include <common>", `#include <common>\nvarying vec3 vLampAt;\nvarying vec3 vLampFace;${well ? "\nattribute vec3 aWell;\nvarying vec3 vWell;" : ""}`)
        .replace("#include <project_vertex>", `#include <project_vertex>\n${LAMP_PLACE}${well ? "\nvWell = aWell;" : ""}`);
      shader.fragmentShader = shader.fragmentShader
        .replace("#include <common>", `#include <common>\n${wall || well ? `${ROOM_SEEN}\n${WINDOW_PARS}` : ""}\n${LAMP_PARS}\n${ROOF_PARS}${well ? `\n${CEILING_PARS}` : ""}`)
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
  const skyWell = { value: new THREE.Color(0, 0, 0) }; // what of the sky lights the sides of a skylight's well // what of the sky lights the sides of a skylight's well
  const ceilingMat = lamplit(new THREE.MeshLambertMaterial({ map: plasterMap, color: CEILING_COLOUR, dithering: true }), "ceiling", { uSkyWell: skyWell, ...ceil });
  const floorMat = new THREE.MeshStandardMaterial({ metalness: 0, dithering: true });
  const gloss = { value: new THREE.Vector3(0.04, 0.8, 2) };
  const mirrorOn = { value: 0 }; // whether the floor's mirror picture is there to be shown // whether the floor's mirror picture is there to be shown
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
    Object.assign(shader.uniforms, seen, floorLook, win, roof);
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
      .replace("#include <common>", `#include <common>\n${ROOM_SEEN}\n${FLOOR_PARS}\n${WINDOW_PARS}\n${ROOF_PARS}`)
      .replace("#include <map_fragment>", `#include <map_fragment>\n${FLOOR_PAINT}`)
      .replace("#include <aomap_fragment>", `#include <aomap_fragment>\n${LAMP_ON.floor}`)
      .replace("#include <opaque_fragment>", `${FLOOR_MIRROR}\n#include <opaque_fragment>`);
  };
  floorMat.customProgramCacheKey = () => "a floor";
  // A skylight's glass: the sky by the way the visitor looks, and what the glass mirrors of the room.
  const skyGlass = {
    uSkyHigh: { value: new THREE.Color() },
    uSkyRim: { value: new THREE.Color() },
    uCloudLit: { value: new THREE.Color() },
    uCloudDark: { value: new THREE.Color() },
    uSunSeen: { value: new THREE.Color() },
    uSunGlow: { value: new THREE.Color() },
    uRoofCloud: { value: new THREE.Vector4(0, 0, 1, 0) },
    uRoofSunWay: roof.uRoofSunWay,
    uStars: { value: 0 },
    uSeenWell: { value: new THREE.Color() },
    uWellDeep: { value: WELL_DEEP },
  };
  const glassMat = new THREE.ShaderMaterial({ uniforms: { ...seen, ...skyGlass }, vertexShader: GLASS_VERTEX, fragmentShader: GLASS_FRAGMENT });
  // The lamp rails and the spots, a skylight's glazing bars, a frame's bars and a mount, and what stands in a window on the garden (`materials.ts`).
  const { trackMat, headGlow, headMat, barMat, frameMat, frameJoint, mountMat } = fittingMaterials(lamp.uStrip, sunlit, { uBarSky: skyWell, uRoofSun: roof.uRoofSun, uRoofSunWay: roof.uRoofSunWay });
  const { glassEdgeMat, blindMat, cornerBlindMat, cornerTurn, railMat, wandShape } = windowMaterials(win);
  const plaqueMat = new THREE.MeshLambertMaterial({ emissive: "#ffffff", emissiveIntensity: 0 });
  plaqueMat.onBeforeCompile = sunlit;
  plaqueMat.customProgramCacheKey = () => "a plaque";
  // A sold work's sticker (D1052): one small picture, painted once, hung over the plaque of each work that is sold and lit as a plaque is.
  const stickerPicture = setup.sticker ? paint.sticker(setup.sticker.text, setup.sticker.colour, setup.fonts) : null;
  const stickerMap = stickerPicture ? textureOf(stickerPicture.canvas, { aniso: Math.min(4, sharp) }) : null;
  const stickerMat = new THREE.MeshLambertMaterial({ map: stickerMap, emissiveMap: stickerMap, emissive: "#ffffff", emissiveIntensity: 0, transparent: true, depthWrite: false });
  stickerMat.onBeforeCompile = sunlit;
  stickerMat.customProgramCacheKey = () => "a sold work's sticker";
  const benchTopMat = new THREE.MeshStandardMaterial({ map: plankMap, roughness: 0.5, metalness: 0 });
  benchTopMat.onBeforeCompile = sunlit;
  benchTopMat.customProgramCacheKey = () => "a bench's seat";
  // The plaster of a wall where the doorway cuts through it: darker the deeper in, painted on its corners.
  const revealMat = new THREE.MeshLambertMaterial({ map: plasterMap, vertexColors: true, dithering: true });
  revealMat.onBeforeCompile = sunlit;
  revealMat.customProgramCacheKey = () => "the plaster in a doorway";
  const glare = { uColour: { value: new THREE.Color(0, 0, 0) }, uSize: { value: 0.5 } };
  const glareMat = new THREE.ShaderMaterial({ uniforms: glare, vertexShader: GLARE_VERTEX, fragmentShader: GLARE_FRAGMENT, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
  const benchLegMat = new THREE.MeshStandardMaterial({ color: "#1a1918", roughness: 0.5, metalness: 0.35 });
  const letterMat = new THREE.MeshLambertMaterial({ transparent: true, depthWrite: false });
  const ringMat = new THREE.MeshBasicMaterial({ map: ringMap, transparent: true, depthWrite: false, opacity: 0, toneMapped: false });
  const stripMat = new THREE.MeshBasicMaterial(); // an LED strip seen bare: the one under each bench
  const slatMat = lamplit(new THREE.MeshLambertMaterial({ dithering: true }), "lining");
  const pictureOptions = { generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, colorSpace: THREE.SRGBColorSpace }; // made with the picture it takes, the first time a passage is lined in lacquer
  const lacquer = {
    uPicture: { value: null as THREE.Texture | null },
    uPictureOut: { value: null as THREE.Texture | null }, // the garden alone, as the eye that took the picture sees it
    uOutThere: { value: 0 }, // whether there is one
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
    uSeenGarden: seen.uSeenGarden,
    uSeenGardenAt: seen.uSeenGardenAt,
    uSeenGlass: seen.uSeenGlass,
    uSeenBars: seen.uSeenBars,
    uSeenOut: seen.uSeenOut,
    uSeenOutHigh: seen.uSeenOutHigh,
    uSeenOutLow: seen.uSeenOutLow,
    uRooms: seen.uRooms,
    ...blind,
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

  return { options, renderer, scene, camera, hemisphere, shell, hanging, below, mirror, mirrorWall, roomDark, overhead, underfoot, beyond, mirrorSize, blindParts, cornerBlindParts, cornerBlindMat, cornerTurn, roomGlowFull, cornerBoxes, glassVeil, roomGlow, windowBoxes, gapBox, inView, seenThrough, sharp, textureOf, plasterMap, grainMap, plankMap, detailMap, ringMap, floorMaps, lamp, blind, seen, win, roof, surface, ceil, wallMats, wallMaterial, skyWell, ceilingMat, floorMat, gloss, mirrorOn, floorLook, floorCloud, skyGlass, glassMat, barMat, trackMat, headGlow, headMat, frameMat, frameJoint, mountMat, glassEdgeMat, blindMat, railMat, wandShape, plaqueMat, stickerPicture, stickerMap, stickerMat, benchTopMat, revealMat, glare, glareMat, benchLegMat, letterMat, ringMat, stripMat, slatMat, pictureOptions, lacquer, lacquerMat, lacquerMatBelow, shadowStrength, shadowShare, shadowMat, unitPlane, unitBox, headShape, ringMesh, pmrem, around, aroundMats, aroundBox, aroundGlass };
}
/** What a room is made of, by name. */
export type RoomBase = ReturnType<typeof roomBase>;
