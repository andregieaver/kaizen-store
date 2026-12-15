-- Lessons read aloud (D1001, docs/courses.md C3b.1): a private bucket for their MP3 files, no policy. The server writes with the secret key
-- and a reader the lesson lets in plays a file through a signed address. Fold into baseline_4's bucket list at the next quarterly squash.
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_namespace WHERE nspname = 'storage') THEN
    INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
    VALUES ('course-audio', 'course-audio', false, 52428800, ARRAY['audio/mpeg']::text[])
    ON CONFLICT (id) DO NOTHING;
  END IF;
END
$$;
--> statement-breakpoint
-- What Azure AI Speech's neural voices cost (list price, 15 December 2026: $15 per million characters), so the usage pages price the
-- narrations; a platform admin keeps it at /admin/platform/ai/prices from here on.
INSERT INTO commerce.ai_model_prices (provider, model, input_per_million, output_per_million, per_million_characters, effective_from, note)
VALUES ('azure-speech', 'neural', 0, 0, 15, '2026-12-01T00:00:00Z', 'Azure AI Speech neural voices, list price (D1001)')
ON CONFLICT (provider, model, effective_from) DO NOTHING;
