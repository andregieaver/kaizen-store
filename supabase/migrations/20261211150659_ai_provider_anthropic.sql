-- Anthropic (Claude) as an AI provider (D958): the provider a row names may be anthropic. Pictures and the live voice still name only the
-- others (Claude makes neither). Widening a check leaves every row and the running code as they were.
ALTER TABLE "commerce"."ai_providers" DROP CONSTRAINT "ai_providers_provider";--> statement-breakpoint
ALTER TABLE "commerce"."ai_providers" ADD CONSTRAINT "ai_providers_provider" CHECK ("commerce"."ai_providers"."provider" in ('gateway', 'anthropic', 'mistral', 'openai', 'openai_eu', 'google', 'custom'));
