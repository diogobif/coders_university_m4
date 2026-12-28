import { and, count, eq, gte, inArray, lt, sql } from "drizzle-orm";
import type { Database } from "../../shared/database/database";
import { attempts } from "../../shared/database/schema";
import type { Attempts } from "../application/ports";
import { type AttemptKind, attemptLimits } from "../domain/attempt-limits";

export class DrizzleAttempts implements Attempts {
  constructor(private readonly database: Database) {}

  record(kind: AttemptKind, email: string, ipAddress: string): Promise<string | undefined> {
    const { perEmail, perIpAddress, windowMinutes } = attemptLimits[kind];
    const windowStart = sql`now() - make_interval(mins => ${windowMinutes})`;

    return this.database.transaction(async (transaction) => {
      // Requests for the same email or address wait here, so they cannot pass the limit together.
      // Every request locks the email first and the address second, which prevents deadlocks.
      const [emailKey, ipAddressKey] = [`${kind}:${email}`, `${kind}:${ipAddress}`];
      await transaction.execute(sql`select pg_advisory_xact_lock(1, hashtext(${emailKey}))`);
      await transaction.execute(sql`select pg_advisory_xact_lock(2, hashtext(${ipAddressKey}))`);

      await transaction.delete(attempts).where(
        inArray(
          attempts.id,
          transaction
            .select({ id: attempts.id })
            .from(attempts)
            .where(and(eq(attempts.kind, kind), lt(attempts.createdAt, windowStart)))
            .for("update", { skipLocked: true }),
        ),
      );

      const recent = and(eq(attempts.kind, kind), gte(attempts.createdAt, windowStart));
      const [byEmail] = await transaction
        .select({ total: count() })
        .from(attempts)
        .where(and(recent, eq(attempts.email, email)));
      const [byIpAddress] = await transaction
        .select({ total: count() })
        .from(attempts)
        .where(and(recent, eq(attempts.ipAddress, ipAddress)));

      if ((byEmail?.total ?? 0) >= perEmail || (byIpAddress?.total ?? 0) >= perIpAddress) {
        return undefined;
      }
      const [attempt] = await transaction
        .insert(attempts)
        // clock_timestamp: now() is when the transaction started, which may be before the wait.
        .values({ kind, email, ipAddress, createdAt: sql`clock_timestamp()` })
        .returning({ id: attempts.id });
      return attempt?.id;
    });
  }

  async forget(id: string): Promise<void> {
    await this.database.delete(attempts).where(eq(attempts.id, id));
  }

  async clear(kind: AttemptKind, email: string): Promise<void> {
    await this.database
      .delete(attempts)
      .where(and(eq(attempts.kind, kind), eq(attempts.email, email)));
  }
}
