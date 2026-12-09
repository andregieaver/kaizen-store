import { readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import { BRAND_ROLES, CONTRAST_RULES, SIGNALS, SIGNAL_PARTS, SURFACE_ROLES } from "@/lib/admin-schemes";
import { contrastRatio } from "@/lib/theme";

/**
 * The pages before signing in (`FocusFrame`) in the ink look of Kaizena Flow's own site (`focus.css`, 9 December 2026): the frame sets every
 * colour role but the charts as plain hex, keeps every pair of `CONTRAST_RULES` readable, gives the admin's older names their roles again on
 * itself (they are worked out on <html>, where the account's scheme is), and the admin's root layout loads it after `admin.css`.
 */

const css = readFileSync(join(__dirname, "focus.css"), "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
const layout = readFileSync(join(__dirname, "layout.tsx"), "utf8");
const adminCss = readFileSync(join(__dirname, "admin.css"), "utf8").replace(/\/\*[\s\S]*?\*\//g, "");

const frame = /html\[data-admin\] \[data-admin-layout="focus"\] \{([^}]*)\}/.exec(css)?.[1] ?? "";
const props = new Map([...frame.matchAll(/--([a-z0-9-]+)\s*:\s*([^;]+);/g)].map((m) => [m[1], m[2].trim()]));
const ROLES = [...SURFACE_ROLES, ...BRAND_ROLES, ...SIGNALS.flatMap((signal) => SIGNAL_PARTS.map((part) => `${signal}-${part}`))];

describe("the focus frame's ink (focus.css)", () => {
  it("is loaded by the admin's root layout after admin.css", () => {
    expect(layout.indexOf('import "./focus.css"')).toBeGreaterThan(layout.indexOf('import "./admin.css"'));
  });

  it.each(ROLES)("sets --%s as plain hex", (role) => {
    expect(props.get(role), `--${role}`).toMatch(/^#[0-9a-f]{6}$/);
  });

  it.each(CONTRAST_RULES.map(([fg, bg, min, what]) => [what, fg, bg, min] as const))("keeps %s readable", (_what, fg, bg, min) => {
    expect(contrastRatio(props.get(fg)!, props.get(bg)!)).toBeGreaterThanOrEqual(min);
  });

  it("gives every older name admin.css sets on <html> its role again", () => {
    const root = /html\[data-admin\]:root \{([^}]*)\}/.exec(adminCss)?.[1] ?? "";
    const older = [...root.matchAll(/--([a-z-]+)\s*:\s*var\(--([a-z0-9-]+)\)/g)].map((m) => m[1]);
    expect(older.length).toBeGreaterThan(5);
    for (const name of older) expect(props.has(name), `--${name}`).toBe(true);
  });
});
