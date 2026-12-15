import { afterEach, describe, expect, it, vi } from "vitest";

import { shownAt, typedEarly } from "./typed-early";

/** A form as the server drew it: each field with the words it was drawn with (`defaultValue`) and what is in it now. */
function form(fields: { type: string; key?: string; drawn?: string; now?: string }[]) {
  const elements = fields.map((f) => ({ type: f.type, defaultValue: f.drawn ?? "", value: f.now ?? f.drawn ?? "", dataset: f.key ? { field: f.key } : {} }));
  return { querySelectorAll: () => elements as unknown as NodeListOf<Element> };
}

afterEach(() => {
  vi.restoreAllMocks();
  vi.useRealTimers();
});

describe("words typed in a form before React had it", () => {
  it("are read by their answer's key, a box aside", () => {
    const typed = typedEarly(
      form([
        { type: "text", key: "q1", now: "Ada Visitor" },
        { type: "email", key: "q2", now: "ada@example.com" },
        { type: "textarea", key: "q3", now: "Where is my parcel?" },
        { type: "text", key: "q4" },
        // A box's `value` is "on" whether pressed or not (its `defaultValue` the empty attribute): never an answer typed.
        { type: "checkbox", key: "q5", now: "on" },
      ]),
    );
    expect(typed).toEqual({ q1: "Ada Visitor", q2: "ada@example.com", q3: "Where is my parcel?" });
  });

  it("leave a field as the server drew it alone, and keep one the person emptied", () => {
    const typed = typedEarly(
      form([
        { type: "text", key: "name", drawn: "Kari Nordmann" },
        { type: "email", key: "email", drawn: "kari@example.com", now: "" },
      ]),
    );
    expect(typed).toEqual({ email: "" });
  });

  it("are nothing where nothing was typed or there is no form", () => {
    expect(typedEarly(form([{ type: "text", key: "q1" }, { type: "checkbox", key: "q2", now: "on" }]))).toBeUndefined();
    expect(typedEarly(null)).toBeUndefined();
  });

  it("count the time a person took from the page's start, in whole milliseconds, and from now when nothing was typed", () => {
    vi.useFakeTimers({ now: 1_700_000_009_000, toFake: ["Date"] });
    vi.spyOn(performance, "now").mockReturnValue(8_876.4);
    expect(shownAt({ q1: "Ada" })).toBe(1_700_000_000_124);
    expect(shownAt(undefined)).toBe(1_700_000_009_000);
  });
});
