import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import type { DatabaseConnection } from "../../src/modules/shared/database/database";
import * as schema from "../../src/modules/shared/database/schema";

const migrations = path.resolve(__dirname, "../../../../supabase/migrations");

// The part of Supabase Auth that the migrations refer to.
const supabaseAuth = `
  create schema auth;
  create table auth.users (id uuid primary key, recovery_token text, recovery_sent_at timestamptz);
`;

// The fake identity provider keeps accounts in memory, so their rows are added here.
const addMissingAccounts = `
  create function auth.add_missing_account() returns trigger language plpgsql as $$
  begin
    insert into auth.users (id) values (new.id) on conflict do nothing;
    return new;
  end $$;
  create trigger add_missing_account before insert on app.users
    for each row execute function auth.add_missing_account();
`;

/** An empty in-memory Postgres with every migration applied. */
export async function createTestDatabase(): Promise<DatabaseConnection> {
  const client = await PGlite.create();
  const sql = readdirSync(migrations)
    .filter((file) => file.endsWith(".sql"))
    .toSorted()
    .map((file) => readFileSync(path.join(migrations, file), "utf8"))
    .join("\n");
  await client.exec(supabaseAuth);
  await client.exec(sql);
  await client.exec(addMissingAccounts);
  return { database: drizzle(client, { schema }), close: () => client.close() };
}
