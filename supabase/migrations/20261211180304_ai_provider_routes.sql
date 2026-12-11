-- D959: search by meaning, the voice and each type of text work (conversations, background work, quick reads) from a provider
-- of their own, with a model and a key of their own or one shared. The new column is added only. The picture and live voice key
-- checks are loosened (a provider may now name no key of its own), so rows the running code writes still pass them.
ALTER TABLE "commerce"."ai_providers" DROP CONSTRAINT "ai_providers_image_key";--> statement-breakpoint
ALTER TABLE "commerce"."ai_providers" DROP CONSTRAINT "ai_providers_live_key";--> statement-breakpoint
ALTER TABLE "commerce"."ai_providers" ADD COLUMN "routes" jsonb DEFAULT '{}'::jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "commerce"."ai_providers" ADD CONSTRAINT "ai_providers_routes" CHECK (jsonb_typeof("commerce"."ai_providers"."routes") = 'object');--> statement-breakpoint
ALTER TABLE "commerce"."ai_providers" ADD CONSTRAINT "ai_providers_image_key" CHECK (("commerce"."ai_providers"."image_provider" is not null or "commerce"."ai_providers"."image_api_key_encrypted" is null) and ("commerce"."ai_providers"."image_api_key_encrypted" is null) = ("commerce"."ai_providers"."image_api_key_hint" is null));--> statement-breakpoint
ALTER TABLE "commerce"."ai_providers" ADD CONSTRAINT "ai_providers_live_key" CHECK (("commerce"."ai_providers"."live_provider" is not null or "commerce"."ai_providers"."live_api_key_encrypted" is null) and ("commerce"."ai_providers"."live_api_key_encrypted" is null) = ("commerce"."ai_providers"."live_api_key_hint" is null));