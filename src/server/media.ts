import "server-only";

import { randomUUID } from "node:crypto";

import { createClient } from "@supabase/supabase-js";

import { envVar, publicEnv } from "@/lib/env";
import { supabaseKeyKind } from "@/lib/supabase-key";
import { VECTOR_FILE_MAX_BYTES } from "@/lib/animation-model";
import type { VectorExtension } from "@/lib/animation-vector";
import { MEDIA_BUCKETS, MODEL_MAX_BYTES, MODEL_MAX_MB, MODEL_TYPE } from "@/lib/product-media";
import { log } from "./log";

const BUCKET = "product-media";
const MAX_BYTES = 4 * 1024 * 1024;
const TYPES = new Set(["image/webp", "image/jpeg", "image/png", "image/avif"]);

/**
 * Uploads need Supabase's secret key, which lives only in the server
 * environment. Without it, the editor asks for picture addresses instead.
 */
export function uploadsEnabled(): boolean {
  return Boolean(envVar("SUPABASE_SECRET_KEY"));
}

/**
 * The secret key, or why uploads cannot work. Storage treats the
 * publishable key as an anonymous visitor and refuses every upload, so
 * that mistake is named rather than reported as a failed upload.
 */
function secretKey(): { key: string } | { problem: string } {
  const key = envVar("SUPABASE_SECRET_KEY")?.trim();
  if (!key) return { problem: "Uploads are not set up on this server." };
  if (supabaseKeyKind(key) === "publishable") {
    log("error", "media.secret_key_is_publishable");
    return {
      problem:
        "Uploads are set up with Supabase's publishable key. The platform needs the secret key (sb_secret_…) in SUPABASE_SECRET_KEY.",
    };
  }
  return { key };
}

export type UploadResult =
  | { ok: true; url: string; thumbnailUrl: string }
  | { ok: false; problem: string };

/** Where an uploaded picture lies in Storage, for the media library (D88); `mediumPath` its 800 px copy's (bloat review step 0.33), when it has one. */
export type StoredImage = { bucket: string; path: string; thumbnailPath: string; mediumPath: string | null };

/**
 * Stores a product picture and its thumbnail (both already shrunk by the
 * browser), and its 800 px copy when given (bloat review step 0.33), in the
 * store's folder of the public bucket.
 */
export async function uploadProductImage(
  storeId: string,
  image: File,
  thumbnail: File,
  medium?: File | null,
): Promise<UploadResult | { ok: true; url: string; thumbnailUrl: string; mediumUrl: string | null; stored: StoredImage }> {
  const secret = secretKey();
  if ("problem" in secret) return { ok: false, problem: secret.problem };
  for (const file of medium ? [image, thumbnail, medium] : [image, thumbnail]) {
    if (!TYPES.has(file.type)) return { ok: false, problem: "Use a JPEG, PNG, WebP or AVIF picture." };
    if (file.size === 0 || file.size > MAX_BYTES) {
      return { ok: false, problem: "That picture is too large. Use one under 4 MB." };
    }
  }

  const env = publicEnv();
  const supabase = createClient(env.NEXT_PUBLIC_SUPABASE_URL, secret.key, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
  const name = randomUUID();
  const extension = (file: File) => file.type.split("/")[1];
  const paths = {
    image: `${storeId}/${name}.${extension(image)}`,
    thumbnail: `${storeId}/${name}-480.${extension(thumbnail)}`,
    medium: medium ? `${storeId}/${name}-800.${extension(medium)}` : null,
  };
  const storage = supabase.storage.from(BUCKET);
  const options = (file: File) => ({
    contentType: file.type,
    cacheControl: "31536000",
    upsert: false,
  });
  const [big, small, middle] = await Promise.all([
    storage.upload(paths.image, image, options(image)),
    storage.upload(paths.thumbnail, thumbnail, options(thumbnail)),
    medium && paths.medium ? storage.upload(paths.medium, medium, options(medium)) : Promise.resolve({ error: null }),
  ]);
  if (big.error || small.error || middle.error) {
    log("error", "media.picture_upload_failed", {}, big.error ?? small.error ?? middle.error);
    return { ok: false, problem: "The picture could not be uploaded. Try again." };
  }
  return {
    ok: true,
    url: storage.getPublicUrl(paths.image).data.publicUrl,
    thumbnailUrl: storage.getPublicUrl(paths.thumbnail).data.publicUrl,
    mediumUrl: paths.medium ? storage.getPublicUrl(paths.medium).data.publicUrl : null,
    stored: { bucket: BUCKET, path: paths.image, thumbnailPath: paths.thumbnail, mediumPath: paths.medium },
  };
}

/** A library picture's file as stored (D349: the picture an edit is made from), from its own bucket only; null when Storage cannot give it. */
export async function downloadStoredFile(bucket: string, path: string): Promise<Uint8Array | null> {
  if (bucket !== BUCKET) return null;
  const secret = secretKey();
  if ("problem" in secret) return null;
  const storage = createClient(publicEnv().NEXT_PUBLIC_SUPABASE_URL, secret.key, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  }).storage.from(bucket);
  const { data, error } = await storage.download(path);
  if (error || !data) return null;
  const bytes = new Uint8Array(await data.arrayBuffer());
  return bytes.byteLength > 0 && bytes.byteLength <= 20 * 1024 * 1024 ? bytes : null;
}

/**
 * Writes a library picture's file again at its own path (AI Act Art. 50(2): an older AI picture given its XMP marking), so no page's address
 * changes. Storage's CDN refreshes an overwritten file within about a minute; a browser that kept the old copy keeps it until its cache ends.
 * False when Storage refused.
 */
export async function overwriteStoredFile(bucket: string, path: string, bytes: Uint8Array, contentType: string): Promise<boolean> {
  if (bucket !== BUCKET) return false;
  const secret = secretKey();
  if ("problem" in secret) return false;
  const storage = createClient(publicEnv().NEXT_PUBLIC_SUPABASE_URL, secret.key, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  }).storage.from(bucket);
  const { error } = await storage.upload(path, bytes, { contentType, cacheControl: "31536000", upsert: true });
  if (error) log("error", "media.file_overwrite_failed", {}, error);
  return !error;
}

/** Removes a library item's files from their public bucket (D88); false if Storage refused. */
export async function removeStoredFiles(bucket: string, paths: string[]): Promise<boolean> {
  if (![BUCKET, VIDEOS_BUCKET].includes(bucket) || paths.length === 0) return false;
  const secret = secretKey();
  if ("problem" in secret) return false;
  const storage = createClient(publicEnv().NEXT_PUBLIC_SUPABASE_URL, secret.key, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  }).storage.from(bucket);
  const { error } = await storage.remove(paths);
  if (error) log("error", "media.files_remove_failed", {}, error);
  return !error;
}

/**
 * Removes every file directly in a store's own folder of a public bucket (`{storeId}/…`), for a store that is gone (D936): read from
 * Storage itself, so files no row names any more go too. True once the folder is empty; false if Storage refused (try again later).
 */
export async function removeStoreFolder(bucket: string, storeId: string): Promise<boolean> {
  if (![BUCKET, VIDEOS_BUCKET].includes(bucket) || !/^[0-9a-f-]{36}$/.test(storeId)) return false;
  const secret = secretKey();
  if ("problem" in secret) return false;
  const storage = createClient(publicEnv().NEXT_PUBLIC_SUPABASE_URL, secret.key, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  }).storage.from(bucket);
  for (let page = 0; page < 50; page++) {
    const listed = await storage.list(storeId, { limit: 1000 });
    if (listed.error) {
      log("error", "media.folder_list_failed", {}, listed.error);
      return false;
    }
    const paths = listed.data.filter((f) => f.id).map((f) => `${storeId}/${f.name}`);
    if (paths.length === 0) return true;
    const { error } = await storage.remove(paths);
    if (error) {
      log("error", "media.files_remove_failed", {}, error);
      return false;
    }
  }
  return false;
}

/**
 * Copies a file inside one of the public media buckets, in Storage itself (nothing is downloaded): a template's
 * picture or video into the store that uses it (D125), or a store's files into its copy (D129). The new file's public address, or null if it could not be copied.
 */
export async function copyStoredFile(bucket: string, from: string, to: string): Promise<string | null> {
  // A store copy (D129) also carries a custom field's files over.
  if (![BUCKET, VIDEOS_BUCKET, FIELD_FILES_BUCKET].includes(bucket)) return null;
  const secret = secretKey();
  if ("problem" in secret) return null;
  const storage = createClient(publicEnv().NEXT_PUBLIC_SUPABASE_URL, secret.key, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  }).storage.from(bucket);
  const { error } = await storage.copy(from, to);
  if (error) {
    log("error", "media.file_copy_failed", {}, error);
    return null;
  }
  return storage.getPublicUrl(to).data.publicUrl;
}

// ---------------------------------------------------------------------------
// Background videos for page rows
// ---------------------------------------------------------------------------

const VIDEOS_BUCKET = "page-videos";
export const VIDEO_MAX_BYTES = 50 * 1024 * 1024;
const VIDEO_TYPES: Record<string, string> = { "video/mp4": "mp4", "video/webm": "webm" };

export type VideoUpload =
  | { ok: true; path: string; token: string; bucket: string; url: string }
  | { ok: false; problem: string };

/**
 * Lets the owner's browser upload a row's background video straight to the
 * public bucket (videos are far larger than a server request allows): a
 * signed upload for one new path in the owner's folder, and the address the
 * video will have. The bucket itself refuses other types and larger files.
 */
export async function startVideoUpload(folder: string, file: { type: string; size: number }): Promise<VideoUpload> {
  const extension = VIDEO_TYPES[file.type];
  if (!extension) return { ok: false, problem: "Use an MP4 or WebM video." };
  if (!(file.size > 0) || file.size > VIDEO_MAX_BYTES) {
    return { ok: false, problem: "That video is too large. Use one under 50 MB." };
  }
  const secret = secretKey();
  if ("problem" in secret) return { ok: false, problem: secret.problem };
  const storage = createClient(publicEnv().NEXT_PUBLIC_SUPABASE_URL, secret.key, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  }).storage.from(VIDEOS_BUCKET);
  const path = `${folder}/${randomUUID()}.${extension}`;
  const { data, error } = await storage.createSignedUploadUrl(path);
  if (error || !data) {
    log("error", "media.video_upload_start_failed", {}, error ?? undefined);
    return { ok: false, problem: "The upload could not be started. Try again." };
  }
  return { ok: true, path, token: data.token, bucket: VIDEOS_BUCKET, url: storage.getPublicUrl(path).data.publicUrl };
}

// ---------------------------------------------------------------------------
// Lottie and Rive files in the Animation component (D972)
// ---------------------------------------------------------------------------

/**
 * Lets the owner's browser upload a Lottie (as JSON) or Rive file straight to the public `page-videos` bucket, beside a page's videos: a
 * signed upload for one new path in the folder, the address it will have, and the type to send it as (the bucket takes only its own).
 * Not kept in the media library: it is no picture or video it could show or compress.
 */
export async function startVectorUpload(folder: string, file: { name: string; size: number }): Promise<VideoUpload> {
  const extension = /\.([a-z]+)$/i.exec(file.name)?.[1]?.toLowerCase();
  if (extension !== "json" && extension !== "riv") return { ok: false, problem: "Use a Lottie file (.json or .lottie) or a Rive file (.riv)." };
  if (!(file.size > 0) || file.size > VECTOR_FILE_MAX_BYTES) return { ok: false, problem: "That animation is too large. Use one under 10 MB." };
  const secret = secretKey();
  if ("problem" in secret) return { ok: false, problem: secret.problem };
  const storage = createClient(publicEnv().NEXT_PUBLIC_SUPABASE_URL, secret.key, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  }).storage.from(VIDEOS_BUCKET);
  const path = `${folder}/${randomUUID()}.${extension satisfies VectorExtension}`;
  const { data, error } = await storage.createSignedUploadUrl(path);
  if (error || !data) {
    log("error", "media.vector_upload_start_failed", {}, error ?? undefined);
    return { ok: false, problem: "The upload could not be started. Try again." };
  }
  return { ok: true, path, token: data.token, bucket: VIDEOS_BUCKET, url: storage.getPublicUrl(path).data.publicUrl };
}

// ---------------------------------------------------------------------------
// 3D models in a product's gallery (D325)
// ---------------------------------------------------------------------------

/**
 * Lets the owner's browser upload a product's 3D model (one GLB file) straight to the public `product-models` bucket: a signed upload for
 * one new path in the store's folder, and the address it will have. The bucket itself refuses other types and files over 20 MB.
 */
export async function startModelUpload(folder: string, file: { type: string; size: number }): Promise<VideoUpload> {
  if (file.type !== MODEL_TYPE) return { ok: false, problem: "Use a GLB file: export the model from your 3D program as GLB." };
  if (!(file.size > 0) || file.size > MODEL_MAX_BYTES) return { ok: false, problem: `That model is too large. Use one under ${MODEL_MAX_MB} MB.` };
  const secret = secretKey();
  if ("problem" in secret) return { ok: false, problem: secret.problem };
  const storage = createClient(publicEnv().NEXT_PUBLIC_SUPABASE_URL, secret.key, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  }).storage.from(MEDIA_BUCKETS.model);
  const path = `${folder}/${randomUUID()}.glb`;
  const { data, error } = await storage.createSignedUploadUrl(path);
  if (error || !data) {
    log("error", "media.model_upload_start_failed", {}, error ?? undefined);
    return { ok: false, problem: "The upload could not be started. Try again." };
  }
  return { ok: true, path, token: data.token, bucket: MEDIA_BUCKETS.model, url: storage.getPublicUrl(path).data.publicUrl };
}

/**
 * A video in the public bucket as Storage keeps it: its size, type and address, or null when there is none at that path.
 * The library's Compress (D213) checks a replacement the browser uploaded with it before it takes the original's place.
 */
export async function storedVideo(path: string): Promise<{ size: number; type: string; url: string } | null> {
  const secret = secretKey();
  if ("problem" in secret) return null;
  const storage = createClient(publicEnv().NEXT_PUBLIC_SUPABASE_URL, secret.key, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  }).storage.from(VIDEOS_BUCKET);
  const slash = path.lastIndexOf("/");
  const { data } = await storage.list(path.slice(0, slash), { search: path.slice(slash + 1), limit: 1 });
  const file = data?.find((entry) => entry.name === path.slice(slash + 1));
  if (!file?.metadata) return null;
  return { size: Number(file.metadata.size), type: String(file.metadata.mimetype ?? ""), url: storage.getPublicUrl(path).data.publicUrl };
}

/**
 * Puts bytes the server made or fetched in one of the public media buckets, at a path of its own (the page replicator's
 * previews and the videos it copies, D150). The buckets refuse other types and larger files themselves.
 *
 * `keep`: "year" for a file at a path that is never written twice (a theme photograph, a copied video); "short" (five minutes) for a path
 * that is written again (the page replicator's previews).
 */
export async function uploadBytes(
  bucket: "product-media" | "page-videos",
  path: string,
  bytes: Uint8Array,
  contentType: string,
  keep: "year" | "short",
): Promise<{ ok: true; url: string } | { ok: false; problem: string }> {
  const secret = secretKey();
  if ("problem" in secret) return { ok: false, problem: secret.problem };
  const storage = createClient(publicEnv().NEXT_PUBLIC_SUPABASE_URL, secret.key, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  }).storage.from(bucket);
  const { error } = await storage.upload(path, bytes, { contentType, cacheControl: keep === "year" ? "31536000" : "300", upsert: true });
  if (error) {
    log("error", "media.upload_failed", {}, error);
    return { ok: false, problem: "The file could not be stored." };
  }
  return { ok: true, url: storage.getPublicUrl(path).data.publicUrl };
}

/** The video types a page can play, with the extension each is stored under. */
export const VIDEO_FILE_TYPES = VIDEO_TYPES;

// ---------------------------------------------------------------------------
// Files for custom fields (D118)
// ---------------------------------------------------------------------------

const FIELD_FILES_BUCKET = "field-files";
/** What a custom field may offer for download, by type: documents and archives, never a page a browser would run. */
const FIELD_FILE_TYPES: Record<string, string> = {
  "application/pdf": "pdf",
  "application/zip": "zip",
  "text/plain": "txt",
  "text/csv": "csv",
  "application/msword": "doc",
  "application/vnd.ms-excel": "xls",
  "application/vnd.ms-powerpoint": "ppt",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document": "docx",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet": "xlsx",
  "application/vnd.openxmlformats-officedocument.presentationml.presentation": "pptx",
};
export const FIELD_FILE_ACCEPT = Object.values(FIELD_FILE_TYPES).map((ext) => `.${ext}`).join(",");

export type FieldFileUpload =
  | { ok: true; path: string; token: string; bucket: string; url: string; name: string }
  | { ok: false; problem: string };

/**
 * Lets the owner's browser upload a file for a custom field straight to the
 * public bucket, in the store's own folder: a signed upload for one new path,
 * and the address the file will have. The bucket refuses other types and files
 * over 50 MB as well.
 */
export async function startFieldFileUpload(storeId: string, file: { name: string; type: string; size: number }): Promise<FieldFileUpload> {
  const extension = FIELD_FILE_TYPES[file.type];
  if (!extension) return { ok: false, problem: "Use a PDF, Word, Excel or PowerPoint file, a text or CSV file, or a zip." };
  if (!(file.size > 0) || file.size > VIDEO_MAX_BYTES) return { ok: false, problem: "That file is too large. Use one under 50 MB." };
  const secret = secretKey();
  if ("problem" in secret) return { ok: false, problem: secret.problem };
  const storage = createClient(publicEnv().NEXT_PUBLIC_SUPABASE_URL, secret.key, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  }).storage.from(FIELD_FILES_BUCKET);
  const base = safeFileName(file.name).replace(/\.[A-Za-z0-9]+$/, "") || "file";
  const path = `${storeId}/${randomUUID()}-${base}.${extension}`;
  const { data, error } = await storage.createSignedUploadUrl(path);
  if (error || !data) {
    log("error", "media.field_file_upload_start_failed", {}, error ?? undefined);
    return { ok: false, problem: "The upload could not be started. Try again." };
  }
  return { ok: true, path, token: data.token, bucket: FIELD_FILES_BUCKET, url: storage.getPublicUrl(path).data.publicUrl, name: safeFileName(file.name) };
}

/** Whether an address is a file kept for this store's custom fields (a value must not point into another store's folder). */
export function isOwnFieldFile(storeId: string, url: string): boolean {
  try {
    const base = createClient(publicEnv().NEXT_PUBLIC_SUPABASE_URL, "public", { auth: { persistSession: false } }).storage
      .from(FIELD_FILES_BUCKET)
      .getPublicUrl(`${storeId}/`).data.publicUrl;
    return url.startsWith(base) && !url.slice(base.length).includes("/") && !url.includes("..");
  } catch {
    return false;
  }
}

// ---------------------------------------------------------------------------
// Digital files (D24)
// ---------------------------------------------------------------------------

const FILES_BUCKET = "digital-files";

function storageAdmin() {
  const secret = secretKey();
  if ("problem" in secret) return null;
  return createClient(publicEnv().NEXT_PUBLIC_SUPABASE_URL, secret.key, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  }).storage.from(FILES_BUCKET);
}

/** A file name safe for a storage path, keeping its extension. */
export function safeFileName(name: string): string {
  const cleaned = name
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^A-Za-z0-9._-]+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^[-.]+|[-.]+$/g, "");
  return cleaned.slice(-120) || "file";
}

export type FileUpload =
  | { ok: true; path: string; token: string; bucket: string }
  | { ok: false; problem: string };

/**
 * Lets the owner's browser upload a download file straight to the private
 * bucket (files can be far larger than a server request allows): a signed
 * upload for one new path in the store's folder.
 */
export async function startFileUpload(storeId: string, fileName: string): Promise<FileUpload> {
  const secret = secretKey();
  const storage = storageAdmin();
  if ("problem" in secret || !storage) {
    return { ok: false, problem: "problem" in secret ? secret.problem : "Uploads are not set up on this server." };
  }
  const path = `${storeId}/${randomUUID()}/${safeFileName(fileName)}`;
  const { data, error } = await storage.createSignedUploadUrl(path);
  if (error || !data) {
    log("error", "media.file_upload_start_failed", {}, error ?? undefined);
    return { ok: false, problem: "The upload could not be started. Try again." };
  }
  return { ok: true, path, token: data.token, bucket: FILES_BUCKET };
}

/** The file's size and type as stored, to check what the browser reports. */
export async function storedFileInfo(path: string): Promise<{ size: number; type: string } | null> {
  const storage = storageAdmin();
  if (!storage) return null;
  const slash = path.lastIndexOf("/");
  const { data } = await storage.list(path.slice(0, slash), { search: path.slice(slash + 1), limit: 1 });
  const file = data?.[0];
  if (!file?.metadata) return null;
  return { size: Number(file.metadata.size), type: String(file.metadata.mimetype ?? "application/octet-stream") };
}

/** A link that downloads the file for the next minute, under its own name. */
export async function signedDownloadUrl(path: string, name: string): Promise<string | null> {
  const storage = storageAdmin();
  if (!storage) return null;
  const { data } = await storage.createSignedUrl(path, 60, { download: name });
  return data?.signedUrl ?? null;
}

// ---------------------------------------------------------------------------
// Profile pictures (D97)
// ---------------------------------------------------------------------------

const AVATARS_BUCKET = "avatars";
const AVATAR_MAX_BYTES = 512 * 1024;
const AVATAR_TYPES: Record<string, string> = { "image/webp": "webp", "image/jpeg": "jpg" };

export type AvatarUpload = { ok: true; path: string } | { ok: false; reason: "off" | "invalid" | "failed" };

function avatarStorage() {
  const secret = secretKey();
  if ("problem" in secret) return null;
  return createClient(publicEnv().NEXT_PUBLIC_SUPABASE_URL, secret.key, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  }).storage.from(AVATARS_BUCKET);
}

/**
 * Stores a profile picture (already cropped to a small square by the
 * browser) under a new name in `folder` of the public avatars bucket.
 */
export async function uploadAvatarFile(folder: string, file: File): Promise<AvatarUpload> {
  const extension = AVATAR_TYPES[file.type];
  if (!extension || file.size === 0 || file.size > AVATAR_MAX_BYTES) return { ok: false, reason: "invalid" };
  const storage = avatarStorage();
  if (!storage) return { ok: false, reason: "off" };
  const path = `${folder}/${randomUUID()}.${extension}`;
  const { error } = await storage.upload(path, file, { contentType: file.type, cacheControl: "31536000", upsert: false });
  if (error) {
    log("error", "media.avatar_upload_failed", {}, error);
    return { ok: false, reason: "failed" };
  }
  return { ok: true, path };
}

/** Removes profile pictures no longer used; a failure only leaves a file behind. */
export async function removeAvatarFiles(paths: string[]): Promise<void> {
  const storage = paths.length > 0 ? avatarStorage() : null;
  if (!storage) return;
  const { error } = await storage.remove(paths);
  if (error) log("error", "media.avatars_remove_failed", {}, error);
}
