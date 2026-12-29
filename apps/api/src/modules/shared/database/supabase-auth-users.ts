import { pgSchema, text, timestamp, uuid } from "drizzle-orm/pg-core";

/**
 * A table of Supabase Auth. Never write to it. It is not in `schema.ts`, because our migrations must
 * not create or change it.
 */
export const authUsers = pgSchema("auth").table("users", {
  id: uuid("id").primaryKey(),
  recoveryToken: text("recovery_token"),
  recoverySentAt: timestamp("recovery_sent_at", { withTimezone: true }),
});
