import { describe, expect, it } from "vitest";

import { finderAnswer } from "./page-finder";
import { platformRecordGroups } from "./platform-finder";

const words = { closed: "Closed", noPlan: "No plan" };
const store = (slug: string, over: Partial<Parameters<typeof platformRecordGroups>[0]["stores"][number]> = {}) => ({ slug, name: `Store ${slug}`, storeStatus: "active", planName: "Grow", ...over });
const person = (id: string, over: Partial<Parameters<typeof platformRecordGroups>[0]["accounts"][number]> = {}) => ({ id, name: "Kari", email: `${id}@example.com`, stores: [{ name: "Kari's shop" }], ...over });

/** ⌘K on the platform (code review 2.1): after its pages, the stores and the customers that match, each a link to its own page. */
describe("the platform finder's records", () => {
  it("offers stores and customers under their headings, as links into the platform admin", () => {
    const groups = platformRecordGroups({ stores: [store("kari")], accounts: [person("6f1c")] }, words);
    expect(groups.map((group) => group.kind)).toEqual(["store", "account"]);
    expect(groups[0].items[0]).toEqual({ title: "Store kari", group: "", what: "/kari · Grow", href: "/admin/platform/stores/kari" });
    expect(groups[1].items[0]).toEqual({ title: "Kari", group: "", what: "6f1c@example.com · Kari's shop", href: "/admin/platform/customers/6f1c" });
  });

  it("says a store is closed or has no plan, and names a person without a name by their email", () => {
    const [stores, people] = platformRecordGroups({ stores: [store("gone", { storeStatus: "closed", planName: null })], accounts: [person("a1", { name: "", stores: [] })] }, words);
    expect(stores.items[0]).toMatchObject({ group: "Closed", what: "/gone · No plan" });
    expect(people.items[0]).toMatchObject({ title: "a1@example.com", what: "" });
  });

  it("offers at most five of each and leaves out a kind with none", () => {
    const groups = platformRecordGroups({ stores: Array.from({ length: 8 }, (_, i) => store(`s${i}`)), accounts: [] }, words);
    expect(groups).toHaveLength(1);
    expect(groups[0].items).toHaveLength(5);
  });

  it("comes after the pages in the finder's answer", () => {
    const page = { title: "Stores", group: "Stores", what: "", href: "/admin/platform/stores" };
    expect(finderAnswer([page], platformRecordGroups({ stores: [store("kari")], accounts: [] }, words)).map((group) => group.kind)).toEqual(["pages", "store"]);
  });
});
