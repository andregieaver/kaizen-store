/**
 * A press on a box or a round choice that comes before the page's scripts have taken it over (14 December 2026).
 *
 * The page is drawn on the server and shown before React has taken its parts over (hydration), part by part as each part's code
 * arrives. A checkbox or radio pressed before React has its part changes in the page, but React never hears of it: with no part to
 * give the press to, React drops it and does not replay it (React 19.3, `dispatchEvent`), and when it takes the part over it keeps the
 * box as it finds it and starts its own record from there (`initInput`, `track`). So the screen shows the choice while the page's
 * state holds the old one, and pressing the shown choice again changes nothing (main's run 49291812622: "Only some countries" shown
 * chosen, the countries' boxes never drawn; on a store, a gift box ticked without its message fields).
 *
 * Two parts, drawn by `EarlyPresses` (`src/components/early-presses.tsx`):
 * - The first script (`earlyPressScript()`), a few hundred bytes in the document's `<head>`, listens for presses on the window,
 *   before React's own listeners on the document. A press on a server-drawn box React does not have yet (a person's, the one a label
 *   hands on, or one from code) is kept from React (the box still changes in the page, as pressed) and put on a list on `window`. The
 *   replay's own press comes once React has the box, so it passes.
 * - The replay (`replayEarlyPresses()` in `early-press-replay.ts`) works the list: once React can take a press on a box (it has the
 *   box, and a probing `auxclick` gets past React's listener, which stops events for a part still waiting), the box is put back to
 *   what React holds and pressed again for React to hear, from the list's record of what the press made it (React may have drawn the
 *   part again since). Nothing is sent to a box React does not have yet (`reaches` says why). It is loaded only once a press is kept
 *   (`replayOnFirstPress()`): most visits press nothing that early, and the pages' first scripts carry only what wakes it.
 *
 * A dropdown's box (`DROPDOWN_BOX`, the store's `Dropdown`) tapped before React has it shows nothing at all; such a tap, or one on
 * what is inside the box, is kept as one on the box, and the replay opens it once React has it (D996).
 *
 * A form sent before React has it (its Send pressed, or Enter in a field, D1006) is kept too. Its sending is the page's scripts' job
 * (`onSubmit`), so it has no `action`; the browser's own sending would ask for the page again with every answer in its address (a
 * visitor's name, email and message in the server's logs and the browser's history) and the answers would be gone. The first script
 * stops that sending, and the replay sends the form again once React has it and draws its fields with what is in them (the words typed
 * that early are taken in, `typed-early.ts`): as the person meant, and only once however often they pressed. A form with an `action`
 * or a `method` (a server action, a search the browser sends, a dialog's) goes as the browser sends it.
 *
 * A box pressed back to where it was is not pressed again. Boxes React never draws (HTML a part gives as it is,
 * `dangerouslySetInnerHTML`; boxes other code makes after the page was read) are left alone, and a press still kept after a minute
 * is let go as it stands.
 */

/** The name on `window` of the first script's list of kept presses. */
export const EARLY_PRESSES = "__kaizenEarlyPresses";

/** A dropdown's box (the store's `Dropdown`, a select-only combobox): a press on it, or on what is inside it, is kept as one on the box. */
export const DROPDOWN_BOX = "div[role=combobox]";

/**
 * A press the first script kept: the box, when (`Date.now()`), and what it made the box (`checked`; none for a dropdown's box). For a
 * form sent, the form and the button that sent it (`submitter`; none for Enter in a field where the form has no Send). Short names:
 * the first script writes them.
 */
export type EarlyPress = { t: HTMLElement; a: number; c?: boolean; s?: HTMLElement | null };

/**
 * The first script, in every document of a store, so it is written short: `o(node, prefix)` is the value of the node's key that
 * starts with the prefix (React writes `__reactFiber$…` and `__reactProps$…` on each element it has; `for…in` comes to an element's
 * own keys before its prototype's); `s` is every input and form in the document as it was read (`DOMContentLoaded`), so a box or form
 * other code makes later is not kept. `g(element)` says whether its press is let by: when React has it, when it was not in the page
 * as read, or when the nearest element React has gives its inside as HTML. Drawn twice, it listens once.
 */
export function earlyPressScript(): string {
  return `(function(d,b,q,s){if(window.${EARLY_PRESSES})return;q=window.${EARLY_PRESSES}=[];function o(n,p,k){for(k in n)if(!k.indexOf(p))return n[k]}function g(t,n,p){if(o(t,"__reactFiber$")||s&&!s.has(t))return 1;n=t;while((n=n.parentNode)&&n.nodeType==1)if(p=o(n,"__reactProps$"))return p.dangerouslySetInnerHTML}d.addEventListener("DOMContentLoaded",function(){s=new WeakSet(d.querySelectorAll("input,form,"+b))});addEventListener("click",function(e){var t=e.target,n=t.closest&&t.closest(b);if(n)t=n;else if(t.tagName!="INPUT"||t.type!="checkbox"&&t.type!="radio")return;if(g(t))return;e.stopImmediatePropagation();q.push({t:t,a:Date.now(),c:t.checked})},!0);addEventListener("submit",function(e){var t=e.target;if(t.hasAttribute("action")||t.hasAttribute("method")||g(t))return;e.preventDefault();e.stopImmediatePropagation();q.push({t:t,a:Date.now(),s:e.submitter})},!0)})(document,"${DROPDOWN_BOX}");`;
}

/** The replay's module, as `import()` gives it. */
type Replay = { replayEarlyPresses: (kept: EarlyPress[]) => unknown };

/** The first script's list, marked once a part has set the replay to wake at its first press. */
type Kept = EarlyPress[] & { woken?: true };

declare global {
  interface Window {
    /** The first script's list of kept presses (`earlyPressScript()`), where it ran. */
    [EARLY_PRESSES]?: Kept;
  }
}

/**
 * Sets the replay to start once the first script has kept a press: at once when it already holds one, else at its first (its `push`
 * is taken over until then). The replay is loaded only then. The first part that draws a box does this, once per document: it is
 * never undone, as a box drawn in the browser is React's from the start and never kept. Does nothing where the first script did not
 * run (a page drawn in the browser alone).
 */
export function replayOnFirstPress(load: () => Promise<Replay>): void {
  const kept = window[EARLY_PRESSES];
  if (!kept || kept.woken) return;
  kept.woken = true;
  const push = kept.push;
  // A replay that cannot be loaded leaves every kept press as it was pressed, unheard, as one kept past its minute is.
  const start = () => {
    kept.push = push;
    load().then(({ replayEarlyPresses }) => replayEarlyPresses(kept), () => {});
  };
  if (kept.length > 0) start();
  else
    kept.push = (...presses: EarlyPress[]) => {
      const length = push.apply(kept, presses);
      start();
      return length;
    };
}
