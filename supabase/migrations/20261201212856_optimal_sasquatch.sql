-- D926 step 4: a store's address may open its international market (front_door 'international'): its root and every address without a
-- country are that market's. Running code that does not know the value reads it as the chooser.
ALTER TABLE "commerce"."stores" DROP CONSTRAINT "stores_front_door";--> statement-breakpoint
ALTER TABLE "commerce"."stores" ADD CONSTRAINT "stores_front_door" CHECK ("commerce"."stores"."front_door" in ('chooser', 'main', 'international'));