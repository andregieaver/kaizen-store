// What of a room's programs is there by now (D1080), and when the next are begun. They are made in lots (photo-kinds.ts): first those the photoreal look comes on with, then those that say on a walk what is
// mirrored, and last those of a picture at rest. One short program more draws what falls straight on everything, for whatever a ray meets (glsl/falls.ts).

interface Kits<Kind> {
  made(kind: Kind, lot: number): Promise<boolean>;
  wants(kind: Kind): boolean;
}
/** The lot of that one program. */
export const STRUCK = 3;
/** Where the first lot was there within so many milliseconds the browser mostly has them all from an earlier visit, and the next lot is there in a moment. */
const KNOWN = 4000;

/** `tells`: the browser can say when a program is done. `changed`: there is something new to draw, and nothing in the room may move. */
export function roomLots<Kind>(kits: Kits<Kind>, first: Kind, { tells, changed }: { tells: boolean; changed: () => void }) {
  let kind = first;
  let there = 0; // the last lot that is there
  let can = 2; // the last there can be: fewer where the graphics card refuses one
  let asked: Promise<boolean> | null = null; // the next one
  let struck = false; // the program of what falls straight is there
  let rest: number | null = null; // how many pictures one at rest is made of; not known before one of a walk was timed

  function strikes(): Promise<boolean> {
    const now = kind, coming = kits.made(now, STRUCK);
    const come = (made: boolean) => {
      if (!made || now !== kind || struck) return;
      struck = true;
      changed();
    };
    if (!struck) coming.then(come, () => undefined);
    return coming;
  }
  /**
   * The programs of a picture at rest come right behind the walk's: the first is begun once a maker has nothing left to do for the walk, and not only when all of those are there. But not on a device that will
   * draw no such picture. Nor where the browser cannot say when a program is done (Firefox): there the page stands still for each, one after the other, and what the room mirrors would wait for these.
   */
  function behind() {
    if (tells && rest && (there > 0 || asked)) kits.made(kind, 2).catch(() => undefined);
  }

  /** For a room that is not shown before it mirrors all it is to: done once the walk's are there, and an error where one is refused. */
  async function walks() {
    const now = kind, all = await Promise.all([STRUCK, 1].map((lot) => kits.made(now, lot)));
    if (now !== kind || !all.every(Boolean)) return;
    struck = true;
    there = Math.max(there, 1);
  }

  return {
    /** The last lot that is there. */
    there: () => there,
    /** Whether what falls straight can be drawn for the room as it is. */
    struck: () => struck,
    /** Whether such a lot is there. It is begun when it is first asked for. */
    has(lot: number): boolean {
      if (there >= lot) return true;
      if (lot > can || !kits.wants(kind)) return false; // another floor is on its way, and would have it refused
      // The short program goes before the walk's long ones, so that what it draws is there with them. Without that all a ray meets would be dark: it belongs to them.
      const sheet = lot === 1 ? strikes() : true;
      const coming = kits.made(kind, lot);
      if (coming === asked) return false;
      asked = coming;
      if (lot === 1) behind();
      const come = (all: boolean[]) => {
        if (coming !== asked) return;
        if (!all.every(Boolean)) asked = null; // nobody wanted it for a while: it can be asked for again
        else {
          there = lot;
          changed();
        }
      };
      Promise.all([coming, sheet]).then(come, () => {
        if (coming === asked) can = lot - 1;
      });
      return false;
    },
    walks,
    /**
     * Done once the look may come on (`look`: its first lot): at once where that took long. On a later visit it waits for the walk's as well, for half as long again at most. Or the room would come without what
     * it mirrors, get that a second later, and be timed twice, and its first picture at rest would wait for all of it. True where the walk's are there with it.
     */
    async comes(look: Promise<unknown>): Promise<boolean> {
      const from = performance.now();
      await look;
      const took = performance.now() - from;
      if (took < KNOWN) await Promise.race([walks().catch(() => undefined), new Promise((go) => setTimeout(go, took / 2))]);
      // Then nothing is left to make, and those of a picture at rest need not wait until a walk was timed: the browser does not always keep the longest of them.
      if (there > 0 && tells && rest === null) kits.made(kind, 2).catch(() => undefined);
      return there > 0;
    },
    /** How many pictures one at rest is made of on this device, once that is known. */
    rests(pictures: number) {
      rest = pictures;
      behind();
    },
    /** The room is of another kind from now on, whose programs are there up to this lot: with the walk's that for what falls straight. */
    turns(next: Kind, lot: 0 | 1) {
      kind = next;
      there = lot;
      can = 2;
      asked = null;
      struck = lot > 0;
    },
    /** Whether something is still to come. What the graphics card has refused is not. */
    making: () => there < Math.min(can, rest === 0 ? 1 : 2),
  };
}
