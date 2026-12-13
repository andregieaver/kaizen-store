-- Lottie and Rive files in the Animation component (D972): kept in `page-videos` beside a page's videos, under the store's folder, so
-- the storage count, a store's copy and a gone store's clean-up already reach them. A Lottie is stored as JSON (a `.lottie` is unpacked in
-- the owner's browser first) and a Rive file as bytes; the bucket's own limit (50 MB) stays and the server allows 10 MB. Fold into
-- baseline_4's bucket list at the next quarterly squash.
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_namespace WHERE nspname = 'storage') THEN
    UPDATE storage.buckets
    SET allowed_mime_types = ARRAY['video/mp4','video/webm','application/json','application/octet-stream']::text[]
    WHERE id = 'page-videos';
  END IF;
END
$$;
