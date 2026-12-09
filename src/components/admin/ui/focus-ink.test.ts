import { readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import { BRAND_ROLES, CONTRAST_RULES, SIGNALS, SIGNAL_PARTS, SURFACE_ROLES } from "@/lib/admin-schemes";
import { contrastRatio } from "@/lib/theme";

import { FOCUS_OLDER_NAMES, FOCUS_ROLES, FOCUS_STYLE } from "./focus-ink";

/**
 * The pages before signing in (`FocusFrame`) in the ink look of Kaizena Flow's own site (D948): the frame sets every colour role but the
 * charts as plain hex, keeps every pair of `CONTRAST_RULES` readable, and gives the admin's older names their roles again on itself (they
 * are worked out on <html>, where the account's scheme is). The admin's stylesheet sets only the page under the frame (`focus.css`).
 */

const roles: Record<string, string> = FOCUS_ROLES;
const ROLES = [...SURFACE_ROLES, ...BRAND_ROLES, ...SIGNALS.flatMap((signal) => SIGNAL_PARTS.map((part) => `${signal}-${part}`))];
const adminDir = join(__dirname, "../../../app/admin");
const uncomment = (file: string) => readFileSync(join(adminDir, file), "utf8").replace(/\/\*[\s\S]*?\*\//g, "");

describe("the focus frame's ink (focus-ink.ts)", () => {
  it.each(ROLES)("sets --%s as plain hex", (role) => {
    expect(roles[role], `--${role}`).toMatch(/^#[0-9a-f]{6}$/);
  });

  it.each(CONTRAST_RULES.map(([fg, bg, min, what]) => [what, fg, bg, min] as const))("keeps %s readable", (_what, fg, bg, min) => {
    expect(contrastRatio(roles[fg], roles[bg])).toBeGreaterThanOrEqual(min);
  });

  it("gives every older name admin.css sets on <html> its role again, and writes them all on the frame", () => {
    const root = /html\[data-admin\]:root \{([^}]*)\}/.exec(uncomment("admin.css"))?.[1] ?? "";
    const older = [...root.matchAll(/--([a-z-]+)\s*:\s*(?:var|color-mix)\(/g)].map((m) => m[1]);
    expect(older.length).toBeGreaterThan(5);
    for (const name of older) expect(name in FOCUS_OLDER_NAMES, `--${name}`).toBe(true);
    const style: Record<string, unknown> = FOCUS_STYLE as Record<string, unknown>;
    for (const name of [...ROLES, ...older]) expect(style[`--${name}`], `--${name}`).toBeTruthy();
    expect(style.colorScheme).toBe("dark");
  });

  it("leaves the admin's stylesheet only the page under the frame, loaded after admin.css", () => {
    const layout = readFileSync(join(adminDir, "layout.tsx"), "utf8");
    expect(layout.indexOf('import "./focus.css"')).toBeGreaterThan(layout.indexOf('import "./admin.css"'));
    expect(uncomment("focus.css").replace(/\s+/g, " ").trim()).toBe(
      'html[data-admin]:has([data-admin-layout="focus"]) { --admin-canvas: #0c0d12; color-scheme: dark; }',
    );
  });
});
