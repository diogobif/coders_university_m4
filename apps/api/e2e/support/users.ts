import { randomUUID } from "node:crypto";
import type { Database } from "../../src/modules/shared/database/database";
import { users } from "../../src/modules/shared/database/schema";
import type { TestApp } from "./test-app";

/** Adds only the profile of a user, who cannot sign in. */
export async function addUser(
  database: Database,
  changes: Partial<typeof users.$inferInsert> = {},
) {
  const [user] = await database
    .insert(users)
    .values({
      id: randomUUID(),
      firstName: "Ana",
      lastName: "Silva",
      email: "ana@example.com",
      ...changes,
    })
    .returning();
  return user!;
}

/** Adds a user with an account, which is confirmed unless told otherwise. */
export async function addAccount(
  { database, identity }: Pick<TestApp, "database" | "identity">,
  { email, password = "correct horse 1", isConfirmed = true }: NewAccount = {},
) {
  const user = await addUser(database, email === undefined ? {} : { email });
  identity.add({ id: user.id, email: user.email, password, isConfirmed });
  return user;
}

interface NewAccount {
  email?: string;
  password?: string;
  isConfirmed?: boolean;
}
