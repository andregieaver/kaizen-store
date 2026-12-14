import type { Metadata } from "next";

import { StyleGuideCanvas } from "@/components/admin/style-guide-canvas";
import { StyleGuideDownload } from "@/components/admin/style-guide-download";
import { PageHeader } from "@/components/admin/ui";
import { adminLangOf } from "@/lib/admin-lang";
import { BLOCKS_CATALOGUE } from "@/lib/admin-words/blocks";
import { DESIGN_WORDS } from "@/lib/admin-words/design";
import { STYLE_GUIDE_WORDS } from "@/lib/admin-words/style-guide";
import { designTokens, tokenFile, tokensCss } from "@/lib/style-guide";
import { requirePermission } from "@/server/permissions";

export const metadata: Metadata = { title: "Style guide" };

/**
 * The store's live theme as a style guide (D976): its colours, fonts, type, shapes and hover drawn as the store draws them, with each value
 * and variable beside it, and its tokens to download. For anyone who may see the website (`website:read`); it changes nothing.
 */
export default async function StoreStyleGuidePage({ params }: PageProps<"/admin/[store]/settings/design/style-guide">) {
  const { store, account } = await requirePermission((await params).store, "website:read");
  const lang = adminLangOf(account.adminLocale);
  const all = DESIGN_WORDS[lang];
  const w = STYLE_GUIDE_WORDS[lang];
  const settings = store.theme.settings;
  return (
    <div className="flex flex-col gap-6">
      <PageHeader back={{ href: `/admin/${store.slug}/settings/design`, label: w.back }} title={w.title} description={w.description} />
      <StyleGuideDownload
        tokens={JSON.stringify(designTokens(settings, store.name), null, 2)}
        css={tokensCss(settings, store.name)}
        files={{ tokens: tokenFile(store.name, "tokens.json"), css: tokenFile(store.name, "variables.css") }}
        words={{ download: w.download, downloadHint: w.downloadHint, more: w.more, css: w.css, cssHint: w.cssHint }}
      />
      <StyleGuideCanvas
        settings={settings}
        customCss={store.customCss}
        owner={store.id}
        words={w}
        colourNames={all.editor.palette}
        readability={all.readability}
        eases={BLOCKS_CATALOGUE[lang].hover.eases}
      />
    </div>
  );
}
