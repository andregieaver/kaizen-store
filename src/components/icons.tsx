import type { BarIcon } from "@/lib/navigation";

/** The storefront's few icons, drawn inline so they cost no request. */
const PATHS = {
  bag: "M6 8h12l-1 12H7L6 8zm3 0V6a3 3 0 016 0v2",
  user: "M12 12a4 4 0 100-8 4 4 0 000 8zm-7 8a7 7 0 0114 0",
  home: "M4 11l8-7 8 7v9h-5v-6H9v6H4v-9z",
  menu: "M4 7h16M4 12h16M4 17h16",
  globe: "M12 21a9 9 0 100-18 9 9 0 000 18zm-9-9h18M12 3c2.5 2.5 3.5 5.5 3.5 9s-1 6.5-3.5 9c-2.5-2.5-3.5-5.5-3.5-9s1-6.5 3.5-9z",
  chevron: "M6 9l6 6 6-6",
  heart: "M12 20s-7.5-4.6-7.5-10.2A4.3 4.3 0 0112 7.3a4.3 4.3 0 017.5 2.5C19.5 15.4 12 20 12 20z",
  search: "M11 18a7 7 0 100-14 7 7 0 000 14zm9 2l-4-4",
  chat: "M4 5h16v11H10l-5 4v-4H4V5z",
  mic: "M12 3a3 3 0 013 3v5a3 3 0 01-6 0V6a3 3 0 013-3zm-6 8a6 6 0 0012 0m-6 6v4",
  send: "M4 12l16-8-6 16-2.5-6.5L4 12z",
  close: "M6 6l12 12M18 6L6 18",
  check: "M5 12.5l4.5 4.5L19 7.5",
  sun: "M12 16a4 4 0 100-8 4 4 0 000 8zM12 2v2m0 16v2M4.9 4.9l1.4 1.4m11.4 11.4l1.4 1.4M2 12h2m16 0h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4",
  moon: "M12 3a6 6 0 009 9 9 9 0 11-9-9z",
  // My account's tabs (D480): the overview, orders and settings.
  grid: "M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z",
  box: "M12 3l8 4.5v9L12 21l-8-4.5v-9L12 3zm-8 4.5l8 4.5 8-4.5M12 12v9",
  sliders: "M21 4h-7M10 4H3M21 12h-9M8 12H3M21 20h-5M12 20H3M14 2v4M8 10v4M16 18v4",
  // Staff's tools on the live site, on phones (the pencil's menu, `StaffDock`).
  pencil: "M4 20h4L19 9l-4-4L4 16v4zM13.5 6.5l4 4",
  back: "M19 12H5m6-6l-6 6 6 6",
  code: "M8 7l-5 5 5 5m8-10l5 5-5 5",
  text: "M5 7V5h14v2M12 5v14m-3 0h6",
  layout: "M4 4h16v16H4zM4 9h16M9 9v11",
} as const;

export type IconName = keyof typeof PATHS;


export function Icon({ name, className = "size-6" }: { name: IconName; className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      aria-hidden="true"
      className={className}
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d={PATHS[name]} />
    </svg>
  );
}

/**
 * The icons a link in the phone's bottom bar can show (D949, `BAR_ICONS`), drawn as `Icon` draws them: those `Icon` has, and these. The bar
 * draws them on the server and the menu editor in the admin; no shopper's client part uses `BarIconView`.
 */
const BAR_MORE = {
  page: "M7 3h7l5 5v13H7zM14 3v5h5M10 13h6M10 17h6",
  tag: "M3 12V4h8l10 10-8 8L3 12zM7.5 7.5h.01",
  star: "M12 3.5l2.6 5.3 5.9.9-4.3 4.1 1 5.8-5.2-2.7-5.2 2.7 1-5.8-4.3-4.1 5.9-.9z",
  spark: "M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8zM19 16l.8 2.2L22 19l-2.2.8L19 22l-.8-2.2L16 19l2.2-.8z",
  book: "M4 5a2 2 0 012-2h13v16H6a2 2 0 00-2 2zm0 0v16M8 7h7",
  calendar: "M4 6h16v14H4zM4 10h16M8 3v4m8-4v4",
  mail: "M3 6h18v12H3zm0 0l9 7 9-7",
  info: "M12 21a9 9 0 100-18 9 9 0 000 18zm0-10v6m0-9h.01",
  play: "M12 21a9 9 0 100-18 9 9 0 000 18zM10 8.5v7l6-3.5z",
  signIn: "M14 4h5v16h-5M10 8l4 4-4 4m4-4H3",
} as const;

const BAR_PATHS: Record<BarIcon, string> = { ...BAR_MORE, home: PATHS.home, grid: PATHS.grid, bag: PATHS.bag, chat: PATHS.chat, user: PATHS.user, heart: PATHS.heart, search: PATHS.search, globe: PATHS.globe };

export function BarIconView({ name, className = "size-6" }: { name: BarIcon; className?: string }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className={className} fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
      <path d={BAR_PATHS[name]} />
    </svg>
  );
}
