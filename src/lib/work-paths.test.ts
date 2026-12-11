import { describe, expect, it } from "vitest";

import { WORK_OLD_ROOT, WORK_REDIRECTS, WORK_ROOT, workBase } from "./work-paths";

describe("Work's addresses (D123)", () => {
  it("builds a store's Work under the owner's", () => {
    expect(WORK_ROOT).toBe("/admin/account/income");
    expect(workBase("kaffe")).toBe("/admin/account/income/s/kaffe");
  });

  it("forwards every old address to the same page under Income (D952)", () => {
    expect(WORK_OLD_ROOT).toBe("/admin/account/work");
    expect(WORK_REDIRECTS).toEqual([
      { source: "/admin/account/work", destination: "/admin/account/income", permanent: true },
      { source: "/admin/account/work/:path*", destination: "/admin/account/income/:path*", permanent: true },
    ]);
  });
});
