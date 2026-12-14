import type { Metadata } from "next";
import { connection } from "next/server";

import { StyleGuideCanvas } from "@/components/admin/style-guide-canvas";
import { StyleGuideDownload } from "@/components/admin/style-guide-download";
import { PageHeader } from "@/components/admin/ui";
import { adminLangOf } from "@/lib/admin-lang";
import { BLOCKS_CATALOGUE } from "@/lib/admin-words/blocks";
import { DESIGN_WORDS } from "@/lib/admin-words/design";
import { STYLE_GUIDE_WORDS } from "@/lib/admin-words/style-guide";
import { designTokens, tokenFile, tokensCss } from "@/lib/style-guide";
import { requirePlatformReader } from "@/server/auth";
import { getPlatformChrome } from "@/server/platform-navigation";

export const metadata: Metadata = { title: "Style guide for Kaizena Flow's site" };

/** Kaizena Flow's own site's live theme as a style guide (D976), as a store's is: drawn in the site's look, with its tokens to download. */
export default async function PlatformStyleGuidePage() {
  await connection();
  const account = await requirePlatformReader();
  const lang = adminLangOf(account.adminLocale);
  const all = DESIGN_WORDS[lang];
  const w = STYLE_GUIDE_WORDS[lang];
  const chrome = await getPlatformChrome();
  const settings = chrome.theme.settings;
  const name = "Kaizena Flow";
  return (
    <div className="flex flex-col gap-6">
      <PageHeader back={{ href: "/admin/platform/site-design", label: w.platformBack }} title={w.title} description={w.description} />
      <StyleGuideDownload
        tokens={JSON.stringify(designTokens(settings, name), null, 2)}
        css={tokensCss(settings, name)}
        files={{ tokens: tokenFile(name, "tokens.json"), css: tokenFile(name, "variables.css") }}
        words={{ download: w.download, downloadHint: w.downloadHint, more: w.more, css: w.css, cssHint: w.cssHint }}
      />
      <StyleGuideCanvas
        settings={settings}
        customCss={chrome.customCss}
        owner={null}
        words={w}
        colourNames={all.editor.palette}
        readability={all.readability}
        eases={BLOCKS_CATALOGUE[lang].hover.eases}
      />
    </div>
  );
}
