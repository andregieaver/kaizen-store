/**
 * The permission keys of a store's staff (wave 1, 1f, `docs/wave-1-trust.md` 4.6), as constants only: the keys, the
 * ones a custom role may hold and the ones only an owner holds. `src/lib/permissions.ts` builds the rules on them.
 *
 * No imports: `src/db/schema.ts` reads this file for the check on `store_roles.permissions`, and drizzle-kit loads it
 * without the app's path aliases.
 */

/**
 * The areas of a store's admin, the store navigation's sections (D147) plus `billing` and `staff`, which live in the Settings sidebar, and
 * `books` (B6, D512): the store's own books, Settings → Books, kept apart so an accountant may keep them without the rest of Settings.
 * `projects` (D903) is the team's projects and checklists, `courses` (D995) the store's courses and their lessons.
 */
export const AREAS = ["orders", "products", "customers", "marketing", "analytics", "website", "bookings", "support", "projects", "courses", "settings", "billing", "staff", "books"] as const;
export type Area = (typeof AREAS)[number];

/** The areas that are working areas: what an admin can do in without being the owner. */
export const WORKING_AREAS = ["orders", "products", "customers", "marketing", "analytics", "website", "bookings", "support", "projects", "courses", "settings"] as const satisfies readonly Area[];

export type Access = "read" | "write";
export type AreaPermission = `${Area}:${Access}`;
/** `owner` is the one key only the owner role holds (pages marked `needs: "owner"` and every action that checks the role). */
export type PermissionKey = AreaPermission | "owner";

export const AREA_PERMISSIONS: readonly AreaPermission[] = AREAS.flatMap((area) => [`${area}:read`, `${area}:write`] as const);
/** All 29 keys. */
export const PERMISSION_KEYS: readonly PermissionKey[] = [...AREA_PERMISSIONS, "owner"];

/** Held by owners only in this wave: a role must not be able to grant the power to change roles, the plan or what only the owner may. */
export const OWNER_HELD: readonly PermissionKey[] = ["owner", "staff:write", "billing:write"];

/** The 26 keys a custom role may contain. */
export const GRANTABLE_PERMISSIONS: readonly AreaPermission[] = AREA_PERMISSIONS.filter((key) => !(OWNER_HELD as readonly string[]).includes(key));

/**
 * What an `admin` with no custom role can do: every `read` and `write` of the working areas, and to see the team, the plan and the books
 * (changing the books is the owner's and a role's that grants it, such as the accountant's, D512).
 */
export const ADMIN_DEFAULT: readonly AreaPermission[] = [
  ...WORKING_AREAS.flatMap((area) => [`${area}:read`, `${area}:write`] as const),
  "staff:read",
  "billing:read",
  "books:read",
];

/** The areas a custom role chooses a level in (the role editor's rows): the working areas and the books. */
export const ROLE_AREAS = [...WORKING_AREAS, "books"] as const satisfies readonly Area[];

export const isPermissionKey = (value: unknown): value is PermissionKey => (PERMISSION_KEYS as readonly unknown[]).includes(value);
export const isGrantable = (value: unknown): value is AreaPermission => (GRANTABLE_PERMISSIONS as readonly unknown[]).includes(value);

/**
 * The areas a standalone account's workspace (D748 E7) serves: the people (customers, deals and leads), email automation, the sales figures, projects and checklists (D903),
 * support, courses on its course site (D1005), a few settings, the team, the plan and the books. Orders, products, the website and bookings are not there: their pages and
 * actions answer as for a key the member lacks (`memberCan()`, `canOpenPath()`), whatever the role holds.
 */
const WORKSPACE_AREAS: readonly string[] = ["customers", "marketing", "analytics", "support", "projects", "courses", "settings", "billing", "staff", "books"];

/** Whether a key works in a workspace: the owner's, or one of `WORKSPACE_AREAS`. */
export const allowedInWorkspace = (key: PermissionKey): boolean => key === "owner" || WORKSPACE_AREAS.includes(key.split(":")[0]);
