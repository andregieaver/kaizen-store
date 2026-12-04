import { describe, expect, it } from "vitest";

import { isAppAddress } from "@/components/block-link";

import { claimCodeOf, claimHref, claimTarget, claimToOf, planClaimHref, planCodeOf, planCodeText } from "./claim-link";
import { isPayPath } from "./pay-routes";
import { storeLink, withStoreLinks } from "./store-links";

/**
 * A link that claims a discount (D932): its address from a code and back, where it may send the shopper afterwards (the store's own
 * paths only, so it is no open redirect), and that a page draws it under the visitor's market as a full page load, never fetched ahead.
 */

describe("a claim link's address", () => {
  it("is the cart's code path, with the code as the store keeps it", () => {
    expect(claimHref("sommer 10")).toBe("/cart/code/SOMMER10");
    expect(claimHref("SOMMER10", "/products/mug")).toBe("/cart/code/SOMMER10?to=%2Fproducts%2Fmug");
    expect(claimHref("ÆRLIG-20")).toBe("/cart/code/%C3%86RLIG-20");
  });

  it("gives back its code, and nothing for an address that claims none", () => {
    expect(claimCodeOf("/cart/code/SOMMER10")).toBe("SOMMER10");
    expect(claimCodeOf("/cart/code/sommer10?to=%2Fproducts")).toBe("SOMMER10");
    expect(claimCodeOf(claimHref("ÆRLIG-20"))).toBe("ÆRLIG-20");
    for (const other of ["/cart", "/cart/code/", "/cart/code/A", "/cart/code/SOMMER10/more", "/cart/restore/abc", "/products/x", "https://x.example/cart/code/SOMMER10", "/cart/code/%E0%A4%A"]) {
      expect(claimCodeOf(other), other).toBeNull();
    }
  });

  it("keeps where it sends the shopper when its code changes", () => {
    expect(claimToOf("/cart/code/SOMMER10?to=%2Fcategory%2Fcups")).toBe("/category/cups");
    expect(claimToOf("/cart/code/SOMMER10")).toBeNull();
  });
});

describe("where a claim sends the shopper afterwards", () => {
  it("only to a path of the store's own site; anything else is the cart", () => {
    expect(claimTarget("/products/mug")).toBe("/products/mug");
    expect(claimTarget("/category/cups?sort=new")).toBe("/category/cups?sort=new");
    for (const away of [null, "", "https://evil.example/", "//evil.example/x", "/\\evil.example", "/admin/demo", "/api/health", "/s/other/no", "/llms.txt", "/a b", "javascript:alert(1)"]) {
      expect(claimTarget(away), String(away)).toBeNull();
    }
  });
});

describe("a claim link in a page", () => {
  it("is drawn under the market the visitor is in, as every store path is", () => {
    expect(storeLink("/cart/code/SOMMER10", "/s/demo/se")).toBe("/s/demo/se/cart/code/SOMMER10");
    const block = { type: "button", label: "Claim your discount", href: "/cart/code/SOMMER10" };
    expect(withStoreLinks(block, "/no-en").href).toBe("/no-en/cart/code/SOMMER10");
  });

  it("is a pay path, so a press loads a whole page and nothing fetches it ahead", () => {
    for (const href of ["/cart/code/SOMMER10", "/s/demo/no/cart/code/SOMMER10", "/no-en/cart/code/SOMMER10"]) {
      expect(isPayPath(href), href).toBe(true);
      expect(isAppAddress(href), href).toBe(false);
    }
  });
});

describe("a plan's code claimed at sign-up (D934)", () => {
  it("opens the sign-up with the code as codes are kept, and reads it back", () => {
    expect(planClaimHref("start 20")).toBe("/sign-up?code=START20");
    expect(planCodeOf("/sign-up?code=START20")).toBe("START20");
    expect(planCodeOf("/sign-up?ref=abc&code=start20#plans")).toBe("START20");
    expect(planCodeOf(planClaimHref("ÆRLIG-20"))).toBe("ÆRLIG-20");
  });

  it("reads no code from any other address, or text that cannot be one", () => {
    for (const other of ["/sign-up", "/sign-up?ref=abc", "/sign-up?code=", "/sign-up?code=A", "/cart/code/START20", "https://x.example/sign-up?code=START20", "/sign-upx?code=START20"]) {
      expect(planCodeOf(other), other).toBeNull();
    }
    expect(planCodeText(null)).toBeNull();
    expect(planCodeText("  start 20 ")).toBe("START20");
    expect(planCodeText("<script>")).toBeNull();
  });
});
