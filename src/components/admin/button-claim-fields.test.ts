import { createElement } from "react";
import { renderToString } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { claimCodeEn } from "@/lib/admin-messages/claim-code.en";
import type { ButtonBlock } from "@/lib/page-content";
import type { ClaimChoices } from "@/server/claim-codes";

import { ButtonFields } from "./page-builder-fields";
import { ClaimCodesContext, linkKindOf } from "./page-builder-fields-base";

/**
 * A button that claims a discount (D932): *Link to* offers Discount where the page editor can ask for the store's codes, a claim link reads as
 * one, and the field chooses among the store's codes, which arrive with its words when it opens (never with the editor's first load).
 */

const button = (href: string): ButtonBlock => ({ id: "b", type: "button", label: "Claim your discount", href });
const element = (href: string, ask: (() => Promise<ClaimChoices>) | null) =>
  createElement(ClaimCodesContext, { value: ask }, createElement(ButtonFields, { block: button(href), onChange: () => {} }));
const clean = (html: string) => html.replace(/<!-- -->/g, "");

const codes = [
  { code: "SOMMER10", active: true },
  { code: "VINTER", active: false },
];

describe("a button that claims a discount", () => {
  it("reads a claim link as a discount, and every other address as before", () => {
    expect(linkKindOf("/cart/code/SOMMER10")).toBe("discount");
    expect(linkKindOf("/cart/code/SOMMER10?to=%2Fproducts")).toBe("discount");
    // Kaizena Flow's own site (D934): a plan's code, claimed at sign-up; a sign-up link without one stays an address.
    expect(linkKindOf("/sign-up?code=START20")).toBe("discount");
    expect(linkKindOf("/sign-up")).toBe("address");
    expect(linkKindOf("/cart")).toBe("address");
    expect(linkKindOf("#modal-offer")).toBe("popup");
  });

  it("is offered only where the store's codes can be asked for; elsewhere a claim link is an address", () => {
    expect(clean(renderToString(element("", null)))).not.toContain(">Discount<");
    const own = clean(renderToString(element("/cart/code/SOMMER10", null)));
    expect(own).not.toContain(">Discount<");
    expect(own).toContain('value="/cart/code/SOMMER10"');
  });

  it("waits for the codes, asked once the field has opened, never while the editor draws it", () => {
    let asked = 0;
    const out = clean(renderToString(element("/cart/code/SOMMER10", async () => (asked++, { codes, words: claimCodeEn }))));
    expect(out).toContain(">Discount<");
    expect(out).toContain("Loading…");
    // Drawing calls no action: an action called while rendering would update the router mid-render (the field asks in an effect).
    expect(asked).toBe(0);
    // No address field: the code is all Homer chooses.
    expect(out).not.toContain("A page on this site, another site");
  });
});
