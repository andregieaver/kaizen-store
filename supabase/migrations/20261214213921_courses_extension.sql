-- Courses as a paid extension (D995, docs/courses.md step C1): a store's courses of lessons in order on its site, free, for an email or for
-- members, and each learner's progress. One size, unlimited courses and learners, at €29 a month and €19 founding (NOK ×10, a year ten
-- months, as every extension), a member of the Everything bundle ("Every extension"), and included in Advanced and Plus. Its lessons' video is
-- a link (YouTube, Vimeo or a file), so it costs almost nothing to run. It needs a store's site, where courses are taken, until step C4 gives
-- an account without a store a course site of its own: not standalone and store-only until then. Every number here is the platform admin's
-- to change at Platform -> Plans -> Extensions.
DO $$
DECLARE
  v_size uuid;
  v_currency text;
  v_rate int;
BEGIN
  INSERT INTO commerce.extensions (id, name, description, standalone, store_only, position)
  VALUES ('courses', 'Courses', 'Courses on your site: lessons in order with text and video, free, for an email or for members, and each learner''s place kept.',
    false, true, coalesce((SELECT max(position) + 1 FROM commerce.extensions), 7))
  ON CONFLICT (id) DO NOTHING;

  IF NOT EXISTS (SELECT 1 FROM commerce.extension_sizes WHERE extension_id = 'courses') THEN
    INSERT INTO commerce.extension_sizes (extension_id, label, allowances, position)
    VALUES ('courses', 'Unlimited courses', '{}'::jsonb, 0)
    RETURNING id INTO v_size;
    FOREACH v_currency IN ARRAY ARRAY['EUR', 'NOK'] LOOP
      v_rate := CASE v_currency WHEN 'NOK' THEN 10 ELSE 1 END;
      INSERT INTO commerce.extension_prices (size_id, currency, interval, amount_minor, founding_minor) VALUES
        (v_size, v_currency, 'month', 2900 * v_rate, 1900 * v_rate),
        (v_size, v_currency, 'year', 2900 * v_rate * 10, 1900 * v_rate * 10);
    END LOOP;
  END IF;

  INSERT INTO commerce.extension_bundle_members (bundle_id, extension_id)
  SELECT b.id, 'courses' FROM commerce.extension_bundles b WHERE b.name = 'Everything'
  ON CONFLICT DO NOTHING;

  INSERT INTO commerce.plan_extension_grants (plan_id, extension_id, size_id)
  SELECT p.id, 'courses', s.id
    FROM commerce.plans p
    JOIN commerce.extension_sizes s ON s.extension_id = 'courses' AND s.position = 0
   WHERE p.name IN ('Advanced', 'Plus')
  ON CONFLICT DO NOTHING;
END
$$;
--> statement-breakpoint
-- The store feature `courses` needs nothing: a website without the shop teaches too.
CREATE OR REPLACE FUNCTION commerce.feature_needs(p_feature text) RETURNS text[]
    LANGUAGE sql IMMUTABLE
    SET search_path TO ''
    AS $$
  SELECT CASE p_feature
    WHEN 'shop' THEN '{}'::text[]
    WHEN 'countries' THEN '{}'::text[]
    WHEN 'languages' THEN '{}'::text[]
    WHEN 'sales' THEN '{}'::text[]
    WHEN 'projects' THEN '{}'::text[]
    WHEN 'courses' THEN '{}'::text[]
    WHEN 'referrals' THEN array['shop', 'bonus']
    ELSE array['shop']
  END
$$;
--> statement-breakpoint
-- A lesson belongs to its course's store, and a learner's progress to the lesson's course: the foreign keys hold the store, this holds the course.
CREATE FUNCTION commerce.course_progress_same_course() RETURNS trigger
    LANGUAGE plpgsql
    SET search_path TO ''
    AS $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM commerce.course_lessons l WHERE l.store_id = NEW.store_id AND l.id = NEW.lesson_id AND l.course_id = NEW.course_id) THEN
    RAISE EXCEPTION 'course_progress.course: the lesson is not in this course' USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END;
$$;
--> statement-breakpoint
CREATE TRIGGER course_progress_same_course BEFORE INSERT OR UPDATE OF lesson_id, course_id ON commerce.course_progress
  FOR EACH ROW EXECUTE FUNCTION commerce.course_progress_same_course();
--> statement-breakpoint
REVOKE ALL ON FUNCTION commerce.course_progress_same_course() FROM PUBLIC;
