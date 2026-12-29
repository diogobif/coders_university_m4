ALTER TABLE "app"."email_tokens" DISABLE ROW LEVEL SECURITY;--> statement-breakpoint
DROP TABLE "app"."email_tokens" CASCADE;--> statement-breakpoint
ALTER TABLE "app"."users" ALTER COLUMN "id" DROP DEFAULT;--> statement-breakpoint
ALTER TABLE "app"."users" ADD COLUMN "password_version" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "app"."users" ADD CONSTRAINT "users_id_users_id_fk" FOREIGN KEY ("id") REFERENCES "auth"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."users" DROP COLUMN "password_hash";--> statement-breakpoint
ALTER TABLE "app"."users" DROP COLUMN "confirmed_at";--> statement-breakpoint
DROP TYPE "app"."email_token_purpose";