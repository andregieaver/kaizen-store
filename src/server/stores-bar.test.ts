import { describe, expect, expectTypeOf, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { parseMenuItems, parsePlatformMenuItems } from "@/lib/navigation-schema";
import type { AnyLinkKind, AnyMenuEntry, BarIcon, MenuEntry } from "@/lib/navigation";

import { BAR_ICONS, BAR_MAX_LINKS, barIcon, barLinks, isBarIcon, readNavigation, withBarIcons, withSentBarIcons } from "./stores";

const entry = (kind: AnyLinkKind, depth = 0, extra: Partial<AnyMenuEntry> = {}) => ({ label: { en: kind }, link: { kind }, depth, ...extra }) as AnyMenuEntry;

describe("the phone's bottom bar a site chooses (D949)", () => {
  it("takes the menu's top links the site can show, at most four, and leaves the links under them in the menu", () => {
    const items = [entry("home"), entry("page", 1), entry("blog"), entry("cart"), entry("account"), entry("url"), entry("products")] as MenuEntry[];
    expect(barLinks(items).map((item) => item.link.kind)).toEqual(["home", "blog", "cart", "account"]);
    expect(barLinks(items, (item) => item.link.kind !== "cart").map((item) => item.link.kind)).toEqual(["home", "blog", "account", "url"]);
    expect(barLinks(items)).toHaveLength(BAR_MAX_LINKS);
    expect(barLinks([entry("page", 0), entry("page", 1)], () => false)).toEqual([]);
  });

  it("shows a link's own icon, else one for what it links to", () => {
    expect(barIcon(entry("page"))).toBe("page");
    expect(barIcon(entry("page", 0, { icon: "star" }))).toBe("star");
    expect(barIcon(entry("signIn"))).toBe("signIn");
    expect(barIcon(entry("account"))).toBe("user");
  });

  it("knows its icons: every one the type names, once", () => {
    expectTypeOf<(typeof BAR_ICONS)[number]>().toEqualTypeOf<BarIcon>();
    expect(isBarIcon("calendar")).toBe(true);
    expect(isBarIcon("rocket")).toBe(false);
    expect(new Set(BAR_ICONS).size).toBe(BAR_ICONS.length);
  });

  it("reads the bar's menu from the stored navigation: none when saved before it, and a damaged one is the standard bar while the logo stays", () => {
    const logo = { url: "/demo/logo.svg", width: 120, height: 32 };
    const id = "5b1f0a8e-2a52-4a43-9a5e-0d6a3c2f1e11";
    expect(readNavigation({ logo })).toEqual({ logo, logoDark: null, favicon: null, bottomMenuId: null });
    expect(readNavigation({ logo, bottomMenuId: id }).bottomMenuId).toBe(id);
    expect(readNavigation({ logo, bottomMenuId: "the main menu" })).toEqual({ logo, logoDark: null, favicon: null, bottomMenuId: null });
    expect(readNavigation(null)).toEqual({ logo: null, logoDark: null, favicon: null, bottomMenuId: null });
  });

  it("keeps a top link's stored icon, each with its own link when a damaged item is left out, and no icon it does not know or under a top link", () => {
    const home = { label: {}, link: { kind: "home" }, depth: 0 };
    expect(withBarIcons([{ ...home, icon: "star" }], parseMenuItems)).toEqual([{ ...home, icon: "star" }]);
    expect(withBarIcons([{ ...home, icon: "rocket" }], parseMenuItems)).toEqual([home]);
    const blog = { label: {}, link: { kind: "blog" }, depth: 0 };
    const damaged = { label: {}, link: { kind: "nowhere" }, depth: 0, icon: "mail" };
    expect(withBarIcons([damaged, { ...blog, icon: "book" }, { ...home, depth: 1, icon: "star" }], parseMenuItems)).toEqual([
      { ...blog, icon: "book" },
      { ...home, depth: 1 },
    ]);
    expect(withBarIcons([{ ...home, icon: "calendar" }], parsePlatformMenuItems)).toEqual([{ ...home, icon: "calendar" }]);
    expect(withBarIcons([home, blog], parseMenuItems)).toEqual(parseMenuItems([home, blog]));
    expect(withBarIcons("not a list", parseMenuItems)).toEqual([]);
  });

  it("keeps the icons the editor sends for top links, and refuses one it does not know", () => {
    const items = [entry("home"), entry("blog", 1)];
    const sent = (icons: unknown[]) => ({ name: "Bar", items: items.map((item, i) => ({ ...item, icon: icons[i] })) });
    expect(withSentBarIcons(items, sent(["star", "book"]))).toEqual([{ ...items[0], icon: "star" }, items[1]]);
    expect(withSentBarIcons(items, sent([undefined, null]))).toEqual(items);
    expect(withSentBarIcons(items, sent(["rocket", undefined]))).toBeNull();
    expect(withSentBarIcons(items, { name: "Bar" })).toEqual(items);
  });
});
