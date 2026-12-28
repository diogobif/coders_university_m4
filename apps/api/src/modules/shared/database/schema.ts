import { and, isNull, sql } from "drizzle-orm";
import {
  check,
  index,
  integer,
  pgSchema,
  text,
  timestamp,
  unique,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";

// Supabase's data API exposes only `public` and `graphql_public`, so these tables stay private.
export const appSchema = pgSchema("app");

const createdAt = timestamp("created_at", { withTimezone: true }).notNull().defaultNow();

export const users = appSchema.table("users", {
  id: uuid("id").primaryKey().defaultRandom(),
  firstName: text("first_name").notNull(),
  lastName: text("last_name").notNull(),
  email: text("email").notNull().unique(),
  passwordHash: text("password_hash").notNull(),
  confirmedAt: timestamp("confirmed_at", { withTimezone: true }),
  createdAt,
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const emailTokenPurpose = appSchema.enum("email_token_purpose", [
  "confirm_account",
  "reset_password",
]);

export const emailTokens = appSchema.table(
  "email_tokens",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    purpose: emailTokenPurpose("purpose").notNull(),
    tokenHash: text("token_hash").notNull().unique(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    createdAt,
  },
  (table) => [unique("email_tokens_user_id_purpose_unique").on(table.userId, table.purpose)],
);

export const sessionEndReason = appSchema.enum("session_end_reason", [
  "replaced",
  "signed_out",
  "password_reset",
]);

export const sessions = appSchema.table(
  "sessions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    tokenHash: text("token_hash").notNull().unique(),
    createdAt,
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    endedAt: timestamp("ended_at", { withTimezone: true }),
    endReason: sessionEndReason("end_reason"),
  },
  (table) => [
    uniqueIndex("sessions_one_active_per_user").on(table.userId).where(isNull(table.endedAt)),
    index("sessions_user_id_created_at_index").on(table.userId, table.createdAt),
    check(
      "sessions_ended_with_reason",
      sql`(${table.endedAt} is null) = (${table.endReason} is null)`,
    ),
  ],
);

export const attempts = appSchema.table(
  "attempts",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    // Checked only by TypeScript, so that a new kind needs no migration.
    kind: text("kind", { enum: ["sign_up", "sign_in", "forgot_password"] }).notNull(),
    email: text("email").notNull(),
    ipAddress: text("ip_address").notNull(),
    createdAt,
  },
  (table) => [
    index("attempts_kind_email_created_at_index").on(table.kind, table.email, table.createdAt),
    index("attempts_kind_ip_address_created_at_index").on(
      table.kind,
      table.ipAddress,
      table.createdAt,
    ),
    index("attempts_kind_created_at_index").on(table.kind, table.createdAt),
  ],
);

/** Uploads and stored files. An upload is finished when `stored_at` is set. */
export const files = appSchema.table(
  "files",
  {
    // Chosen by the API, because the upload address is created first.
    id: uuid("id").primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    type: text("type", { enum: ["application/pdf", "text/markdown"] }).notNull(),
    size: integer("size").notNull(),
    createdAt,
    addressExpiresAt: timestamp("address_expires_at", { withTimezone: true }).notNull(),
    storedAt: timestamp("stored_at", { withTimezone: true }),
    /** Set when an upload is replaced or refused, or its file deleted. The row stays for a while. */
    removedAt: timestamp("removed_at", { withTimezone: true }),
  },
  (table) => [
    uniqueIndex("files_one_active_upload_per_user")
      .on(table.userId)
      .where(and(isNull(table.storedAt), isNull(table.removedAt))!),
    index("files_user_id_stored_at_index").on(table.userId, table.storedAt),
  ],
);
