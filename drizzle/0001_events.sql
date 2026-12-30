CREATE TABLE "events" (
	"id" uuid PRIMARY KEY NOT NULL,
	"owner_id" uuid NOT NULL,
	"name" varchar(120) NOT NULL,
	"starts_at" timestamp with time zone NOT NULL,
	"location" varchar(160) NOT NULL,
	"capacity" integer NOT NULL,
	"price_cents" integer NOT NULL,
	"status" varchar(20) NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "events_capacity_check" CHECK ("events"."capacity" BETWEEN 1 AND 100000),
	CONSTRAINT "events_price_cents_check" CHECK ("events"."price_cents" BETWEEN 1 AND 10000000),
	CONSTRAINT "events_status_check" CHECK ("events"."status" IN ('draft', 'published', 'cancelled'))
);
--> statement-breakpoint
ALTER TABLE "events" ADD CONSTRAINT "events_owner_id_fkey" FOREIGN KEY ("owner_id") REFERENCES "public"."accounts"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "events_owner_id_starts_at_idx" ON "events" USING btree ("owner_id","starts_at");--> statement-breakpoint
CREATE INDEX "events_on_sale_idx" ON "events" USING btree ("starts_at") WHERE "events"."status" = 'published';