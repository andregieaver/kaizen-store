import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ cacheLife: () => {}, cacheTag: () => {}, updateTag: () => {}, revalidateTag: () => {}, refresh: () => {} }));
vi.mock("next/server", () => ({ connection: async () => {}, after: () => {} }));

const { fixedPrincipal, managerPrompt, managerPromptParts } = await import("./owner-assistant");

const owner = fixedPrincipal({ id: "00000000-0000-4000-8000-000000000000" });
const platform = { ...owner, store: null };

/**
 * The AI manager's instructions in two parts (code review FA1, incident b0dc0a8f): the rules stay the same from turn to turn, so Claude
 * reads them and the tools from its cache on every turn; the time, the page, the waiting changes and the memories come after them.
 */
describe("the AI manager's instructions, rules first and what changes last (FA1)", () => {
  it("draws the same rules at any time, on any page, with any memories and waiting changes", () => {
    const a = managerPromptParts(owner, { now: new Date("2026-12-19T02:00:00Z") });
    const b = managerPromptParts(owner, {
      now: new Date("2026-12-20T09:31:00Z"),
      where: "They are on Orders [orders]: the store's orders.",
      waiting: [{ id: "7", summary: "Send the newsletter" }],
      memories: [{ id: "m1", kind: "preference", storeId: "s1", content: "Likes short answers." } as never],
    });
    expect(b.rules).toBe(a.rules);
    expect(a.rules).not.toMatch(/2026|Now:/);
    expect(a.now).toMatch(/^Now: Saturday, 19 December 2026 at 03:00 in the store's time zone \(Europe\/Oslo\)\./);
    expect(b.now).toContain("Orders [orders]");
    expect(b.now).toContain("[7] Send the newsletter");
    expect(b.now).toContain("Likes short answers.");
    for (const p of [owner, platform]) {
      const { rules, now } = managerPromptParts(p, { now: new Date("2026-12-19T02:00:00Z") });
      expect(managerPrompt(p, { now: new Date("2026-12-19T02:00:00Z") })).toBe(`${rules}\n\n${now}`);
      expect(rules).not.toContain("2026");
    }
  });
});
