// The room: draws the hanging plan in 3D, moves the visitor through it and keeps it smooth on a phone.
// It knows nothing of the store: it is handed a list of works (a key, a size in metres, picture addresses)
// and tells the page which work the visitor stands before.


import * as THREE from "three";
import { arrival, FRAMES, HANGING, inRoom, lookingOut, onFloor, regionOf, roundedPath, route, standpoint } from "./hanging";
import type { Garden } from "./garden";
import type { Glazing, HangingPlan, Point, Vec3, Work } from "./hanging";
import { lookOf, mixLooks } from "./look";
import { BOUNCE, CANVAS_EDGES, CLOUD_SIZE, DAY_SHARE, EYE_LIFT, FINISH_KEYS, finishChoices, GLASS_KEYS, GLAZING, FLOOR_GRAIN, FLOOR_REFERENCE, floorPolish, hangChoices, FLOORS, FRAME_LOOKS, GLASS_SHARE, LACQUER_COLOUR, LAMP_NAMES, LAMP_POWER, lampChoices, LAMPS, LEVELS, LIVE_MOST, PASSAGE_PICTURE, LOOK_AHEAD, MOUNT_COLOUR, PASSAGES, PICTURE_GAP, PLAQUE, plaquePlace, SEEN_BRIGHT, SHARP_SHARE, STICKER, TINTS, WELL_DEEP, BLIND_KEYS, blindChoices, GARDEN_KEYS, gardenChoices, LEAST_DOTS, MOST_DOTS, REST_MOST, REST_WAIT, ROOF_SKIES, ROOF_SUN, SMOOTH_DRAW, TOP_RATIO, GARDEN_BASE } from "./options";
import type { Disposable, Eye, Glide, LampKey, Look, LookFade, Motion, MoveOptions, Picture, Room, RoomBench, RoomChoices, RoomMeasure, RoomOptions, RoomSetup, RoomStats, RoomWork, SafeArea, Triple } from "./options";
import { glazingOf, hangingOf, hungWorks } from "./opening";
import { paced, paceFrom, restraint, tooWeak } from "./pace";
import { photoRoom } from "./photo-room";
import { begun } from "./programs";
import type { Drawing } from "./programs";
import { pictureLoader, sharpest } from "./pictures";
import { cloudPass } from "./sky";
import { COAST, carried, coasting, stride, timeFor } from "./gait";
import { pointerInput, STEEPEST } from "./pointer";
import { GARDEN_GLASS } from "./shaders";
import { shapeTools } from "./shapes";
import * as paint from "./textures";
import { roomBase } from "./room-base";
import { buildHanging, buildShell } from "./room-build";
import { gardenSite } from "./garden-site";
import { roomGlass } from "./room-glass";
import type { BlindRow, Building, RoofBuilt } from "./room-build";

const { clamp, lerp, degToRad, smoothstep } = THREE.MathUtils;
const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);
const shortTurn = (angle: number) => Math.atan2(Math.sin(angle), Math.cos(angle));
/** The photoreal picture at rest (D1080): the milliseconds it may take to finish, and how much longer one of its pictures takes than one on the move. */
const PHOTO_REST = { time: 6000, dearer: 1.8 };
/** How long a visitor at the door waits for the photoreal look once the ordinary one is there, in milliseconds: on some computers its programs take a minute. */
const PHOTO_WAIT = 4000;
// The door opens after a set time whatever is still to come (`showroom-room.tsx`), and never onto an empty page: a room nobody has seen yet is drawn
// after so many milliseconds even where a program is not there, and the page stands still for that one.
const MADE_WAIT = 9000;
// A picture that never comes keeps the photoreal look waiting for so many milliseconds after the room was first drawn, and no longer.
const FIRST_WAIT = 3000;
/** Behind the door's veil the garden and the clouds are drawn no oftener than after so many milliseconds. */
const UNSEEN_GAP = 250;
type SkyTone = "high" | "rim" | "lit" | "dark" | "disc" | "glow";

/**
 * Opens the room on a canvas.
 * @param setup {{works: {key: string, title: string, width: number, height: number, sizes: number[],
 *   src: (px: number) => string, lines: string[]}[], name: string, line?: string,
 *   fonts: {display: string, body: string}, reducedMotion?: boolean,
 *   onFocus?: Function, onStats?: Function, onLevel?: Function, onLost?: Function}}
 */
export function createRoom(canvas: HTMLCanvasElement, setup: RoomSetup): Room {
  // What the room is made of (`room-base.ts`).
  const base = roomBase(canvas, setup);
  const { options, renderer, scene, camera, hemisphere, shell, hanging, below, mirror, mirrorWall, roomDark, overhead, underfoot, beyond, mirrorSize, blindParts, cornerBlindParts, cornerBlindMat, roomGlowFull, glassVeil, roomGlow, inView, seenThrough, sharp, textureOf, plasterMap, grainMap, plankMap, detailMap, ringMap, floorMaps, lamp, blind, seen, win, roof, surface, ceil, wallMats, skyWell, ceilingMat, floorMat, gloss, mirrorOn, floorLook, floorCloud, skyGlass, trackMat, headGlow, headMat, frameMat, frameJoint, mountMat, glassEdgeMat, blindMat, railMat, wandShape, plaqueMat, stickerPicture, stickerMap, stickerMat, benchTopMat, revealMat, glare, benchLegMat, letterMat, ringMat, stripMat, lacquer, shadowStrength, shadowShare, ringMesh, pmrem, around, aroundMats } = base;

  // The garden outside the window wall, once its code and its pictures are here. Until then, and whenever
  // the owner has not asked for one, that wall is a wall.
  let garden: Garden | null = null;
  let gardenAsked = false;
  let gardenShown = false; // whether any of it is in view this frame
  let blindRows: BlindRow[] = []; // where the blinds hang: a row for each window wall
  let gone = false; // the room has been closed
  // A window wall or a corner window is glass once the garden is there to be seen through it. The second
  // room's glass is asked for by itself, and counts only while there is a second room.
  const twoRooms = () => PASSAGES[options.passage].rooms > 1;
  const glassAsked = () => options.garden || options.cornerWest || options.cornerEast || (twoRooms() && (options.garden2 || options.corner2West || options.corner2East));
  const glazing = (): Glazing => (garden === null ? {} : glazingOf(options));
  // Whether this build of the room has any glass on the garden: a window wall or a corner window.
  const glassy = () => Boolean(plan && (plan.windows.length > 0 || plan.corners.length > 0));

  // The lining of the passage: oak slats, or black lacquer that mirrors a picture of what is around it.
  let slatMap: THREE.CanvasTexture | null = null;
  let passagePicture: THREE.WebGLCubeRenderTarget | null = null;
  let passageStale = false; // the picture is to be taken again
  // The garden alone as the eye that takes the passage's picture sees it: the lacquer mirrors a corner window's
  // garden from it. Taken again when the garden has taken a new picture of itself, or the rooms are rebuilt.
  let outPicture: THREE.WebGLCubeRenderTarget | null = null;
  let outCamera: THREE.CubeCamera | null = null;
  let outStale = true;
  let pictureCamera: THREE.CubeCamera | null = null;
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

  // The sky a roof window shows and the sun it lets in. With a garden outside both are the garden's own: the
  // sky that hangs over it this season (deep blue in spring, white with cloud in winter), its sun, its wind
  // and its clock, so the cloud that dims the terrace dims the floor in here. Without a garden the room has
  // a summer's day of its own, and a clock of its own for its clouds.
  let skyLook: Look | null = null;
  const skyOver = { value: new THREE.Color(1, 1, 1) };
  const skyCover = { value: -1 }; // how much of its sky the garden's clouds take; under 0 while it has not said
  const floorKept = new THREE.Color(0.5, 0.5, 0.5); // the floor's colour as it is now
  const skyNow = new THREE.Color();
  const roofTint = new THREE.Color();
  const ownSunWay = new THREE.Vector3(
    Math.cos((ROOF_SUN.high * Math.PI) / 180) * Math.cos((ROOF_SUN.round * Math.PI) / 180),
    Math.sin((ROOF_SUN.high * Math.PI) / 180),
    Math.cos((ROOF_SUN.high * Math.PI) / 180) * Math.sin((ROOF_SUN.round * Math.PI) / 180),
  );
  let roofClock = 108; // seconds the room's own clouds have drifted: it opens with the sun out
  let roofLast = 0; // when they were last moved on
  let roofBuilt: RoofBuilt | null = null; // what the sun needs to know of the rooms as they are built (buildShell)
  // How much of the room's own sun gets past its clouds just now: the garden's cloudOver (`garden.ts`), over
  // the middle of the first room.
  function cloudOwn() {
    return cloudPass(-ROOF_SUN.wind[0] * roofClock * 0.085, -ROOF_SUN.wind[1] * roofClock * 0.085, roofClock, ROOF_SUN.cloud);
  }
  // The room's own clouds drift on by the time that has passed; a garden's go by the garden's clock.
  function driftOn(now: number) {
    if (!setup.reducedMotion && roofLast) roofClock += clamp((now - roofLast) / 1000, 0, 0.5);
    roofLast = now;
  }
  function skyOverhead() {
    if (!skyLook) return;
    const look = skyLook;
    const outside = Boolean(garden && glassAsked() && roofBuilt && roofBuilt.glazed);
    skyNow.copy(look.skyClear);
    if (outside) skyNow.multiply(skyOver.value);
    skyWell.value.copy(skyNow).add(look.skyCloud).multiplyScalar(0.5 * look.well * look.roofPass);
    // What the floor throws back where the sun lies on it: the sun's light, as much of it as falls on a flat
    // floor and gets past the mullions and the trees outside, in the floor's own colour.
    win.uWinBounce.value.copy(win.uWinSun.value).multiply(floorKept).multiplyScalar(0.7 * Math.max(0, win.uWinSunWay.value.y));

    // How far the day has gone: from dusk (0) to full day (1), and from night (0) to dusk (1).
    const day = clamp((look.day - 0.3) / 0.7, 0, 1);
    const dusk = clamp(look.day / 0.3, 0, 1);
    const between = (night: number, evening: number, noon: number) => lerp(lerp(night, evening, dusk), noon, day);
    const sky = (into: THREE.Color, key: SkyTone) => into.setRGB(...(ROOF_SKIES.day[key].map((v, k) => between(ROOF_SKIES.night[key][k], ROOF_SKIES.dusk[key][k], v)) as Triple));
    // Glass keeps a little of what passes through it, tinted glass most of it.
    roofTint.copy(look.roofTone).multiplyScalar(0.94 * look.roofPass);
    sky(skyGlass.uSkyHigh.value, "high");
    if (outside) skyGlass.uSkyHigh.value.multiply(skyOver.value);
    skyGlass.uSkyHigh.value.multiply(roofTint);
    sky(skyGlass.uSkyRim.value, "rim").multiply(roofTint);
    sky(skyGlass.uCloudLit.value, "lit").multiply(roofTint);
    sky(skyGlass.uCloudDark.value, "dark").multiply(roofTint);
    sky(skyGlass.uSunSeen.value, "disc").multiply(roofTint);
    sky(skyGlass.uSunGlow.value, "glow").multiply(roofTint);
    skyGlass.uStars.value = between(ROOF_SKIES.night.stars, ROOF_SKIES.dusk.stars, ROOF_SKIES.day.stars) * look.roofPass;

    let cover = between(ROOF_SKIES.night.cover, ROOF_SKIES.dusk.cover, ROOF_SKIES.day.cover);
    let windX = ROOF_SUN.wind[0];
    let windZ = ROOF_SUN.wind[1];
    const way = roof.uRoofSunWay.value;
    if (outside) {
      way.copy(win.uWinSunWay.value);
      roof.uRoofSun.value.copy(win.uWinSun.value);
      roofClock = win.uWinTime.value;
      windX = win.uWinWind.value.x;
      windZ = win.uWinWind.value.y;
      if (skyCover.value >= 0) cover = skyCover.value;
    } else {
      way.copy(ownSunWay);
      roof.uRoofSun.value.setRGB(...ROOF_SUN.light).multiplyScalar(day * cloudOwn());
    }
    roof.uRoofSun.value.multiply(look.roofTone).multiplyScalar(look.roofSun);
    skyGlass.uRoofCloud.value.set(cover, roofClock, windX, windZ);

    // The lower the sun, the wider the shadow of a glazing bar (its flange, or its stem and how far that hangs
    // under the glass: GLAZING) and of a bench's seat (5 cm thick).
    const slant = 1 / Math.max(way.y, 0.05);
    const barShade = (hangs: number, lean: number) => Math.max(GLAZING.flange, GLAZING.stem + hangs * slant * Math.abs(lean)) / 2;
    roof.uRoofBars.value.y = barShade(GLAZING.slim, way.x);
    roof.uRoofBars.value.z = barShade(GLAZING.deep, way.z);
    const seats = roofBuilt ? roofBuilt.seats : [];
    roof.uRoofBench.value.forEach((seat, n) => {
      if (seats[n]) seat.set(seats[n][0], seats[n][1], seats[n][2] + 0.025 * slant * Math.abs(way.x), seats[n][3] + 0.025 * slant * Math.abs(way.z));
      else seat.set(0, 0, 0, 0);
    });
    // The passage takes its sun from the room on the sun's side of it.
    if (roofBuilt && roofBuilt.north !== null && roofBuilt.south !== null) roof.uRoofRooms.value.x = way.z > 0 ? roofBuilt.north - 0.005 : roofBuilt.south + 0.005;
  }
  // The sun's strength through the roof just now: a cloud going over changes it.
  const sunStrength = () => roof.uRoofSun.value.r + roof.uRoofSun.value.g + roof.uRoofSun.value.b;

  function applyLook(look: Look) {
    for (const material of wallMats) material.color.copy(look.wall);
    revealMat.color.copy(look.wall);
    ceilingMat.color.copy(look.ceiling);
    ceil.uCeilMirror.value = look.ceilMirror;
    ceil.uCeilTint.value.copy(look.ceilTint);
    skyLook = look;
    skyOverhead();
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
    floorKept.copy(floorNow);
    const plainFloor = new THREE.Color(FLOOR_REFERENCE);
    lamp.uBounce.value.setRGB(floorNow.r - plainFloor.r, floorNow.g - plainFloor.g, floorNow.b - plainFloor.b).multiply(look.sky).multiplyScalar(BOUNCE * fall);
    lamp.uWallBounce.value.setRGB(look.wall.r - look.wallPlain.r, look.wall.g - look.wallPlain.g, look.wall.b - look.wallPlain.b).multiply(around2).multiplyScalar(BOUNCE);
    lamp.uSkyGlow.value.copy(look.glass).multiplyScalar(options.glow ? 0.2 * look.roofPass : 0);

    // What a mirror shows of the room. The skylight is far brighter than anything it lights, more so than a
    // screen can show: in a mirror that only gives back a hundredth it is what is still seen.
    seen.uSeenSky.value.copy(look.glass).multiplyScalar(SEEN_BRIGHT.sky * look.roofPass);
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
  const edgeColour = new THREE.Color();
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
    const glass = options.surface === "glass" && frame.bar > 0;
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
    // Seen from the terrace the room is one wide lamp: mostly its strips and its spots, thrown back by its
    // walls. By day that is nothing beside the sun.
    roomGlow.value
      .copy(stripsNow)
      .multiplyScalar(strips * LAMP_POWER.wash * 1.25)
      .add(mixing.copy(spotsNow).multiplyScalar(spots * LAMP_POWER.spot))
      .add(mixing.copy(haloNow).multiplyScalar(powerOf("halo") * LAMP_POWER.halo * 0.12))
      .multiplyScalar(1 - look.day * look.day);
    roomGlowFull.copy(roomGlow.value);
    blindShares();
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
    uniforms: [seen, surface, roof, { uDetail: lamp.uDetail }],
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
  let plaqueHigh = 0; // a plaque's own height
  let labels: Pick<ReturnType<typeof buildHanging>, "sign"> | null = null; // the store's name, as it was hung
  const sold = new Set<string>(); // the works that are sold, by key (`setSold()`)
  let floorMesh: THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial> | null = null; // the floor, which is not in the picture a mirror floor shows
  let overCeiling: THREE.Object3D[] = []; // the ceilings, the glass over them and its bars, which are not in a mirror ceiling's
  const built: Disposable[] = []; // what one build made and the next must throw away

  const keep = <T extends Disposable>(thing: T): T => {
    built.push(thing);
    return thing;
  };

  function clearBuild() {
    blindRows = [];
    blindParts.length = 0;
    cornerBlindParts.length = 0;
    for (const group of [shell, hanging, below]) group.clear();
    for (const thing of built.splice(0)) thing.dispose();
  }

  // The makers of the room's shapes (`shapes.ts`); `placed` is the place of the work being hung.
  const tools = shapeTools(keep);
  const { placed, at } = tools;

  // A sold work's sticker hangs on the wall over its plaque, from the plaque's left edge; under it where the plaque hangs under its work.
  function hangStickers() {
    const mesh = stickers;
    if (!mesh || !stickerPicture || !plan) return;
    const wide = Math.min(STICKER.wide, STICKER.high * stickerPicture.aspect);
    const high = wide / stickerPicture.aspect;
    let hung = 0;
    plan.placements.forEach((p, i) => {
      if (!sold.has(shown[i].key)) return;
      placed.makeRotationY(p.yaw).setPosition(p.x, p.y, p.z);
      const plaque = plaquePlace(options.plaques, outer[i].w, outer[i].h, p.y, plaqueHigh);
      const off = (plaqueHigh / 2 + STICKER.gap + high / 2) * (options.plaques === "below" ? -1 : 1);
      mesh.setMatrixAt(hung, at(plaque.x - PLAQUE.wide / 2 + wide / 2, plaque.y + off, 0.006, wide, high, 1));
      hung += 1;
    });
    mesh.count = hung;
    mesh.instanceMatrix.needsUpdate = true;
  }

  function build() {
    const { shown: hungNow, items } = hungWorks(setup.works, options);
    shown = hungNow;
    const frame = FRAMES[options.frames];
    plan = hangingOf(items, options, glazing());
    clearBuild();
    // The walls and what hangs on them are built in `room-build.ts`, of what this room is made of.
    const kit: Building = {
      ...base,
      ...tools,
      keep,
      view,
      setup,
      pictureOf,
      retakePassage,
      roofIs: (roofNow) => {
        roofBuilt = roofNow;
        skyOverhead();
      },
    };
    ({ benches, blindRows, floorMesh, overCeiling, slatMap, passagePicture, pictureCamera } = buildShell(kit, plan, { slatMap, passagePicture, pictureCamera }));
    outStale = true;
    const hung = buildHanging(kit, plan, shown, benches, items, frame);
    ({ glareMesh, stickers, outer, plaqueHigh } = hung);
    labels = hung;
    hangStickers();
    photo.hung();
    placeGarden();
    applyBlinds();
    unmade = true;
  }

  let seenWhole = () => {};
  const first = new Promise<void>((done) => (seenWhole = done)); // until the room has been drawn with everything that is in it
  // The photoreal look (D1080): it draws the room in place of all below while it has a light traced for this very room.
  const photo = photoRoom(renderer, {
    sharp,
    calm: () => setup.reducedMotion === true,
    fonts: setup.fonts,
    ring: ringMesh,
    options,
    pictures,
    parts: () => (plan && labels ? { plan, shown, stickers, stickerMap, sign: labels.sign, signMap: letterMat.map, ink: lookOf(options).ink } : null),
    changed: () => invalidate(),
    first,
    garden: { made: () => (gardenShown ? garden : null), lively: () => costs.whole <= LIVE_MOST, picture: seen.uSeenGarden, at: seen.uSeenGardenAt },
    turning: () => {
      // What is on show is kept, for the other look to come in softly over it. Who does not see the room yet, is on the move or asked for less motion has that at once.
      if (!entered || glide || pointer.held() || setup.reducedMotion || sizeDue || !drawable()) return;
      draw();
      kept = new THREE.FramebufferTexture(canvas.width, canvas.height);
      kept.minFilter = kept.magFilter = THREE.LinearFilter;
      renderer.copyFramebufferToTexture(kept);
    },
    turned: () => {
      if (!photo.on()) {
        garden?.sun(null); // the garden has its own sun again
        unmade = true; // and what changed meanwhile was never drawn the ordinary way
      }
      // It costs the graphics card something else, and the lacquer's own picture was not kept up meanwhile.
      tuneAsked = true;
      retakePassage();
      // Nor does the photoreal look need any of the mirrors' pictures: it has their memory meanwhile.
      if (photo.on()) for (const target of [passagePicture, outPicture]) target?.dispose();
      outStale = true;
      sizeMirror();
    },
    settled: () => readyIf(),
    told: setup.onLight,
  });

  // ---------------------------------------------------------------- the glass on the garden

  // The blinds before a window wall and which of the glass is in the picture (`room-glass.ts`).
  const { applyBlinds, blindAngle, blindShares, blindsHung, blindsLetSee, cornerBlindAngle, cornerBlindsHung, cornerInView, gardenParts, windowInView } = roomGlass(base, {
    plan: () => plan,
    rows: () => blindRows,
    garden: () => garden,
    // The photoreal look follows its mirrors by itself: what counts there is whether they are any.
    mirrors: () => (photo.on() ? { floorCopy: false, floorSharp: FLOORS[options.floor].mirror === true, ceiling: options.ceiling === "mirror" } : mirrorsNow()),
  });

  // Stands the garden before the glass, or sees no further than the walls where there is none.
  function placeGarden() {
    // The garden reaches to the hills: the eye sees that far while there is one.
    camera.far = glassy() ? 480 : 90;
    beyond.far = camera.far;
    if (!garden) return;
    garden.group.visible = false;
    gardenShown = false;
    if (!glassy()) return;
    // It lies before the east wall of the rooms that have glass, and its grounds go round the ends of the
    // house that a corner window sees (`gardenSite`). The trees' shade on the glass is a picture of that stretch.
    const site = gardenSite(plan!);
    win.uWinShadeOn.value.set(site.north, site.south);
    garden.layout(site.origin, site.length, site.height, site.house);
  }

  // Fetches the garden when a room is first given one. The wall turns to glass once the garden is ready
  // behind it, so nobody looks out on nothing.
  function wantGarden() {
    if (!glassAsked() || garden || gardenAsked) return;
    gardenAsked = true;
    setup.onGarden?.("coming");
    import("./garden")
      .then(async (code) => {
        const made = code.createGarden(renderer, {
          // The garden asks for each picture by its whole address: the folder is read against the page's own.
          base: new URL(setup.gardenBase ?? GARDEN_BASE, document.baseURI).href,
          inside: {
            shade: win.uWinShade,
            shadeSize: win.uWinShadeSize,
            wind: win.uWinWind,
            time: win.uWinTime,
            sunWay: win.uWinSunWay,
            sunLight: win.uWinSun,
            skyLight: win.uWinSky,
            groundLight: win.uWinGround,
            seenHigh: seen.uSeenOutHigh,
            seenLow: seen.uSeenOutLow,
            veil: glassVeil,
            glow: roomGlow,
            over: skyOver,
            cover: skyCover,
            seen: seen.uSeenGarden,
            seenAt: seen.uSeenGardenAt,
          },
          glass: { pars: GARDEN_GLASS, uniforms: { ...seen, uWindow: win.uWindow, uCorners: win.uCorners, uGlass2: win.uGlass2, uGlassVeil: glassVeil } },
          season: options.season,
          mood: options.mood,
          // A page larger than a phone's: the garden's picture of itself is worth taking finer.
          roomy: view.w * view.h > 600000,
          onChange: invalidate,
          // The garden has taken a new picture of itself: the passage's own picture has the garden in its floor.
          onPicture: () => {
            outStale = true;
            photo.dirty();
            retakePassage();
            invalidate();
          },
        });
        await made.ready;
        if (gone) {
          made.dispose();
          return;
        }
        garden = made;
        tuneAsked = true;
        garden.setDetail(level, canvas.width * canvas.height);
        garden.setSeason(options.season, true);
        garden.setMood(options.mood, true);
        if (setup.reducedMotion) garden.pause(true);
        scene.add(garden.group);
        setup.onGarden?.("here");
        if (glassAsked()) rebuilt();
      })
      .catch((error) => {
        gardenAsked = false;
        for (const key of GLASS_KEYS) options[key] = false;
        console.error("The garden did not come:", error);
        setup.onGarden?.("failed", error);
      })
      .finally(() => {
        gardenDue = false;
        invalidate();
      });
  }

  // ---------------------------------------------------------------- the visitor

  // Where the visitor is and how they look: turned `yaw` about the upright axis (0 is north), tilted `pitch`,
  // zoomed, with the middle of the picture moved (ox, oy) screen points to clear the label.
  const eye: Eye = { x: 0, y: HANGING.eyeHeight, z: 0, yaw: 0, pitch: 0, zoom: 1, ox: 0, oy: 0 };
  const view = { w: 1, h: 1, fov: 50 };
  let safe: SafeArea = { left: 0, right: 0, top: 0, bottom: 0 };
  let focused: number | null = null;
  let glide: Glide | null = null;
  const speed: Motion = { x: 0, y: 0, z: 0, yaw: 0, pitch: 0 }; // of the visitor who is being moved, a millisecond, as of `steppedAt`
  let steppedAt = 0;

  function facing(from: Vec3, to: Vec3) {
    const dx = to.x - from.x;
    const dy = to.y - from.y;
    const dz = to.z - from.z;
    return { yaw: Math.atan2(-dx, -dz), pitch: Math.atan2(dy, Math.hypot(dx, dz)) };
  }
  // Where the room is timed from looking out: the middle of a room with a window wall, facing it, or of a
  // room with a corner window, facing that, where the rooms have only those.
  function lookOutFrom() {
    const pane = plan!.windows[0];
    const corner = plan!.corners[0];
    const stood = plan!.rooms[pane ? pane.room : corner.room];
    const at = { x: stood.cx, y: 0, z: stood.cz };
    return { x: at.x, z: at.z, yaw: pane ? -Math.PI / 2 : facing(at, { x: corner.x, y: 0, z: corner.z }).yaw };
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
      // A plaque under the work is read with it, and so is the sticker under that.
      foot: options.plaques === "below" ? PLAQUE.under + plaqueHigh + (sold.has(shown[index].key) ? STICKER.gap + STICKER.high : 0) + 0.02 : 0,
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

  // Takes the visitor to a place and a way of looking. In one room they go straight there; a walk that has to go round by the passage looks
  // where it is going on the way.
  function moveTo(target: Eye, { instant = false, length = null }: MoveOptions = {}): Promise<void> {
    return new Promise<void>((resolve) => {
      // Whoever is walking already goes on from that, and from the last picture on: they do not stop dead first.
      const kept = glide && performance.now() - steppedAt < 200 ? { ...speed } : null;
      if (glide) glide.resolve();
      const from = { ...eye };
      const to = { ...target };
      if (instant || setup.reducedMotion || (leaps && photo.on())) {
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
      const time = length ?? timeFor(far, Math.abs(to.yaw - from.yaw));
      glide = { from, to, path, heading, pace: (t) => stride(t, time), kept, start: kept ? steppedAt : performance.now(), length: time, resolve };
      invalidate();
    });
  }

  function stepGlide(now: number) {
    const t = clamp((now - glide!.start) / glide!.length, 0, 1);
    const { pace, kept } = glide!;
    const before = { ...eye };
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
    const gap = now - steppedAt;
    for (const key of ["x", "y", "z", "yaw", "pitch"] as const) {
      if (kept) eye[key] += kept[key] * carried(now - glide!.start, glide!.length);
      speed[key] = gap > 0 && gap < 200 ? (eye[key] - before[key]) / gap : 0;
    }
    steppedAt = now;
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

  // The look goes on a little after the finger that turned it, from the moment it let go and at its speed, in radians a millisecond, as a head comes to
  // rest. Whoever asked for less motion gets none of it, nor does a device that is too weak to walk.
  function letGo(yaw: number, pitch: number, start: number) {
    const bit = COAST / 3;
    if (setup.reducedMotion || (leaps && photo.on()) || Math.hypot(yaw, pitch) * bit < 0.002) return settle();
    const to = { ...eye, yaw: eye.yaw + yaw * bit, pitch: clamp(eye.pitch + pitch * bit, -STEEPEST, STEEPEST) };
    // A glide's turn is done after five sixths of its time.
    glide = { from: { ...eye }, to, path: null, heading: 0, pace: coasting, kept: null, start, length: COAST * 1.2, resolve: () => undefined };
    invalidate();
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
    // How many dots a metre at a metre off takes on the screen: the photoreal look asks for the sharpest file by it, wherever the visitor stands.
    const dots = photo.on() ? (canvas.height * camera.zoom) / (2 * Math.tan((camera.fov * Math.PI) / 360)) : 0;
    const wide = new Map<RoomWork, number>();
    plan.placements.forEach((p, i) => {
      const work = shown[i];
      const far = Math.hypot(p.x - eye.x, p.z - eye.z);
      const inFront = (eye.x - p.x) * p.nx + (eye.z - p.z) * p.nz > 0.2;
      // A work in the other room is seen through the passage at most, too far off to need more than the smallest picture.
      const near = far < 6.5 && inFront && (here === p.room || here === -1);
      const level = i === focused ? 2 : near ? 1 : 0;
      need.set(work.key, Math.max(need.get(work.key) ?? 0, level));
      if (near) wide.set(work, (work.width * dots) / far);
    });
    for (const key of sharpest(wide)) need.set(key, 2);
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
    letGo,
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
  let atRest = false; // the picture on show is the one drawn at rest, as sharp as this device draws one in good time
  let restLevel = 0; // the step that picture was drawn at
  let strode = false; // the last picture was one of a walk through the photoreal room
  let leaps = false; // this device is too weak to walk through the photoreal room: whoever goes somewhere is there at once
  let pace = paceFrom(1); // how sharp the photoreal room's next picture of a walk is, beside the one at rest (`pace.ts`)
  let costs = { whole: 0, alone: 0 }; // milliseconds a picture takes at the step "Auto" settled on: of the heaviest thing on show, and of the room alone
  let restTimer = 0;
  let skyTimer = 0; // a room at rest is to be drawn again: the clouds over it have moved on
  let skyDrawn = 0; // the sun's strength through the roof in the picture on show
  let skyTicks = 0; // how many pictures were drawn for the clouds alone
  let restCost = 0; // milliseconds one picture of the room alone takes as it is drawn at rest, once "Auto" has timed it
  let walked = 0; // milliseconds from one frame to the next while the visitor last moved
  const roofBox = new THREE.Box3();
  let tuneAsked = true; // "Auto" is to time this device before the next frame
  let tuneTimer = 0;
  let tunedAt: { level: string; ms: number } | null = null; // the step it settled on, and how long a frame took there
  const sized = { w: 0, h: 0 };
  let sizeDue = false; // the page has another size now, and the drawing not yet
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

  // The room is ready once every work's first picture is drawn and, where it opens with glass on a garden, once the garden has come or
  // is known not to: the walls are glass from the first look, never a wall that turns to glass a moment later. The same for its light
  // (D1080): a photoreal room is so from the first look, where that takes no longer than `PHOTO_WAIT`.
  let gardenDue = false;
  let whole = false; // the room has been drawn with everything that is in it
  let waited = 0; // the timer of `PHOTO_WAIT`
  let drawn = false; // the room has been drawn at all
  let firstLate = 0; // the timer of `FIRST_WAIT`
  let entered = false; // the visitor sees the room
  let kept: THREE.Texture | null = null; // the ordinary look's last picture, until the photoreal one draws its first
  function readyIf(late = false) {
    if (!whole || (!late && photo.due())) return;
    const enter = () => {
      entered = true;
      resolveReady();
    };
    requestAnimationFrame(() => requestAnimationFrame(enter));
  }

  function firstPictureDone() {
    firstPictures += 1;
    if (firstPictures >= setup.works.length && !firstDrawn) {
      firstDrawn = true;
      invalidate();
    }
  }

  // All that is drawn of the room as it stands now, on the screen and in the pictures its mirrors show. A browser that cannot say when a program
  // is done is mostly one without a graphics card, which never draws those of the floor and the ceiling: they are made when they are drawn.
  function* drawings(): Generator<Drawing> {
    const mirrors = LEVELS[level].mirror && renderer.extensions.has("KHR_parallel_shader_compile");
    const pictured = (mirrors && (FLOORS[options.floor].mirror || options.ceiling === "mirror")) || (plan!.passage && options.passage === "black");
    for (const thing of scene.children) {
      if (thing === garden?.group || thing === below) continue;
      yield { thing, place: scene, into: null };
      if (pictured) yield { thing, place: scene, into: mirror };
    }
    if (mirrors) yield { thing: below, place: scene, into: mirror };
    if (!garden || !glassy()) return;
    // The garden takes pictures of itself without the room and its light. What flies and falls is in none of them but the photoreal look's.
    yield { thing: garden.apart(), place: garden.group, into: mirror };
    for (const thing of garden.group.children) {
      if (!thing.visible) continue; // what this season has none of
      yield { thing, place: scene, into: null };
      if (mirrors) yield { thing, place: scene, into: mirror };
      if (!thing.userData.lives || photo.due()) yield { thing, place: garden.group, into: mirror };
    }
  }

  // The graphics card's programs are made beside the page (`programs.ts`). What was built is drawn once those it takes are there: until then
  // the picture on show stays, and the page never stands still for them.
  let unmade = true; // something stands in the room that may have none yet
  let made: (() => boolean) | null = null; // whether those begun last are there
  let madeFrom = 0; // when the first were begun: a garden that comes later must not put the first picture off again
  function drawable(): boolean {
    if (photo.on()) return true;
    if (unmade) {
      unmade = false;
      made = begun(renderer, camera, drawings());
      madeFrom ||= performance.now();
    }
    if (made && !made() && (drawn || performance.now() - madeFrom < MADE_WAIT)) return false;
    made = null;
    return true;
  }

  // How many dots each way are drawn for a point of the page at a step.
  function ratioAt(step: { share: number }) {
    const points = Math.max(1, view.w * view.h);
    const top = Math.min(TOP_RATIO, Math.sqrt(MOST_DOTS / points));
    const least = Math.min(1, top, Math.sqrt(LEAST_DOTS / points));
    return Math.max(least, top * step.share);
  }

  // Gives the picture its size, and the mirrors' pictures theirs: at rest (see `rest`) as sharp as it comes.
  function sizeDrawing() {
    // The photoreal look's page keeps the size it has at rest: a walk with fewer dots is made larger as it is shown, so neither starting nor stopping is seen.
    const ratio = ratioAt(LEVELS[atRest || photo.on() ? restLevel : level]);
    if (Math.abs(renderer.getPixelRatio() - ratio) < 0.001 && sized.w === view.w && sized.h === view.h) return;
    sized.w = view.w;
    sized.h = view.h;
    renderer.setPixelRatio(ratio);
    renderer.setSize(view.w, view.h, false);
    sizeMirror();
  }

  function applyLevel() {
    sizeDrawing();
    garden?.setDetail(level, canvas.width * canvas.height);
    setup.onLevel?.(describe());
    invalidate();
  }

  // "Auto" does not guess what this device can do: it draws the room a few times at a step, waits for the
  // graphics card to finish each, and takes a step down while one frame takes too long for a smooth walk.
  // It looks at the heaviest thing on show, the garden when there is one, and it is asked again whenever
  // what is on show changes much: the garden comes or goes, the rooms are built again, the page is resized.
  // All of it happens between two frames, so the visitor sees none of the trial pictures, and the page
  // stands still meanwhile: so the lowest step is tried first, and where even its quickest picture takes too
  // long (a browser that draws without a graphics card) the room stays there. The sharper steps, each of
  // which would hold the page still for as many times longer as it has dots, are then never drawn.
  function tune() {
    tuneAsked = false;
    if (options.quality !== "auto" || !plan || measuring || gone) return;
    const gl = renderer.getContext();
    const dot = new Uint8Array(4);
    const once = () => {
      draw();
      gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, dot);
    };
    let quickest = 0; // the shortest of the pictures last timed
    const timed = () => {
      once(); // the first also builds whatever this step needs
      const start = performance.now();
      let count = 0;
      quickest = Infinity;
      do {
        const from = performance.now();
        once();
        quickest = Math.min(quickest, performance.now() - from);
        count += 1;
      } while (count < 3 && performance.now() - start < 150);
      return (performance.now() - start) / count;
    };
    // What asking the card costs by itself is not the room's doing: it is measured and left out.
    gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, dot);
    const asked = performance.now();
    gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, dot);
    const asking = Math.min(4, performance.now() - asked);
    const before = { ...eye };
    const shown = garden ? garden.group.visible : false;
    if (garden && glassy()) {
      // Timed looking out: at the window wall, or at a corner window where the room has only those.
      const from = lookOutFrom();
      Object.assign(eye, { x: from.x, z: from.z, y: HANGING.eyeHeight, yaw: from.yaw, pitch: 0, zoom: 1, ox: 0, oy: 0 });
      placeCamera();
      gardenShown = true;
      garden.group.visible = true;
      camera.layers.enableAll(); // timed with every part of the garden drawn
      garden.update(performance.now());
      skyOverhead();
    }
    atRest = false;
    restLevel = 0;
    autoBefore = null;
    autoHeld = false;
    const trial = () => {
      sizeDrawing();
      pace = paceFrom(ratioAt(LEVELS[level]) / ratioAt(LEVELS[0]));
      garden?.setDetail(level, canvas.width * canvas.height);
      const took = Math.max(0, timed() - asking);
      tunedAt = { level: LEVELS[level].name, ms: took };
      return took;
    };
    level = LEVELS.length - 1;
    let took = trial();
    if (quickest - asking <= SMOOTH_DRAW) {
      // This device draws the lowest step smoothly: the best step it does is found from the sharpest down.
      level = 0;
      for (;;) {
        took = trial();
        if (took <= SMOOTH_DRAW || level >= LEVELS.length - 1) break;
        // A frame is mostly dots: a step with this share of them takes about this share of the time.
        let next = level + 1;
        while (next < LEVELS.length - 1 && took * (ratioAt(LEVELS[next]) / ratioAt(LEVELS[level])) ** 2 > SMOOTH_DRAW) next += 1;
        level = next;
      }
    }
    Object.assign(eye, before);
    placeCamera();
    // What one more picture of the room alone costs at this step, and so (a picture is mostly dots) as it is
    // drawn at rest: it says how often the clouds over the roof glass can be drawn again at rest (skyWait).
    let alone = took;
    if (garden && glassy()) {
      gardenShown = false;
      garden.group.visible = false;
      alone = Math.max(0, timed() - asking);
    }
    costs = { whole: took, alone };
    restCost = costAt(restStep(alone), alone);
    if (photo.on()) {
      restLevel = photoRest();
      sizeDrawing();
      // Where even the lowest step takes too long, the walk goes below it.
      const share = ratioAt(LEVELS[level]) / ratioAt(LEVELS[restLevel]);
      pace = paceFrom(share * Math.min(1, Math.sqrt(SMOOTH_DRAW / Math.max(1, took))));
      leaps = tooWeak(took, share);
    }
    if (garden) garden.group.visible = shown;
    recent = [];
    lastFrame = 0;
    setup.onLevel?.(describe());
  }

  // What a picture is reckoned to cost at a step when it costs so much at the step "Auto" settled on: a
  // picture is mostly dots.
  function costAt(step: number, here: number) {
    return here * (ratioAt(LEVELS[step]) / ratioAt(LEVELS[level])) ** 2;
  }
  // The step a room at rest is drawn at: the sharpest whose picture takes no longer than `REST_MOST`. A
  // device that draws without a graphics card would be held still for seconds by a picture at the best step.
  function restStep(here: number) {
    let step = 0;
    while (step < level && costAt(step, here) > REST_MOST) step += 1;
    return step;
  }
  // At rest there is time. A room that stepped down to walk smoothly is drawn once more, as sharp as this
  // device draws a picture in good time, a moment after it has come to a stop, and steps down again when it moves.
  function rest() {
    restTimer = 0;
    if (frameAsked || !active || !plan || gone || options.quality !== "auto" || !drawable()) return;
    const step = restStep(gardenShown ? costs.whole : costs.alone);
    if (step >= level) return;
    restLevel = step;
    atRest = true;
    sizeDrawing();
    placeCamera();
    draw();
  }

  // A room at rest is still drawn again now and then while clouds drift over its roof glass: often enough
  // for them to glide while the glass is in view, and otherwise only once a cloud has changed the sun's
  // patch. Each of those pictures is as sharp as the one it takes the place of, and together they take no
  // more than a quarter of the graphics card's time. Nothing moves for a visitor who asked for stillness,
  // nor on a device that takes longer than `LIVE_MOST` over one such picture: its sky stands still.
  function skyWait() {
    clearTimeout(skyTimer);
    skyTimer = 0;
    if (!active || !plan || gone || setup.reducedMotion || photo.on() || skyCost() > LIVE_MOST) return;
    if (skyGlass.uRoofCloud.value.x < 0.003) return; // a sky without clouds stands still
    skyTimer = window.setTimeout(skyTick, skyEvery());
  }
  // How long to wait between two such pictures: four times what one costs. "Auto" has timed the room; on a
  // fixed setting the frames of the last walk tell (a walk is drawn as sharp as the room at rest there).
  function skyCost() {
    return options.quality === "auto" ? restCost || walked : walked || restCost;
  }
  function skyEvery() {
    return Math.max(83, (skyCost() || 20) * 4, calm());
  }
  // How long what moves by itself waits for its next picture at least: while the programs of the photoreal look are made on a device that has to
  // do both by itself, and as long as nobody sees the room.
  function calm() {
    return Math.max(entered ? 0 : UNSEEN_GAP, photo.making() ? restraint(costs.whole || walked) : 0);
  }
  function skyTick() {
    skyTimer = 0;
    if (frameAsked || !active || !plan || gone) return; // a frame is on its way, and draws the sky as it is by then
    requestAnimationFrame((now) => {
      if (frameAsked || !active || !plan || gone || measuring || !drawable()) return;
      driftOn(now);
      // The garden is out of sight here, so its clock may take the whole wait in one step: its clouds are
      // the ones over the roof glass, and they keep their pace.
      if (garden && glassy()) garden.update(now, 0.5);
      skyOverhead();
      if (roofInView() || Math.abs(sunStrength() - skyDrawn) > 0.012) {
        draw();
        skyDrawn = sunStrength();
        skyTicks += 1;
      }
      skyWait();
    });
  }
  // The step the photoreal room is drawn at when it rests (D1080): the sharpest this device draws in good time.
  function photoRest(): number {
    const auto = options.quality === "auto" && costs.alone > 0;
    const step = auto ? restStep(costs.alone * PHOTO_REST.dearer) : level;
    // It is finished within a few seconds; a device too slow for that keeps the picture it walks with.
    photo.enough(auto ? PHOTO_REST.time / Math.max(1, costAt(step, costs.alone) * PHOTO_REST.dearer) : Infinity);
    return step;
  }
  // One more picture into the photoreal one at rest. False once it is finished.
  function addAtRest(): boolean {
    if (!atRest) {
      restLevel = photoRest();
      atRest = true;
      sizeDrawing();
    }
    return photo.rest(camera);
  }
  // Whether any of the roof glass is in the picture: itself, or in a floor that mirrors.
  function roofInView() {
    const needed = mirrorsNow();
    camera.updateMatrixWorld();
    inView.setFromProjectionMatrix(seenThrough.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    for (const room of plan!.rooms) {
      const a = room.x * 0.18;
      const b = room.z * 0.31;
      roofBox.min.set(room.cx - a, room.h, room.cz - b);
      roofBox.max.set(room.cx + a, room.h + WELL_DEEP, room.cz + b);
      if (inView.intersectsBox(roofBox)) return true;
      if (needed.floorCopy || needed.floorSharp) {
        roofBox.min.y = -room.h - WELL_DEEP;
        roofBox.max.y = -room.h;
        if (inView.intersectsBox(roofBox)) return true;
      }
    }
    return false;
  }

  function sizeMirror() {
    renderer.getDrawingBufferSize(mirrorSize.value);
    const share = photo.on() ? 0 : 0.5;
    mirror.setSize(Math.max(2, Math.round(mirrorSize.value.x * share)), Math.max(2, Math.round(mirrorSize.value.y * share)));
    sizeSharp();
  }

  // Which mirror pictures this frame needs: the small blurred one of the room upside down for a floor with a
  // shine, a sharp one from under the floor for a floor that is all mirror, a sharp one from over the ceiling
  // for a mirror ceiling (also while it fades in or out). None on a phone that has stepped down for speed.
  function mirrorsNow() {
    const on = LEVELS[level].mirror && !photo.on();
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
  // themselves left plain black in it. The garden is not in it, and where a room's glass is the picture is
  // left open (nothing drawn, and marked so): there the lacquer looks the garden up in the garden's own
  // picture (GARDEN_SEEN), which need not be taken again each time a lamp is dimmed.
  function takePassagePicture() {
    if (!pictureCamera || !passagePicture) return;
    const ringShown = ringMesh.visible;
    const mirrored = mirrorOn.value;
    const gardenThere = garden ? garden.group.visible : false;
    const solid = renderer.getClearAlpha();
    if (outStale) {
      outStale = false;
      lacquer.uOutThere.value = 0;
      // Only a corner window is mirrored from it: a window wall has its own lines.
      if (garden && plan && plan.corners.length > 0) {
        outPicture ??= new THREE.WebGLCubeRenderTarget(PASSAGE_PICTURE, { generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, colorSpace: THREE.SRGBColorSpace });
        outCamera ??= new THREE.CubeCamera(0.3, 480, outPicture);
        outCamera.position.copy(pictureCamera.position);
        lacquer.uPictureOut.value = null; // a picture cannot be looked at while it is being taken
        if (garden.picture(outCamera)) {
          lacquer.uPictureOut.value = outPicture.texture;
          lacquer.uOutThere.value = 1;
        }
      }
    }
    if (garden) garden.group.visible = false;
    renderer.setClearAlpha(0);
    ringMesh.visible = false;
    mirrorOn.value = 0; // the floor's mirror picture belongs to the visitor's own view, not to this one
    floorLook.uMirrorStand.value = FLOORS[options.floor].mirror ? 1 : 0;
    ceil.uCeilPicture.value = 0; // and so does a mirror ceiling's
    lacquer.uFlat.value = 1;
    lacquer.uPicture.value = null; // a picture cannot be looked at while it is being taken
    pictureCamera.update(renderer, scene);
    renderer.setClearAlpha(solid);
    lacquer.uPicture.value = passagePicture.texture;
    lacquer.uFlat.value = 0;
    mirrorOn.value = mirrored;
    ringMesh.visible = ringShown;
    if (garden) garden.group.visible = gardenThere;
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
    if (photo.on()) return photo.move(camera, eyeOpen, options.quality === "auto" ? pace : paceFrom(1));
    const needed = sizeSharp();
    const allMirror = FLOORS[options.floor].mirror === true;
    // In a picture taken for one mirror, any other mirror shows the room's plain tones: a mirror in a mirror
    // would go on for ever.
    mirrorOn.value = 0;
    ceil.uCeilPicture.value = 0;
    // The garden: its sky hangs round the visitor's eye, and the sun's shadows are taken first. Its pool
    // mirrors the picture the floor mirrors (the garden is in it, upside down), so that picture is taken
    // while the garden shows even under a floor that mirrors nothing.
    if (gardenShown && garden) {
      garden.follow(camera);
      garden.shadows();
      garden.mirror(null); // no picture is looked at while it is being taken
    }
    if (needed.ceiling) {
      floorLook.uMirrorStand.value = 1;
      takeBeyond(overhead, plan!.rooms[0].h, overCeiling);
    }
    floorLook.uMirrorStand.value = allMirror ? 1 : 0;
    if (needed.floorSharp) {
      takeBeyond(underfoot, 0, [floorMesh!]);
      if (gardenShown) garden!.mirror(underfoot.texture, true, mirrorSize.value);
    } else if (needed.floorCopy || (gardenShown && LEVELS[level].mirror)) {
      const ringShown = ringMesh.visible;
      shell.visible = false;
      hanging.visible = false;
      ringMesh.visible = false;
      below.visible = needed.floorCopy;
      if (gardenShown) garden!.flip(true);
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
      if (gardenShown) {
        garden!.flip(false);
        garden!.mirror(mirror.texture, false, mirrorSize.value);
      }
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
    if (restTimer) {
      clearTimeout(restTimer);
      restTimer = 0;
    }
    if (!drawable()) {
      lastFrame = 0;
      restTimer = window.setTimeout(invalidate, 20);
      return;
    }
    if (sizeDue || (atRest && !photo.on())) {
      atRest = false;
      sizeDrawing();
      if (sizeDue) garden?.setDetail(level, canvas.width * canvas.height);
      sizeDue = false;
    }
    if (tuneAsked && firstDrawn) tune();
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

    if (photo.on()) {
      // The photoreal look follows its reflections through the room itself: that picture waits until the ordinary look is back.
    } else if (passageStale && plan.passage && options.passage === "black") {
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
    driftOn(now);
    // The garden lives: while any of it is in view the room is drawn again and again, as it is on a walk, or only now and then (calm).
    // Not on a device that takes longer than `LIVE_MOST` over one such picture: there the garden is drawn
    // when the visitor moves, and stands still between.
    let later = 0;
    if (garden && glassy()) {
      gardenShown = windowInView() && (cornerInView() || blindsLetSee());
      garden.group.visible = gardenShown;
      gardenParts();
      const wait = calm();
      const lively = garden.update(now, wait > 0 ? 0.5 : undefined);
      // In the photoreal look the garden is a picture of its own, and is drawn anew by itself (`lives` below).
      const alive = gardenShown && lively && costs.whole <= LIVE_MOST && !photo.on();
      if (alive) later = wait;
      if ((alive && wait === 0) || garden.fading()) moving = true;
    }
    skyOverhead();
    blindShares();
    if (kept && photo.on()) photo.over(kept, camera);
    else kept?.dispose();
    kept = null;
    let adding = false; // the photoreal picture at rest is not finished yet
    if (photo.on() && photo.still(camera, eyeOpen)) adding = addAtRest();
    else {
      if (atRest) {
        atRest = false;
        sizeDrawing();
      }
      draw();
      adding = photo.on();
    }
    skyDrawn = sunStrength();
    if (!drawn) {
      drawn = true;
      firstLate = window.setTimeout(seenWhole, FIRST_WAIT);
    }
    if (!whole && firstDrawn && !gardenDue) {
      whole = true;
      seenWhole();
      readyIf();
      waited = window.setTimeout(() => readyIf(true), PHOTO_WAIT);
    }

    // "Auto" gives up sharpness when the room stutters while it moves. When a step down does not make it
    // faster the limit is somewhere else (a phone saving power draws 30 frames a second whatever it is
    // shown), so the step is taken back and "Auto" leaves the room alone.
    // It waits for some forty frames of a smooth walk, and for no more than a second of a crawl.
    const meanNow = recent.length >= 8 ? recent.reduce((sum, value) => sum + value, 0) / recent.length : 0;
    if (meanNow) walked = meanNow;
    // The time between two pictures of a walk, one after the other, says how sharp the next may be.
    const strides = photo.on() && !atRest;
    if (strides && strode && !measuring && (moving || pointer.held())) pace = paced(pace, gap);
    strode = strides;
    if (!photo.on() && options.quality === "auto" && !autoHeld && !measuring && moving && recent.length >= clamp(Math.round(1200 / Math.max(meanNow, 1)), 8, 40)) {
      const mean = meanNow;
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
        // Where the room crawls (under 18 frames a second) it steps down twice at once.
        level += mean > 55 && level < LEVELS.length - 2 ? 2 : 1;
        recent = [];
        applyLevel();
      }
    }
    if (options.stats && now - statsSent > 250) {
      statsSent = now;
      setup.onStats?.(describe());
    }
    if (moving || measuring || pointer.held()) invalidate();
    else if (adding) {
      lastFrame = 0;
      const wait = atRest ? photo.wait() : 0;
      if (wait > 0) restTimer = window.setTimeout(invalidate, wait);
      else invalidate();
    } else if (photo.on()) {
      lastFrame = 0;
      // The clouds and the garden go on by themselves: the finished picture is shown again with them anew.
      const wait = photo.lives(camera);
      if (wait > 0) restTimer = window.setTimeout(invalidate, Math.max(wait, calm()));
    } else {
      lastFrame = 0;
      if (later > 0) restTimer = window.setTimeout(invalidate, later);
      else if (options.quality === "auto" && level > 0) restTimer = window.setTimeout(rest, REST_WAIT);
      skyWait();
    }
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
      atRest,
      tuned: tunedAt,
      sky: { ticks: skyTicks, every: skyEvery(), sun: Number(sunStrength().toFixed(3)), cover: Number(skyGlass.uRoofCloud.value.x.toFixed(2)), clock: Number(skyGlass.uRoofCloud.value.y.toFixed(1)), glass: options.skylight },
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
      photo: photo.state(),
      blinds: blindsHung()
        ? {
            slats: blindRows.reduce((sum, row) => sum + row.own.length, 0),
            turned: Math.round((blindAngle() * 180) / Math.PI),
            colour: options.blindColour,
            sheer: options.blindSheer,
            sky: Number((blind.uBlindLight.value.x + blind.uBlindLight.value.w).toFixed(3)),
            sun: Number(blind.uBlindLight.value.y.toFixed(3)),
            gardenDrawn: gardenShown,
          }
        : null,
      cornerBlinds: cornerBlindsHung()
        ? {
            slats: cornerBlindParts.reduce((sum, part) => sum + (part instanceof THREE.InstancedMesh && part.parent === shell ? part.count : 0), 0),
            turned: Math.round((cornerBlindAngle() * 180) / Math.PI),
            sky: Number((1 - blind.uCornerDim.value).toFixed(3)),
          }
        : null,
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
    const parts = partsOf();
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
      parts,
    };
  }

  // Where a frame's time goes while the visitor looks out at the garden: it is drawn whole, then without
  // the garden's leaves, birds and spray, then without the garden, and each is timed. Told with the
  // smoothness, so that what is slow on a machine can be seen and not guessed at.
  function partsOf() {
    if (!garden || !plan?.windows.length || gone) return null; // timed looking out through a window wall
    const gl = renderer.getContext();
    const dot = new Uint8Array(4);
    const once = () => {
      draw();
      gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, dot);
    };
    const timed = () => {
      once();
      const start = performance.now();
      let count = 0;
      do {
        once();
        count += 1;
      } while (count < 5 && performance.now() - start < 250);
      return (performance.now() - start) / count;
    };
    const before = { ...eye };
    const shown = garden.group.visible;
    const was = gardenShown;
    Object.assign(eye, { x: 0, z: 0, y: HANGING.eyeHeight, yaw: -Math.PI / 2, pitch: 0, zoom: 1, ox: 0, oy: 0 });
    placeCamera();
    gardenShown = true;
    garden.group.visible = true;
    camera.layers.enableAll();
    garden.update(performance.now());
    skyOverhead();
    const whole = timed();
    const many = garden.group.children.filter((child) => (child as THREE.InstancedMesh).isInstancedMesh && child.visible);
    for (const child of many) child.visible = false;
    const bare = timed();
    for (const child of many) child.visible = true;
    gardenShown = false;
    garden.group.visible = false;
    const room = timed();
    gardenShown = was;
    garden.group.visible = shown;
    Object.assign(eye, before);
    placeCamera();
    return { whole, garden: Math.max(0, whole - room), leaves: Math.max(0, whole - bare), room };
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
    atRest = false;
    sizeDue = true; // in the next frame that is drawn: a drawing that is given another size is empty until then
    // A page of another size is another load: "Auto" times it again once the size has settled.
    if (firstDrawn && options.quality === "auto") {
      clearTimeout(tuneTimer);
      tuneTimer = window.setTimeout(() => {
        tuneAsked = true;
        invalidate();
      }, 400);
    }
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
    delete patch.plaques;
    for (const key of [...BLIND_KEYS, ...GARDEN_KEYS]) delete patch[key];
    Object.assign(patch, lampChoices(asked), finishChoices(asked), hangChoices(asked), blindChoices(asked), gardenChoices(asked));
    const changed = (key: keyof RoomOptions) => patch[key] !== undefined && patch[key] !== options[key];
    const regarden = GLASS_KEYS.some(changed);
    const reseason = changed("season");
    const remood = changed("mood");
    // A garden asked for the first time has to be fetched: the wall stays a wall until it is here.
    const rebuild = changed("count") || changed("frames") || changed("passage") || (regarden && garden !== null);
    // The works hung another way (D1068): the room is built again round a visitor who stays where they stand.
    const rehang = !rebuild && ((patch.hang !== undefined && JSON.stringify(patch.hang) !== JSON.stringify(options.hang)) || changed("atLeast") || changed("plaques"));
    // Another paint, another light, a mirror or another tint for it fades in. A colour set by hand is being
    // dragged: it follows the finger.
    const relight = changed("mood") || changed("walls") || changed("ceiling") || changed("ceilingTint") || changed("skylight");
    const repaint = (changed("wallColour") || changed("ceilingColour")) && !relight;
    const refinish = (["wallShine", "wallGrain", "ceilingShine", "ceilingGrain", "surface", "canvasEdge", "glow", "lens", "frames"] as const).some(changed);
    const refloor = changed("floor");
    const repolish = !refloor && (["floorColour", "floorShine", "floorGrain", "floorTint"] as const).some(changed);
    const requality = changed("quality");
    const relamp = LAMP_NAMES.some((name) => changed(name) || changed(`${name}Colour`));
    const reblind = BLIND_KEYS.some(changed);
    const rehung = changed("cornerBlinds");
    const reslat = (["cornerBlindTurn", "blindColour", "blindSheer"] as const).some(changed);
    Object.assign(options, patch);
    if (refinish) applyFinish();
    // The blinds are turned by a slider: they follow the finger. A corner window's slats are in the picture the
    // lacquer mirrors (a window wall's are the lacquer's own lines), so that picture is taken again with them.
    if (reblind) applyBlinds();
    if (rehung || (reslat && cornerBlindsHung())) retakePassage();
    if (regarden) {
      wantGarden();
      skyOverhead();
    }
    if (reseason) garden?.setSeason(options.season, setup.reducedMotion === true);
    if (remood) garden?.setMood(options.mood, setup.reducedMotion === true);
    if (rebuild) rebuilt();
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
    if (refloor || relight) unmade = true; // a first mirror is drawn into pictures of its own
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
    const recolour = relight || repaint || refinish || refloor || repolish;
    if (recolour || relamp) photo.changed(!recolour, relamp || repaint);
    if (requality) {
      level = options.quality === "low" ? LEVELS.length - 1 : 0;
      autoBefore = null;
      autoHeld = false;
      recent = [];
      atRest = false;
      tuneAsked = options.quality === "auto";
      applyLevel();
    }
    if (patch.stats !== undefined) setup.onStats?.(describe());
    invalidate();
  }

  // The rooms built again for other works, other frames, another passage or a garden: the visitor is stood
  // where they were, before the same work or at the door.
  function rebuilt() {
    applyFrames();
    stopGlide();
    build();
    tuneAsked = true;
    if (focused !== null && focused >= plan!.placements.length) focused = null;
    // The label counts the works, so it is told again even when the same work stays in front.
    setup.onFocus?.(focused, focused !== null ? shown[focused] : null);
    Object.assign(eye, focused !== null ? viewOfWork(focused) : viewOfArrival());
    applyLook(lookNow);
    paintSurroundings(lookNow);
    settle();
    invalidate();
  }

  function setSafeArea(next: Partial<SafeArea>) {
    const same = (["left", "right", "top", "bottom"] as const).every((side) => Math.abs((next[side] ?? 0) - safe[side]) < 1);
    if (same) return;
    safe = { left: next.left ?? 0, right: next.right ?? 0, top: next.top ?? 0, bottom: next.bottom ?? 0 };
    if (!plan || measuring) return;
    // On a phone the label takes another height as soon as somebody sets out for the next work: they go on as calmly as they were going.
    const left = glide ? glide.start + glide.length - performance.now() : 0;
    if (focused !== null) moveTo(viewOfWork(focused), { length: Math.max(420, left) });
    else if (!glide) moveTo({ ...eye, oy: restOy() }, { length: 420 });
  }

  function setActive(on: boolean) {
    active = on;
    if (on) {
      lastFrame = 0;
      invalidate();
    } else {
      if (frameAsked) cancelAnimationFrame(frameAsked);
      frameAsked = 0;
      clearTimeout(restTimer);
      restTimer = 0;
      clearTimeout(skyTimer);
      skyTimer = 0;
    }
  }

  function dispose() {
    gone = true;
    setActive(false);
    clearTimeout(tuneTimer);
    clearTimeout(waited);
    clearTimeout(firstLate);
    if (garden) {
      scene.remove(garden.group);
      garden.dispose();
      garden = null;
      win.uWinShade.value = null;
    }
    pointer.dispose();
    photo.dispose();
    kept?.dispose();
    canvas.removeEventListener("webglcontextlost", onLost);
    clearBuild();
    for (const picture of pictures.values()) {
      for (const held of picture.textures.values()) held.dispose();
      picture.material.map?.dispose();
      picture.material.dispose();
    }
    glassEdgeMat.dispose();
    blindMat.dispose();
    cornerBlindMat.dispose();
    railMat.dispose();
    wandShape.dispose();
    for (const material of wallMats) material.dispose();
    stickerMat.dispose();
    stickerMap?.dispose();
    for (const map of [plasterMap, grainMap, plankMap, detailMap, ringMap, ...Object.values(floorMaps)]) map.dispose();
    if (aroundTarget) aroundTarget.dispose();
    if (passagePicture) passagePicture.dispose();
    if (outPicture) outPicture.dispose();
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
  gardenDue = glassAsked();
  wantGarden();
  photo.light(setup.light ?? null);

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
    lookOut: (glass) => {
      const pose = plan ? lookingOut(plan, glass) : null;
      if (!pose) return false;
      focused = null;
      setup.onFocus?.(null, null);
      void moveTo({ ...eye, y: HANGING.eyeHeight, zoom: 1, ox: 0, oy: restOy(), ...pose });
      return true;
    },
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
    setLight: (url) => {
      photo.light(url);
      // The garden is drawn another way for it, once it comes.
      if (garden && glassy() && photo.due()) begun(renderer, camera, drawings());
    },
    setSold: (keys) => {
      sold.clear();
      for (const key of keys) sold.add(key);
      hangStickers();
      photo.dirty();
      invalidate();
    },
    redraw: invalidate,
    plan: () => plan,
    // The garden outside, when the room has one and it has come: for a look at it from the console.
    garden: () => garden,
    // The room's own clouds as they stand so many seconds on: for a look at them from the console.
    skyClock: (seconds: number) => {
      roofClock = seconds;
      invalidate();
    },
  };
}
