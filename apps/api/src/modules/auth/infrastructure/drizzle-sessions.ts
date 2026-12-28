import { and, eq, gt, isNull, lt } from "drizzle-orm";
import type { Database } from "../../shared/database/database";
import { sessions, users } from "../../shared/database/schema";
import type { ActiveSession, Sessions, StoredSession } from "../application/ports";
import { MAX_LIFETIME_MS, type SessionTimes } from "../domain/session";

export class DrizzleSessions implements Sessions {
  /** Pass a transaction to start a session together with other changes. */
  constructor(private readonly database: Database) {}

  start(userId: string, session: StoredSession, checkedPasswordHash?: string): Promise<boolean> {
    const { tokenHash, createdAt, expiresAt } = session;
    return this.database.transaction(async (transaction) => {
      // Sessions of the same user start one after the other, so the last one stays active.
      const [user] = await transaction
        .select({ passwordHash: users.passwordHash })
        .from(users)
        .where(eq(users.id, userId))
        .for("update");
      if (checkedPasswordHash !== undefined && user?.passwordHash !== checkedPasswordHash) {
        return false;
      }
      await transaction
        .update(sessions)
        .set({ endedAt: createdAt, endReason: "replaced" })
        .where(and(eq(sessions.userId, userId), isNull(sessions.endedAt)));
      await transaction
        .delete(sessions)
        .where(
          and(
            eq(sessions.userId, userId),
            lt(sessions.createdAt, new Date(createdAt.getTime() - MAX_LIFETIME_MS)),
          ),
        );
      await transaction.insert(sessions).values({ userId, tokenHash, createdAt, expiresAt });
      return true;
    });
  }

  async findActive(
    tokenHash: string,
    now: Date,
  ): Promise<(ActiveSession & SessionTimes) | undefined> {
    const [session] = await this.database
      .select({
        id: sessions.id,
        createdAt: sessions.createdAt,
        expiresAt: sessions.expiresAt,
        user: {
          id: users.id,
          firstName: users.firstName,
          lastName: users.lastName,
          email: users.email,
        },
      })
      .from(sessions)
      .innerJoin(users, eq(users.id, sessions.userId))
      .where(
        and(
          eq(sessions.tokenHash, tokenHash),
          isNull(sessions.endedAt),
          gt(sessions.expiresAt, now),
        ),
      );
    return session;
  }

  async wasReplaced(tokenHash: string): Promise<boolean> {
    const [session] = await this.database
      .select({ endReason: sessions.endReason })
      .from(sessions)
      .where(eq(sessions.tokenHash, tokenHash));
    return session?.endReason === "replaced";
  }

  async end(tokenHash: string, reason: "signed_out", endedAt: Date): Promise<void> {
    await this.database
      .update(sessions)
      .set({ endedAt, endReason: reason })
      .where(and(eq(sessions.tokenHash, tokenHash), isNull(sessions.endedAt)));
  }

  /** Ends every session of a user. Lock the user's row first, so that no session starts meanwhile. */
  async endAll(userId: string, reason: "password_reset", endedAt: Date): Promise<void> {
    await this.database
      .update(sessions)
      .set({ endedAt, endReason: reason })
      .where(and(eq(sessions.userId, userId), isNull(sessions.endedAt)));
  }

  async extend(id: string, expiresAt: Date): Promise<boolean> {
    const extended = await this.database
      .update(sessions)
      .set({ expiresAt })
      .where(and(eq(sessions.id, id), isNull(sessions.endedAt)))
      .returning({ id: sessions.id });
    return extended.length > 0;
  }
}
