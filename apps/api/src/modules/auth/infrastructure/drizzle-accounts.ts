import { eq, isNull, sql } from "drizzle-orm";
import type { Database } from "../../shared/database/database";
import { emailTokens, users } from "../../shared/database/schema";
import type { Accounts, SaveResult, UnconfirmedAccount } from "../application/ports";
import type { NewEmailToken } from "../domain/email-token";

export class DrizzleAccounts implements Accounts {
  constructor(private readonly database: Database) {}

  saveUnconfirmed(
    account: UnconfirmedAccount,
    { tokenHash, expiresAt }: Pick<NewEmailToken, "tokenHash" | "expiresAt">,
  ): Promise<SaveResult> {
    return this.database.transaction(async (transaction) => {
      const { email, ...details } = account;
      // One statement, so that simultaneous sign-ups cannot both create the account.
      const [saved] = await transaction
        .insert(users)
        .values(account)
        .onConflictDoUpdate({
          target: users.email,
          set: { ...details, updatedAt: sql`now()` },
          setWhere: isNull(users.confirmedAt),
        })
        .returning({ id: users.id });

      if (!saved) {
        const [owner] = await transaction
          .select({ firstName: users.firstName })
          .from(users)
          .where(eq(users.email, email));
        return { outcome: "already_confirmed", firstName: owner?.firstName ?? "" };
      }

      await transaction
        .insert(emailTokens)
        .values({ userId: saved.id, purpose: "confirm_account", tokenHash, expiresAt })
        .onConflictDoUpdate({
          target: [emailTokens.userId, emailTokens.purpose],
          set: { tokenHash, expiresAt, createdAt: sql`now()` },
        });
      return { outcome: "saved" };
    });
  }
}
