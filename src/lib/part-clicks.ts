/**
 * What a click on a part does (D966, `PartClick`): the page's parts carry it as attributes (`partFx()`): `data-kz-do` (toggle, show,
 * hide, scroll, replay) and `data-kz-to` (the part's id, itself when left out). A part switched on carries `data-kz-on` (its look,
 * `stateRules()`; shown, when hidden until then, `data-kz-hide`); switching on a part of a group (`data-kz-group`) switches the others
 * off. One listener on the document for every part, fetched by the motion runtime (`initPage()`) only on pages with a click. A click on a link or a field
 * inside a part goes where it goes; a button's own link takes its click (and does not leave the page). The parts that switch another
 * say whether it is shown (`aria-expanded`), a part that switches itself whether it is on (`aria-pressed`).
 */

const TRIGGER = "[data-kz-do]";
const CONTROLS = "a[href],button,input,select,textarea,label,summary,[role=button],[tabindex]";

/** Whether an element is drawn: a page left by a link stays in the document, hidden, and may hold a part of the same id. */
const drawn = (el: Element) => el.getClientRects().length > 0;

/** The part a trigger acts on: itself, or the drawn part of that id (its parent drawn, as a hidden part itself is not). */
function targetOf(trigger: HTMLElement, root: ParentNode): HTMLElement | null {
  const id = trigger.dataset.kzTo;
  if (!id) return trigger;
  const all = [...root.querySelectorAll<HTMLElement>(`.kz-${CSS.escape(id)}`)];
  return all.find((el) => (el.parentElement ? drawn(el.parentElement) : true)) ?? all[0] ?? null;
}

const isOn = (el: HTMLElement) => el.hasAttribute("data-kz-on");

function switchOn(el: HTMLElement, root: ParentNode) {
  if (isOn(el)) return;
  const group = el.dataset.kzGroup;
  if (group) {
    for (const other of root.querySelectorAll<HTMLElement>(`[data-kz-group="${CSS.escape(group)}"][data-kz-on]`)) if (other !== el) switchOff(other);
  }
  // A part shown by the click comes in (`STATE_CSS`); one that only changes its look does not.
  el.setAttribute("data-kz-on", el.hasAttribute("data-kz-hide") ? "shown" : "");
}

function switchOff(el: HTMLElement) {
  el.removeAttribute("data-kz-on");
}

/** Every trigger's word for whether what it switches is on. */
function announce(root: ParentNode) {
  for (const trigger of root.querySelectorAll<HTMLElement>(TRIGGER)) {
    const action = trigger.dataset.kzDo;
    if (action !== "toggle" && action !== "show" && action !== "hide") continue;
    const target = targetOf(trigger, root);
    if (!target) continue;
    const on = isOn(target);
    if (target === trigger) trigger.setAttribute("aria-pressed", String(on));
    else if (target.hasAttribute("data-kz-hide")) trigger.setAttribute("aria-expanded", String(on));
  }
}

function act(trigger: HTMLElement, root: ParentNode) {
  const target = targetOf(trigger, root);
  if (!target) return;
  switch (trigger.dataset.kzDo) {
    case "toggle":
      if (isOn(target)) switchOff(target);
      else switchOn(target, root);
      break;
    case "show":
      switchOn(target, root);
      break;
    case "hide":
      switchOff(target);
      break;
    case "scroll": {
      if (target.hasAttribute("data-kz-hide")) switchOn(target, root);
      const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      target.scrollIntoView({ behavior: still ? "auto" : "smooth", block: "start" });
      break;
    }
    case "replay":
      // Its entrance (and what it holds) from the start; animations that follow the scroll keep following it.
      for (const animation of target.getAnimations({ subtree: true })) {
        if (animation.timeline !== document.timeline) continue;
        animation.cancel();
        animation.play();
      }
      break;
  }
  announce(root);
}

/** Starts listening on a document (the page) or a part of it (the builder's canvas, with its motion preview on); returns the stop. */
export function initClicks(root: Document | HTMLElement): () => void {
  const onClick = (event: Event) => {
    const from = event.target instanceof Element ? event.target : null;
    const trigger = from?.closest<HTMLElement>(TRIGGER);
    if (!trigger || !root.contains(trigger)) return;
    const control = from?.closest(CONTROLS);
    // A link, field or button inside the part goes where it goes; the part's own (a button component's) acts, and stays on the page.
    if (control && control !== trigger && trigger.contains(control)) {
      if (trigger.getAttribute("role") === "button") return;
      event.preventDefault();
    }
    act(trigger, root);
  };
  const onKey = (event: KeyboardEvent) => {
    if (event.key !== "Enter" && event.key !== " ") return;
    const trigger = event.target instanceof HTMLElement ? event.target : null;
    if (!trigger?.matches(`${TRIGGER}[role=button]`) || !root.contains(trigger)) return;
    event.preventDefault();
    act(trigger, root);
  };
  // In the capture phase: before React's own handlers on the page's root, so a button's link (Next's `<Link>`) finds its click handled
  // (`defaultPrevented`) and stays on the page.
  root.addEventListener("click", onClick, true);
  root.addEventListener("keydown", onKey as EventListener);
  announce(root);
  return () => {
    root.removeEventListener("click", onClick, true);
    root.removeEventListener("keydown", onKey as EventListener);
  };
}
