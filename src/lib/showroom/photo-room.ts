// Between the room (`room.ts`) and its photoreal look (`photo.ts`, D1080): fetches the look when the room is given a light, hands it what
// hangs where, and says whether it may draw: only where the room is just as it was when its light was traced. Anywhere else, and until
// everything is here, the room is drawn in its ordinary look.

import * as THREE from "three";

import type { HangingPlan } from "./hanging";
import { fileOf } from "./files";
import { labelsCome, typeHere } from "./label-type";
import { PHOTO_BASE } from "./options";
import type { LightState, Pair, Picture, RoomOptions, ShownWork, Triple } from "./options";
import type { GardenSeen, Photo } from "./photo";
import type { Felt } from "./photo-look";
import { hasCard } from "./room-timed";
import { saysFlat, saysPainted } from "./said";
import type { HungBox } from "./solid";
import { lettering, plaques, printed } from "./textures";
import type { Fonts } from "./textures";

export interface PhotoParts {
  plan: HangingPlan;
  /** What the showroom's own numbers come from (`measuresOf()`). */
  measures: readonly number[];
  shown: readonly ShownWork[];
  stickers: THREE.InstancedMesh | null;
  stickerMap: THREE.Texture | null;
  sign: THREE.Mesh | null;
  ink: THREE.Color;
}

export interface PhotoHost {
  sharp: number;
  /** Whether the visitor asked for stillness: then the sky stands still too. */
  calm: () => boolean;
  /** Whether the visitor is on their way. */
  moves: () => boolean;
  fonts: Fonts;
  /** The store's name and the line under it, for the wall a visitor arrives by. */
  name: string;
  line?: string;
  ring: THREE.Mesh;
  options: RoomOptions;
  parts: () => PhotoParts | null;
  pictures: Map<string, Picture>;
  changed: () => void;
  /** Until the ordinary look has all it is drawn with: this look's programs keep the browser's makers busy for long. */
  first: Promise<unknown>;
  /** Whether this look may go first: nothing is made for the ordinary one yet, and no garden has to come that takes as long as this look does. */
  fresh: () => boolean;
  /** Done once the room has its garden, or will have none; null where nothing is waited for. */
  planting: () => Promise<unknown> | null;
  /** The garden before the room's windows (`GardenSeen` in `photo.ts`). */
  garden: GardenSeen;
  /** The photoreal look is about to take the room over. */
  turning: () => void;
  /** It has, or has given it back. */
  turned: () => void;
  /** How wide and how high each work's label is in this look, whose typeface may be another: what hangs by them goes by that. Null: as the ordinary look has them again. */
  labelled: (sizes: readonly Pair[] | null) => void;
  /** It is known now whether the light the room opened with is there. */
  settled: () => void;
  /**
   * Whether this device can walk through the look, which nobody has seen yet: `picture` draws a walk's. `carded`: it has a graphics card, and that one
   * picture took long says nothing: a Mac's can have something else to do.
   */
  walks: (picture: (camera: THREE.PerspectiveCamera, open: number, pace: { share: number; thrift: boolean }) => void, carded: boolean) => boolean;
  told?: (state: LightState) => void;
}

/** A light that has come, and what says whether it is this room's. */
interface Held {
  address: string;
  photo: Photo;
  /** What hangs in the room as it is now, as solid things; null where the light is another room's. */
  fits: (parts: PhotoParts) => readonly HungBox[] | null;
}

/**
 * How long a visitor at the door waits for the photoreal look alone, in milliseconds: on some computers its programs take a minute. On a quick device
 * that is before the ordinary look is begun, so that mostly it never is, and as long again once the programs are made, for then the look is sure to come;
 * on any other device it is when the ordinary look is there.
 */
export const PHOTO_WAIT = 4000;

/** Whether this device is too weak for the look. It is found out once, before anybody sees the look, and holds for as long as the page is open: the room never changes back. */
let weak: boolean | null = null;
/** Whether it has a graphics card (`hasCard`), which is asked once. */
let card: boolean | null = null;

/** What the look is drawn with, fetched once however often it is asked for. */
const drawing = () => Promise.all([import("./photo"), import("./solid"), import("./light-map"), import("./photo-look")]);

export function photoRoom(renderer: THREE.WebGLRenderer, room: PhotoHost) {
  let held: Held | null = null;
  let coming: Photo | null = null; // one that is still being made
  let asked: string | null = null; // where the light lies that the room was given last: it may not be here yet
  let state: LightState = "off";
  let turn = 0; // each light asked for makes the one before it late
  let due = false;
  let slow = false; // its programs take so long here that the look will not be there soon
  let leads = 0; // until when the room waits for this look, and makes nothing for the ordinary one
  const leading = () => performance.now() < leads;
  let on = false;
  let changes = 0;
  let timed: Photo | null = null; // the look that was timed with all in it that the room mirrors
  let customising = false;
  const phone = window.matchMedia("(pointer: coarse)").matches;
  // A browser that says nothing of a battery is taken to be plugged in.
  let battery: { charging: boolean } | null = null;
  void (navigator as { getBattery?: () => Promise<{ charging: boolean }> }).getBattery?.().then((one) => (battery = one), () => undefined);
  const onBattery = () => battery !== null && !battery.charging;
  const over = new THREE.Scene();
  const ring = new THREE.Mesh(room.ring.geometry, room.ring.material);
  ring.matrixAutoUpdate = false;
  over.add(ring);

  /** The store's name as a sign-maker cuts it from film. */
  let cut: THREE.CanvasTexture | null = null;
  function signMap(): THREE.Texture {
    if (cut) return cut;
    cut = new THREE.CanvasTexture(lettering(room.name, room.line, room.fonts, true).canvas);
    cut.colorSpace = THREE.SRGBColorSpace;
    cut.anisotropy = Math.min(4, renderer.capabilities.getMaxAnisotropy());
    return cut;
  }

  function tell(next: LightState) {
    const fresh = next !== state, known = due && next !== "coming";
    state = next;
    // Whoever is told may ask at once whether the look is still to come, and nobody tells them again.
    if (known) [due, leads] = [false, 0];
    if (fresh) room.told?.(next);
    if (known) room.settled();
  }
  function take(next: boolean) {
    if (next !== on) {
      if (next) room.turning();
      on = next;
      room.turned();
    }
    room.changed();
  }

  /** All the words on the labels: what their typeface has to have. */
  const said = () => (room.parts()?.shown ?? []).flatMap(({ title, lines }) => [title, ...lines]).join(" ");

  /** After the room is built, or its light has come: whether the two belong together. */
  function hung() {
    const parts = room.parts();
    if (!held || !parts) return;
    const boxes = held.fits(parts);
    if (boxes) {
      // The owner may have hung a work whose name has a letter that no label had before.
      const ours = typeHere(said()), mine = held;
      if (!ours) void labelsCome(room.fonts.body, said()).then((came) => came && held === mine && hung());
      const { canvas, cells } = plaques(parts.shown.map(({ title, lines }) => ({ title, lines })), room.fonts, printed(parts.shown.length, ours));
      room.labelled(cells.map(({ size }) => size));
      const decals = [];
      if (parts.sign) {
        parts.sign.updateMatrixWorld();
        // Cut film is no blacker than a deep grey: what a screen has as black would be a hole in a lit wall.
        const { r, g, b } = parts.ink, more = Math.max(0, 0.065 - (0.2126 * r + 0.7152 * g + 0.0722 * b));
        decals.push({ geometry: parts.sign.geometry as THREE.BufferGeometry, matrix: parts.sign.matrixWorld, map: signMap(), tint: [r + more, g + more, b + more] as Triple });
      }
      held.photo.build(
        {
          plan: parts.plan,
          measures: parts.measures,
          works: parts.shown.map((work, i) => ({ key: work.key, frame: work.frame, flat: saysFlat([work.title, ...work.lines]), oil: saysPainted([work.title, ...work.lines]), cell: cells[i] })),
          boxes,
          plaques: canvas,
          sticker: parts.stickers && parts.stickerMap ? { mesh: parts.stickers, map: parts.stickerMap } : null,
          decals,
        },
        room.options,
      );
      weak ??= !room.walks((...how) => {
        pictures(held!.photo);
        held!.photo.tried(...how);
      }, card === true);
      if (weak) return leave("weak");
    }
    take(boxes !== null);
    // A light from before the last save goes on being shown while the new one is worked out: only the last asked for is spoken of.
    if (held.address === asked) tell(boxes ? "on" : "other");
  }

  /** The room has its ordinary look again, and the graphics card gets back what this one took of it. */
  function leave(why: LightState) {
    held?.photo.dispose();
    held = null;
    cut?.dispose();
    cut = null;
    room.labelled(null);
    take(false);
    tell(why);
  }

  async function fetched(url: string, felt: Felt, late: () => boolean): Promise<Held | null> {
    const [code, solid, map, look] = await drawing();
    if (late()) return null;
    let go = () => {};
    const first = leading() ? Promise.race([room.first, new Promise<void>((yes) => (go = yes))]) : room.first;
    const photo = code.createPhoto(renderer, { materials: new URL(PHOTO_BASE, document.baseURI).href, light: url, felt, options: room.options, sharp: room.sharp, phone, calm: room.calm, moves: room.moves, changed: room.changed, first, leads: leading, garden: look.glazed(room.options) ? room.garden : null, again: on });
    coming = photo;
    const fits = ({ plan, shown }: PhotoParts) => {
      const things = solid.solidRoom(plan, shown, room.options);
      return photo.fits(map.litRoom(things)) ? things.works : null;
    };
    // Before its long programs are begun it is found out whether the light is this room's, and whether the look can be there soon: where not, the ordinary one goes first after all.
    if (leading()) {
      const told = ([, quick]: [unknown, boolean]) => {
        if (late() || !leading()) return;
        const parts = room.parts(), planting = room.planting();
        if (!quick || !parts || photo.waits()) leads = 0;
        else if (!planting) void (fits(parts) ? go() : (leads = 0));
        else {
          // Until its garden is there a window is a wall, and nothing can be said of the light yet. It is hardly ever another room's, and the programs are what takes long.
          go();
          void planting.then(() => told([null, true]));
        }
      };
      Promise.all([photo.known, photo.quick]).then(told).catch(() => void (leads = 0));
      void photo.linked.then(() => leading() && !late() && (leads = performance.now() + PHOTO_WAIT));
    }
    // Nobody is kept at the door for what will not be there soon.
    const quickly = (quick: boolean) => {
      if (quick || late()) return;
      slow = true;
      room.settled();
    };
    photo.quick.then(quickly, () => undefined);
    try {
      let seen = changes;
      await Promise.all([photo.ready, photo.wear(room.options, customising), labelsCome(room.fonts.body, said()), room.planting()]);
      // The owner may be at the dimmers while it comes, or lay another floor.
      while (!late() && seen !== changes) {
        seen = changes;
        await Promise.all([photo.wear(room.options, customising), photo.paint(room.options)]);
      }
      // Its words may not have been known as it was asked for.
      await labelsCome(room.fonts.body, said());
      if (late()) throw new Error("Another light was asked for");
    } catch (error) {
      photo.dispose();
      throw error;
    } finally {
      if (coming === photo) coming = null;
    }
    return { address: url, photo, fits };
  }

  /**
   * Gives the room its light (the address its files lie at), or takes it away. A light is worked out for minutes after its owner saved the
   * room: until the last of its files is there the room goes on as it is (`waiting`), and may be given the same light again to look anew.
   * `anyDevice`: whoever sets the room up wants to see what they chose, however slowly it is drawn here.
   */
  function light(url: string | null, anyDevice = false) {
    if (anyDevice) weak = false;
    if (url === asked && state !== "waiting" && state !== "failed" && state !== "weak") return;
    asked = url;
    turn += 1;
    coming?.dispose();
    const mine = turn;
    const late = () => mine !== turn;
    if (!url) return leave("off");
    if (weak === null && room.options.quality === "auto") {
      card ??= hasCard(renderer);
      if (card === false) weak = true;
    }
    if (weak) return leave("weak");
    if (state === "off") due = true;
    // Where the card is known to be quick enough, and the browser can say when a program is done, nothing keeps the look from being the first the visitor sees.
    leads = due && card === true && room.fresh() && renderer.extensions.has("KHR_parallel_shader_compile") ? performance.now() + PHOTO_WAIT : 0;
    void (async () => {
      // It comes beside the light's own note, not after it: a visitor waits at the door until both are here.
      void drawing().catch(() => null);
      const there = await fileOf(`${url}/done.json`)
        .then((answer) => (answer.ok ? (answer.json() as Promise<{ felt?: Felt }>) : null))
        .catch(() => null);
      if (late()) return;
      if (!there) return tell("waiting");
      tell("coming");
      try {
        const next = await fetched(url, there.felt ?? {}, late);
        if (!next) return;
        held?.photo.dispose();
        held = next;
        hung();
      } catch (error) {
        if (late()) return;
        console.error("The room's light did not come:", error);
        tell("failed");
      }
    })();
  }

  /** Every work's picture as the room holds it now. */
  function pictures(photo: Photo) {
    room.parts()!.shown.forEach((work, i) => {
      const picture = room.pictures.get(work.key);
      photo.picture(i, picture && picture.shown >= 0 ? picture.material.map : null);
    });
  }

  function marked(camera: THREE.PerspectiveCamera) {
    if (!room.ring.visible) return;
    room.ring.updateMatrix();
    ring.matrix.copy(room.ring.matrix);
    ring.matrixWorldNeedsUpdate = true;
    const clears = renderer.autoClear;
    renderer.autoClear = false;
    renderer.setRenderTarget(null);
    renderer.clearDepth();
    renderer.render(over, camera);
    renderer.autoClear = clears;
  }

  return {
    light,
    hung,
    /** Whether the photoreal look draws the room now. */
    on: () => on,
    /** Whether it will not draw the room for now: its light is still being made, is another room's or did not come, or this device is too weak for it. */
    aside: () => !on && state !== "off" && state !== "coming",
    /** Whether it is still not known if the light the room opened with is there. */
    due: () => due,
    /** Whether the door stays shut for it. */
    awaited: () => due && !slow,
    /** Whether the room waits for this look alone, and nothing is made for the ordinary one meanwhile. */
    leads: leading,
    /** Whether it did, though its time may be over by now: then the ordinary one is being made as well, and the visitor sees whichever comes first. */
    led: () => leads > 0,
    /** Whether programs of the look are still being made: before it is on, and then those for what the room mirrors and for its pictures at rest. */
    making: () => due || state === "coming" || (on && held!.photo.making()),
    /**
     * Whether it draws the room, or may soon. `windows`: whether the room has all its glass by now. Until it has a garden its windows are walls, and its light seems another room's: that is not known before.
     */
    comes: (windows: boolean) => due || on || state === "coming" || (state === "other" && !windows),
    /** The paints or the lamps have changed. `lamps`: only those. */
    changed(lamps: boolean, dragged: boolean) {
      customising ||= dragged;
      changes += 1;
      if (!held) return;
      if (!lamps) void held.photo.paint(room.options);
      void held.photo.wear(room.options, customising);
    },
    /** One picture on the move, as sharp as the walk's pace has it. */
    move(camera: THREE.PerspectiveCamera, open: number, pace: { share: number; thrift: boolean }) {
      const { photo } = held!;
      pictures(photo);
      photo.move(camera, open, pace);
      marked(camera);
    },
    /** The photoreal look comes in softly over a picture of what was on show before. */
    over: (picture: THREE.Texture, camera: THREE.PerspectiveCamera) => held!.photo.over(picture, camera),
    /** Whether the visitor sees just what the last picture shows. */
    still(camera: THREE.PerspectiveCamera, open: number) {
      const { photo } = held!;
      pictures(photo);
      return photo.still(camera, open);
    },
    /** One more picture into the one at rest; false once it is finished. */
    rest(camera: THREE.PerspectiveCamera) {
      const more = held!.photo.rest(camera);
      marked(camera);
      return more;
    },
    /** How long the next one may wait, in milliseconds. */
    wait: () => held!.photo.wait(onBattery()),
    /** In how many milliseconds a finished picture is to be shown again, for what goes on moving behind the glass; 0: nothing does, and nothing is drawn any more. */
    lives: (camera: THREE.PerspectiveCamera) => held?.photo.lives(camera, onBattery()) ?? 0,
    enough: (count: number) => held?.photo.enough(count),
    /** The ordinary look alone takes so long here that nobody could walk through this one: it is not even made, nor tried, which would hold the page up for seconds. Where there is a graphics card that is not believed. */
    hopeless() {
      if (weak !== null || card === true) return;
      weak = true;
      if (!asked) return;
      turn += 1;
      coming?.dispose();
      leave("weak");
    },
    /** "Auto" has just timed the look as it is drawn now. `quick`: with so much to spare that what the room mirrors will not make it too slow, and nobody has to stand still for that to be timed. */
    timed(quick: boolean) {
      if (held && (quick || held.photo.state().mirrored === 1)) timed = held.photo;
    },
    /** Whether all that the room mirrors is in the look, which takes longer to draw with it, and it is still to be timed so. Not beside its longest programs: they are made by the same processors, and a picture that took longer for that would have the room less sharp at rest for the whole visit. */
    untimed: () => on && held!.photo !== timed && held!.photo.state().mirrored === 1 && !held!.photo.making(),
    dirty: () => held?.photo.dirty(),
    state: () => (on && held ? held.photo.state() : null),
    dispose() {
      turn += 1;
      on = false;
      coming?.dispose();
      held?.photo.dispose();
      held = null;
      cut?.dispose();
    },
  };
}
