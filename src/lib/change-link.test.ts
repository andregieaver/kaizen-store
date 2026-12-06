import { describe, expect, it } from "vitest";

import { changeOfResult, pageOfChange } from "./change-link";

const PAGE = "0b0e7c58-6a36-4f0e-9d53-0a4b1a7f3c11";
const BEFORE = "11111111-1111-4111-8111-111111111111";
const AFTER = "22222222-2222-4222-8222-222222222222";

describe("changeOfResult", () => {
  it("reads the page and the two versions an edit_page answer names", () => {
    expect(changeOfResult("edit_page", { result: { done: "Saved.", editor: `/admin/bakery/pages/${PAGE}`, versions: { before: BEFORE, after: AFTER } } })).toEqual({
      href: `/admin/bakery/pages/${PAGE}`,
      undo: { before: BEFORE, after: AFTER },
    });
  });

  it("links without an Undo when no earlier version was kept", () => {
    expect(changeOfResult("edit_page", { result: { editor: `/admin/platform/articles/${PAGE}` } })).toEqual({ href: `/admin/platform/articles/${PAGE}` });
    expect(changeOfResult("edit_page", { result: { editor: `/admin/bakery/pages/${PAGE}`, versions: { before: BEFORE, after: BEFORE } } })).toEqual({
      href: `/admin/bakery/pages/${PAGE}`,
    });
    expect(changeOfResult("edit_page", { result: { editor: `/admin/bakery/pages/${PAGE}`, versions: { before: "x", after: AFTER } } })?.undo).toBeUndefined();
  });

  it("is nothing for a failed call, another tool or an address of another shape", () => {
    expect(changeOfResult("edit_page", { error: "No page." })).toBeUndefined();
    expect(changeOfResult("get_page", { result: { editor: `/admin/bakery/pages/${PAGE}` } })).toBeUndefined();
    expect(changeOfResult("edit_page", { result: { editor: `https://evil.example/admin/bakery/pages/${PAGE}` } })).toBeUndefined();
    expect(changeOfResult("edit_page", { result: { editor: `/admin/bakery/pages/${PAGE}?next=//evil.example` } })).toBeUndefined();
    expect(changeOfResult("edit_page", { result: { editor: "/admin/bakery/settings" } })).toBeUndefined();
  });
});

describe("pageOfChange", () => {
  it("names the page and its type", () => {
    expect(pageOfChange(`/admin/bakery/pages/${PAGE}`)).toEqual({ page: PAGE, type: "page" });
    expect(pageOfChange(`/admin/platform/articles/${PAGE}`)).toEqual({ page: PAGE, type: "article" });
    expect(pageOfChange("/admin/bakery/pages/new")).toBeNull();
  });
});
