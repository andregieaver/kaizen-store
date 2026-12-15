import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { EARLY_PRESSES, earlyPressScript, replayOnFirstPress } from "./early-press";
import * as replay from "./early-press-replay";

const { EARLY_PRESS_KEEP_MS } = replay;

/**
 * The first script (run from its text) and the replay (loaded by the page's scripts at the first kept press) against a small stand-in for a page and for React 19.3 as
 * it treats a checkbox or radio (`early-press.ts` says why): a press changes the box at once; React hears it only for a box it has in a
 * part that is not waiting, takes a part over keeping the boxes as it finds them and starts its record of each from there, and a
 * `checked` set by code goes through its record.
 */

type Listener = (event: Ev) => void;
type Ev = {
  type: string;
  target: Box | Combo | Form;
  isTrusted: boolean;
  stopped: boolean;
  defaultPrevented: boolean;
  /** For a form sent: the button that sent it (none for Enter in a field). */
  submitter: Button | null;
  stopImmediatePropagation(): void;
  stopPropagation(): void;
  preventDefault(): void;
};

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
  /** Every click React handed to the page's handlers (`onClick`). */
  clicks = 0;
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
      if (page.drawsAnew && !this.part.owned) for (const box of page.boxes) if (box.part === this.part) box.isConnected = false;
      if (page.takesAtOnce && !this.part.owned) page.take(this.part);
      if (!this.part.owned || this.part.waiting) {
        event.stopPropagation();
        return false;
      }
    }
    if (event.type === "click") this.clicks += 1;
    if (event.type === "click" && this.record !== null && this.on !== this.record) {
      this.record = this.on;
      this.heard.push(this.on);
      this.holds = this.on;
      (this as unknown as Record<string, { checked: boolean }>)["__reactProps$x"].checked = this.on;
    }
    return true;
  }
}

/**
 * A dropdown's box (the store's `Dropdown`, a `div` with the role combobox): a press changes nothing in the page; React opens or closes
 * it on a press it hears, for a part it has and is not waiting for, as for a box.
 */
class Combo {
  readonly tagName = "DIV";
  readonly nodeType = 1;
  isConnected = true;
  open = false;
  /** How many presses React heard. */
  heard = 0;
  readonly parentNode = { nodeType: 1, parentNode: null };
  private listeners: Listener[] = [];

  constructor(readonly part: Part) {
    part.page.combos.push(this);
  }

  closest(selector: string) {
    return selector === "div[role=combobox]" ? this : null;
  }

  getAttribute(name: string) {
    return name === "aria-expanded" ? String(this.open) : null;
  }

  take() {
    Object.assign(this, { __reactFiber$x: {}, __reactProps$x: { role: "combobox" } });
  }

  addEventListener(type: string, listener: Listener) {
    if (type === "auxclick") this.listeners.push(listener);
  }

  removeEventListener(type: string, listener: Listener) {
    this.listeners = this.listeners.filter((each) => each !== listener);
  }

  dispatchEvent(event: Ev) {
    event.target = this;
    this.part.page.toWindow(event);
    if (event.stopped) return true;
    if (!this.part.owned || this.part.waiting) {
      if (this.part.page.listening) return true;
    } else if (event.type === "click") {
      this.heard += 1;
      this.open = !this.open;
    }
    for (const listener of this.listeners) if (this.part.owned && !this.part.waiting) listener(event);
    return true;
  }

  /** A person's press. */
  press() {
    this.dispatchEvent(makeEvent("click", true));
  }

  /** `click()` from code. */
  click() {
    this.dispatchEvent(makeEvent("click"));
  }
}

/**
 * A form the server drew, whose sending is the page's scripts' job (`onSubmit`, no `action`): sent before React has it, the browser
 * sends it itself (asks for the page again, every answer in its address). Its fields hold the words typed in them; React, once it has
 * the form, draws each field with what its state holds (empty, until the form takes in what was typed: `typedEarly()`).
 */
class Form {
  readonly tagName = "FORM";
  readonly nodeType = 1;
  isConnected = true;
  readonly parentNode: { nodeType: number; parentNode: null; [key: string]: unknown } = { nodeType: 1, parentNode: null };
  readonly elements: (Field | Button)[] = [];
  /** Every send the browser made itself, by the button pressed. */
  browserSent: (Button | null)[] = [];
  /** Every send React handed to the form's `onSubmit`, by the button pressed. */
  heard: (Button | null)[] = [];
  private taken = false;
  private listeners: Listener[] = [];

  constructor(
    readonly part: Part,
    readonly attributes: string[] = [],
  ) {
    part.page.forms.push(this);
  }

  hasAttribute(name: string) {
    return this.attributes.includes(name);
  }

  field(typed: string, type = "text") {
    const field = new Field(type, typed);
    this.elements.push(field);
    return field;
  }

  button() {
    const button = new Button(this);
    this.elements.push(button);
    return button;
  }

  /** React takes the form's part over; for HTML given as is, only the element around it is React's. */
  take() {
    if (this.part.given) {
      this.parentNode["__reactProps$x"] = { dangerouslySetInnerHTML: { __html: "" } };
      return;
    }
    this.taken = true;
    Object.assign(this, { __reactFiber$x: {}, __reactProps$x: { onSubmit: () => {} } });
    for (const field of this.elements) if (field instanceof Field) field.drawn("");
  }

  addEventListener(type: string, listener: Listener) {
    if (type === "auxclick") this.listeners.push(listener);
  }

  removeEventListener(type: string, listener: Listener) {
    this.listeners = this.listeners.filter((each) => each !== listener);
  }

  /** The window's listeners first, then React's on the document (its `onSubmit`, which sends from the page), then the browser's own send. */
  dispatchEvent(event: Ev) {
    event.target = this;
    this.part.page.toWindow(event);
    if (!event.stopped && this.taken && !this.part.waiting) {
      if (event.type === "submit") {
        this.heard.push(event.submitter);
        event.preventDefault();
      }
      for (const listener of this.listeners) listener(event);
    }
    if (event.type === "submit" && !event.defaultPrevented) this.browserSent.push(event.submitter);
    return true;
  }

  /** A person sends it: by a button, or Enter in a field. */
  send(by: Button | null = null) {
    this.dispatchEvent(makeEvent("submit", true, by));
  }

  /** `requestSubmit()` from code: a button named must be one of the form's. */
  requestSubmit(by: Button | null = null) {
    if (by && !this.elements.includes(by)) throw new TypeError("not a button of this form");
    this.dispatchEvent(makeEvent("submit", false, by));
  }
}

/** A field of a form: the words in it, and once React has it, what React draws it with (`value`). */
class Field {
  constructor(
    readonly type: string,
    public value: string,
  ) {}

  /** React draws the field with this value: what the form's state holds. */
  drawn(value: string) {
    Object.assign(this, { __reactProps$x: { value } });
  }
}

/** A form's Send. */
class Button {
  readonly type = "submit";
  isConnected = true;
  constructor(public form: Form | null) {}
}

function makeEvent(type: string, isTrusted = false, submitter: Button | null = null): Ev {
  return {
    type,
    target: undefined as unknown as Box,
    isTrusted,
    stopped: false,
    defaultPrevented: false,
    submitter,
    stopImmediatePropagation() {
      this.stopped = true;
    },
    stopPropagation() {
      this.stopped = true;
    },
    preventDefault() {
      this.defaultPrevented = true;
    },
  };
}

class Page {
  boxes: Box[] = [];
  combos: Combo[] = [];
  forms: Form[] = [];
  /** Whether React's listeners are on the document yet (its scripts have run). */
  listening = false;
  /** Whether React takes a waiting part over at once when an event comes for it (its code is there). */
  takesAtOnce = false;
  /** Whether React, when an event comes for a part whose code is still coming, draws the part anew in the browser: its boxes are let go. */
  drawsAnew = false;
  readonly window: Record<string, unknown> = {};
  readonly document = {
    addEventListener: (type: string, listener: () => void) => type === "DOMContentLoaded" && this.loaded.push(listener),
    querySelectorAll: () => [...this.boxes, ...this.combos, ...this.forms],
    getElementsByName: (name: string) => this.boxes.filter((box) => box.name === name),
  };
  windowListeners: { type: string; listener: Listener }[] = [];
  /** How often the page's scripts loaded the replay. */
  loads = 0;
  private loaded: (() => void)[] = [];

  constructor() {
    this.drawFirstScript();
  }

  /** The first script, as the document's `<head>` runs it. */
  drawFirstScript() {
    const addEventListener = (type: string, listener: Listener, capture: unknown) => {
      expect(capture).toBe(true);
      this.windowListeners.push({ type, listener });
    };
    new Function("window", "addEventListener", "document", earlyPressScript())(this.window, addEventListener, this.document);
  }

  /** The page's scripts arrive: React listens on the document, and `EarlyPresses`' effect waits for a kept press to load the replay. */
  scriptsArrive() {
    this.listening = true;
    vi.stubGlobal("window", this.window);
    vi.stubGlobal("document", this.document);
    vi.stubGlobal("MouseEvent", function (type: string) {
      return makeEvent(type);
    });
    replayOnFirstPress(() => {
      this.loads += 1;
      return Promise.resolve(replay);
    });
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
    for (const box of [...this.boxes, ...this.combos, ...this.forms]) if (box.part === part) box.take();
  }

  /** React draws a part it has again: each box it controls is set to what it holds (`updateInput`), through its record. */
  redraw(part: Part) {
    for (const box of this.boxes) if (box.part === part) box.checked = box.holds;
  }
}

beforeEach(() => vi.useFakeTimers());
afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe("a box pressed before React has its part", () => {
  it("shows the press at once, and React hears it once it takes the part over", async () => {
    const page = new Page();
    const part = new Part(page);
    const box = new Box(part, "checkbox", "news", false);
    page.read();
    box.press();
    expect(box.checked).toBe(true);
    await vi.advanceTimersByTimeAsync(500);
    page.scriptsArrive();
    await vi.advanceTimersByTimeAsync(500);
    expect(box.heard).toEqual([]);
    page.take(part);
    // React took the part over as the box was, pressed; without the replay it would never hear the press.
    expect(box.record).toBe(true);
    await vi.advanceTimersByTimeAsync(100);
    expect(box.heard).toEqual([true]);
    expect(box.checked).toBe(true);
    expect(box.holds).toBe(true);
  });

  it("the round choice pressed is the one React holds, the group's others let go", async () => {
    const page = new Page();
    const part = new Part(page);
    const every = new Box(part, "radio", "countries", true);
    const some = new Box(part, "radio", "countries", false);
    page.read();
    some.press();
    expect([every.checked, some.checked]).toEqual([false, true]);
    page.scriptsArrive();
    page.take(part);
    await vi.advanceTimersByTimeAsync(100);
    expect(some.heard).toEqual([true]);
    expect([every.checked, some.checked]).toEqual([false, true]);
    expect(some.holds).toBe(true);
  });

  it("is not pressed again when the person pressed it back to where it was", async () => {
    const page = new Page();
    const part = new Part(page);
    const box = new Box(part, "checkbox", "news", false);
    const every = new Box(part, "radio", "countries", true);
    const some = new Box(part, "radio", "countries", false);
    box.press();
    box.press();
    some.press();
    every.press();
    page.scriptsArrive();
    page.take(part);
    await vi.advanceTimersByTimeAsync(100);
    expect([box.heard, every.heard, some.heard]).toEqual([[], [], []]);
    expect([box.checked, every.checked, some.checked]).toEqual([false, true, false]);
  });

  it("opens a dropdown pressed before React had it, once React has it, however often it was pressed", async () => {
    const page = new Page();
    const part = new Part(page);
    const box = new Combo(part);
    page.read();
    // Nothing shows for these: the person presses again, waiting for it to open.
    box.press();
    box.press();
    expect(box.open).toBe(false);
    page.scriptsArrive();
    await vi.advanceTimersByTimeAsync(200);
    expect(box.heard).toBe(0);
    page.take(part);
    await vi.advanceTimersByTimeAsync(100);
    expect(box.open).toBe(true);
    expect(box.heard).toBe(1);
  });

  it("leaves a dropdown React opened on a press of its own: it is not closed again", async () => {
    const page = new Page();
    const part = new Part(page);
    const box = new Combo(part);
    page.read();
    box.press();
    page.scriptsArrive();
    page.take(part);
    // Pressed again once React has it, before the replay looked: React hears that one and opens it.
    box.press();
    expect(box.open).toBe(true);
    await vi.advanceTimersByTimeAsync(200);
    expect(box.open).toBe(true);
    expect(box.heard).toBe(1);
  });

  it("is never sent to React before React has the box: a part asked for while its code is still coming is drawn anew, without it", async () => {
    const page = new Page();
    const part = new Part(page);
    const box = new Box(part, "checkbox", "news", false);
    page.read();
    page.scriptsArrive();
    page.drawsAnew = true;
    // Pressed after the list went quiet: the press wakes the replay, which waits for React to take the part over in its own time.
    box.press();
    await vi.advanceTimersByTimeAsync(500);
    expect(box.isConnected).toBe(true);
    page.take(part);
    await vi.advanceTimersByTimeAsync(100);
    expect(box.heard).toEqual([true]);
  });

  it("is kept from React while it would take the part over in the middle of the press: React hears it once, as a change", async () => {
    const page = new Page();
    const part = new Part(page);
    const box = new Box(part, "checkbox", "news", false);
    page.read();
    page.scriptsArrive();
    page.takesAtOnce = true;
    box.press();
    await vi.advanceTimersByTimeAsync(100);
    page.take(part);
    await vi.advanceTimersByTimeAsync(100);
    expect(box.clicks).toBe(1);
    expect(box.heard).toEqual([true]);
  });

  it("is heard when React drew its part again before the replay came, setting the boxes back to what it holds", async () => {
    const page = new Page();
    const part = new Part(page);
    const every = new Box(part, "radio", "countries", true);
    const some = new Box(part, "radio", "countries", false);
    const news = new Box(part, "checkbox", "news", false);
    page.read();
    some.press();
    news.press();
    page.take(part);
    page.redraw(part);
    expect([every.checked, some.checked, news.checked]).toEqual([true, false, false]);
    page.scriptsArrive();
    await vi.advanceTimersByTimeAsync(100);
    expect([some.heard, news.heard]).toEqual([[true], [true]]);
    expect([every.checked, some.checked, news.checked]).toEqual([false, true, true]);
  });

  it("waits while React has the box but still waits for its part, then hands the press on", async () => {
    const page = new Page();
    const part = new Part(page);
    const box = new Box(part, "checkbox", "news", false);
    page.read();
    box.press();
    page.scriptsArrive();
    page.take(part);
    part.waiting = true;
    await vi.advanceTimersByTimeAsync(3_000);
    expect(box.heard).toEqual([]);
    expect(box.checked).toBe(true);
    part.waiting = false;
    await vi.advanceTimersByTimeAsync(1_100);
    expect(box.heard).toEqual([true]);
  });

  it("is let go as it stands when its part never comes", async () => {
    const page = new Page();
    const part = new Part(page);
    const box = new Box(part, "checkbox", "news", false);
    page.read();
    box.press();
    page.scriptsArrive();
    await vi.advanceTimersByTimeAsync(EARLY_PRESS_KEEP_MS + 100);
    page.take(part);
    await vi.advanceTimersByTimeAsync(1_000);
    expect(box.heard).toEqual([]);
    expect(box.checked).toBe(true);
  });

  it("a press from code (or the one a label hands on) is kept as a person's is", async () => {
    const page = new Page();
    const part = new Part(page);
    const box = new Box(part, "checkbox", "news", false);
    page.read();
    box.click();
    expect(box.checked).toBe(true);
    page.scriptsArrive();
    page.take(part);
    await vi.advanceTimersByTimeAsync(100);
    expect(box.heard).toEqual([true]);
    expect(box.clicks).toBe(1);
  });

  it("is let go when the box leaves the page", async () => {
    const page = new Page();
    const part = new Part(page);
    const box = new Box(part, "checkbox", "news", false);
    box.press();
    box.isConnected = false;
    page.scriptsArrive();
    page.take(part);
    await vi.advanceTimersByTimeAsync(1_000);
    expect(box.heard).toEqual([]);
  });
});

describe("presses the first script leaves to the page", () => {
  it("a box React has: React hears it straight away", async () => {
    const page = new Page();
    const part = new Part(page);
    const box = new Box(part, "checkbox", "news", false);
    page.read();
    page.scriptsArrive();
    page.take(part);
    box.press();
    expect(box.heard).toEqual([true]);
    await vi.advanceTimersByTimeAsync(1_000);
    expect(box.heard).toEqual([true]);
  });

  it("a box in HTML given as it is, which React never takes over", async () => {
    const page = new Page();
    const given = new Part(page, true);
    const box = new Box(given, "checkbox", "news", false);
    page.read();
    page.scriptsArrive();
    const event = makeEvent("click", true);
    box.press();
    expect(box.checked).toBe(true);
    box.dispatchEvent(event);
    expect(event.stopped).toBe(false);
  });

  it("a box other code made after the page was read", async () => {
    const page = new Page();
    page.read();
    const later = new Box(new Part(page), "checkbox", "late", false);
    const event = makeEvent("click", true);
    later.dispatchEvent(event);
    expect(event.stopped).toBe(false);
  });
});

describe("the two parts", () => {
  it("the first script drawn twice listens once", async () => {
    const page = new Page();
    page.drawFirstScript();
    expect(page.windowListeners.filter(({ type }) => type === "click")).toHaveLength(1);
    expect(page.window[EARLY_PRESSES]).toEqual([]);
  });

  it("the replay is loaded only once a press is kept, and once", async () => {
    const page = new Page();
    const ready = new Part(page);
    const later = new Part(page);
    const box = new Box(ready, "checkbox", "news", false);
    const first = new Box(later, "checkbox", "gift", false);
    const second = new Box(later, "radio", "size", false);
    page.read();
    page.scriptsArrive();
    page.take(ready);
    box.press();
    await vi.advanceTimersByTimeAsync(1_000);
    expect(page.loads).toBe(0);
    first.press();
    second.press();
    page.take(later);
    await vi.advanceTimersByTimeAsync(200);
    expect(page.loads).toBe(1);
    expect([first.heard, second.heard]).toEqual([[true], [true]]);
  });

  it("a press kept before the page's scripts loads the replay as soon as they arrive", async () => {
    const page = new Page();
    const part = new Part(page);
    const box = new Box(part, "checkbox", "news", false);
    page.read();
    box.press();
    page.scriptsArrive();
    expect(page.loads).toBe(1);
    page.take(part);
    await vi.advanceTimersByTimeAsync(200);
    expect(box.heard).toEqual([true]);
  });

  it("the parts that draw boxes share one replay: the first to arrive sets it, the others leave it be", async () => {
    const page = new Page();
    const part = new Part(page);
    const box = new Box(part, "checkbox", "news", false);
    page.read();
    page.scriptsArrive();
    replayOnFirstPress(() => {
      page.loads += 1;
      return Promise.resolve(replay);
    });
    box.press();
    page.take(part);
    await vi.advanceTimersByTimeAsync(200);
    expect(page.loads).toBe(1);
    expect(box.heard).toEqual([true]);
  });

  it("the replay does nothing on a page the first script was not drawn on", async () => {
    vi.stubGlobal("window", {});
    let loads = 0;
    expect(() =>
      replayOnFirstPress(() => {
        loads += 1;
        return Promise.resolve(replay);
      }),
    ).not.toThrow();
    expect(loads).toBe(0);
  });
});

describe("a form sent before React has it (D1006)", () => {
  it("is not sent by the browser, and is sent once React has it and draws the words typed in it", async () => {
    const page = new Page();
    const part = new Part(page);
    const form = new Form(part);
    const name = form.field("");
    const email = form.field("", "email");
    const send = form.button();
    page.read();
    name.value = "Ada Visitor";
    email.value = "ada@example.com";
    form.send(send);
    // Not the browser's own sending: no page asked for again with the answers in its address.
    expect(form.browserSent).toEqual([]);
    page.scriptsArrive();
    page.take(part);
    await vi.advanceTimersByTimeAsync(500);
    // React has the form but draws its fields empty: its state has not taken the words in yet, and a send now would find nothing.
    expect(form.heard).toEqual([]);
    name.drawn("Ada Visitor");
    email.drawn("ada@example.com");
    await vi.advanceTimersByTimeAsync(1_100);
    expect(form.heard).toEqual([send]);
    expect(form.browserSent).toEqual([]);
  });

  it("is sent once, however often it was sent before, by the last button pressed or as Enter in a field", async () => {
    const page = new Page();
    const part = new Part(page);
    const form = new Form(part);
    form.field("");
    const send = form.button();
    page.read();
    form.send(send);
    form.send(send);
    form.send();
    page.scriptsArrive();
    page.take(part);
    await vi.advanceTimersByTimeAsync(100);
    expect(form.heard).toEqual([null]);
    expect(form.browserSent).toEqual([]);
  });

  it("by a button that is no longer the form's, is sent as Enter in a field is", async () => {
    const page = new Page();
    const part = new Part(page);
    const form = new Form(part);
    const send = form.button();
    page.read();
    form.send(send);
    send.isConnected = false;
    page.scriptsArrive();
    page.take(part);
    await vi.advanceTimersByTimeAsync(100);
    expect(form.heard).toEqual([null]);
  });

  it("goes as the browser sends it when it has an action or a method (a server action, a search, a dialog's)", () => {
    const page = new Page();
    const part = new Part(page);
    const action = new Form(part, ["action"]);
    const search = new Form(part, ["method"]);
    page.read();
    action.send();
    search.send();
    expect([action.browserSent, search.browserSent]).toEqual([[null], [null]]);
    expect(page.window.__kaizenEarlyPresses).toEqual([]);
  });

  it("in HTML React gives as it is, goes as the browser would have sent it once the page around it is React's", async () => {
    const page = new Page();
    const part = new Part(page, true);
    const form = new Form(part);
    page.read();
    form.send();
    expect(form.browserSent).toEqual([]);
    page.scriptsArrive();
    page.take(part);
    await vi.advanceTimersByTimeAsync(100);
    expect(form.browserSent).toEqual([null]);
    expect(form.heard).toEqual([]);
  });

  it("whose words React never takes in is let go unsent after its minute: sent, its answers would not be the ones on screen", async () => {
    const page = new Page();
    const part = new Part(page);
    const form = new Form(part);
    const name = form.field("");
    page.read();
    name.value = "Ada Visitor";
    form.send();
    page.scriptsArrive();
    page.take(part);
    await vi.advanceTimersByTimeAsync(EARLY_PRESS_KEEP_MS + 2_000);
    expect([form.heard, form.browserSent]).toEqual([[], []]);
  });

  it("made by code after the page was read is not kept", () => {
    const page = new Page();
    const part = new Part(page);
    page.read();
    const form = new Form(part);
    form.send();
    expect(form.browserSent).toEqual([null]);
  });
});
