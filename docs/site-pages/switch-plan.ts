// The switch (site-map.md, Part 3): what goes live together when the owner says yes. `switch.test.ts` checks it and writes it as
// `switch-plan.json`; `switch.py` turns that into one guarded statement (all of it or none of it).

/** Kaizena Flow's own store (`commerce.house_store()`), slug `kaizenaflow`. */
export const HOUSE = "316da88c-73eb-40c6-990e-792997cf21fe";

type Row = { slug: string; id: string };

/** The house store's rows published at the switch: every page of the site map in ink, the header and the footer. */
export const PUBLISH: (Row & { type: "page" | "header" | "footer" })[] = [
  { slug: "home", id: "fa20cec5-2711-4f2a-a24e-93d417fd154b", type: "page" },
  { slug: "store-manager", id: "c66d312c-72d4-4681-8810-fe9c988f61f5", type: "page" },
  { slug: "selling-products", id: "4accd6d8-a3fc-41f6-9019-95f834328267", type: "page" },
  { slug: "selling-subscriptions", id: "ea9e6279-b3fd-4c58-ab60-d3216dc28279", type: "page" },
  { slug: "selling-bookings", id: "1be8ba8f-2cc3-484f-94f4-3ba433ae4da4", type: "page" },
  { slug: "selling-appointments", id: "48814ad0-1a1f-4849-abde-f0c41efed9ac", type: "page" },
  { slug: "selling-drop-shipping", id: "0d5d488f-bc63-4dc4-8704-b022ece35c4d", type: "page" },
  { slug: "b2b-b2c", id: "3e6af650-057e-4542-9eeb-7766f467fd70", type: "page" },
  { slug: "languages-and-currencies", id: "77b0e9f4-f8f8-42bb-b787-634ce8a18c3d", type: "page" },
  { slug: "page-builder", id: "2208192a-4bf9-41e4-b3f1-9064031b29d7", type: "page" },
  { slug: "integrations", id: "af3c795e-8e68-4c12-a166-5eca5037b194", type: "page" },
  { slug: "custom-extensions", id: "efe8105b-5f3d-4b81-8d84-1fe4aef9814e", type: "page" },
  { slug: "email-automation", id: "abd30949-ef48-4b8d-9d39-78067241e3f3", type: "page" },
  { slug: "social-media", id: "6c2b2498-691e-4bb6-b4c0-287bd362be5d", type: "page" },
  { slug: "campaigns", id: "99f33cad-adc6-4b10-8fc1-73fbaff4feb7", type: "page" },
  { slug: "christmas-calendar", id: "e838d098-67f2-4e1e-a60a-3fd9e3bff92b", type: "page" },
  { slug: "discounts", id: "d832121a-c69b-4308-8a1c-9cfbe4109573", type: "page" },
  { slug: "bonus-program", id: "e0dcf98f-3e24-41d4-8605-e0ec615577aa", type: "page" },
  { slug: "affiliate-program", id: "0d0d0e63-83c7-4659-ac6f-0d8b2157d755", type: "page" },
  { slug: "analytics", id: "bf75cf32-3fab-49a7-bfba-20bbf61155ce", type: "page" },
  { slug: "support-desk", id: "194e74a0-39f9-428a-b57d-ac90f5ed464d", type: "page" },
  { slug: "crm", id: "77ccb5f7-1d2f-4a34-b984-7ffa6c9cbcb4", type: "page" },
  { slug: "deals", id: "c1ad81a3-1d53-4a1a-a8d1-b69d7a1f1f1b", type: "page" },
  { slug: "projects", id: "fa016e02-6bf6-463d-b3f0-47ed756411c1", type: "page" },
  { slug: "work", id: "7232b055-590c-4997-93a0-e219f47088cb", type: "page" },
  { slug: "orders-and-shipping", id: "8b8613d8-a32d-429a-b766-b574ff0420b3", type: "page" },
  { slug: "get-started-fast", id: "e07d2f59-f290-4d19-898c-37728960d55e", type: "page" },
  { slug: "move-your-store", id: "c08b0523-ca00-4c5c-867c-6d53938c0743", type: "page" },
  { slug: "move-your-store/move-from-shopify", id: "f796bb10-3885-4b61-95fc-459c7de7167a", type: "page" },
  { slug: "move-your-store/move-from-woocommerce", id: "c7301b6b-8396-4ff4-bb3c-bd7903e991aa", type: "page" },
  { slug: "compare", id: "1f248e15-018b-48b3-9073-ad55634ff39d", type: "page" },
  { slug: "compare/shopify", id: "16b89a6e-8471-4e2c-8ad8-9bd46d6ddeed", type: "page" },
  { slug: "compare/woocommerce", id: "a0f6160e-4ad7-4c82-8003-6e329341e2dc", type: "page" },
  { slug: "compare/wix", id: "00b02ab1-f886-4938-a118-a56406d283f1", type: "page" },
  { slug: "compare/squarespace", id: "3ab090e3-bbdc-47c3-b246-7bf623bda12e", type: "page" },
  { slug: "about-us", id: "34a6024b-5bfd-49d2-873f-8d0ef78a012f", type: "page" },
  { slug: "investors", id: "a4ec2279-6f0f-443c-a2fc-bb315ee76044", type: "page" },
  { slug: "the-100-days-challenge", id: "f0786d8f-a6de-46b6-b529-dfb6ee477d4c", type: "page" },
  { slug: "pricing", id: "c316a377-2d64-4712-9b48-76ea24b3820d", type: "page" },
  { slug: "terms", id: "c8fc28f5-2df3-4c34-b5c4-daad6c9796b8", type: "page" },
  { slug: "privacy", id: "760ae3ce-e63c-48a7-9614-7849a539d748", type: "page" },
  { slug: "data-processing-agreement", id: "722fe3e2-3cb3-405a-8664-739ca145603a", type: "page" },
  { slug: "custom-header", id: "a0baeeab-c965-4124-acb5-8637ce45c309", type: "header" },
  { slug: "custom-footer", id: "606825da-0673-46c4-a85b-1e01225b3093", type: "footer" },
];

/**
 * Pages that joined the site map after the switch. The footer's draft links to each, and the owner publishes the footer after the page, so
 * the switch's check counts them as live. The menu needs no such care: it leaves out a link to a page that is not published (D54).
 */
export const AFTER_SWITCH: Row[] = [{ slug: "online-courses", id: "d882ae76-dea2-47af-a437-ee2aec8622b4" }];

/** The theme store's two role pages (`store_id` null, `commerce.platform_page_roles`), published with the rest. */
export const PUBLISH_PLATFORM: Row[] = [
  { slug: "theme-store", id: "4756504e-5297-4858-a38c-d9267b66e0db" },
  { slug: "theme-page", id: "ff052ec7-c8e7-41e0-be47-06e8cf3024f4" },
];

/**
 * Pages whose content moved into another (site-map.md, *The pages*): taken off the site as Unpublish does (their drafts stay, so any can come
 * back), each address redirected. Not published and left alone: `imprint` (until its phone number is in) and `privacy-statement`.
 */
export const TAKE_OFF: Row[] = [
  { slug: "mission-statement", id: "f3a4b3cd-35bf-4ed0-bcd7-84e96178eb91" },
  { slug: "ecosystem", id: "dae9dda3-f6a2-4ca8-bd45-11740ed95133" },
  { slug: "customer-care", id: "9b4a4649-78cb-4399-b741-0efa93995568" },
  { slug: "customer-accounts", id: "db217c49-5a09-426b-abf6-f0278c6db6b8" },
  { slug: "deals-contracts", id: "682c723c-7455-4e30-9131-524e35da7889" },
  { slug: "ecommerce-platform", id: "a74f3ee6-17b7-477d-95d0-367dfa5e4ed2" },
  { slug: "point-of-sale", id: "a7971bd0-f7d4-4f8e-a15a-ab2e07aa0821" },
  { slug: "domains", id: "ef99c226-a0c3-4521-8100-8f7842b79a6d" },
  { slug: "try-the-page-builder", id: "c48ed75e-992d-427f-b519-9cde5379b1a3" },
  { slug: "components", id: "47adb120-b557-4007-80c0-71a3f4cc3cd0" },
  { slug: "kaizen-vs-shopify", id: "d70f7690-dbf6-4493-9eed-7d70fbedb1c3" },
  { slug: "kaizen-vs-woocommerce", id: "b1b1d1bf-2863-443a-b106-972fe6f41c69" },
  { slug: "kaizen-vs-wix", id: "1a808bac-ffb9-4360-82b1-092bddf39e6c" },
  { slug: "kaizen-vs-squarespace", id: "7251e025-251b-4204-a0b4-462c94b156de" },
  { slug: "kaizen-vs-bigcommerce", id: "d9b1fe21-1458-42da-abde-5195f52db275" },
  { slug: "kaizen-vs-shopware", id: "407409cc-99fe-4cef-ae57-0bb31c13cb4b" },
  { slug: "theme-store", id: "c7860ba7-72f9-486e-a135-0f7b36f42a39" },
  { slug: "theme-page", id: "f202d8d0-762e-4718-88a2-95b1cd10bc1c" },
];

/** Where each old address goes. `dream-factory` was never published; its address redirects all the same. */
export const REDIRECTS: { from: string; to: string }[] = [
  { from: "/mission-statement", to: "/about-us" },
  { from: "/ecosystem", to: "/#what-flow-does" },
  { from: "/customer-care", to: "/support-desk" },
  { from: "/customer-accounts", to: "/crm" },
  { from: "/deals-contracts", to: "/deals" },
  { from: "/ecommerce-platform", to: "/pricing" },
  { from: "/point-of-sale", to: "/" },
  { from: "/domains", to: "/get-started-fast#domains" },
  { from: "/dream-factory", to: "/get-started-fast" },
  { from: "/try-the-page-builder", to: "/page-builder" },
  { from: "/components", to: "/" },
  { from: "/kaizen-vs-shopify", to: "/compare/shopify" },
  { from: "/kaizen-vs-woocommerce", to: "/compare/woocommerce" },
  { from: "/kaizen-vs-wix", to: "/compare/wix" },
  { from: "/kaizen-vs-squarespace", to: "/compare/squarespace" },
  { from: "/kaizen-vs-bigcommerce", to: "/compare" },
  { from: "/kaizen-vs-shopware", to: "/compare" },
  { from: "/theme-store", to: "/themes" },
  { from: "/theme-page", to: "/themes" },
];

/** The store at the switch: the new menu in the phone's menu and the standard header (the custom header names it itself). */
export const MENU_ID = "68c9d569-7903-405e-9ce9-efacaa869ff0";
