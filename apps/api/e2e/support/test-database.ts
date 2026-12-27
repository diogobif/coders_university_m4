import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import type { DatabaseConnection } from "../../src/modules/shared/database/database";
import * as schema from "../../src/modules/shared/database/schema";

const migrations = path.resolve(__dirname, "../../../../supabase/migrations");

/** An empty in-memory Postgres with every migration applied. */
export async function createTestDatabase(): Promise<DatabaseConnection> {
  const client = await PGlite.create();
  const sql = readdirSync(migrations)
    .filter((file) => file.endsWith(".sql"))
    .toSorted()
    .map((file) => readFileSync(path.join(migrations, file), "utf8"))
    .join("\n");
  await client.exec(sql);
  return { database: drizzle(client, { schema }), close: () => client.close() };
}
