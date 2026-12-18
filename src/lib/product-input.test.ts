import { describe, expect, it } from "vitest";

import {
  isPictureAddress,
  combineOptions,
  MAX_VARIANTS,
  formatPriceInput,
  parsePrice,
  productProblems,
  variantLabel,
  type ProductInput,
} from "./product-input";
import { productInput } from "./product-input-schema";
import { SIZE_MM_MAX } from "./shipping-limits";

describe("parsePrice", () => {
  it("reads prices the way people type them", () => {
    expect(parsePrice("249", "NOK")).toBe(24900);
    expect(parsePrice("249,00", "NOK")).toBe(24900);
    expect(parsePrice("249.5", "SEK")).toBe(24950);
    expect(parsePrice("1 249,50", "DKK")).toBe(124950);
    expect(parsePrice("1.249,50", "EUR")).toBe(124950);
    expect(parsePrice("1,249", "EUR")).toBe(124900);
    expect(parsePrice("0,99", "EUR")).toBe(99);
  });

  it("refuses what is not a price", () => {
    expect(parsePrice("", "NOK")).toBeNull();
    expect(parsePrice("abc", "NOK")).toBeNull();
    expect(parsePrice("-5", "NOK")).toBeNull();
    expect(parsePrice("12,345,67x", "NOK")).toBeNull();
  });

  it("round-trips with formatPriceInput", () => {
    for (const minor of [0, 5, 99, 24900, 124950]) {
      expect(parsePrice(formatPriceInput(minor, "NOK"), "NOK")).toBe(minor);
    }
  });
});

describe("options and variants", () => {
  it("offers every combination of option values", () => {
    const combos = combineOptions([
      { name: "Colour", values: ["White", "Black"] },
      { name: "Size", values: ["S", "M"] },
    ]);
    expect(combos).toEqual([
      { Colour: "White", Size: "S" },
      { Colour: "White", Size: "M" },
      { Colour: "Black", Size: "S" },
      { Colour: "Black", Size: "M" },
    ]);
    expect(combineOptions([])).toEqual([{}]);
    expect(variantLabel({ Colour: "White", Size: "M" })).toBe("White / M");
    expect(variantLabel({})).toBe("Default");
  });
});

describe("productInput", () => {
  it("accepts optional fields left empty as null, as the editor sends them", () => {
    const parsed = productInput.safeParse({
      handle: "kopp",
      status: "draft",
      translations: [{ locale: "nb-NO", title: "Kopp", description: "", safetyInformation: "" }],
      media: [],
      options: [],
      variants: [
        {
          id: null,
          options: {},
          sku: "K-1",
          gtin: null,
          prices: {},
          stock: 0,
          active: true,
          weightGrams: null,
          hsCode: null,
          originCountry: null,
        },
      ],
      taxCode: "txcd_99999999",
      withdrawalExclusion: "none",
      schemes: ["packaging"],
      manufacturer: null,
      responsiblePerson: null,
    });
    expect(parsed.success).toBe(true);
  });

  it("takes up to 2,048 variants over 3 options and refuses the 2,049th in plain words (wave 6 unit B, D320)", () => {
    const variant = (i: number) => ({ id: null, options: {}, sku: `V-${i}`, gtin: null, prices: {}, stock: 0, active: true, weightGrams: null, hsCode: null, originCountry: null });
    const product = (count: number) => ({
      handle: "genser",
      status: "draft",
      translations: [{ locale: "nb-NO", title: "Genser", description: "", safetyInformation: "" }],
      media: [],
      options: [],
      variants: Array.from({ length: count }, (_, i) => variant(i)),
      taxCode: "txcd_99999999",
      withdrawalExclusion: "none",
      schemes: [],
      manufacturer: null,
      responsiblePerson: null,
    });
    expect(MAX_VARIANTS).toBe(2048);
    expect(productInput.safeParse(product(MAX_VARIANTS)).success).toBe(true);
    const refused = productInput.safeParse(product(MAX_VARIANTS + 1));
    expect(refused.success).toBe(false);
    expect(refused.error?.issues.map((issue) => issue.message)).toContain("Use at most 2048 variants.");
    const options = (n: number) => Array.from({ length: n }, (_, i) => ({ name: `O${i}`, values: ["a"] }));
    expect(productInput.safeParse({ ...product(1), options: options(3) }).success).toBe(true);
    expect(productInput.safeParse({ ...product(1), options: options(4) }).error?.issues[0].message).toBe("Use at most 3 options.");
  });
});

describe("productProblems", () => {
  const base: ProductInput = productInput.parse({
    handle: "mug",
    status: "active",
    translations: [{ locale: "nb-NO", title: "Kopp", description: "", safetyInformation: "" }],
    media: [{ url: "https://example.com/a.webp", thumbnailUrl: null, alt: "" }],
    options: [],
    variants: [
      {
        id: null,
        options: {},
        sku: "MUG-1",
        gtin: "",
        prices: { NO: "249", SE: "" },
        stock: 3,
        active: true,
        weightGrams: null,
        hsCode: "",
        originCountry: "",
      },
    ],
    taxCode: "txcd_99999999",
    withdrawalExclusion: "none",
    schemes: [],
    manufacturer: { new: { name: "Maker", postalAddress: "Street 1, Berlin", electronicAddress: "a@b.de", country: "DE" } },
    responsiblePerson: null,
  });
  const context = {
    markets: [
      { code: "NO", currency: "NOK" },
      { code: "SE", currency: "SEK" },
    ],
    mainCurrency: "NOK",
    primaryLocale: "nb-NO",
    operatorCountries: { "11111111-1111-4111-8111-111111111111": "NO" },
    safety: { eu: new Set(["DE", "SE", "BE"]), eea: new Set(["DE", "SE", "BE", "NO"]), rules: new Map<string, "eu" | "eea" | "none">([["SE", "eu"], ["NO", "none"]]) },
  };

  it("accepts a complete product", () => {
    expect(productProblems(base, context)).toEqual([]);
  });

  it("explains what stops a product going on sale", () => {
    const problems = productProblems(
      { ...base, media: [], manufacturer: { id: "11111111-1111-4111-8111-111111111111" } },
      context,
    );
    expect(problems).toEqual([
      "Add at least one picture before publishing the product.",
      "The manufacturer is outside the EU, so add a responsible person established in the EU.",
    ]);
  });

  it("asks for the responsible person by the countries sold to and their rule (D452)", () => {
    const norwegian = { ...base, manufacturer: { id: "11111111-1111-4111-8111-111111111111" } };
    // Norway only, while the GPSR is not part of the EEA Agreement: none needed.
    expect(productProblems(norwegian, { ...context, markets: [{ code: "NO", currency: "NOK" }] })).toEqual([]);
    // Norway once incorporated, a maker outside the EEA: one in the EEA.
    const chinese = { ...base, manufacturer: { new: { name: "Maker", postalAddress: "Road 1, Shenzhen", electronicAddress: "a@b.cn", country: "CN" } } };
    const incorporated = { ...context, markets: [{ code: "NO", currency: "NOK" }], safety: { ...context.safety, rules: new Map<string, "eu" | "eea" | "none">([["NO", "eea"]]) } };
    expect(productProblems(chinese, incorporated)).toEqual(["The manufacturer is outside the EEA, so add a responsible person established in the EEA."]);
    expect(productProblems({ ...chinese, responsiblePerson: { new: { name: "Rep", postalAddress: "Gata 1, Oslo", electronicAddress: "r@n.no", country: "NO" } } }, incorporated)).toEqual([]);
    // Sweden too: an EU one, and one in Norway is not enough.
    expect(productProblems({ ...norwegian, responsiblePerson: { new: { name: "Rep", postalAddress: "Gata 1, Oslo", electronicAddress: "r@n.no", country: "NO" } } }, context)).toEqual([
      "The manufacturer is outside the EU, so add a responsible person established in the EU.",
    ]);
  });

  it("lets a draft be incomplete but not wrong", () => {
    const draft: ProductInput = {
      ...base,
      status: "draft",
      media: [],
      manufacturer: null,
      variants: [{ ...base.variants[0], prices: { NO: "abc" } }],
    };
    expect(productProblems(draft, context)).toEqual(['Default: "abc" is not a price in NOK.']);
  });

  describe("a unit's cost (D152)", () => {
    const withCost = (cost: string) => ({ ...base, variants: [{ ...base.variants[0], cost }] });

    it("is optional: left out it is empty, and an empty cost is no problem", () => {
      expect(base.variants[0].cost).toBe("");
      expect(productProblems(withCost(""), context)).toEqual([]);
    });

    it("is typed like a price, in the main currency", () => {
      for (const typed of ["0", "12", "12,50", "1 249.5", "1.249,50"]) {
        expect(productProblems(withCost(typed), context), typed).toEqual([]);
      }
    });

    it("is refused when it is not an amount, with the text it was typed as", () => {
      for (const typed of ["abc", "-5", "12 kr", "1e3"]) {
        expect(productProblems(withCost(typed), context), typed).toEqual([`Default: "${typed}" is not a cost in NOK.`]);
      }
    });

    it("is read in the main currency, so the same text is a different cost problem per currency", () => {
      expect(parsePrice("12,50", "NOK")).toBe(1250);
      expect(productProblems(withCost("12,50"), { ...context, mainCurrency: "SEK" })).toEqual([]);
    });

    it("is trimmed and limited in length by the schema", () => {
      const variant = { ...base.variants[0], cost: "  12,50 " };
      expect(productInput.parse({ ...base, variants: [variant] }).variants[0].cost).toBe("12,50");
      expect(productInput.safeParse({ ...base, variants: [{ ...variant, cost: "1".repeat(21) }] }).success).toBe(false);
    });
  });

  it("catches duplicate SKUs and a missing title", () => {
    const problems = productProblems(
      {
        ...base,
        translations: [{ ...base.translations[0], title: "" }],
        variants: [base.variants[0], { ...base.variants[0], sku: "mug-1" }],
      },
      context,
    );
    expect(problems).toContain("Give the product a title.");
    expect(problems).toContain("Two variants have the same SKU.");
  });

  it("asks for a width and a height together (D1050): a size left out, empty or whole is fine, one side alone is not", () => {
    const sized = (size: { widthMm: number | null; heightMm: number | null; framed: boolean | null } | undefined) =>
      productProblems({ ...base, variants: [{ ...base.variants[0], size }] }, context);
    // An import, the AI manager or an older editor sends no size at all: the variant keeps what it has.
    expect(base.variants[0].size).toBeUndefined();
    expect(sized(undefined)).toEqual([]);
    expect(sized({ widthMm: null, heightMm: null, framed: null })).toEqual([]);
    expect(sized({ widthMm: 500, heightMm: 700, framed: true })).toEqual([]);
    expect(sized({ widthMm: 500, heightMm: null, framed: null })).toEqual(["Default: give both a width and a height, or neither."]);
    expect(sized({ widthMm: null, heightMm: 700, framed: false })).toEqual(["Default: give both a width and a height, or neither."]);
  });

  it("takes a side from one millimetre to twenty metres, in whole millimetres (D1050)", () => {
    const parsed = (widthMm: number, heightMm: number) =>
      productInput.safeParse({ ...base, variants: [{ ...base.variants[0], size: { widthMm, heightMm, framed: null } }] });
    expect(parsed(1, SIZE_MM_MAX).success).toBe(true);
    expect(parsed(297, 420).success).toBe(true);
    expect(parsed(0, 420).success).toBe(false);
    expect(parsed(297.5, 420).success).toBe(false);
    const over = parsed(297, SIZE_MM_MAX + 1);
    expect(over.success).toBe(false);
    expect(over.error?.issues[0].message).toBe("A width or a height is at most 2,000 cm.");
  });

  describe("purchase options", () => {
    const plan = (interval: "week" | "month" | "year", intervalCount: number, variantSku: string | null = null) => ({
      id: null,
      variantSku,
      interval,
      intervalCount,
      discountPercent: 10,
      trialDays: 0,
      signupFee: {} as Record<string, string>,
      minCycles: 0,
    });

    it("accepts options on different schedules", () => {
      expect(productProblems({ ...base, plans: [plan("month", 1), plan("week", 2)] }, context)).toEqual([]);
    });

    it("refuses two options on one schedule, too long a schedule, and subscription-only without options", () => {
      const problems = productProblems(
        { ...base, plans: [plan("month", 1), plan("month", 1), plan("year", 4)] },
        context,
      );
      expect(problems).toContain("Two purchase options renew every month.");
      expect(problems).toContain("Every 4 years, 10% off: subscriptions renew at least every three years.");
      expect(productProblems({ ...base, subscriptionOnly: true }, context)).toEqual([
        "Add a purchase option, or let shoppers also buy the product once.",
      ]);
    });

    describe("a plan (D912)", () => {
      // Access sold only by subscription, its variants its billing periods, as `asKind()` saves it: services, sold only by subscription.
      const plus: ProductInput = {
        ...base,
        kind: "plan",
        subscriptionOnly: true,
        media: [],
        options: [{ name: "Billing", values: ["Monthly", "Yearly"] }],
        variants: [
          { ...base.variants[0], delivery: "service", options: { Billing: "Monthly" }, sku: "PLUS-M", prices: { NO: "199", SE: "" } },
          { ...base.variants[0], delivery: "service", options: { Billing: "Yearly" }, sku: "PLUS-Y", prices: { NO: "1990", SE: "" } },
        ],
      };
      const monthly = { ...plan("month", 1, "PLUS-M"), discountPercent: 0 };
      const yearly = { ...plan("year", 1, "PLUS-Y"), discountPercent: 0 };

      it("goes on sale with monthly and yearly and no picture, having no page to show one on", () => {
        expect(productProblems({ ...plus, plans: [monthly, yearly] }, context)).toEqual([]);
      });

      it("renews every month or every year, as its pricing table shows it, and says so in its own words", () => {
        expect(productProblems({ ...plus, plans: [monthly, { ...yearly, interval: "month", intervalCount: 3 }] }, context)).toContain(
          "Every 3 months: a plan renews every month or every year, as its pricing table shows it.",
        );
        expect(productProblems({ ...plus, plans: [] }, context)).toContain("Say how often the plan renews: every month, every year, or both.");
        expect(productProblems({ ...plus, plans: [monthly] }, context)).toContain("Yearly has no billing period: say how often it renews.");
      });

      it("gives access, not a file", () => {
        const file = { id: null, name: "welcome.pdf", path: "x/welcome.pdf", sizeBytes: 1, contentType: "application/pdf", variantSku: null };
        expect(productProblems({ ...plus, plans: [monthly, yearly], files: [file] }, context)).toContain(
          "A plan gives access, not a file: take the files away.",
        );
      });
    });

    describe("for one variant (D911)", () => {
      // Monthly and yearly as variants with their own prices, as Kaizena Life's Plus.
      const billing: ProductInput = {
        ...base,
        options: [{ name: "Billing", values: ["Monthly", "Yearly"] }],
        variants: [
          { ...base.variants[0], options: { Billing: "Monthly" }, sku: "PLUS-M", prices: { NO: "199", SE: "" } },
          { ...base.variants[0], options: { Billing: "Yearly" }, sku: "PLUS-Y", prices: { NO: "1990", SE: "" } },
        ],
      };
      const monthly = { ...plan("month", 1, "PLUS-M"), discountPercent: 0 };
      const yearly = { ...plan("year", 1, "PLUS-Y"), discountPercent: 0 };

      it("accepts monthly and yearly each with its own option, sold only by subscription", () => {
        expect(productProblems({ ...billing, plans: [monthly, yearly], subscriptionOnly: true }, context)).toEqual([]);
      });

      it("lets two variants renew alike, but never one variant twice on one schedule", () => {
        const monthlyToo = { ...plan("month", 1, "PLUS-Y"), discountPercent: 0 };
        expect(productProblems({ ...billing, plans: [monthly, monthlyToo] }, context)).toEqual([]);
        expect(productProblems({ ...billing, plans: [monthly, { ...monthly }] }, context)).toContain("Two purchase options renew every month.");
        // An option for every variant overlaps each variant's own.
        expect(productProblems({ ...billing, plans: [monthly, plan("month", 1)] }, context)).toContain("Two purchase options renew every month.");
      });

      it("refuses an option for a variant the product does not have on", () => {
        const gone = plan("year", 1, "PLUS-OLD");
        expect(productProblems({ ...billing, plans: [monthly, gone] }, context)).toContain(
          "Every year, 10% off: it is for a variant this product no longer has. Choose which variant it is for.",
        );
        const off = { ...billing, variants: [billing.variants[0], { ...billing.variants[1], active: false }] };
        expect(productProblems({ ...off, plans: [monthly, yearly] }, context)).toContain(
          "Every year: it is for a variant this product no longer has. Choose which variant it is for.",
        );
      });

      it("refuses a product sold only by subscription with a variant that has no option", () => {
        expect(productProblems({ ...billing, plans: [monthly], subscriptionOnly: true }, context)).toContain(
          "Yearly has no purchase option: give it one, or let shoppers also buy the product once.",
        );
        // Sold once too, the yearly variant is simply bought once.
        expect(productProblems({ ...billing, plans: [monthly] }, context)).toEqual([]);
      });
    });
  });

  describe("digital products", () => {
    const file = {
      id: null,
      name: "Guide.pdf",
      path: "store/1/guide.pdf",
      sizeBytes: 1000,
      contentType: "application/pdf",
      variantSku: null,
    };
    const ebook = { ...base.variants[0], sku: "EBOOK", delivery: "digital" as const };

    it("defaults to shipped, with five downloads over 30 days", () => {
      expect(base.delivery).toBe("physical");
      expect(base.variants[0].delivery).toBe("physical");
      expect(base.files).toEqual([]);
      expect([base.downloadLimit, base.downloadDays]).toEqual([5, 30]);
    });

    it("needs a file for each digital variant on sale, and no manufacturer", () => {
      const digital: ProductInput = { ...base, delivery: "digital", variants: [ebook], manufacturer: null };
      expect(productProblems(digital, context)).toEqual([
        "Default is digital: add a file for shoppers to download.",
      ]);
      expect(productProblems({ ...digital, files: [file] }, context)).toEqual([]);
    });

    it("keeps product-safety rules when some variants are shipped", () => {
      const mixed: ProductInput = {
        ...base,
        manufacturer: null,
        variants: [base.variants[0], ebook],
        files: [{ ...file, variantSku: "EBOOK" }],
      };
      expect(productProblems(mixed, context)).toEqual([
        "Add the manufacturer: EU product-safety rules require it on the listing.",
      ]);
    });

    it("refuses a file for a variant that is not digital", () => {
      const problems = productProblems({ ...base, files: [{ ...file, variantSku: "MUG-1" }] }, context);
      expect(problems).toContain('The file "Guide.pdf" belongs to a variant that is not digital. Choose where it goes.');
    });
  });
});

describe("isPictureAddress", () => {
  it("takes web addresses and paths on the store's own site, like the demo pictures", () => {
    expect(isPictureAddress("https://example.supabase.co/storage/v1/object/public/product-media/a.webp")).toBe(true);
    expect(isPictureAddress("http://localhost:3000/a.png")).toBe(true);
    expect(isPictureAddress("/demo/notebook.svg")).toBe(true);
  });

  it("refuses other schemes, other sites' paths and empty values", () => {
    expect(isPictureAddress("javascript:alert(1)")).toBe(false);
    expect(isPictureAddress("data:image/png;base64,AAAA")).toBe(false);
    expect(isPictureAddress("//evil.example/a.png")).toBe(false);
    expect(isPictureAddress("/\\evil.example/a.png")).toBe(false);
    expect(isPictureAddress("/demo/a b.svg")).toBe(false);
    expect(isPictureAddress("")).toBe(false);
  });
});

describe("content for the unit price (D160)", () => {
  const raw = (variant: Record<string, unknown> = {}, over: Record<string, unknown> = {}) => ({
    handle: "kaffe",
    status: "active",
    translations: [{ locale: "nb-NO", title: "Kaffe", description: "", safetyInformation: "" }],
    media: [{ url: "https://example.com/a.webp", thumbnailUrl: null, alt: "" }],
    options: [],
    variants: [
      {
        id: null,
        options: {},
        sku: "KAFFE-250",
        gtin: "",
        prices: { NO: "49,90" },
        stock: 3,
        active: true,
        weightGrams: null,
        hsCode: "",
        originCountry: "",
        ...variant,
      },
    ],
    taxCode: "txcd_99999999",
    withdrawalExclusion: "none",
    schemes: [],
    manufacturer: { new: { name: "Maker", postalAddress: "Street 1, Berlin", electronicAddress: "a@b.de", country: "DE" } },
    responsiblePerson: null,
    ...over,
  });
  const context = {
    markets: [{ code: "NO", currency: "NOK" }],
    mainCurrency: "NOK",
    primaryLocale: "nb-NO",
    operatorCountries: {},
    safety: { eu: new Set(["DE"]), eea: new Set(["DE", "NO"]), rules: new Map<string, "eu" | "eea" | "none">() },
  };

  it("defaults to no measure and not sold by measure, as before", () => {
    const parsed = productInput.parse(raw());
    expect(parsed.variants[0].measure).toBeNull();
    expect(parsed.soldByMeasure).toBe(false);
  });

  it("accepts a measure as the editor types it, with the base null for the unit's default", () => {
    const parsed = productInput.parse(raw({ measure: { amount: "250", unit: "g" } }, { soldByMeasure: true }));
    expect(parsed.variants[0].measure).toEqual({ amount: "250", unit: "g", base: null });
    expect(parsed.soldByMeasure).toBe(true);
    expect(productInput.safeParse(raw({ measure: { amount: "0,75", unit: "l", base: "100ml" } })).success).toBe(true);
    expect(productInput.safeParse(raw({ measure: { amount: " 1.5 ", unit: "kg", base: "kg" } })).success).toBe(true);
  });

  it("refuses what the database refuses: a bad amount, a unit it does not know, a base of another kind", () => {
    for (const amount of ["0", "-1", "1e3", "", "abc", "1.00001", "1000001"]) {
      expect(productInput.safeParse(raw({ measure: { amount, unit: "g" } })).success, amount).toBe(false);
    }
    expect(productInput.safeParse(raw({ measure: { amount: "5", unit: "stone" } })).success).toBe(false);
    expect(productInput.safeParse(raw({ measure: { amount: "5", unit: "g", base: "tonne" } })).success).toBe(false);
    expect(productInput.safeParse(raw({ measure: { amount: "5", unit: "g", base: "l" } })).success).toBe(false);
    expect(productInput.safeParse(raw({ measure: { amount: "5", unit: "piece", base: "100g" } })).success).toBe(false);
  });

  it("refuses a measure on digital variants and on appointments, stays and rentals", () => {
    const measure = { amount: "250", unit: "g" };
    const digital = productInput.parse(raw({ measure, delivery: "digital" }));
    expect(productProblems(digital, context).join(" ")).toMatch(/physical goods/);
    for (const kind of ["appointment", "stay", "rental"] as const) {
      const input = productInput.parse(raw({ measure, delivery: "service" }, { kind }));
      expect(productProblems(input, context).join(" "), kind).toMatch(/physical goods/);
    }
    const goods = productInput.parse(raw({ measure }));
    expect(productProblems(goods, context).join(" ")).not.toMatch(/physical goods/);
  });

  it("refuses sold by measure for anything but goods", () => {
    const input = productInput.parse(raw({ delivery: "service" }, { kind: "stay", soldByMeasure: true }));
    expect(productProblems(input, context).join(" ")).toMatch(/Only goods can be sold by measure/);
    expect(productProblems(productInput.parse(raw({}, { soldByMeasure: true })), context).join(" ")).not.toMatch(/sold by measure/);
  });

  it("prices on request only goods bought once (D431)", () => {
    expect(productInput.parse(raw({})).priceOnRequest).toBe(false);
    const stay = productInput.parse(raw({ delivery: "service" }, { kind: "stay", priceOnRequest: true }));
    expect(productProblems(stay, context).join(" ")).toMatch(/Only goods can be priced on request/);
    expect(productProblems(productInput.parse(raw({}, { priceOnRequest: true })), context).join(" ")).not.toMatch(/priced on request/);
  });
});
