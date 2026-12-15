-- Lessons presented by a stock AI presenter (D1004, docs/courses.md C3b.3): a private bucket for their MP4 videos, no policy. The server
-- writes with the secret key and a learner the lesson lets in plays a video through a signed address. Fold into baseline_4's bucket list
-- at the next quarterly squash.
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_namespace WHERE nspname = 'storage') THEN
    INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
    VALUES ('course-video', 'course-video', false, 52428800, ARRAY['video/mp4']::text[])
    ON CONFLICT (id) DO NOTHING;
  END IF;
END
$$;
--> statement-breakpoint
-- What Azure AI Speech's batch avatar video costs, so the usage pages price the presenters: a minute of video (about EUR 1.74 a minute
-- quoted for West Europe, December 2026; Azure's calculator has North Europe's) and the voice's characters ($15 per million). A platform
-- admin keeps it at /admin/platform/ai/prices from here on.
INSERT INTO commerce.ai_model_prices (provider, model, input_per_million, output_per_million, per_audio_minute, per_million_characters, effective_from, note)
VALUES ('azure-avatar', 'standard', 0, 0, 1.9, 15, '2026-12-01T00:00:00Z', 'Azure AI Speech standard avatar, batch video, about the list price (D1004)')
ON CONFLICT (provider, model, effective_from) DO NOTHING;
