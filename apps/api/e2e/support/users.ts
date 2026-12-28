import type { Database } from "../../src/modules/shared/database/database";
import { users } from "../../src/modules/shared/database/schema";

/** Adds a confirmed user directly to the database. Nobody can sign in with this password hash. */
export async function addUser(
  database: Database,
  changes: Partial<typeof users.$inferInsert> = {},
) {
  const [user] = await database
    .insert(users)
    .values({
      firstName: "Ana",
      lastName: "Silva",
      email: "ana@example.com",
      passwordHash: "unusable",
      confirmedAt: new Date(),
      ...changes,
    })
    .returning();
  return user!;
}
