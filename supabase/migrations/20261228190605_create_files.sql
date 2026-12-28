CREATE TABLE "app"."files" (
	"id" uuid PRIMARY KEY NOT NULL,
	"user_id" uuid NOT NULL,
	"name" text NOT NULL,
	"type" text NOT NULL,
	"size" integer NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"address_expires_at" timestamp with time zone NOT NULL,
	"stored_at" timestamp with time zone,
	"removed_at" timestamp with time zone
);
--> statement-breakpoint
ALTER TABLE "app"."files" ADD CONSTRAINT "files_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "app"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "files_one_active_upload_per_user" ON "app"."files" USING btree ("user_id") WHERE ("app"."files"."stored_at" is null and "app"."files"."removed_at" is null);--> statement-breakpoint
CREATE INDEX "files_user_id_stored_at_index" ON "app"."files" USING btree ("user_id","stored_at");