import { and, eq, gt, inArray, isNull, sql } from "drizzle-orm";
import type { Database } from "../../shared/database/database";
import { emailTokens, users } from "../../shared/database/schema";
import type {
  AccountCredentials,
  AccountLink,
  Accounts,
  SaveResult,
  StoredEmailToken,
  StoredSession,
  UnconfirmedAccount,
} from "../application/ports";
import { DrizzleSessions } from "./drizzle-sessions";

/** A user has one token for each purpose, so a new link replaces the earlier one. */
async function storeEmailToken(
  database: Database,
  userId: string,
  purpose: AccountLink["purpose"],
  { tokenHash, expiresAt }: StoredEmailToken,
): Promise<void> {
  await database
    .insert(emailTokens)
    .values({ userId, purpose, tokenHash, expiresAt })
    .onConflictDoUpdate({
      target: [emailTokens.userId, emailTokens.purpose],
      set: { tokenHash, expiresAt, createdAt: sql`now()` },
    });
}

function usableToken(purpose: AccountLink["purpose"], tokenHash: string, now: Date) {
  return and(
    eq(emailTokens.tokenHash, tokenHash),
    eq(emailTokens.purpose, purpose),
    gt(emailTokens.expiresAt, now),
  );
}

/** Deletes the matching token, and returns its user, whose row stays locked. */
async function useUpEmailToken(
  transaction: Database,
  matches: ReturnType<typeof usableToken>,
): Promise<string | undefined> {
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
  return token?.userId;
}

export class DrizzleAccounts implements Accounts {
  constructor(private readonly database: Database) {}

  saveUnconfirmed(account: UnconfirmedAccount, token: StoredEmailToken): Promise<SaveResult> {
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

      await storeEmailToken(transaction, saved.id, "confirm_account", token);
      return { outcome: "saved" };
    });
  }

  replaceEmailToken(email: string, token: StoredEmailToken): Promise<AccountLink | undefined> {
    return this.database.transaction(async (transaction) => {
      // Locked, so that the account is not confirmed between choosing the link and storing it.
      const [user] = await transaction
        .select({ id: users.id, firstName: users.firstName, confirmedAt: users.confirmedAt })
        .from(users)
        .where(eq(users.email, email))
        .for("update");
      if (!user) {
        return undefined;
      }
      const purpose = user.confirmedAt === null ? "confirm_account" : "reset_password";
      await storeEmailToken(transaction, user.id, purpose, token);
      return { purpose, firstName: user.firstName };
    });
  }

  confirm(tokenHash: string, session: StoredSession): Promise<boolean> {
    return this.database.transaction(async (transaction) => {
      const userId = await useUpEmailToken(
        transaction,
        usableToken("confirm_account", tokenHash, session.createdAt),
      );
      if (userId === undefined) {
        return false;
      }
      await transaction
        .update(users)
        .set({ confirmedAt: session.createdAt, updatedAt: sql`now()` })
        .where(eq(users.id, userId));
      await new DrizzleSessions(transaction).start(userId, session);
      return true;
    });
  }

  async canResetPassword(tokenHash: string, now: Date): Promise<boolean> {
    const found = await this.database
      .select({ id: emailTokens.id })
      .from(emailTokens)
      .where(usableToken("reset_password", tokenHash, now));
    return found.length > 0;
  }

  resetPassword(tokenHash: string, passwordHash: string, now: Date): Promise<boolean> {
    return this.database.transaction(async (transaction) => {
      const userId = await useUpEmailToken(
        transaction,
        usableToken("reset_password", tokenHash, now),
      );
      if (userId === undefined) {
        return false;
      }
      await transaction
        .update(users)
        .set({ passwordHash, updatedAt: sql`now()` })
        .where(eq(users.id, userId));
      await new DrizzleSessions(transaction).endAll(userId, "password_reset", now);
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
