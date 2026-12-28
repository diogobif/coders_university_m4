CREATE TABLE "app"."attempts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"kind" text NOT NULL,
	"email" text NOT NULL,
	"ip_address" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX "attempts_kind_email_created_at_index" ON "app"."attempts" USING btree ("kind","email","created_at");--> statement-breakpoint
CREATE INDEX "attempts_kind_ip_address_created_at_index" ON "app"."attempts" USING btree ("kind","ip_address","created_at");--> statement-breakpoint
CREATE INDEX "attempts_kind_created_at_index" ON "app"."attempts" USING btree ("kind","created_at");