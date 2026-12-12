import { type ReactNode, ViewTransition } from "react";

/**
 * A page that gives way smoothly to the next (D965): the templates of the store's and Kaizena Flow's own site's routes wrap each page in
 * it, so a page that comes in or leaves on a move between pages takes the class `kzp`, timed in the theme's stylesheet
 * (`pageMoveCss()`). Nothing else that changes on a page (an added product, a filter, a part that loads) moves it (`default="none"`).
 * Browsers without view transitions show the next page at once, as before. A server component: it adds no script to the page.
 */
export function PageMove({ children }: { children: ReactNode }) {
  return (
    <ViewTransition enter="kzp" exit="kzp" default="none">
      {children}
    </ViewTransition>
  );
}
