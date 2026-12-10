import Image from "next/image";
import { PolicyLink } from "./policy-link";

import { Suspense, type CSSProperties, type ReactNode } from "react";

import { menuHoverStyle, type MenuHover } from "@/lib/menu-hover";
import type { MegaMenu, MenuPicture } from "@/lib/navigation";

import { Icon } from "./icons";
import { MenuCloser } from "./menu-closer";
import { MenuGlide } from "./menu-glide";

/** A menu's link as the site draws it, with the links under it (D85). */
export type MenuLinkNode = {
  key: string;
  href: string;
  text: string;
  external: boolean;
  newTab: boolean;
  /** A top link's mega menu (D87). */
  mega?: MegaMenu;
  /** Shown above the link in a mega menu (D87). */
  image?: MenuPicture;
  children: MenuLinkNode[];
};

/**
 * How a menu is laid out: side by side, with the links under a link in a
 * list that opens below it on hover or focus (`row`); one under another,
 * the links under a link indented beneath it (`column`); or the phone's
 * slide-out menu (`drawer`), as a column with larger targets.
 */
export type MenuLayout = "row" | "column" | "drawer";

const SUB_LINK = "flex min-h-10 items-center rounded-md px-3 text-sm hover:bg-surface";

/** A menu's links, nested as the owner placed them. Needs no script: lists under a link open on hover or keyboard focus. */
export function MenuTreeView({
  nodes,
  layout,
  linkClassName,
  newTabLabel,
  subLinksLabel = "",
  justify = "",
  hover,
}: {
  nodes: MenuLinkNode[];
  layout: MenuLayout;
  /** The top links' look; the links under them take the menu's own. */
  linkClassName: string;
  /** Read out after a link that opens a new tab, in the page's language. */
  newTabLabel: string;
  /** Read out on the phone's menu's arrow, before the link's own words ("Links under"), in the page's language. */
  subLinksLabel?: string;
  /** Where side-by-side links sit along the line (`justify-*` classes). */
  justify?: string;
  /** The links' hover and active effect (D207); side by side and in a column only, never the phone's menu. */
  hover?: MenuHover;
}) {
  if (nodes.length === 0) return null;
  const effect = layout === "drawer" ? null : menuHoverStyle(hover);
  const item = effect ? "kz-mi" : "";
  // With an effect the links sit in a box that carries it, with the marker that glides between them.
  const boxed = (list: ReactNode) =>
    effect ? (
      <div className="kz-menu relative" {...effect.attrs} {...(layout === "column" && { "data-mh-col": "" })} style={effect.style as CSSProperties}>
        {/* It reads the address (`usePathname()`), which a prerendered page only has in the browser: outside a boundary it would stop the
            page prerendering. The fallback is the same still marker. */}
        <Suspense fallback={<span className="kz-mi-ind" aria-hidden="true" />}>
          <MenuGlide slide={hover?.travel === "slide"} />
        </Suspense>
        {list}
      </div>
    ) : (
      list
    );
  const anchor = (node: MenuLinkNode, className: string, chevron = false, picture = false, policy: "sight" | "intent" = "intent") => {
    const body = (
      <>
        {picture && node.image && (
          <Image
            src={node.image.url}
            alt=""
            width={node.image.width}
            height={node.image.height}
            unoptimized
            className="aspect-[4/3] w-full rounded-lg bg-surface object-cover"
          />
        )}
        {node.text}
        {chevron && <Icon name="chevron" className="size-3.5 shrink-0 opacity-70" />}
        {node.newTab && <span className="sr-only"> {newTabLabel}</span>}
      </>
    );
    const newTab = node.newTab ? { target: "_blank", rel: "noopener noreferrer" } : node.external ? { rel: "noopener" } : {};
    return node.external || node.newTab ? (
      <a href={node.href} className={className} {...newTab}>
        {body}
      </a>
    ) : (
      <PolicyLink policy={policy} href={node.href} className={className}>
        {body}
      </PolicyLink>
    );
  };

  if (layout === "row") {
    // The links under a link, one list below it; deeper ones indented in it.
    const dropdown = (children: MenuLinkNode[], depth = 1) => (
      <ul className={depth === 1 ? "flex flex-col" : "flex flex-col pl-3"}>
        {children.map((child) => (
          <li key={child.key}>
            {anchor(child, SUB_LINK)}
            {child.children.length > 0 && dropdown(child.children, depth + 1)}
          </li>
        ))}
      </ul>
    );
    /**
     * A mega menu (D87): the links under a top link side by side in columns
     * across the width of the header (or the row the menu is in), each with
     * its picture and the links under it; centred if asked.
     */
    const mega = (node: MenuLinkNode, mega: MegaMenu) => {
      const columns = Math.max(1, mega.columns);
      return (
        <li key={node.key} className={`group/menu ${item}`} data-mega-menu data-menu-item>
          {/* The link reaches down to the panel's edge, so the panel stays open on the way to it. */}
          {anchor(node, `${linkClassName} relative gap-1 after:absolute after:inset-x-0 after:top-full after:h-6`, true, false, "sight")}
          {/* In a header, globals.css lays it along the whole header's bottom edge (`data-mega-panel`). */}
          <div data-mega-panel data-menu-panel className="invisible absolute inset-x-0 top-full z-40 opacity-0 transition-opacity group-focus-within/menu:visible group-focus-within/menu:opacity-100 group-hover/menu:visible group-hover/menu:opacity-100 motion-reduce:transition-none">
            {/* Its own alignment, not the menu block's (a centred header menu): `text-left`, unless asked to centre. */}
            <div className="border-y border-border bg-background text-left text-foreground shadow-lg">
              <ul
                className={`mx-auto flex max-w-[var(--content-width,64rem)] flex-wrap gap-6 px-4 py-6 ${mega.center ? "justify-center text-center" : ""}`}
              >
                {node.children.map((child) => (
                  <li
                    key={child.key}
                    className="flex min-w-0 flex-col gap-2"
                    style={{ width: `calc((100% - ${columns - 1} * 1.5rem) / ${columns})` }}
                  >
                    {anchor(child, `flex flex-col gap-2 font-medium hover:underline ${mega.center ? "items-center" : ""}`, false, true)}
                    {child.children.length > 0 && (
                      <ul className="flex flex-col gap-1 text-sm">
                        {child.children.map((grandchild) => (
                          <li key={grandchild.key}>{anchor(grandchild, "inline-flex min-h-8 items-center text-muted hover:text-foreground hover:underline")}</li>
                        ))}
                      </ul>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </li>
      );
    };
    return boxed(
      <ul className={`flex flex-wrap items-center gap-1 ${justify}`}>
        {/* A pressed link closes its open list or mega menu (the header stays as the next page is shown). */}
        <MenuCloser />
        {nodes.map((node) => node.mega && node.children.length > 0 ? mega(node, node.mega) : (
          <li key={node.key} className={`group/menu relative ${item}`} data-menu-item>
            {anchor(node, `${linkClassName} gap-1`, node.children.length > 0, false, "sight")}
            {node.children.length > 0 && (
              // `pt-1` bridges the gap, so the list stays open on the way down to it. As wide as its longest link (to 20rem), its words
              // starting at the left edge whatever the menu block's own alignment (a centred header menu).
              <div data-menu-panel className="invisible absolute top-full left-0 z-40 w-max min-w-52 max-w-xs pt-1 text-left opacity-0 transition-opacity group-focus-within/menu:visible group-focus-within/menu:opacity-100 group-hover/menu:visible group-hover/menu:opacity-100 motion-reduce:transition-none">
                <div className="rounded-lg border border-border bg-background p-1 text-foreground shadow-lg">{dropdown(node.children)}</div>
              </div>
            )}
          </li>
        ))}
      </ul>,
    );
  }

  const list = (items: MenuLinkNode[], depth: number): ReactNode => (
    <ul className={`flex flex-col ${layout === "column" ? "gap-1" : ""} ${depth > 0 ? "pl-4" : ""}`}>
      {items.map((node) =>
        layout === "drawer" && node.children.length > 0 ? (
          // The phone's menu folds the links under a link away until asked (closed at first): the link still goes where it goes, and
          // the arrow beside it, never around it, opens the links under it. A native <details>, so it works before any script.
          <li key={node.key} className="relative">
            {anchor(node, `${depth > 0 ? "flex min-h-11 items-center text-base" : linkClassName} pr-12`)}
            <details className="group">
              <summary
                className={`absolute right-0 top-0 flex w-11 cursor-pointer list-none items-center justify-center rounded-md hover:bg-surface [&::-webkit-details-marker]:hidden ${depth > 0 ? "h-11" : "h-12"}`}
              >
                <Icon name="chevron" className="size-4 shrink-0 opacity-70 transition-transform group-open:rotate-180" />
                <span className="sr-only">
                  {subLinksLabel} {node.text}
                </span>
              </summary>
              {list(node.children, depth + 1)}
            </details>
          </li>
        ) : (
          <li key={node.key} className={item || undefined}>
            {anchor(node, depth > 0 && layout === "drawer" ? "flex min-h-11 items-center text-base" : linkClassName)}
            {node.children.length > 0 && list(node.children, depth + 1)}
          </li>
        ),
      )}
    </ul>
  );
  return boxed(list(nodes, 0));
}
