import { count, eq, inArray, lt, sql } from "drizzle-orm";
import type { Database } from "../../shared/database/database";
import { signUpAttempts } from "../../shared/database/schema";
import type { SignUpAttempts } from "../application/ports";

const MAX_PER_EMAIL = 3;
const MAX_PER_IP_ADDRESS = 10;
const WINDOW = sql`now() - interval '1 hour'`;

export class DrizzleSignUpAttempts implements SignUpAttempts {
  constructor(private readonly database: Database) {}

  record(email: string, ipAddress: string): Promise<string | undefined> {
    return this.database.transaction(async (transaction) => {
      // Requests for the same email or address wait here, so they cannot pass the limit together.
      // Every request locks the email first and the address second, which prevents deadlocks.
      await transaction.execute(sql`select pg_advisory_xact_lock(1, hashtext(${email}))`);
      await transaction.execute(sql`select pg_advisory_xact_lock(2, hashtext(${ipAddress}))`);

      await transaction
        .delete(signUpAttempts)
        .where(
          inArray(
            signUpAttempts.id,
            transaction
              .select({ id: signUpAttempts.id })
              .from(signUpAttempts)
              .where(lt(signUpAttempts.createdAt, WINDOW))
              .for("update", { skipLocked: true }),
          ),
        );

      const recent = sql`${signUpAttempts.createdAt} >= ${WINDOW}`;
      const [byEmail] = await transaction
        .select({ total: count() })
        .from(signUpAttempts)
        .where(sql`${eq(signUpAttempts.email, email)} and ${recent}`);
      const [byIpAddress] = await transaction
        .select({ total: count() })
        .from(signUpAttempts)
        .where(sql`${eq(signUpAttempts.ipAddress, ipAddress)} and ${recent}`);

      if (
        (byEmail?.total ?? 0) >= MAX_PER_EMAIL ||
        (byIpAddress?.total ?? 0) >= MAX_PER_IP_ADDRESS
      ) {
        return undefined;
      }
      const [attempt] = await transaction
        .insert(signUpAttempts)
        // clock_timestamp: now() is when the transaction started, which may be before the wait.
        .values({ email, ipAddress, createdAt: sql`clock_timestamp()` })
        .returning({ id: signUpAttempts.id });
      return attempt?.id;
    });
  }

  async forget(id: string): Promise<void> {
    await this.database.delete(signUpAttempts).where(eq(signUpAttempts.id, id));
  }
}
