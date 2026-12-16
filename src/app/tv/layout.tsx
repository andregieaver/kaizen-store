import "../globals.css";
import "./tv.css";

import type { Metadata, Viewport } from "next";

import { FontLinks } from "@/components/font-links";
import { TV_FONTS } from "@/lib/tv-board";

export const metadata: Metadata = {
  title: "Kaizena Flow TV",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
  // An app on a phone's home screen (D1028): full screen, reopening the board it was added from.
  manifest: "/tv/manifest.webmanifest",
  appleWebApp: { capable: true, title: "TV board", statusBarStyle: "black-translucent" },
};

export const viewport: Viewport = { themeColor: "#0c0d12", colorScheme: "dark" };

/** The TV board's own root (D1014): a screen on a wall, no site chrome and no admin around it; the fonts of all five looks load once. */
export default function TvLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="overflow-hidden bg-black antialiased">
        <FontLinks families={Object.values(TV_FONTS).flat()} />
        {children}
      </body>
    </html>
  );
}
