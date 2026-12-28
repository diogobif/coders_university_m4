CREATE TYPE "app"."session_end_reason" AS ENUM('replaced', 'signed_out', 'password_reset');--> statement-breakpoint
CREATE TABLE "app"."sessions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"token_hash" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"ended_at" timestamp with time zone,
	"end_reason" "app"."session_end_reason",
	CONSTRAINT "sessions_token_hash_unique" UNIQUE("token_hash"),
	CONSTRAINT "sessions_ended_with_reason" CHECK (("app"."sessions"."ended_at" is null) = ("app"."sessions"."end_reason" is null))
);
--> statement-breakpoint
ALTER TABLE "app"."sessions" ADD CONSTRAINT "sessions_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "app"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "sessions_one_active_per_user" ON "app"."sessions" USING btree ("user_id") WHERE "app"."sessions"."ended_at" is null;--> statement-breakpoint
CREATE INDEX "sessions_user_id_created_at_index" ON "app"."sessions" USING btree ("user_id","created_at");