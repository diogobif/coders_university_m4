import { and, eq, gt, inArray, isNull, sql } from "drizzle-orm";
import type { Database } from "../../shared/database/database";
import { emailTokens, users } from "../../shared/database/schema";
import type {
  AccountCredentials,
  Accounts,
  SaveResult,
  StoredSession,
  UnconfirmedAccount,
} from "../application/ports";
import type { NewEmailToken } from "../domain/email-token";
import { DrizzleSessions } from "./drizzle-sessions";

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

  confirm(tokenHash: string, session: StoredSession): Promise<boolean> {
    return this.database.transaction(async (transaction) => {
      const matches = and(
        eq(emailTokens.tokenHash, tokenHash),
        eq(emailTokens.purpose, "confirm_account"),
        gt(emailTokens.expiresAt, session.createdAt),
      );
      // Lock the user before the token, as signing up again does. This prevents deadlocks.
      await transaction
        .select({ id: users.id })
        .from(users)
        .where(
          inArray(
            users.id,
            transaction.select({ id: emailTokens.userId }).from(emailTokens).where(matches),
          ),
        )
        .for("update");

      // One statement checks and uses up the token, so that it works only once.
      const [token] = await transaction
        .delete(emailTokens)
        .where(matches)
        .returning({ userId: emailTokens.userId });
      if (!token) {
        return false;
      }
      await transaction
        .update(users)
        .set({ confirmedAt: session.createdAt, updatedAt: sql`now()` })
        .where(eq(users.id, token.userId));
      await new DrizzleSessions(transaction).start(token.userId, session);
      return true;
    });
  }

  async findCredentials(email: string): Promise<AccountCredentials | undefined> {
    const [user] = await this.database
      .select({ id: users.id, passwordHash: users.passwordHash, confirmedAt: users.confirmedAt })
      .from(users)
      .where(eq(users.email, email));
    return (
      user && {
        id: user.id,
        passwordHash: user.passwordHash,
        isConfirmed: user.confirmedAt !== null,
      }
    );
  }
}
