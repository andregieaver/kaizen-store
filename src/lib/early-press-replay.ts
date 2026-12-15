import type { EarlyPress } from "./early-press";

/**
 * The replay of presses the first script kept (`early-press.ts` says why and how), loaded by `replayOnFirstPress()` only once a
 * press is kept. It imports nothing from `early-press.ts` but its type, so the first script's text stays out of the browser's
 * scripts (the component that draws it asks for it on the server alone).
 */

/** How long a press is kept for its part to arrive, in milliseconds; after that it stays as it was pressed, unheard. */
export const EARLY_PRESS_KEEP_MS = 60_000;

const FIBER = "__reactFiber$";
const PROPS = "__reactProps$";

/** The value of the node's own key that starts with the prefix. */
function own(node: object, prefix: string): unknown {
  for (const key of Object.keys(node)) if (key.startsWith(prefix)) return (node as Record<string, unknown>)[key];
  return undefined;
}

/** Whether the box is in HTML that React gives as it is (`dangerouslySetInnerHTML`): React never takes such a box over. */
function given(box: Element): boolean {
  for (let node = box.parentNode; node && node.nodeType === 1; node = node.parentNode) {
    const props = own(node, PROPS) as { dangerouslySetInnerHTML?: unknown } | undefined;
    if (props) return Boolean(props.dangerouslySetInnerHTML);
  }
  return false;
}

/**
 * Whether an event for the box gets past React's listener, which stops it while the box's part still waits. An `auxclick`: nothing on
 * a box answers it. Sent only to a box React has: for one it does not, React's listener tries to take the part over at once, and a
 * part whose code is still coming is then drawn anew in the browser, the pressed box with it (the builder's countries did).
 */
function reaches(box: HTMLElement): boolean {
  let reached = false;
  const mark = () => {
    reached = true;
  };
  box.addEventListener("auxclick", mark);
  box.dispatchEvent(new MouseEvent("auxclick", { bubbles: true, button: 1 }));
  box.removeEventListener("auxclick", mark);
  return reached;
}

/** What React holds for the box: its `checked` when React controls it, else the state it was drawn with. */
function holds(box: HTMLInputElement): boolean {
  const props = own(box, PROPS) as { checked?: unknown } | undefined;
  return props && props.checked != null ? Boolean(props.checked) : box.defaultChecked;
}

/** The box and, for a radio, the rest of its group (same name, same form). */
function group(box: HTMLInputElement): HTMLInputElement[] {
  if (box.type !== "radio" || !box.name) return [box];
  return [...document.getElementsByName(box.name)].filter(
    (each): each is HTMLInputElement => (each as HTMLInputElement).type === "radio" && (each as HTMLInputElement).form === box.form,
  );
}

/**
 * Puts the box (a radio: its whole group) back to what React holds, then presses it, unless React already holds what the press made
 * it (a box pressed back, a radio React has chosen). What the press made it is the first script's record, not the page: React may have
 * drawn its part again since it took it over, setting each box back to what it holds. Setting `checked` goes through React's record of
 * the box, so React starts again from what it holds and hears the press as a change.
 *
 * A dropdown's box is opened, once, unless React has it open: nothing showed for a press before React had it, so each was one to open
 * it, and a person who pressed twice waiting for it meant it no less. A form is sent, once, however often it was sent before (D1006).
 */
function pressAgain(element: HTMLElement, pressed: boolean | undefined, by: HTMLElement | null | undefined) {
  if (element.tagName === "FORM") return send(element as HTMLFormElement, by);
  if (element.tagName !== "INPUT") {
    if (element.getAttribute("aria-expanded") !== "true") element.click();
    return;
  }
  const box = element as HTMLInputElement;
  if (pressed === holds(box)) return;
  const boxes = group(box);
  for (const each of boxes) each.checked = false;
  for (const each of boxes) if (holds(each)) each.checked = true;
  box.click();
}

/**
 * Whether every field of the form that React draws with a `value` shows that value: what was typed before React had the form is in
 * its state (`typed-early.ts`) and drawn again, so the form's own send sends it. A box and a round choice are the press replay's; a
 * list of choices (an array) is not compared. A form whose words React never takes in waits out its minute and is let go unsent:
 * sent with what React holds, its answers would not be the ones on screen.
 */
function settled(form: HTMLFormElement): boolean {
  for (const element of form.elements) {
    const field = element as HTMLInputElement;
    const value = (own(field, PROPS) as { value?: unknown } | undefined)?.value;
    if (field.type === "checkbox" || field.type === "radio" || value == null || typeof value === "object") continue;
    if (String(value) !== field.value) return false;
  }
  return true;
}

/** Sends the form as the person did: by the button they pressed when it is still the form's, else as Enter in a field does. */
function send(form: HTMLFormElement, by: HTMLElement | null | undefined) {
  const button = by?.isConnected && (by as HTMLButtonElement).form === form ? by : null;
  try {
    form.requestSubmit(button);
  } catch {
    // A press kept on something that is not one of the form's buttons any more.
    form.requestSubmit();
  }
}

/** Whether two boxes are radios of one group (same name, same form); a dropdown's box is in none. */
function sameGroup(one: HTMLElement, other: HTMLElement): boolean {
  const [a, b] = [one as HTMLInputElement, other as HTMLInputElement];
  return a.type === "radio" && b.type === "radio" && !!a.name && a.name === b.name && a.form === b.form;
}

/** Works the first script's list until it is empty, and again whenever a press is added (its `push` is taken over). Returns what stops it. */
export function replayEarlyPresses(kept: EarlyPress[]): () => void {
  const waiting = new Map<HTMLElement, { at: number; pressed: boolean | undefined; by: HTMLElement | null | undefined; next: number; wait: number }>();
  let timer: ReturnType<typeof setTimeout> | undefined;
  const look = () => {
    timer = undefined;
    // In the order pressed: a box's last press is what it was made, and a radio pressed later stands for its whole group.
    for (const { t, a, c, s } of kept.splice(0)) {
      for (const other of waiting.keys()) if (other !== t && sameGroup(other, t)) waiting.delete(other);
      const state = waiting.get(t);
      if (state) Object.assign(state, { pressed: c, by: s });
      else waiting.set(t, { at: a, pressed: c, by: s, next: 0, wait: 50 });
    }
    const now = Date.now();
    for (const [box, state] of waiting) {
      if (!box.isConnected || now - state.at > EARLY_PRESS_KEEP_MS) {
        waiting.delete(box);
      } else if (given(box)) {
        // React never has it: a box stays as pressed; a form goes as the browser would have sent it (the first script lets it by now).
        waiting.delete(box);
        if (box.tagName === "FORM") send(box as HTMLFormElement, state.by);
      } else if (own(box, FIBER) && now >= state.next) {
        // React has the box (until then it is left to take its parts over in its own order; `reaches` says why).
        if (reaches(box) && (box.tagName !== "FORM" || settled(box as HTMLFormElement))) {
          waiting.delete(box);
          pressAgain(box, state.pressed, state.by);
        } else {
          state.wait = Math.min(state.wait * 2, 1_000);
          state.next = now + state.wait;
        }
      }
    }
    if (waiting.size > 0) timer = setTimeout(look, 50);
  };
  const push = kept.push;
  kept.push = (...presses: EarlyPress[]) => {
    const length = push.apply(kept, presses);
    timer ??= setTimeout(look, 0);
    return length;
  };
  look();
  return () => {
    kept.push = push;
    clearTimeout(timer);
    timer = undefined;
  };
}
