import { describe, expect, it } from "vitest";

import { BAR_ICONS, BAR_MAX_LINKS, barIcon, barLinks, isBarIcon, type AnyLinkKind, type AnyMenuEntry, type MenuEntry } from "./navigation";

const entry = (kind: AnyLinkKind, depth = 0, extra: Partial<AnyMenuEntry> = {}) => ({ label: { en: kind }, link: { kind }, depth, ...extra }) as AnyMenuEntry;

describe("the phone's bottom bar a site chooses (D949)", () => {
  it("takes the menu's top links the site can show, at most four, and leaves the links under them in the menu", () => {
    const items = [entry("home"), entry("page", 1), entry("blog"), entry("cart"), entry("account"), entry("url"), entry("products")] as MenuEntry[];
    expect(barLinks(items).map((item) => item.link.kind)).toEqual(["home", "blog", "cart", "account"]);
    expect(barLinks(items, (item) => item.link.kind !== "cart").map((item) => item.link.kind)).toEqual(["home", "blog", "account", "url"]);
    expect(barLinks(items)).toHaveLength(BAR_MAX_LINKS);
    expect(barLinks([entry("page", 0)].concat([entry("page", 1)]), () => false)).toEqual([]);
  });

  it("shows a link's own icon, else one for what it links to", () => {
    expect(barIcon(entry("page"))).toBe("page");
    expect(barIcon(entry("page", 0, { icon: "star" }))).toBe("star");
    expect(barIcon(entry("signIn"))).toBe("signIn");
    expect(barIcon(entry("account"))).toBe("user");
  });

  it("knows its icons", () => {
    expect(isBarIcon("calendar")).toBe(true);
    expect(isBarIcon("rocket")).toBe(false);
    expect(new Set(BAR_ICONS).size).toBe(BAR_ICONS.length);
    for (const name of ["home", "grid", "bag", "chat", "user", "heart", "search", "globe"] as const) expect(BAR_ICONS).toContain(name);
  });
});
