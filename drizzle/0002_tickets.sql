CREATE TABLE "simulated_charges" (
	"ticket_id" uuid PRIMARY KEY NOT NULL,
	"approved" boolean NOT NULL,
	"answers_at" timestamp with time zone NOT NULL,
	"answered_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "tickets" (
	"id" uuid PRIMARY KEY NOT NULL,
	"event_id" uuid NOT NULL,
	"code" char(8) NOT NULL,
	"channel" varchar(20) NOT NULL,
	"account_id" uuid,
	"buyer_email" varchar(254),
	"status" varchar(20) NOT NULL,
	"price_paid_cents" integer NOT NULL,
	"purchased_at" timestamp with time zone NOT NULL,
	CONSTRAINT "tickets_code_key" UNIQUE("code"),
	CONSTRAINT "tickets_code_check" CHECK ("tickets"."code" ~ '^[A-Z0-9]{8}$'),
	CONSTRAINT "tickets_status_check" CHECK ("tickets"."status" IN ('pending', 'confirmed', 'declined', 'cancelled', 'refunded')),
	CONSTRAINT "tickets_price_paid_cents_check" CHECK ("tickets"."price_paid_cents" BETWEEN 1 AND 10000000),
	CONSTRAINT "tickets_buyer_check" CHECK (("tickets"."channel" = 'showcase' AND "tickets"."account_id" IS NOT NULL AND "tickets"."buyer_email" IS NULL) OR ("tickets"."channel" = 'partner' AND "tickets"."account_id" IS NULL AND "tickets"."buyer_email" IS NOT NULL))
);
--> statement-breakpoint
ALTER TABLE "simulated_charges" ADD CONSTRAINT "simulated_charges_ticket_id_fkey" FOREIGN KEY ("ticket_id") REFERENCES "public"."tickets"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tickets" ADD CONSTRAINT "tickets_event_id_fkey" FOREIGN KEY ("event_id") REFERENCES "public"."events"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tickets" ADD CONSTRAINT "tickets_account_id_fkey" FOREIGN KEY ("account_id") REFERENCES "public"."accounts"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "simulated_charges_waiting_idx" ON "simulated_charges" USING btree ("answers_at") WHERE "simulated_charges"."answered_at" IS NULL;--> statement-breakpoint
CREATE INDEX "tickets_event_id_status_idx" ON "tickets" USING btree ("event_id","status");--> statement-breakpoint
CREATE INDEX "tickets_account_id_purchased_at_idx" ON "tickets" USING btree ("account_id","purchased_at");