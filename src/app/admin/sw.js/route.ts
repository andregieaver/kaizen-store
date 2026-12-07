import { adminServiceWorker } from "@/lib/admin-sw";
import { publicEnv } from "@/lib/public-env";

/**
 * The admin's service worker (D361), scoped to `/admin/`, never cached long so a new version reaches people. It keeps the storage host's
 * public pictures for the offline copies (D946); without the public settings it keeps none and the rest works as before.
 */
export function GET() {
  let storage: string | null = null;
  try {
    storage = publicEnv().NEXT_PUBLIC_SUPABASE_URL;
  } catch {
    storage = null;
  }
  return new Response(adminServiceWorker(storage), {
    headers: { "Content-Type": "text/javascript; charset=utf-8", "Cache-Control": "no-cache", "Service-Worker-Allowed": "/admin/" },
  });
}
