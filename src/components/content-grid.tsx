import { cache, type ComponentProps, type ReactNode, ViewTransition } from "react";

import { t } from "@/lib/i18n";
import { morphName } from "@/lib/picture-sizes";

import { ContentGridTiles } from "./content-grid-tiles";

/** The names a product's picture already carries on the page being drawn (React's `cache()`: one set a request on the server; in a
 *  test's plain render, a set a call, so each card keeps its name). */
const named = cache(() => new Set<string>());

/**
 * A product's picture on a card that keeps its name to the product's page (D965): following the card (`ProductCard`, a grid's product
 * tile), the browser moves the picture to the page's main picture (`ProductGallery`), as the page gives way. Only its first card on a
 * page carries the name: two with one name would stop the move. Nothing happens on any other change (`default="none"`). Here, as every
 * store route that draws a card loads this file already (`route-load.graph.test.ts`).
 */
export function morphPicture(productId: string, picture: ReactNode): ReactNode {
  const seen = named();
  const name = morphName(productId);
  if (seen.has(name)) return picture;
  seen.add(name);
  return (
    <ViewTransition name={name} share="kzm" default="none">
      {picture}
    </ViewTransition>
  );
}

/**
 * A content grid's tiles (D51) on the site: `ContentGridTiles` with the words of the grid's language. The page builder's canvas draws
 * `ContentGridTiles` itself and loads that language on demand (bloat review step 2.29), so the admin's scripts hold no storefront language.
 * A product's picture keeps its name to the product's page (D965).
 */
export function ContentGridView(props: Omit<ComponentProps<typeof ContentGridTiles>, "m">) {
  return <ContentGridTiles {...props} m={t(props.data.lang)} morph={morphPicture} />;
}
