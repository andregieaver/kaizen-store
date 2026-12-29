// The graphics card's programs, made beside the page (D1080). The browser hands each one to makers of its own, who work beside the page and
// take seconds over a long one. But whatever the page then asks of that program, or draws with it, makes the page stand still until it is
// done. So here programs are begun, looked after from time to time, and spoken of only once they are done.

import * as THREE from "three";

/** What three.js keeps of a program, as far as it is asked for here: `program` is gone once nothing is drawn with it any more. */
interface Program { program: WebGLProgram | undefined; isReady(): boolean; getUniforms(): unknown; getAttributes(): unknown }
/** What is needed of three.js's renderer. */
export type Maker = Pick<THREE.WebGLRenderer, "compile" | "extensions" | "getContext"> & { properties: { get(material: THREE.Material): unknown } };
/** Whether the browser can say when a program is done. */
export const tells = (renderer: Pick<Maker, "extensions">) => renderer.extensions.has("KHR_parallel_shader_compile");

/** Milliseconds between two looks at what is in the making. */
const LOOK = 20;
/** A browser that cannot say when a program is done (Firefox) is given the next so many milliseconds after the last: in between it draws the room. */
const BREATH = 120;
/**
 * How many programs may be in the making at once, by the computer's processors. A browser has one maker fewer than those, and three at least:
 * so one is always free for a program the room needs at once, which would else wait for a long one to be done.
 */
export const handsFor = (processors: number): number => Math.min(4, Math.max(2, processors - 2));

/** Where one program cannot be asked after, all that the graphics card was given until now can. A card that was taken back answers nothing more, and is not waited for. */
export function fence(renderer: Maker): () => boolean {
  const gl = renderer.getContext() as WebGL2RenderingContext;
  let sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
  gl.flush();
  return () => {
    if (sync && !gl.isContextLost() && gl.getSyncParameter(sync, gl.SYNC_STATUS) !== gl.SIGNALED) return false;
    gl.deleteSync(sync);
    sync = null;
    return true;
  };
}
/** Why the graphics card cannot have a program that is done, or null where it has it. */
function refused(renderer: Maker, program: WebGLProgram): string | null {
  const gl = renderer.getContext();
  return gl.isContextLost() || gl.getProgramParameter(program, gl.LINK_STATUS) ? null : `The graphics card cannot have this program: ${gl.getProgramInfoLog(program)}`;
}

/** What is to be drawn: a thing, where it stands (its lights and its air), and the picture it is drawn into; none is the screen. */
export interface Drawing { thing: THREE.Object3D; place: THREE.Object3D; into: THREE.WebGLRenderTarget | null }
/**
 * Begins, all at once, every program the ordinary look is still to draw these with, and answers whether they can be drawn without waiting. A
 * thing takes one program on the screen and another in a picture. What the graphics card has no program for is said once and left out: the
 * rest of the room is drawn, and not with an error in every picture.
 */
export function begun(renderer: Maker & Pick<THREE.WebGLRenderer, "getRenderTarget" | "setRenderTarget">, camera: THREE.Camera, drawings: Iterable<Drawing>): () => boolean {
  const was = renderer.getRenderTarget();
  const programs = new Map<Program, THREE.Material[]>();
  for (const { thing, place, into } of drawings) {
    renderer.setRenderTarget(into);
    for (const material of renderer.compile(thing, camera, place as THREE.Scene)) (renderer.properties.get(material) as { programs: Map<string, Program> }).programs.forEach((one) => programs.set(one, [...(programs.get(one) ?? []), material]));
  }
  renderer.setRenderTarget(was);
  const passed = tells(renderer) ? () => true : fence(renderer);
  const lost = () => renderer.getContext().isContextLost();
  return () => {
    if (!passed()) return false;
    for (const [one, materials] of programs) {
      if (one.program && !lost() && !one.isReady()) return false;
      const wrong = one.program && materials.some((material) => material.visible) && refused(renderer, one.program);
      if (wrong) console.error(wrong);
      if (wrong) materials.forEach((material) => (material.visible = false));
      programs.delete(one);
    }
    return true;
  };
}

interface Job { material: THREE.Material; wanted: () => boolean; done: () => boolean; end: (made: boolean | Error) => void }

/** Makes programs beside the page, in the order they are asked for. `hurries`: nobody sees the room yet, so no maker is kept free for it, and they get all there is to make at once. */
export function programsOf(renderer: Maker, processors = navigator.hardwareConcurrency || 4, hurries = () => false) {
  const telling = tells(renderer);
  const hands = () => (!telling ? 1 : hurries() ? Infinity : handsFor(processors));
  const camera = new THREE.Camera();
  const shape = new THREE.BufferGeometry();
  const waiting: Job[] = [];
  let making: Job[] = [];
  let timer: ReturnType<typeof setTimeout> | undefined;
  let gone = false;
  const programOf = (material: THREE.Material) => (renderer.properties.get(material) as { currentProgram: Program | undefined }).currentProgram;

  function begin(job: Job) {
    renderer.compile(new THREE.Mesh(shape, job.material), camera);
    const program = programOf(job.material)!;
    // One whose material was thrown away meanwhile is never said to be ready.
    job.done = telling ? () => !program.program || program.isReady() : fence(renderer);
    making.push(job);
  }
  function finish({ material, end }: Job) {
    const program = programOf(material);
    if (!program?.program) return end(false);
    const wrong = refused(renderer, program.program);
    if (wrong) return end(new Error(wrong));
    // Asked now, so that the first picture drawn with it has nothing left to ask.
    program.getUniforms();
    program.getAttributes();
    end(true);
  }
  /** What goes wrong with one is told to whoever waits for it, and the others go on: thrown out of here, it would leave all of them waiting for ever, without a word. */
  function tried(job: Job, step: (job: Job) => void) {
    try {
      step(job);
    } catch (error) {
      job.end(error instanceof Error ? error : new Error(String(error)));
    }
  }
  function look() {
    timer = undefined;
    const done = making.filter((job) => job.done());
    making = making.filter((job) => !done.includes(job));
    done.forEach((job) => tried(job, finish));
    const breath = !telling && done.length > 0;
    while (!breath && making.length < hands() && waiting.length > 0) {
      const job = waiting.shift()!;
      // What nobody wants any more is not begun. What is begun cannot be called back.
      if (job.wanted()) tried(job, begin);
      else job.end(false);
    }
    if (!gone && making.length + waiting.length > 0) timer = setTimeout(look, breath ? BREATH : LOOK);
  }

  return {
    /** Makes what these are drawn with. False where some of it was no longer wanted when its turn came; an error where the graphics card cannot have it. */
    make(materials: readonly THREE.Material[], wanted: () => boolean = () => true): Promise<boolean> {
      const each = materials.map(
        (material) =>
          new Promise<boolean>((made, failed) => {
            if (gone) made(false);
            else waiting.push({ material, wanted, done: () => false, end: (how) => (how instanceof Error ? failed(how) : made(how)) });
          }),
      );
      if (!timer && !gone) look();
      // The first that is refused says so for them all, though others are still in the making: whoever wants them after all can ask again at once.
      const refusal = new Promise<boolean>((tell, fail) => each.forEach((one) => one.then((made) => made || tell(false), fail)));
      return Promise.race([refusal, Promise.all(each).then((all) => all.every(Boolean))]);
    },
    /** What is asked for and not there yet will never be. */
    dispose() {
      gone = true;
      clearTimeout(timer);
      for (const job of [...making.splice(0), ...waiting.splice(0)]) job.end(false);
    },
  };
}
export type Programs = ReturnType<typeof programsOf>;

/**
 * The programs a room is drawn with, by its kind (what it is made of) and in lots: those it needs at once, and those that can come later. Each
 * is made once, and of several kinds only the one wanted last is gone on with. `parts`: one of everything in a lot that has a program of its own.
 * `use`: what is still done with each of them, one after the other, before its lot counts as made.
 */
export function kitsOf<Kind extends object>(programs: Pick<Programs, "make">, parts: (kind: Kind, lot: number) => THREE.Material[], use: (material: THREE.Material, lot: number) => Promise<void> = async () => undefined) {
  const nameOf = (kind: Kind) => JSON.stringify(kind);
  const held = new Map<string, Promise<boolean>>();
  let wanted = "";
  return {
    /** This is the kind of room that counts from now on. */
    want(kind: Kind) {
      wanted = nameOf(kind);
    },
    wants: (kind: Kind) => wanted === nameOf(kind),
    /** Done once they are made. False where another kind was wanted before they were: then they can be asked for again. */
    made(kind: Kind, lot: number): Promise<boolean> {
      const name = `${nameOf(kind)} ${lot}`;
      const there = held.get(name);
      if (there) return there;
      const all = parts(kind, lot), wants = () => wanted === nameOf(kind);
      // To use a program for the first time takes one of the browser's makers too. With all of them at the long ones by then, the look had to wait for those: for fourteen seconds, in a passage lined with
      // lacquer. So until its first lot is used one of the walk's is made beside it, the last, which is mostly the longest, and no more.
      const before = lot === 1 || lot === 2 ? held.get(`${nameOf(kind)} 0`) : undefined, beside = lot === 1 ? all.length - 1 : all.length;
      const parted = before && [programs.make(all.slice(beside), wants), before.then(() => programs.make(all.slice(0, beside), wants))];
      const coming = (parted ? Promise.all(parted).then((made) => made.every(Boolean)) : programs.make(all, wants)).then(async (made) => {
        for (const one of made ? all : []) await use(one, lot);
        return made;
      });
      held.set(name, coming);
      coming.then((made) => made || held.delete(name), (error) => console.error("The room cannot be drawn so:", error));
      return coming;
    },
  };
}
