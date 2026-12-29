import { eq, sql } from "drizzle-orm";
import type { Database } from "../../shared/database/database";
import { users } from "../../shared/database/schema";
import type { Account, Accounts, Profile } from "../application/ports";
import { DrizzleSessions } from "./drizzle-sessions";

export class DrizzleAccounts implements Accounts {
  constructor(private readonly database: Database) {}

  async find(email: string): Promise<Account | undefined> {
    const [account] = await this.database
      .select({
        id: users.id,
        firstName: users.firstName,
        passwordVersion: users.passwordVersion,
      })
      .from(users)
      .where(eq(users.email, email));
    return account;
  }

  async saveProfile({ id, ...details }: Profile): Promise<void> {
    await this.database
      .insert(users)
      .values({ id, ...details })
      .onConflictDoUpdate({ target: users.id, set: { ...details, updatedAt: sql`now()` } });
  }

  signUpAlone<Result>(
    email: string,
    work: (accounts: Pick<Accounts, "find" | "saveProfile">) => Promise<Result>,
  ): Promise<Result> {
    return this.database.transaction(async (transaction) => {
      // The numbers 1 and 2 are used by `DrizzleAttempts`.
      await transaction.execute(sql`select pg_advisory_xact_lock(3, hashtext(${email}))`);
      return work(new DrizzleAccounts(transaction));
    });
  }

  resetPassword(userId: string, now: Date, changePassword: () => Promise<void>): Promise<void> {
    return this.database.transaction(async (transaction) => {
      // Locks the user's row, so that a session which is starting waits and sees the new version.
      await transaction
        .update(users)
        .set({ passwordVersion: sql`${users.passwordVersion} + 1`, updatedAt: sql`now()` })
        .where(eq(users.id, userId));
      await new DrizzleSessions(transaction).endAll(userId, "password_reset", now);
      // Last, so that the password stays the same when something above fails.
      await changePassword();
    });
  }
}
