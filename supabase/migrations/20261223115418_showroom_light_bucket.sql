-- The light of showrooms' rooms (D1080, docs/showroom.md): files a visitor's browser reads, so the bucket is public; pictures of light and lists
-- of shapes only. No policy: the server signs each address the tracer may write to, with the secret key. Fold into baseline_4's bucket list at
-- the next quarterly squash.
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_namespace WHERE nspname = 'storage') THEN
    INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
    VALUES ('showroom-light', 'showroom-light', true, 3145728, ARRAY['image/webp', 'application/json']::text[])
    ON CONFLICT (id) DO NOTHING;
  END IF;
END
$$;
