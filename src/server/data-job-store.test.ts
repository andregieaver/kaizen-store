import { beforeEach, describe, expect, it, vi } from "vitest";

/**
 * The storage adapter (`dataStorage()`) against a stand-in for Supabase's client: it reads and writes only its own private buckets, and the
 * Admin API's uploads are one of them, so `POST /media` finds the file a caller sent (D917: it answered "No file was sent" to every upload).
 */

const fake = vi.hoisted(() => {
  process.env.SUPABASE_SECRET_KEY = "sb_secret_test";
  process.env.NEXT_PUBLIC_SUPABASE_URL = "https://example.supabase.co";
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY = "sb_publishable_test";
  return { files: new Map<string, Uint8Array>(), removed: [] as string[] };
});

vi.mock("server-only", () => ({}));
vi.mock("@/db/client", () => ({ db: () => ({}) }));
vi.mock("@supabase/supabase-js", () => ({
  createClient: () => ({
    storage: {
      from: (bucket: string) => ({
        download: async (path: string) => {
          const bytes = fake.files.get(`${bucket}/${path}`);
          return bytes ? { data: new Blob([new Uint8Array(bytes)]), error: null } : { data: null, error: new Error("not found") };
        },
        upload: async (path: string, bytes: Uint8Array) => {
          fake.files.set(`${bucket}/${path}`, bytes);
          return { error: null };
        },
        remove: async (paths: string[]) => {
          fake.removed.push(...paths.map((path) => `${bucket}/${path}`));
          return { error: null };
        },
      }),
    },
  }),
}));

const { API_UPLOADS_BUCKET, EXPORTS_BUCKET, dataStorage } = await import("./data-job-store");

describe("the storage adapter", () => {
  beforeEach(() => {
    fake.files.clear();
    fake.removed.length = 0;
  });

  it("reads and removes a file sent to an Admin API upload's address", async () => {
    fake.files.set(`${API_UPLOADS_BUCKET}/store/api-uploads/one`, new Uint8Array([1, 2, 3]));
    const storage = dataStorage()!;
    expect(await storage.download(API_UPLOADS_BUCKET, "store/api-uploads/one")).toEqual(new Uint8Array([1, 2, 3]));
    expect(await storage.remove(API_UPLOADS_BUCKET, ["store/api-uploads/one"])).toBe(true);
    expect(fake.removed).toEqual([`${API_UPLOADS_BUCKET}/store/api-uploads/one`]);
  });

  it("keeps to its own buckets", async () => {
    const storage = dataStorage()!;
    expect(await storage.upload(EXPORTS_BUCKET, "store/file.csv", new Uint8Array([4]), "text/csv")).toBe(true);
    expect(await storage.download(EXPORTS_BUCKET, "store/file.csv")).toEqual(new Uint8Array([4]));
    fake.files.set("media/store/picture.webp", new Uint8Array([5]));
    expect(await storage.download("media", "store/picture.webp")).toBeNull();
    expect(await storage.remove("media", ["store/picture.webp"])).toBe(false);
  });
});
