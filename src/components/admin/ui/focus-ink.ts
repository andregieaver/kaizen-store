import type { CSSProperties } from "react";

/**
 * The ink look of Kaizena Flow's own site (docs/site-design.md section 0, D948) on the pages before signing in (`FocusFrame`): every colour
 * role but the charts (a focus page draws none) as plain hex, so `focus-ink.test.ts` holds every pair of `CONTRAST_RULES`. The palette is
 * `docs/site-pages/ink.ts`'s: Ink, Graphite, Seam, Paper, Mist, Stone, Indigo, Saffron. Ink in light and dark alike, whatever scheme the
 * account chose, since nobody is signed in yet.
 *
 * Written on the frame's own element, not in the admin's stylesheet, so no other admin page loads them (the stylesheet budget of
 * `e2e/performance.spec.ts`).
 */
export const FOCUS_ROLES = {
  canvas: "#0c0d12",
  card: "#16171e",
  sunken: "#1c1d25",
  rail: "#08090c",
  "rail-icon": "#8b8e9a",
  ink: "#f3f2ee",
  "ink-2": "#c5c7d0",
  muted: "#8b8e9a",
  faint: "#5d606b",
  line: "#272933",
  edge: "#363844",
  inverse: "#f3f2ee",
  "inverse-ink": "#0c0d12",

  brand: "#f3f2ee",
  "brand-ink": "#0c0d12",
  "brand-hover": "#ffffff",
  "brand-text": "#a6aeff",
  "brand-soft": "#1f2140",
  focus: "#a6aeff",

  "positive-solid": "#4ade80",
  "positive-text": "#6ee7a0",
  "positive-soft": "#14281d",
  "positive-line": "#24503a",
  "warning-solid": "#ffc35c",
  "warning-text": "#ffc35c",
  "warning-soft": "#2e2716",
  "warning-line": "#5a4a22",
  "danger-solid": "#e4554f",
  "danger-text": "#ff8a80",
  "danger-soft": "#2e1d1f",
  "danger-line": "#5c3330",
  "neutral-solid": "#8b8e9a",
  "neutral-text": "#c5c7d0",
  "neutral-soft": "#1f2028",
  "neutral-line": "#363844",
  "insight-solid": "#a6aeff",
  "insight-text": "#a6aeff",
  "insight-soft": "#1f2140",
  "insight-line": "#3a3f73",
} as const;

/**
 * The admin's older names, given their roles again on the frame: `admin.css` works them out on <html> (`html[data-admin]:root`), from
 * the account's scheme, and a value worked out there does not follow a role changed further down. `focus-ink.test.ts` holds this to
 * every name that block sets.
 */
export const FOCUS_OLDER_NAMES = {
  background: "var(--card)",
  foreground: "var(--ink)",
  surface: "var(--sunken)",
  border: "var(--line)",
  "brand-solid": "var(--brand)",
  "brand-ring": "color-mix(in srgb, var(--focus) 32%, transparent)",
  "brand-wash": "color-mix(in srgb, var(--brand) 8%, transparent)",
  danger: "var(--danger-text)",
  accent: "var(--brand)",
  "accent-foreground": "var(--brand-ink)",
  "admin-canvas": "var(--canvas)",
  "shadow-md": "var(--shadow-float)",
  "shadow-float": "0 12px 32px -8px rgb(5 6 9 / 0.6), 0 2px 6px rgb(5 6 9 / 0.35)",
  "shadow-modal": "0 40px 80px -24px rgb(5 6 9 / 0.7)",
} as const;

/** The frame's `style`: the roles, the older names, and the browser's own parts (fields, scroll bars) in dark. */
export const FOCUS_STYLE = {
  ...Object.fromEntries(Object.entries({ ...FOCUS_ROLES, ...FOCUS_OLDER_NAMES }).map(([name, value]) => [`--${name}`, value])),
  accentColor: "var(--brand)",
  colorScheme: "dark",
} as CSSProperties;

/** The site's headlines (D59, self-hosted, loaded by `FontLinks` in the frame): Mona Sans, semibold, for the name and the title. */
export const FOCUS_HEADLINE = { fontFamily: '"Mona Sans", ui-sans-serif, system-ui, sans-serif', fontWeight: 600 } as const satisfies CSSProperties;
