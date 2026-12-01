/**
 * A fake inRiver for the tests of the bridge (D925): an in-memory model and entities answered through the REST routes the client calls,
 * shaped as Umbraco's open-source client reads them (`src/lib/inriver.ts` says what is known). Tests only: nothing in the app imports it.
 * Spike S1 replaces its answers with ones saved from a sandbox.
 */

export const FAKE_HOST = "apieuw.productmarketingcloud.com";

type Entity = { id: number; type: string; name: string; fields: Record<string, unknown>; links: { linkTypeId: string; target: number }[]; resourceUrl?: string };
export type FakeCall = { method: string; host: string; path: string; body: unknown };

export type FakeInriver = {
  fetch: typeof fetch;
  keys: Set<string>;
  calls: FakeCall[];
  entities: Map<number, Entity>;
  /** The next call to a path answers this status. */
  failNext(path: string, status: number): void;
  /** The model's entity types answered: the full one by default. */
  types: { id: string; fieldTypes: { fieldTypeId: string; fieldTypeDisplayName: string | Record<string, string> }[]; outboundLinkTypes: string[] }[];
};

const TYPES = (): FakeInriver["types"] => [
  {
    id: "Product",
    fieldTypes: [
      { fieldTypeId: "ProductName", fieldTypeDisplayName: { en: "Name" } },
      { fieldTypeId: "ProductDescription", fieldTypeDisplayName: { en: "Description" } },
      { fieldTypeId: "ProductMaterial", fieldTypeDisplayName: { en: "Material" } },
    ],
    outboundLinkTypes: ["ProductItem", "ProductResource"],
  },
  {
    id: "Item",
    fieldTypes: [
      { fieldTypeId: "ItemSKU", fieldTypeDisplayName: "SKU" },
      { fieldTypeId: "ItemEAN", fieldTypeDisplayName: "EAN" },
      { fieldTypeId: "ItemColor", fieldTypeDisplayName: { en: "Colour" } },
      { fieldTypeId: "ItemSize", fieldTypeDisplayName: { en: "Size" } },
      { fieldTypeId: "ItemPrice", fieldTypeDisplayName: "Price" },
    ],
    outboundLinkTypes: ["ItemResource"],
  },
  { id: "Resource", fieldTypes: [{ fieldTypeId: "ResourceFilename", fieldTypeDisplayName: "File name" }], outboundLinkTypes: [] },
  { id: "Channel", fieldTypes: [{ fieldTypeId: "ChannelName", fieldTypeDisplayName: "Name" }], outboundLinkTypes: ["ChannelChannelNode"] },
  { id: "ChannelNode", fieldTypes: [{ fieldTypeId: "ChannelNodeName", fieldTypeDisplayName: "Name" }], outboundLinkTypes: ["ChannelNodeChannelNode", "ChannelNodeProduct"] },
];

/** A webshop channel (10) → Shoes (20) → Boots (21) → the boot (100) with three Items and two pictures; a second channel (11) is empty. */
function catalogue(): Entity[] {
  const item = (id: number, sku: string, color: string, size: string): Entity => ({ id, type: "Item", name: sku, fields: { ItemSKU: sku, ItemEAN: null, ItemColor: { en: color }, ItemSize: size, ItemPrice: 1249 }, links: [] });
  return [
    { id: 10, type: "Channel", name: "Webshop EU", fields: {}, links: [{ linkTypeId: "ChannelChannelNode", target: 20 }] },
    { id: 11, type: "Channel", name: "Wholesale", fields: {}, links: [] },
    { id: 20, type: "ChannelNode", name: "Shoes", fields: {}, links: [{ linkTypeId: "ChannelNodeChannelNode", target: 21 }] },
    { id: 21, type: "ChannelNode", name: "Boots", fields: {}, links: [{ linkTypeId: "ChannelNodeProduct", target: 100 }, { linkTypeId: "ChannelNodeChannelNode", target: 20 }] },
    {
      id: 100,
      type: "Product",
      name: "Winter boot",
      fields: { ProductName: { en: "Winter boot", sv: "Vinterkänga" }, ProductDescription: { en: "<p>Warm.</p>", sv: "<p>Varm.</p>" }, ProductMaterial: { en: "Leather" } },
      links: [
        { linkTypeId: "ProductItem", target: 101 },
        { linkTypeId: "ProductItem", target: 102 },
        { linkTypeId: "ProductItem", target: 103 },
        { linkTypeId: "ProductResource", target: 201 },
        { linkTypeId: "ProductResource", target: 202 },
      ],
    },
    item(101, "BOOT-BLK-42", "Black", "42"),
    item(102, "BOOT-BLK-43", "Black", "43"),
    item(103, "BOOT-BRN-42", "Brown", "42"),
    { id: 201, type: "Resource", name: "boot-1.jpg", fields: {}, links: [], resourceUrl: "https://asset.productmarketingcloud.com/api/assetstorage/1" },
    { id: 202, type: "Resource", name: "boot-2.jpg", fields: {}, links: [], resourceUrl: "https://asset.productmarketingcloud.com/api/assetstorage/2" },
    { id: 300, type: "Product", name: "Loose", fields: { ProductName: { en: "Not in a channel" } }, links: [] },
  ];
}

export function fakeInriver(): FakeInriver {
  const entities = new Map(catalogue().map((e) => [e.id, e]));
  const failures = new Map<string, number>();
  const fake: FakeInriver = {
    keys: new Set(),
    calls: [],
    entities,
    types: TYPES(),
    failNext: (path, status) => void failures.set(path, status),
    fetch: (async (input: string | URL | Request, init?: RequestInit) => {
      const url = new URL(typeof input === "string" ? input : input instanceof URL ? input.href : input.url);
      const body = init?.body ? JSON.parse(String(init.body)) : undefined;
      fake.calls.push({ method: init?.method ?? "GET", host: url.hostname, path: url.pathname, body });
      if (url.hostname !== FAKE_HOST) throw new TypeError("fetch failed");
      const headers = new Headers(init?.headers);
      if (!fake.keys.has(headers.get("x-inriver-apikey") ?? "")) return new Response("Unauthorized", { status: 401 });
      const failure = failures.get(url.pathname);
      if (failure) {
        failures.delete(url.pathname);
        return new Response("failed", { status: failure });
      }
      const json = (value: unknown) => new Response(JSON.stringify(value), { status: 200, headers: { "content-type": "application/json" } });
      if (url.pathname === "/api/v1.0.0/model/entitytypes" && (init?.method ?? "GET") === "GET") return json(fake.types);
      if (url.pathname === "/api/v1.0.0/query" && init?.method === "POST") {
        const type = body?.systemCriteria?.find((c: { type: string }) => c.type === "EntityTypeId")?.value;
        const ids = [...entities.values()].filter((e) => e.type === type).map((e) => e.id);
        return json({ count: ids.length, entityIds: ids });
      }
      if (url.pathname === "/api/v1.0.1/entities:fetchdata" && init?.method === "POST") {
        const linkTypes = new Set<string>(String(body?.outbound?.linkTypeIds ?? "").split(",").filter(Boolean));
        const data = (e: Entity, linkTypeId?: string): Record<string, unknown> => ({
          entityId: e.id,
          ...(linkTypeId ? { linkTypeId } : {}),
          summary: { id: e.id, displayName: e.name, description: null, resourceUrl: e.resourceUrl ?? null },
          fieldValues: Object.entries(e.fields).map(([fieldTypeId, value]) => ({ fieldTypeId, value })),
        });
        return json(
          (body.entityIds as number[]).flatMap((id) => {
            const e = entities.get(id);
            if (!e) return [];
            const outbound = e.links.filter((l) => linkTypes.has(l.linkTypeId)).flatMap((l) => (entities.has(l.target) ? [data(entities.get(l.target)!, l.linkTypeId)] : []));
            return [{ ...data(e), ...(linkTypes.size > 0 ? { outbound } : {}) }];
          }),
        );
      }
      return new Response("Not found", { status: 404 });
    }) as typeof fetch,
  };
  return fake;
}
