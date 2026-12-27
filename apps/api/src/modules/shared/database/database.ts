import { drizzle } from "drizzle-orm/node-postgres";
import type { PgDatabase, PgQueryResultHKT } from "drizzle-orm/pg-core";
import { Pool } from "pg";
import * as schema from "./schema";

export const DATABASE = Symbol("DATABASE");

/** Any Postgres driver: `pg` in the running API, PGlite in tests. */
export type Database = PgDatabase<PgQueryResultHKT, typeof schema>;

export interface DatabaseConnection {
  database: Database;
  close: () => Promise<void>;
}

export function connectToDatabase(
  url: string,
  onIdleError: (error: Error) => void,
): DatabaseConnection {
  const pool = new Pool({ connectionString: url, connectionTimeoutMillis: 5000 });
  // Without a listener, a dropped idle connection would stop the process.
  pool.on("error", onIdleError);
  return { database: drizzle(pool, { schema }), close: () => pool.end() };
}
