import "server-only";

import { log } from "./log";
import { secretBucket } from "./supabase-admin";

/**
 * A course's private files in a bucket behind the secret key: the lessons read aloud (`course-audio`, D1001) and presented
 * (`course-video`, D1004). Kept, removed, and lent by a signed address for a while; a test puts a stand-in in the bucket's place.
 */
export type CourseFiles = {
  upload(path: string, bytes: Uint8Array): Promise<boolean>;
  remove(paths: string[]): Promise<boolean>;
  signedUrl(path: string, seconds: number): Promise<string | null>;
};

/** How long a signed address plays: an hour in the admin, six on the site (a learner who stays on a lesson). */
export const SIGNED_SECONDS = { admin: 3600, site: 6 * 3600 } as const;

/** One bucket's files (`kind` names its log lines), or null when this server has no secret key; `standIn` is for tests only. */
export function courseBucket(name: string, contentType: string, kind: string) {
  let stand: CourseFiles | null | undefined;
  const files = (): CourseFiles | null => {
    if (stand !== undefined) return stand;
    const bucket = secretBucket(name);
    if (!bucket) return null;
    return {
      async upload(path, bytes) {
        const { error } = await bucket.upload(path, bytes, { contentType, cacheControl: "3600", upsert: true });
        if (error) log("error", `${kind}.store_failed`, {}, error);
        return !error;
      },
      async remove(paths) {
        if (paths.length === 0) return true;
        const { error } = await bucket.remove(paths);
        if (error) log("error", `${kind}.remove_failed`, {}, error);
        return !error;
      },
      async signedUrl(path, seconds) {
        const { data, error } = await bucket.createSignedUrl(path, seconds);
        return error || !data ? null : data.signedUrl;
      },
    };
  };
  return {
    files,
    /** Files of lessons or courses being deleted (their rows go with the lesson). */
    async forget(paths: readonly string[]): Promise<void> {
      const bucket = files();
      if (bucket && paths.length > 0) await bucket.remove([...paths]);
    },
    standIn(files: CourseFiles | null | undefined): void {
      stand = files;
    },
  };
}
