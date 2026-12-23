// The graphics card's programs, made beside the page (D1080). The browser hands each one to makers of its own, who work beside the page and
// take seconds over a long one. But whatever the page then asks of that program, or draws with it, makes the page stand still until it is
// done. So here programs are begun, looked after from time to time, and spoken of only once they are done.

import * as THREE from "three";

/** What three.js keeps of a program, as far as it is asked for here. */
interface Program { program: WebGLProgram; isReady(): boolean; getUniforms(): unknown; getAttributes(): unknown }
/** What is needed of three.js's renderer. */
export type Maker = Pick<THREE.WebGLRenderer, "compile" | "extensions" | "getContext"> & { properties: { get(material: THREE.Material): unknown } };

/** Milliseconds between two looks at what is in the making. */
const LOOK = 20;
/** A browser that cannot say when a program is done (Firefox) is given the next so many milliseconds after the last: in between it draws the room. */
const BREATH = 120;
/**
 * How many programs may be in the making at once, by the computer's processors. A browser has one maker fewer than those, and three at least:
 * so one is always free for a program the room needs at once, which would else wait for a long one to be done.
 */
export const handsFor = (processors: number): number => Math.min(4, Math.max(2, processors - 2));

interface Job { material: THREE.Material; wanted: () => boolean; done: () => boolean; end: (made: boolean | Error) => void }

/** Makes programs beside the page, in the order they are asked for. */
export function programsOf(renderer: Maker, processors = navigator.hardwareConcurrency || 4) {
  const gl = renderer.getContext() as WebGL2RenderingContext;
  const tells = renderer.extensions.has("KHR_parallel_shader_compile");
  const hands = tells ? handsFor(processors) : 1;
  const camera = new THREE.Camera();
  const shape = new THREE.BufferGeometry();
  const waiting: Job[] = [];
  let making: Job[] = [];
  let timer: ReturnType<typeof setTimeout> | undefined;
  let gone = false;
  const programOf = (material: THREE.Material) => (renderer.properties.get(material) as { currentProgram: Program }).currentProgram;

  /** Where one program cannot be asked after, all that the graphics card was given until now can. */
  function fence(): () => boolean {
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    return () => {
      if (sync && gl.getSyncParameter(sync, gl.SYNC_STATUS) !== gl.SIGNALED) return false;
      gl.deleteSync(sync);
      return true;
    };
  }
  function begin(job: Job) {
    renderer.compile(new THREE.Mesh(shape, job.material), camera);
    const program = programOf(job.material);
    job.done = tells ? () => program.isReady() : fence();
    making.push(job);
  }
  function finish({ material, end }: Job) {
    const program = programOf(material);
    if (!gl.getProgramParameter(program.program, gl.LINK_STATUS)) return end(new Error(`The graphics card cannot have this program: ${gl.getProgramInfoLog(program.program)}`));
    // Asked now, so that the first picture drawn with it has nothing left to ask.
    program.getUniforms();
    program.getAttributes();
    end(true);
  }
  function look() {
    timer = undefined;
    const done = making.filter((job) => job.done());
    making = making.filter((job) => !done.includes(job));
    done.forEach(finish);
    const breath = !tells && done.length > 0;
    while (!breath && making.length < hands && waiting.length > 0) {
      const job = waiting.shift()!;
      // What nobody wants any more is not begun. What is begun cannot be called back.
      if (job.wanted()) begin(job);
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
      return Promise.all(each).then((all) => all.every(Boolean));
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
 * The programs a room is drawn with, by its kind (what it is made of): those of a walk through it, and those of the pictures at rest. Each is
 * made once, and of several kinds only the one wanted last is gone on with. `parts`: one of everything that has a program of its own.
 */
export function kitsOf<Kind extends object>(programs: Pick<Programs, "make">, parts: (kind: Kind, still: boolean) => THREE.Material[]) {
  const nameOf = (kind: Kind) => JSON.stringify(kind);
  const held = new Map<string, Promise<boolean>>();
  let wanted = "";
  return {
    /** This is the kind of room that counts from now on. */
    want(kind: Kind) {
      wanted = nameOf(kind);
    },
    /** Done once they are made. False where another kind was wanted before they were: then they can be asked for again. */
    made(kind: Kind, still: boolean): Promise<boolean> {
      const name = `${nameOf(kind)} ${still}`;
      const there = held.get(name);
      if (there) return there;
      const coming = programs.make(parts(kind, still), () => wanted === nameOf(kind));
      held.set(name, coming);
      coming.then((all) => all || held.delete(name), (error) => console.error("The room cannot be drawn so:", error));
      return coming;
    },
  };
}
