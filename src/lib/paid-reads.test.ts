import { describe, expect, it } from "vitest";

import { isPaidOrder, PAID_COOKIE_KEEP, paidCookieName, paidOrdersOf, paidPath, withPaidOrder } from "./paid-reads";

/** Back on the page after paying (D994): the paid cookie's value and the path Stripe returns a buyer to. */

const order = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const ref = (n: number) => `cs_test_a1B2c3D4e5F6g7H8i9J0k${n}`;

describe("the paid cookie (D994)", () => {
  it("is a store's own", () => {
    expect(paidCookieName("6a1f0c2e-4b5d-4e6f-8a9b-0c1d2e3f4a5b")).toBe("kaizen_paid_6a1f0c2e-4b5d-4e6f-8a9b-0c1d2e3f4a5b");
  });

  it("keeps each order once with its payment's reference, newest last, and the last five", () => {
    let value: string | undefined;
    for (let n = 1; n <= PAID_COOKIE_KEEP + 2; n++) value = withPaidOrder(value, { order: order(n), ref: ref(n) });
    expect(paidOrdersOf(value).map((paid) => paid.order)).toEqual([3, 4, 5, 6, 7].map(order));
    const again = withPaidOrder(value, { order: order(4).toUpperCase(), ref: ref(4) });
    expect(paidOrdersOf(again).map((paid) => paid.order)).toEqual([3, 5, 6, 7, 4].map(order));
    expect(paidOrdersOf(again).at(-1)).toEqual({ order: order(4), ref: ref(4) });
  });

  it("drops anything not an order's id and a reference, and reads nothing from an empty cookie", () => {
    expect(paidOrdersOf(undefined)).toEqual([]);
    expect(paidOrdersOf("")).toEqual([]);
    expect(paidOrdersOf(`nonsense.${order(1)}~short.${order(2)}~${ref(2)}.${order(3)}~bad ref!.x~${ref(1)}`)).toEqual([{ order: order(2), ref: ref(2) }]);
    expect(isPaidOrder({ order: order(1), ref: ref(1) })).toBe(true);
    expect(isPaidOrder({ order: order(1), ref: "cs_test'; drop" })).toBe(false);
    expect(isPaidOrder({ order: "not-a-uuid", ref: ref(1) })).toBe(false);
    expect(isPaidOrder({ order: 1, ref: ref(1) })).toBe(false);
  });

  it("brings the buyer back through the unlock route, which Stripe adds the reference to", () => {
    expect(paidPath(order(1), { page: order(2) })).toBe(`/api/unlock?paid=${order(1)}&page=${order(2)}`);
    expect(paidPath(order(1), { course: order(3) })).toBe(`/api/unlock?paid=${order(1)}&course=${order(3)}`);
  });
});
