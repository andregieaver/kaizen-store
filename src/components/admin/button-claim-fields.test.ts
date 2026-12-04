import { createElement } from "react";
import { renderToString } from "react-dom/server";
import { describe, expect, it } from "vitest";

import type { ButtonBlock } from "@/lib/page-content";

import { ButtonFields } from "./page-builder-fields";
import { ClaimCodesContext, linkKindOf } from "./page-builder-fields-base";

/**
 * A button that claims a discount (D932): *Link to* offers Discount where the page editor has the store's codes, a claim link reads as one,
 * and the field chooses among the store's codes, with nothing about addresses to read.
 */

const button = (href: string): ButtonBlock => ({ id: "b", type: "button", label: "Claim your discount", href });
const draw = (href: string, codes: { code: string; active: boolean }[] | null) =>
  renderToString(createElement(ClaimCodesContext, { value: codes }, createElement(ButtonFields, { block: button(href), onChange: () => {} }))).replace(/<!-- -->/g, "");

describe("a button that claims a discount", () => {
  it("reads a claim link as a discount, and every other address as before", () => {
    expect(linkKindOf("/cart/code/SOMMER10")).toBe("discount");
    expect(linkKindOf("/cart/code/SOMMER10?to=%2Fproducts")).toBe("discount");
    expect(linkKindOf("/cart")).toBe("address");
    expect(linkKindOf("#modal-offer")).toBe("popup");
  });

  it("is offered only where the store's codes are, and then chooses among them", () => {
    expect(draw("", null)).not.toContain(">Discount<");
    const out = draw("/cart/code/SOMMER10", [
      { code: "SOMMER10", active: true },
      { code: "VINTER", active: false },
    ]);
    expect(out).toContain(">Discount<");
    expect(out).toContain("Discount code");
    expect(out).toMatch(/<option value="SOMMER10" selected="">SOMMER10<\/option>/);
    expect(out).toContain("VINTER (switched off)");
    expect(out).toContain("puts the code in the shopper&#x27;s cart");
    // No address field: the code is all Homer chooses.
    expect(out).not.toContain("A page on this site, another site");
  });

  it("still shows a code the button claims that is no longer among the store's", () => {
    expect(draw("/cart/code/GAMMEL", [])).toMatch(/<option value="GAMMEL" selected="">GAMMEL<\/option>/);
  });
});
