import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { EARLY_PRESS_KEEP_MS, earlyPressScript } from "./early-press";

/**
 * The script run against a small stand-in for a page and for React 19.3 as it treats a checkbox or radio (`early-press.ts` says
 * why): a press changes the box at once; React hears it only for a box it has in a part that is not waiting, takes a part over keeping
 * the boxes as it finds them and starts its record of each from there, and a `checked` set by code goes through its record.
 */

type Listener = (event: Ev) => void;
type Ev = { type: string; target: Box; isTrusted: boolean; stopped: boolean; stopImmediatePropagation(): void; stopPropagation(): void };

class Part {
  /** Whether React has taken this part over (its boxes have React's keys). */
  owned = false;
  /** Whether React stops events for this part: it has keys on its boxes but is still waiting for the part's code. */
  waiting = false;
  /** HTML React gives as it is (`dangerouslySetInnerHTML`) in an element it has: its boxes are never React's, and React lets their events by. */
  constructor(
    readonly page: Page,
    readonly given = false,
  ) {
    this.owned = given;
  }
}

class Box {
  readonly tagName = "INPUT";
  readonly nodeType = 1;
  readonly form = null;
  isConnected = true;
  defaultChecked: boolean;
  /** React's record of the box (`_valueTracker`), once it has the box. */
  record: boolean | null = null;
  /** What React holds: the `checked` it draws the box with (the app takes every change React hears). */
  holds: boolean;
  /** Every change React heard, in order. */
  heard: boolean[] = [];
  readonly parentNode: { nodeType: number; parentNode: null; [key: string]: unknown };
  private on = false;
  private listeners: Listener[] = [];

  constructor(
    readonly part: Part,
    readonly type: "checkbox" | "radio",
    readonly name: string,
    checked: boolean,
  ) {
    this.on = checked;
    this.defaultChecked = checked;
    this.holds = checked;
    this.parentNode = { nodeType: 1, parentNode: null };
    if (part.given) this.parentNode["__reactProps$x"] = { dangerouslySetInnerHTML: { __html: "" } };
    part.page.boxes.push(this);
  }

  get checked() {
    return this.on;
  }

  /** A `checked` set by code: the browser's own change, which React's record hears. */
  set checked(value: boolean) {
    this.flip(value);
    if (this.record !== null) this.record = value;
  }

  /** The browser's change of the box (and of its radio group), which React's record does not hear. */
  private flip(value: boolean) {
    this.on = value;
    if (this.type === "radio" && value) for (const other of this.part.page.boxes) if (other !== this && other.type === "radio" && other.name === this.name) other.on = false;
  }

  /** React takes the box's part over: its keys, and its record started from the box as it is. */
  take() {
    Object.assign(this, { __reactFiber$x: {}, __reactProps$x: { type: this.type, checked: this.holds } });
    this.record = this.on;
  }

  addEventListener(type: string, listener: Listener) {
    if (type === "auxclick") this.listeners.push(listener);
  }

  removeEventListener(type: string, listener: Listener) {
    this.listeners = this.listeners.filter((each) => each !== listener);
  }

  /** An event sent to the box: the window's listeners first, then React's on the document, then the box's own. */
  dispatchEvent(event: Ev) {
    event.target = this;
    this.part.page.toWindow(event);
    if (event.stopped || !this.reactHears(event)) return true;
    for (const listener of this.listeners) listener(event);
    return true;
  }

  /** A person's press. */
  press() {
    this.activate(true);
  }

  /** `click()` from code. */
  click() {
    this.activate(false);
  }

  private activate(isTrusted: boolean) {
    if (this.type === "radio" && this.on) return this.send("click", isTrusted);
    this.flip(this.type === "radio" ? true : !this.on);
    this.send("click", isTrusted);
  }

  private send(type: string, isTrusted: boolean) {
    const event = makeEvent(type, isTrusted);
    this.dispatchEvent(event);
  }

  /** React's listener: it drops the event for a part it waits for (trying first to take it over), else hands a change on. */
  private reactHears(event: Ev): boolean {
    const page = this.part.page;
    if (!page.listening) return true;
    if (!this.part.owned || this.part.waiting) {
      if (page.takesAtOnce && !this.part.owned) page.take(this.part);
      if (!this.part.owned || this.part.waiting) {
        event.stopPropagation();
        return false;
      }
    }
    if (event.type === "click" && this.record !== null && this.on !== this.record) {
      this.record = this.on;
      this.heard.push(this.on);
      this.holds = this.on;
      (this as unknown as Record<string, { checked: boolean }>)["__reactProps$x"].checked = this.on;
    }
    return true;
  }
}

function makeEvent(type: string, isTrusted = false): Ev {
  return {
    type,
    target: undefined as unknown as Box,
    isTrusted,
    stopped: false,
    stopImmediatePropagation() {
      this.stopped = true;
    },
    stopPropagation() {
      this.stopped = true;
    },
  };
}

class Page {
  boxes: Box[] = [];
  /** Whether React's listeners are on the document yet (its scripts have run). */
  listening = false;
  /** Whether React takes a waiting part over at once when an event comes for it (its code is there). */
  takesAtOnce = false;
  private windowListeners: { type: string; listener: Listener }[] = [];
  private loaded: (() => void)[] = [];

  constructor() {
    const document = {
      addEventListener: (type: string, listener: () => void) => type === "DOMContentLoaded" && this.loaded.push(listener),
      querySelectorAll: () => [...this.boxes],
      getElementsByName: (name: string) => this.boxes.filter((box) => box.name === name),
    };
    const addEventListener = (type: string, listener: Listener, capture: unknown) => {
      expect(capture).toBe(true);
      this.windowListeners.push({ type, listener });
    };
    const MouseEvent = function (type: string) {
      return makeEvent(type);
    };
    new Function("addEventListener", "document", "MouseEvent", earlyPressScript())(addEventListener, document, MouseEvent);
  }

  toWindow(event: Ev) {
    for (const { type, listener } of this.windowListeners) {
      if (type !== event.type) continue;
      listener(event);
      if (event.stopped) return;
    }
  }

  /** The whole document has been read. */
  read() {
    for (const listener of this.loaded) listener();
  }

  take(part: Part) {
    part.owned = true;
    for (const box of this.boxes) if (box.part === part) box.take();
  }
}

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

describe("a box pressed before React has its part", () => {
  it("shows the press at once, and React hears it once it takes the part over", () => {
    const page = new Page();
    const part = new Part(page);
    const box = new Box(part, "checkbox", "news", false);
    page.read();
    box.press();
    expect(box.checked).toBe(true);
    vi.advanceTimersByTime(500);
    expect(box.heard).toEqual([]);
    page.listening = true;
    page.take(part);
    // React took the part over as the box was, pressed; without the script it would never hear the press.
    expect(box.record).toBe(true);
    vi.advanceTimersByTime(100);
    expect(box.heard).toEqual([true]);
    expect(box.checked).toBe(true);
    expect(box.holds).toBe(true);
  });

  it("the round choice pressed is the one React holds, the group's others let go", () => {
    const page = new Page();
    const part = new Part(page);
    const every = new Box(part, "radio", "countries", true);
    const some = new Box(part, "radio", "countries", false);
    page.read();
    some.press();
    expect([every.checked, some.checked]).toEqual([false, true]);
    page.listening = true;
    page.take(part);
    vi.advanceTimersByTime(100);
    expect(some.heard).toEqual([true]);
    expect([every.checked, some.checked]).toEqual([false, true]);
    expect(some.holds).toBe(true);
  });

  it("is not pressed again when the person pressed it back to where it was", () => {
    const page = new Page();
    const part = new Part(page);
    const box = new Box(part, "checkbox", "news", false);
    const every = new Box(part, "radio", "countries", true);
    const some = new Box(part, "radio", "countries", false);
    box.press();
    box.press();
    some.press();
    every.press();
    page.listening = true;
    page.take(part);
    vi.advanceTimersByTime(100);
    expect([box.heard, every.heard, some.heard]).toEqual([[], [], []]);
    expect([box.checked, every.checked, some.checked]).toEqual([false, true, false]);
  });

  it("asks React to take the part over when pressed, as React does for a press it hears", () => {
    const page = new Page();
    const part = new Part(page);
    const box = new Box(part, "checkbox", "news", false);
    page.read();
    page.listening = true;
    page.takesAtOnce = true;
    box.press();
    expect(part.owned).toBe(true);
    vi.advanceTimersByTime(100);
    expect(box.heard).toEqual([true]);
  });

  it("waits while React has the box but still waits for its part, then hands the press on", () => {
    const page = new Page();
    const part = new Part(page);
    const box = new Box(part, "checkbox", "news", false);
    page.read();
    box.press();
    page.listening = true;
    page.take(part);
    part.waiting = true;
    vi.advanceTimersByTime(3_000);
    expect(box.heard).toEqual([]);
    expect(box.checked).toBe(true);
    part.waiting = false;
    vi.advanceTimersByTime(1_100);
    expect(box.heard).toEqual([true]);
  });

  it("is let go as it stands when its part never comes", () => {
    const page = new Page();
    const part = new Part(page);
    const box = new Box(part, "checkbox", "news", false);
    page.read();
    box.press();
    vi.advanceTimersByTime(EARLY_PRESS_KEEP_MS + 100);
    page.listening = true;
    page.take(part);
    vi.advanceTimersByTime(1_000);
    expect(box.heard).toEqual([]);
    expect(box.checked).toBe(true);
  });

  it("is let go when the box leaves the page", () => {
    const page = new Page();
    const part = new Part(page);
    const box = new Box(part, "checkbox", "news", false);
    box.press();
    box.isConnected = false;
    page.listening = true;
    page.take(part);
    vi.advanceTimersByTime(1_000);
    expect(box.heard).toEqual([]);
  });
});

describe("presses the script leaves to the page", () => {
  it("a box React has: React hears it straight away", () => {
    const page = new Page();
    const part = new Part(page);
    const box = new Box(part, "checkbox", "news", false);
    page.read();
    page.listening = true;
    page.take(part);
    box.press();
    expect(box.heard).toEqual([true]);
    vi.advanceTimersByTime(1_000);
    expect(box.heard).toEqual([true]);
  });

  it("a box in HTML given as it is, which React never takes over", () => {
    const page = new Page();
    const given = new Part(page, true);
    const box = new Box(given, "checkbox", "news", false);
    page.read();
    page.listening = true;
    const event = makeEvent("click", true);
    box.press();
    expect(box.checked).toBe(true);
    box.dispatchEvent(event);
    expect(event.stopped).toBe(false);
  });

  it("a box other code made after the page was read, and a press from code", () => {
    const page = new Page();
    page.read();
    const later = new Box(new Part(page), "checkbox", "late", false);
    const event = makeEvent("click", true);
    later.dispatchEvent(event);
    expect(event.stopped).toBe(false);
    const drawn = new Page();
    const box = new Box(new Part(drawn), "checkbox", "news", false);
    const fromCode = makeEvent("click", false);
    box.dispatchEvent(fromCode);
    expect(fromCode.stopped).toBe(false);
  });
});
