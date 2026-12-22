import { describe, expect, it } from "vitest";

import { deliveredOn, storeDeliversConsent, storeDeliversWithdrawal, withStoreDelivers } from "./digital-delivery-text";

/** Digital goods the store delivers itself (D1075): the words the owner approved, alone or beside a download's. */
describe("the words for digital goods the store delivers itself", () => {
  it("asks the approved consent, which ends the right when delivery begins", () => {
    expect(storeDeliversConsent("nb")).toBe(
      "Jeg samtykker i at butikken leverer det digitale innholdet før angrefristen på 14 dager er ute, og forstår at angreretten faller bort når leveringen har begynt.",
    );
    expect(storeDeliversConsent("fi")).toBe(storeDeliversConsent("en"));
  });

  it("says both sentences beside one tick when there is a download too, and only its own without", () => {
    expect(withStoreDelivers("Download.", "en")).toBe(`Download. ${storeDeliversConsent("en")}`);
    expect(withStoreDelivers(null, "en")).toBe(storeDeliversConsent("en"));
    expect(storeDeliversWithdrawal(null, "en")).toMatch(/^The right of withdrawal ends once delivery has begun/);
  });

  it("names the day in the store's time zone", () => {
    expect(deliveredOn("nb", "2026-12-22T23:30:00Z", "nb-NO", "Europe/Oslo")).toBe("Levert av butikken 23. desember 2026");
  });
});
