// The works' pictures, loaded by nearness: each work's smallest picture first, then the size the visitor's distance asks for, three
// fetched at a time, and anything sharper than is wanted let go again, so thirty works never hold thirty full photographs.

import * as THREE from "three";

import type { Frame } from "./hanging";
import type { FetchJob, Picture, RoomWork, SurfaceKey } from "./options";
import { ROOF_PARS, ROOM_SEEN, WORK_PARS, WORK_PLACE, WORK_SURFACE } from "./shaders";

/** How many works the visitor is not at may be held at their sharpest beside the one they are at: a large file takes some 14 MB of the graphics card's memory. */
const SHARPEST = 3;
/** The works that take more dots on the screen (`wide`) than their middle size has, the largest first: those are worth their largest file. */
export function sharpest(wide: ReadonlyMap<Pick<RoomWork, "key" | "sizes">, number>, most = SHARPEST): string[] {
  return [...wide]
    .filter(([{ sizes }, dots]) => sizes.length > 2 && dots > 1.1 * sizes[1])
    .sort((a, b) => b[1] - a[1])
    .slice(0, most)
    .map(([{ key }]) => key);
}

/**
 * How far a picture is one that was painted, from 0 to 1, told by its dots (red, green, blue and one more, 0 to 255). In a photograph without
 * colours, a toned one too, and in an etching, every dot has the same hue: it is as flat as its paper, and gets no strokes of a brush.
 */
export function painted(dots: ArrayLike<number>): number {
  let all = 0, reds = 0, greens = 0, redder = 0, greener = 0;
  for (let i = 0; i < dots.length; i += 28) {
    const sum = dots[i] + dots[i + 1] + dots[i + 2];
    if (sum < 90) continue; // what is all but black has no hue to go by
    const [red, green] = [dots[i] / sum, dots[i + 1] / sum];
    all += sum;
    reds += sum * red;
    greens += sum * green;
    redder += sum * red * red;
    greener += sum * green * green;
  }
  if (all === 0) return 0;
  const apart = Math.sqrt(Math.max(0, redder / all - (reds / all) ** 2 + greener / all - (greens / all) ** 2));
  return Math.min(1, Math.max(0, (apart - 0.016) / 0.022));
}

// How such words begin, and how they end, in the languages of most stores here ("Leinwanddruck", "lerretstrykk"). No "impression": painters call their paintings that.
const BEGINS = "photo|foto|poster|plak[aá]t|affiche|juliste|valokuv|gicl[eé]e|litho|litogra|s[eé]rigra|estampe|stampa|tirage|aquatint|akvatint|etching|radier|etsning|woodcut|woodblock|holzschnitt|tresnitt|träsnitt|watercolo|aquarel|akvarel|akwarel|acquerel|acuarel|a[ck]r[yi]l(?:ic)?[ -]?glas|verre acryl";
const ENDS = "prints?|printed|drucke?|trykk|tryk|tryck|druk|tisk";
const FLAT = new RegExp(`(^|[^\\p{L}])(${BEGINS})|(${ENDS})($|[^\\p{L}])`, "iu");
/**
 * Whether a work's title or label says that it was printed, photographed or laid on thinly in water: then it gets no strokes of a brush, however many hues it has. Who
 * buys a print on canvas is not to be shown paint that lies thick.
 */
export const saysFlat = (words: readonly string[]): boolean => words.some((line) => FLAT.test(line));

const THICK = /(^|[^\p{L}])(oils?(?!\p{L}|[ -](?:rig|platform|field|tanker|well|lamp|drum|refiner))|acr[yií]l|akr[yi]l|tempera(?!t|ment|n)|huile|[oó]leo|olio(?!\p{L})|olej|ol[ji]e(?!\p{L})|ol[ji]e(?:m[aå]l|bil[dl]|f[aä]r[gv]|verf|schild|skis|stud)|olja|öljy|öl(?!\p{L})|öl(farb|gem|bild))/iu;
/** Whether they say that it was painted in oil or the like: then it has strokes and varnish though it be all in one hue. */
export const saysPainted = (words: readonly string[]): boolean => !saysFlat(words) && words.some((line) => THICK.test(line));
/**
 * Whether a framed work hangs behind a pane. As it suits the work: glass is for paper, and what is painted in oil hangs without it, as framers have it, but for one that lies on a card within a
 * mount. An owner can have every work behind glass, or none.
 */
export const behindGlass = (surface: SurfaceKey, frame: Pick<Frame, "bar" | "mat">, work: { bare: boolean; oil?: boolean }): boolean =>
  surface !== "canvas" && frame.bar > 0 && !work.bare && (surface === "glass" || frame.mat > 0 || !work.oil);
/** The ordinary look has one glass for a whole room: it lies over framed works unless the owner has none behind glass. A room that says nothing about it has one. */
export const glassInOrdinary = (surface: SurfaceKey, frame: Pick<Frame, "bar">): boolean => surface !== "canvas" && frame.bar > 0;

export function pictureLoader({
  pictures,
  uniforms,
  sharp,
  appeared,
  changed,
  firstDone,
}: {
  /** key -> a work's picture: the room keeps the list, and lets every picture go when it closes. */
  pictures: Map<string, Picture>;
  /** The uniforms a work's surface is drawn with, beside its own size. */
  uniforms: Record<string, THREE.IUniform>[];
  /** The finest filtering the graphics card offers. */
  sharp: number;
  /** A work has appeared on a wall: whatever mirrors the room shows it too. */
  appeared: () => void;
  /** What is drawn has changed. */
  changed: () => void;
  /** A work's smallest picture has come, or failed to. */
  firstDone: () => void;
}) {
  const fetching: FetchJob[] = [];
  let fetchingNow = 0;
  // A work hung without a frame has no lip to shade its edges and no glass over it, whatever the room gives the others: it is a canvas.
  const bare = { uLip: { value: new THREE.Vector4(1, 1, 1, 0) }, uGlass: { value: new THREE.Vector2(0, 0) }, uCanvas: { value: 1 } };
  // A work hangs with a white picture until its own is here: so it is drawn with one and the same program all along.
  const blank = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1);
  blank.needsUpdate = true;

  function pump() {
    while (fetchingNow < 3 && fetching.length > 0) {
      const job = fetching.shift()!;
      fetchingNow += 1;
      const image = new Image();
      image.decoding = "async";
      // A store's pictures are kept at another address than its pages: only a picture asked for like this may be drawn in 3D.
      image.crossOrigin = "anonymous";
      image.src = job.url;
      image
        .decode()
        .then(() => job.done(image))
        .catch(() => job.done(null))
        .finally(() => {
          fetchingNow -= 1;
          pump();
        });
    }
  }

  function pictureOf(work: RoomWork): Picture {
    let picture = pictures.get(work.key);
    if (!picture) {
      const material = new THREE.MeshBasicMaterial({ toneMapped: false, map: blank });
      const size = { value: new THREE.Vector2(work.width, work.height) };
      material.onBeforeCompile = (shader) => {
        Object.assign(shader.uniforms, ...uniforms, { uWorkSize: size }, work.bare ? bare : null);
        shader.vertexShader = shader.vertexShader
          .replace("#include <common>", "#include <common>\nvarying vec3 vWorkAt;\nvarying vec3 vWorkMiddle;\nvarying vec3 vWorkFace;\nvarying vec2 vWorkUv;\nvarying vec2 vWorkEdge;")
          .replace("#include <project_vertex>", `#include <project_vertex>\n${WORK_PLACE}`);
        shader.fragmentShader = shader.fragmentShader
          .replace("#include <common>", `#include <common>\n${ROOM_SEEN}\n${WORK_PARS}\n${ROOF_PARS}`)
          .replace("#include <opaque_fragment>", `${WORK_SURFACE}\n#include <opaque_fragment>`);
      };
      material.customProgramCacheKey = () => "a work's surface";
      picture = { work, material, textures: new Map(), loading: new Set(), want: 0, shown: -1, top: Math.max(0, work.sizes.length - 1) };
      pictures.set(work.key, picture);
    }
    return picture;
  }

  function show(picture: Picture) {
    let best = -1;
    if (picture.textures.has(picture.want)) {
      best = picture.want;
    } else if (picture.shown > picture.want && picture.textures.has(picture.shown)) {
      return; // stepping back: keep the sharper picture until the wanted size has arrived
    } else {
      for (let lower = picture.want - 1; lower >= 0; lower -= 1) {
        if (picture.textures.has(lower)) {
          best = lower;
          break;
        }
      }
    }
    if (best < 0 || best === picture.shown) return;
    picture.material.map = picture.textures.get(best)!;
    if (picture.shown < 0) appeared();
    picture.shown = best;
    // The smallest size is always kept; anything sharper than wanted is let go.
    for (const [held, texture] of picture.textures) {
      if (held > picture.want && held !== 0) {
        texture.dispose();
        picture.textures.delete(held);
      }
    }
    changed();
  }

  // A picture kept in one file only is far larger than the size asked for: it is drawn down to that size, so thirty works never hold
  // thirty full photographs.
  function fitted(image: HTMLImageElement, width: number): HTMLImageElement | HTMLCanvasElement {
    if (image.naturalWidth <= width * 1.25) return image;
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = Math.max(1, Math.round((image.naturalHeight / image.naturalWidth) * width));
    const pen = canvas.getContext("2d");
    if (!pen) return image;
    pen.imageSmoothingQuality = "high";
    pen.drawImage(image, 0, 0, canvas.width, canvas.height);
    return canvas;
  }

  function want(picture: Picture, asked: number) {
    const level = Math.min(asked, picture.top);
    picture.want = level;
    for (let step = 0; step <= level; step += 1) {
      if (step !== 0 && step !== level) continue; // the smallest, then straight to the size wanted
      if (picture.textures.has(step) || picture.loading.has(step)) continue;
      picture.loading.add(step);
      const sizes = picture.work.sizes;
      const width = sizes[Math.min(step, sizes.length - 1)];
      const url = picture.work.src(width);
      fetching.push({
        url,
        done: (image) => {
          picture.loading.delete(step);
          if (image) {
            // Where every size is the one file, a file no wider than was asked for is the sharpest there is: nothing sharper is fetched after it.
            if (step < sizes.length - 1 && picture.work.src(sizes[step + 1]) === url && image.naturalWidth <= width * 1.25) picture.top = Math.min(picture.top, step);
            const made = new THREE.Texture(fitted(image, width));
            made.colorSpace = THREE.SRGBColorSpace;
            made.anisotropy = Math.min(4, sharp);
            made.needsUpdate = true;
            picture.textures.set(step, made);
          }
          show(picture);
          if (step === 0) firstDone();
        },
      });
    }
    pump();
    show(picture);
  }

  return { pictureOf, want };
}
