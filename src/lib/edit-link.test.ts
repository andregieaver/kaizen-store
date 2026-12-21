import { afterEach, describe, expect, it, vi } from "vitest";

import { AIM_MINUTES, EDIT_MINUTES, editAim, editPassActive, forgetEditPass, grantUrl, rememberEditAim, rememberEditPass, showroomAim, takeEditAim } from "./edit-link";

/** The note the browser keeps of the pass for a store's own domain (D193), and the address the button starts at. */

function fakeStorage(initial: Record<string, string> = {}) {
  const items = new Map<string, string>(Object.entries(initial));
  vi.stubGlobal("localStorage", {
    getItem: (key: string) => items.get(key) ?? null,
    setItem: (key: string, value: string) => void items.set(key, value),
    removeItem: (key: string) => void items.delete(key),
  });
  return items;
}

afterEach(() => vi.unstubAllGlobals());

describe("the note of a pass", () => {
  const NOW = 1_800_000_000_000;

  it("holds for the pass's time, per store, and no longer", () => {
    fakeStorage();
    expect(editPassActive("kopp", NOW)).toBe(false);
    rememberEditPass("kopp", NOW);
    expect(editPassActive("kopp", NOW + EDIT_MINUTES * 60_000 - 1)).toBe(true);
    expect(editPassActive("kopp", NOW + EDIT_MINUTES * 60_000)).toBe(false);
    expect(editPassActive("annen", NOW)).toBe(false);
  });

  it("is forgotten on its own without touching another store's", () => {
    fakeStorage();
    rememberEditPass("kopp", NOW);
    rememberEditPass("annen", NOW);
    forgetEditPass("kopp");
    expect(editPassActive("kopp", NOW + 1)).toBe(false);
    expect(editPassActive("annen", NOW + 1)).toBe(true);
  });

  it("stands up to storage that holds junk or is unavailable", () => {
    fakeStorage({ "kaizen-edit": "not json" });
    expect(editPassActive("kopp", NOW)).toBe(false);
    fakeStorage({ "kaizen-edit": JSON.stringify({ kopp: "tomorrow", annen: null }) });
    expect(editPassActive("kopp", NOW)).toBe(false);
    expect(editPassActive("annen", NOW)).toBe(false);
    vi.stubGlobal("localStorage", {
      getItem: () => {
        throw new Error("blocked");
      },
      setItem: () => {
        throw new Error("blocked");
      },
    });
    expect(editPassActive("kopp", NOW)).toBe(false);
    expect(() => rememberEditPass("kopp", NOW)).not.toThrow();
    expect(() => forgetEditPass("kopp")).not.toThrow();
  });
});

describe("where the button starts", () => {
  it("is the admin's route, with the store and the page to come back to, both encoded", () => {
    expect(grantUrl("https://kaizenaflow.com", "kopp", "/no/om oss?a=1&b=2")).toBe(
      "https://kaizenaflow.com/api/platform/editor/grant?store=kopp&to=%2Fno%2Fom%20oss%3Fa%3D1%26b%3D2",
    );
  });
});

describe("what the pass was asked for (D1067)", () => {
  const NOW = 1_800_000_000_000;
  const tab = (initial: Record<string, string> = {}) => {
    const items = new Map<string, string>(Object.entries(initial));
    vi.stubGlobal("sessionStorage", {
      getItem: (key: string) => items.get(key) ?? null,
      setItem: (key: string, value: string) => void items.set(key, value),
    });
    return items;
  };

  it("is nothing until something is kept: the page then comes back with its words open, as it always did", () => {
    tab();
    expect(editAim(NOW)).toBeNull();
    expect(takeEditAim(showroomAim("showroom-1"), NOW)).toBe(false);
  });

  it("is kept for the visit to the admin and back, and taken once by the part it names", () => {
    tab();
    rememberEditAim(showroomAim("showroom-1"), NOW);
    expect(editAim(NOW + 2000)).toBe("showroom:showroom-1");
    // Another showroom on the page does not open by it.
    expect(takeEditAim(showroomAim("showroom-2"), NOW + 2000)).toBe(false);
    expect(takeEditAim(showroomAim("showroom-1"), NOW + 2000)).toBe(true);
    // A reload does not open it again, and the words still stay shut for this visit.
    expect(takeEditAim(showroomAim("showroom-1"), NOW + 3000)).toBe(false);
    expect(editAim(NOW + 3000)).toBe("showroom:showroom-1");
  });

  it("runs out by itself, and is not believed from a clock that went backwards", () => {
    tab();
    rememberEditAim(showroomAim("showroom-1"), NOW);
    expect(editAim(NOW + AIM_MINUTES * 60_000)).toBe("showroom:showroom-1");
    expect(editAim(NOW + AIM_MINUTES * 60_000 + 1)).toBeNull();
    expect(takeEditAim(showroomAim("showroom-1"), NOW + AIM_MINUTES * 60_000 + 1)).toBe(false);
    expect(editAim(NOW - 1)).toBeNull();
  });

  it("stands up to storage that holds junk or is unavailable", () => {
    tab({ "kaizen-edit-aim": "not json" });
    expect(editAim(NOW)).toBeNull();
    tab({ "kaizen-edit-aim": JSON.stringify({ aim: 7, at: "now" }) });
    expect(editAim(NOW)).toBeNull();
    vi.stubGlobal("sessionStorage", {
      getItem: () => {
        throw new Error("blocked");
      },
      setItem: () => {
        throw new Error("blocked");
      },
    });
    expect(editAim(NOW)).toBeNull();
    expect(() => rememberEditAim(showroomAim("showroom-1"), NOW)).not.toThrow();
    expect(takeEditAim(showroomAim("showroom-1"), NOW)).toBe(false);
  });
});
