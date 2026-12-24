import { describe, expect, it } from "vitest";

import { showroomSettingsEn } from "./admin-messages/showroom-settings.en";
import { showroomSettingsNb } from "./admin-messages/showroom-settings.nb";
import { SHOWROOM_LIVE_KEYS, showroomLiveWords } from "./showroom-live-words";
import { SHOWROOM_GLASS, SHOWROOM_LAMPS, SHOWROOM_ROOMS } from "./showroom";
import { SHOWROOM_BENCHES, SHOWROOM_CEILINGS, SHOWROOM_FLOORS, SHOWROOM_FRAMES, SHOWROOM_HANGINGS, SHOWROOM_MOODS, SHOWROOM_PASSAGES, SHOWROOM_PLAQUES, SHOWROOM_ROOFS, SHOWROOM_SEASONS, SHOWROOM_SKYLIGHTS, SHOWROOM_CANVAS_EDGES, SHOWROOM_SURFACES, SHOWROOM_TINTS, SHOWROOM_WALLS } from "./showroom-choices";

/**
 * The words *Customise* inside a showroom's room is handed on the live site (D1067): the room's look and nothing of the builder's other
 * settings, in each admin language.
 */
describe("the words of Customise inside the room", () => {
  it("are the room's look and the panel's own, with the language they are in, and none of selling's", () => {
    const words = showroomLiveWords(showroomSettingsEn, "en");
    expect(Object.keys(words).sort()).toEqual([...SHOWROOM_LIVE_KEYS, "lang"].sort());
    expect(words).toMatchObject({ lang: "en", customise: "Customise", live: { save: "Save", undo: "Undo changes", close: "Close", reset: "Reset" } });
    for (const key of ["auction", "bidding", "dates", "sticker", "works", "intro", "closed", "side"]) expect(words).not.toHaveProperty(key);
  });

  it("name every choice the panel offers, in both languages", () => {
    for (const [lang, all] of [["en", showroomSettingsEn], ["nb", showroomSettingsNb]] as const) {
      const words = showroomLiveWords(all, lang);
      const named = (table: Record<string, string>, names: readonly string[]) => names.every((name) => typeof table[name] === "string" && table[name].length > 0);
      expect(named(words.rooms, [...Object.keys(SHOWROOM_ROOMS), "own"])).toBe(true);
      expect(named(words.moods, SHOWROOM_MOODS)).toBe(true);
      expect(named(words.wallKinds, SHOWROOM_WALLS)).toBe(true);
      expect(named(words.ceilings, SHOWROOM_CEILINGS)).toBe(true);
      expect(named(words.floors, SHOWROOM_FLOORS)).toBe(true);
      expect(named(words.tints, SHOWROOM_TINTS)).toBe(true);
      expect(named(words.frameKinds, SHOWROOM_FRAMES)).toBe(true);
      expect(named(words.surfaces, SHOWROOM_SURFACES)).toBe(true);
      expect(named(words.canvasEdges, SHOWROOM_CANVAS_EDGES)).toBe(true);
      expect(named(words.plaqueNames, SHOWROOM_PLAQUES)).toBe(true);
      expect(words.plaques.length > 0 && words.plaquesHint.length > 0).toBe(true);
      expect(named(words.hangingNames, SHOWROOM_HANGINGS)).toBe(true);
      expect(named(words.hangingHints, SHOWROOM_HANGINGS)).toBe(true);
      expect([words.hanging, words.hangingBack, words.hangingAsk, words.hangingAnew, words.hangingKeep].every((text) => text.length > 0)).toBe(true);
      expect(named(words.passages, ["auto", ...SHOWROOM_PASSAGES])).toBe(true);
      expect(named(words.lampNames, SHOWROOM_LAMPS)).toBe(true);
      expect(named(words.skylights, SHOWROOM_SKYLIGHTS)).toBe(true);
      expect(named(words.roofs, SHOWROOM_ROOFS)).toBe(true);
      expect(named(words.benches, SHOWROOM_BENCHES)).toBe(true);
      expect(words.bench.length > 0 && words.benchHint.length > 0).toBe(true);
      expect(named(words.glass, SHOWROOM_GLASS)).toBe(true);
      expect(named(words.seasons, SHOWROOM_SEASONS)).toBe(true);
      expect(named({ photo: words.photo, ...words.photoNotes }, ["photo", "off", "save", "publish", "working", "slow", "on", "other", "failed", "weak", "anyway"])).toBe(true);
      expect(named(words.live, ["intro", "save", "saving", "saved", "savedDraftKept", "undo", "close", "reset", "failed", "builder"])).toBe(true);
      // The sentences that take a name still have its place.
      for (const key of ["ownColour", "shine", "grain"] as const) expect(words[key]).toContain("{part}");
      for (const key of ["dimmer", "lampColour"] as const) expect(words[key]).toContain("{lamp}");
    }
  });
});
