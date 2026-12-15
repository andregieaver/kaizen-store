import { describe, expect, it } from "vitest";

import { ADMIN_PAGES } from "./admin-map";
import {
  ADMIN_DEFAULT,
  AREAS,
  AREA_PERMISSIONS,
  COLLABORATOR_DAYS,
  GRANTABLE_PERMISSIONS,
  OWNER_HELD,
  PERMISSION_KEYS,
  ROLE_TEMPLATES,
  ROLE_TEMPLATE_KEYS,
  WORKING_AREAS,
  accessEnded,
  areaOfPath,
  can,
  collaboratorDays,
  collaboratorExpiry,
  levelIn,
  normalisePermissions,
  permissionOfPath,
  permissionsFromLevels,
  permissionsOf,
  storePageKeys,
  type PermissionHolder,
} from "./permissions";
import { STORE_SECTIONS, areaIn, navAreas, sectionPaths } from "./store-nav";

const owner: PermissionHolder = { role: "owner" };
const admin: PermissionHolder = { role: "admin" };
const withRole = (permissions: string[], extra: Partial<PermissionHolder> = {}): PermissionHolder => ({ role: "admin", permissions, ...extra });

describe("the keys", () => {
  it("are fourteen areas with read and write, and the owner key: 29 in all, 26 of them grantable (the books its own area, D512; projects, D903; courses, D995)", () => {
    expect(AREAS).toHaveLength(14);
    expect(AREA_PERMISSIONS).toHaveLength(28);
    expect(PERMISSION_KEYS).toHaveLength(29);
    expect(GRANTABLE_PERMISSIONS).toHaveLength(26);
    expect(GRANTABLE_PERMISSIONS).toEqual(expect.arrayContaining(["books:read", "books:write"]));
    expect(OWNER_HELD).toEqual(["owner", "staff:write", "billing:write"]);
    for (const key of OWNER_HELD) expect(GRANTABLE_PERMISSIONS as readonly string[]).not.toContain(key);
  });

  it("are the areas of the store navigation, and the navigation has no section the keys lack", () => {
    for (const section of STORE_SECTIONS) expect(AREAS as readonly string[]).toContain(section.key);
    for (const area of WORKING_AREAS) expect(STORE_SECTIONS.map((s) => s.key as string)).toContain(area);
  });

  it("give the default admin what an admin could do before roles: every working area, and to see the team, the plan and the books", () => {
    expect(ADMIN_DEFAULT).toHaveLength(WORKING_AREAS.length * 2 + 3);
    expect(ADMIN_DEFAULT).toEqual(expect.arrayContaining(["orders:write", "settings:write", "staff:read", "billing:read", "books:read"]));
    // Changing the books was the owner's alone before D512, and is still not an admin's by default.
    expect(ADMIN_DEFAULT as readonly string[]).not.toContain("books:write");
    expect(ADMIN_DEFAULT as readonly string[]).not.toContain("staff:write");
    expect(ADMIN_DEFAULT as readonly string[]).not.toContain("billing:write");
  });
});

describe("can()", () => {
  it("lets an owner do everything, the owner key included", () => {
    for (const key of PERMISSION_KEYS) expect([key, can(owner, key)]).toEqual([key, true]);
  });

  it("lets a default admin do what the default set says, and never the owner's", () => {
    for (const key of PERMISSION_KEYS) expect([key, can(admin, key)]).toEqual([key, (ADMIN_DEFAULT as readonly string[]).includes(key)]);
    expect(can(admin, "owner")).toBe(false);
    expect(can(admin, "staff:write")).toBe(false);
    expect(can(admin, "billing:write")).toBe(false);
  });

  it("gives a custom role exactly its keys, with write including read", () => {
    const role = withRole(["orders:write", "customers:read"]);
    expect(can(role, "orders:write")).toBe(true);
    expect(can(role, "orders:read")).toBe(true);
    expect(can(role, "customers:read")).toBe(true);
    expect(can(role, "customers:write")).toBe(false);
    expect(can(role, "products:read")).toBe(false);
    expect(can(role, "settings:read")).toBe(false);
    expect(can(role, "staff:read")).toBe(false);
    expect(can(role, "owner")).toBe(false);
  });

  it("gives a role with no keys nothing, which is not the default set", () => {
    const empty = withRole([]);
    for (const key of PERMISSION_KEYS) expect([key, can(empty, key)]).toEqual([key, false]);
    expect(permissionsOf({ role: "admin", permissions: null })).toEqual(permissionsOf(admin));
  });

  it("never lets a stored role hold what only an owner holds, even if the database were made to say so", () => {
    const sneaky = withRole(["staff:write", "billing:write", "owner", "orders:read"]);
    expect(can(sneaky, "staff:write")).toBe(false);
    expect(can(sneaky, "billing:write")).toBe(false);
    expect(can(sneaky, "owner")).toBe(false);
    expect(can(sneaky, "orders:read")).toBe(true);
  });

  it("ignores a key that is not one", () => {
    const odd = withRole(["orders:delete", "ORDERS:READ", "everything", ""]);
    for (const key of PERMISSION_KEYS) expect([key, can(odd, key)]).toEqual([key, false]);
  });

  it("never lets a collaborator see the team or the plan, whatever the role", () => {
    const collaborator = (permissions: string[] | null) => ({ role: "admin" as const, kind: "collaborator" as const, permissions });
    expect(can(collaborator(null), "staff:read")).toBe(false);
    expect(can(collaborator(null), "billing:read")).toBe(false);
    expect(can(collaborator(null), "orders:write")).toBe(true);
    expect(can(collaborator(["staff:read", "billing:read", "orders:read"]), "staff:read")).toBe(false);
    expect(can(collaborator(["staff:read", "billing:read", "orders:read"]), "billing:read")).toBe(false);
    expect(can(collaborator(["staff:read", "billing:read", "orders:read"]), "orders:read")).toBe(true);
    expect(can(collaborator(null), "owner")).toBe(false);
  });
});

describe("normalising a role's keys", () => {
  it("adds the read of every write, drops what cannot be granted, and puts them in order", () => {
    expect(normalisePermissions(["products:write", "orders:write", "orders:read", "staff:write", "owner", "nonsense"])).toEqual(["orders:read", "orders:write", "products:read", "products:write"]);
    expect(normalisePermissions([])).toEqual([]);
    expect(normalisePermissions(["staff:read", "billing:read"])).toEqual(["billing:read", "staff:read"]);
  });

  it("is idempotent", () => {
    const once = normalisePermissions(["website:write", "analytics:read"]);
    expect(normalisePermissions(once)).toEqual(once);
  });

  it("is made from a role editor's levels", () => {
    expect(permissionsFromLevels({ orders: "write", products: "read", customers: "none" })).toEqual(["orders:read", "orders:write", "products:read"]);
    expect(permissionsFromLevels({ staff: "write", billing: "write" })).toEqual([]); // not grantable
    expect(permissionsFromLevels({})).toEqual([]);
    expect(levelIn(["orders:read", "orders:write", "products:read"], "orders")).toBe("write");
    expect(levelIn(["orders:read", "orders:write", "products:read"], "products")).toBe("read");
    expect(levelIn(["orders:read"], "customers")).toBe("none");
  });
});

describe("the key a page needs", () => {
  it("is its navigation section's, with read for a page and write for an action", () => {
    expect(permissionOfPath("/orders")).toBe("orders:read");
    expect(permissionOfPath("/orders/[orderId]")).toBe("orders:read");
    expect(permissionOfPath("/orders/6f1c0b9e/packing-slip")).toBe("orders:read");
    expect(permissionOfPath("/orders", "write")).toBe("orders:write");
    expect(permissionOfPath("/products/new")).toBe("products:read");
    expect(permissionOfPath("/discounts/[discountId]", "write")).toBe("marketing:write");
    expect(permissionOfPath("/analytics/finance")).toBe("analytics:read");
    expect(permissionOfPath("/pages/[pageId]")).toBe("website:read");
    expect(permissionOfPath("/settings/design")).toBe("website:read"); // Design is the Website's
    expect(permissionOfPath("/settings/shipping")).toBe("settings:read");
    expect(permissionOfPath("/bookings/staff/[staffId]")).toBe("bookings:read");
    expect(permissionOfPath("/hosts")).toBe("bookings:read");
  });

  it("is in the staff and billing areas for the team and the plan, which live in the Settings sidebar", () => {
    expect(areaOfPath("/staff")).toBe("staff");
    expect(areaOfPath("/staff/roles")).toBe("staff");
    expect(areaOfPath("/billing")).toBe("billing");
    // The books (D512) beside them, and a form's responses (D705) under the website's Forms, name their own areas too (D851).
    expect(areaOfPath("/settings/books")).toBe("books");
    expect(areaOfPath("/settings/books/vat/[term]")).toBe("books");
    expect(areaOfPath("/forms")).toBe("website");
    expect(areaOfPath("/forms/responses/[formId]")).toBe("customers");
    // Both pages are owner-only (`needs: "owner"` in the admin map), so the key they ask for is the owner's in this wave:
    // staff:write and billing:write are held by owners only, and the read keys serve the activity log's team entries.
    for (const access of ["read", "write"] as const) {
      expect(permissionOfPath("/staff", access)).toBe("owner");
      expect(permissionOfPath("/billing", access)).toBe("owner");
    }
  });

  it("is the owner key for a page marked owner-only", () => {
    const ownerOnly = ADMIN_PAGES.filter((p) => p.area === "store" && p.needs === "owner");
    expect(ownerOnly.map((p) => p.id)).toEqual(expect.arrayContaining(["assistant", "returns.settings", "payments", "analytics.settings", "billing", "staff"]));
    // Features (D178) is read with the settings; switching is the owner's (the action asks for it).
    expect(permissionOfPath("/settings/features")).toBe("settings:read");
    for (const page of ownerOnly) expect([page.id, permissionOfPath(page.path)]).toEqual([page.id, "owner"]);
    expect(permissionOfPath("/assistant")).toBe("owner");
    expect(permissionOfPath("/settings/payments")).toBe("owner");
  });

  it("is nothing for the activity log, which every member opens and which narrows itself to what they can read", () => {
    expect(permissionOfPath("/activity")).toBeNull();
    expect(permissionOfPath("/activity", "write")).toBeNull();
  });

  it("is nothing for Home, which is membership only", () => {
    expect(permissionOfPath("")).toBeNull();
    expect(areaOfPath("")).toBeNull();
    expect(permissionOfPath("/setup")).toBeNull();
  });

  it("tolerates a slash or two", () => {
    expect(permissionOfPath("orders")).toBe("orders:read");
    expect(permissionOfPath("/orders/")).toBe("orders:read");
  });

  it("is known for every page of the store admin: a page with no area is Home's and nothing else", () => {
    const keys = storePageKeys();
    const noArea = keys.filter((k) => k.key === null).map((k) => k.id).sort();
    expect(noArea).toEqual(["activity", "overview", "setup", "setup.step"]);
    expect(keys.length).toBe(ADMIN_PAGES.filter((p) => p.area === "store").length);
  });

  it("reads the area an item names (D851): an item given another area takes its own pages along, and no other page changes", () => {
    const changed = structuredClone(STORE_SECTIONS);
    const payouts = changed.flatMap((s) => s.groups.flatMap((g) => g.items)).find((i) => i.path === "/analytics/payouts")!;
    payouts.area = "orders";
    const areas = navAreas(changed);
    expect(areaIn(areas, "/analytics/payouts")).toBe("orders");
    expect(areaIn(areas, "/analytics/payouts/[payoutId]")).toBe("orders");
    expect(areaIn(areas, "/analytics/finance")).toBe("analytics");
    expect(areaIn(areas, "/analytics")).toBe("analytics");
    // The data itself is untouched: the store's navigation still says analytics.
    expect(areaOfPath("/analytics/payouts")).toBe("analytics");
  });

  it("puts a page of cards in its section's area, and an address under it with no item of its own there too", () => {
    expect(areaOfPath("/marketing")).toBe("marketing");
    expect(areaOfPath("/website")).toBe("website");
    expect(areaOfPath("/settings")).toBe("settings");
    expect(areaOfPath("/settings/somewhere-new")).toBe("settings");
  });

  it("puts every address in the navigation in an area the keys know", () => {
    for (const section of STORE_SECTIONS) {
      for (const path of sectionPaths(section)) {
        const area = areaOfPath(path);
        expect([path, area !== null && (AREAS as readonly string[]).includes(area)]).toEqual([path, true]);
      }
    }
  });
});

describe("the role templates", () => {
  it("are the eight the owner is offered", () => {
    expect(ROLE_TEMPLATE_KEYS).toEqual(["orders", "products", "marketing", "content", "analytics", "support", "accountant", "read_only"]);
    expect(Object.values(ROLE_TEMPLATES).map((t) => t.name)).toEqual(["Orders", "Products", "Marketing", "Content", "Analytics", "Support agent", "Accountant", "Read-only"]);
    // The accountant (B6, D512) keeps the books and reads what lies behind them; nothing else is theirs to change.
    expect(ROLE_TEMPLATES.accountant.permissions.filter((k) => k.endsWith(":write"))).toEqual(["books:write"]);
    expect(ROLE_TEMPLATES.read_only.permissions).toContain("books:read");
    // Support (D216): an agent answers in the inbox and looks up orders, customers and products; the read-only role can read the inbox.
    expect(ROLE_TEMPLATES.support.permissions).toEqual(["orders:read", "products:read", "customers:read", "support:read", "support:write"]);
    expect(ROLE_TEMPLATES.read_only.permissions).toContain("support:read");
  });

  it("hold only grantable keys, already normalised", () => {
    for (const [key, template] of Object.entries(ROLE_TEMPLATES)) {
      expect([key, template.permissions]).toEqual([key, normalisePermissions(template.permissions)]);
      for (const permission of template.permissions) expect(GRANTABLE_PERMISSIONS as readonly string[]).toContain(permission);
      expect(template.description.length).toBeGreaterThan(10);
    }
  });

  it("do what their names say", () => {
    const holder = (key: keyof typeof ROLE_TEMPLATES) => withRole(ROLE_TEMPLATES[key].permissions);
    expect(can(holder("orders"), "orders:write")).toBe(true);
    expect(can(holder("orders"), "products:write")).toBe(false);
    expect(can(holder("products"), "products:write")).toBe(true);
    expect(can(holder("products"), "orders:read")).toBe(false);
    expect(can(holder("marketing"), "marketing:write")).toBe(true);
    expect(can(holder("marketing"), "analytics:read")).toBe(true);
    expect(can(holder("content"), "website:write")).toBe(true);
    expect(can(holder("content"), "settings:read")).toBe(false);
    expect(can(holder("analytics"), "analytics:read")).toBe(true);
  });

  it("make read-only see everything but billing and the team, and change nothing", () => {
    const readOnly = withRole(ROLE_TEMPLATES.read_only.permissions);
    for (const area of WORKING_AREAS) {
      expect([area, can(readOnly, `${area}:read`)]).toEqual([area, true]);
      expect([area, can(readOnly, `${area}:write`)]).toEqual([area, false]);
    }
    for (const key of ["billing:read", "billing:write", "staff:read", "staff:write", "owner"] as const) expect([key, can(readOnly, key)]).toEqual([key, false]);
  });
});

describe("collaborators", () => {
  const now = new Date("2026-10-03T12:00:00Z");

  it("last 1 to 365 days, 30 by default, whole days only", () => {
    expect(COLLABORATOR_DAYS).toEqual({ min: 1, max: 365, default: 30 });
    expect(collaboratorDays(30)).toBe(30);
    expect(collaboratorDays("14")).toBe(14);
    expect(collaboratorDays(1)).toBe(1);
    expect(collaboratorDays(365)).toBe(365);
    for (const bad of [0, 366, -1, 1.5, "", "x", null, undefined, NaN, "0"]) expect([bad, collaboratorDays(bad)]).toEqual([bad, null]);
  });

  it("end the given number of days after they are invited", () => {
    expect(collaboratorExpiry(now, 30).toISOString()).toBe("2026-11-02T12:00:00.000Z");
    expect(collaboratorExpiry(now, 1).toISOString()).toBe("2026-10-04T12:00:00.000Z");
  });

  it("have ended at the moment they expire, not a moment after", () => {
    const expires = new Date("2026-10-10T00:00:00Z");
    expect(accessEnded(expires, new Date("2026-10-09T23:59:59Z"))).toBe(false);
    expect(accessEnded(expires, expires)).toBe(true);
    expect(accessEnded(expires, new Date("2026-10-10T00:00:01Z"))).toBe(true);
    expect(accessEnded(null, now)).toBe(false);
    expect(accessEnded(undefined, now)).toBe(false);
  });
});
