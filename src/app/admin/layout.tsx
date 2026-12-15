import type { Metadata } from "next";
import { Suspense } from "react";

import { AdminProgress } from "@/components/admin/admin-progress";
import { NativeApp } from "@/components/admin/native-app";
import { EarlyPresses } from "@/components/early-presses";
import { SpeedBeacon } from "@/components/speed-beacon";
import { railNamesScript } from "@/lib/admin-rail";
import { adminLangScript } from "@/lib/admin-lang";
import { leavePopScript } from "@/lib/leave-guard";
import { adminSchemeScript } from "@/lib/admin-schemes";
import { ADMIN_COLOR_KEY, colorModeScript } from "@/lib/color-mode";
import { siteIcons } from "@/lib/site-icons";
import { getPlatformFavicon } from "@/server/platform-navigation";
// The client parts nearly every admin page draws, in the chunk every admin route loads (see the file).
import "@/components/admin/shared-client-parts";

import "./admin-entry.css";
// The colour schemes (docs/admin-style.md section 4), each setting the colour roles; `admin.css` reads only the roles.
import "./schemes/meadow.css";
import "./schemes/indigo.css";
import "./admin.css";
// The page under the sign-in frame in ink (D948); the frame's own roles are on it (`focus-ink.ts`).
import "./focus.css";

export async function generateMetadata(): Promise<Metadata> {
  return {
    title: { default: "Kaizena Flow admin", template: "%s · Kaizena Flow admin" },
    robots: { index: false, follow: false },
    // Kaizen's icon (D62).
    icons: siteIcons(await getPlatformFavicon()),
    // Installable (D361): opens the admin on its own, its service worker registered by the signed-in shell.
    manifest: "/admin/manifest.webmanifest",
  };
}

export default function AdminRootLayout({ children }: LayoutProps<"/admin">) {
  return (
    // The account's light or dark (D99) and colour scheme (D221) are on <html> before the page is drawn, so it never flashes other colours;
    // so is whether the rail shows its sections' names (D262), so it never widens after, and the account's language (D312 A0) on its `lang`.
    // The leave guard's Back listener comes first too, before the router's (D787).
    <html lang="en" data-admin="" className="h-full scroll-pt-20 antialiased" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: colorModeScript(ADMIN_COLOR_KEY) + adminSchemeScript() + railNamesScript() + adminLangScript() + leavePopScript() }} />
      </head>
      <body className="min-h-full bg-sunken font-sans">
        {/* A box pressed before its part's scripts arrive is kept for React to hear (`early-press.ts`); its first script goes in <head>. */}
        <EarlyPresses />
        {/* Reads the address, so it waits in its own boundary and never holds the page back. */}
        <Suspense fallback={null}>
          <AdminProgress />
        </Suspense>
        {children}
        {/* The phone app's own parts (D908): nothing in a browser, which never loads them. */}
        <NativeApp />
        {/* How fast the admin is for the people working in it (D390): the speed beacon, no cookie or identifier, GPC and DNT honoured. */}
        <SpeedBeacon own="admin" />
      </body>
    </html>
  );
}
