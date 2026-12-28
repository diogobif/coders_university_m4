import { asc, eq, sql } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createSession } from "../src/modules/auth/domain/session";
import { DrizzleSessions } from "../src/modules/auth/infrastructure/drizzle-sessions";
import type { DatabaseConnection } from "../src/modules/shared/database/database";
import { sessions, users } from "../src/modules/shared/database/schema";
import { createTestDatabase } from "./support/test-database";
import { addUser } from "./support/users";

const DAY = 24 * 60 * 60 * 1000;
const daysAgo = (days: number) => new Date(Date.now() - days * DAY);

describe("sessions in the database (e2e)", () => {
  let connection: DatabaseConnection;
  let repository: DrizzleSessions;

  beforeAll(async () => {
    connection = await createTestDatabase();
    repository = new DrizzleSessions(connection.database);
  });

  afterAll(async () => {
    await connection.close();
  });

  beforeEach(async () => {
    await connection.database.execute(sql`truncate app.users cascade`);
  });

  function sessionsOf(userId: string) {
    return connection.database
      .select()
      .from(sessions)
      .where(eq(sessions.userId, userId))
      .orderBy(asc(sessions.createdAt));
  }

  it("ends the earlier session of the same user and keeps the reason", async () => {
    const ana = await addUser(connection.database);
    const bia = await addUser(connection.database, { email: "bia@example.com" });
    const first = createSession(daysAgo(1));
    const second = createSession();
    const other = createSession();
    await repository.start(ana.id, first);
    await repository.start(bia.id, other);
    await repository.start(ana.id, second);

    const now = new Date();
    expect(await repository.findActive(first.tokenHash, now)).toBeUndefined();
    expect((await repository.findActive(second.tokenHash, now))?.user.id).toBe(ana.id);
    expect((await repository.findActive(other.tokenHash, now))?.user.id).toBe(bia.id);
    expect(await sessionsOf(ana.id)).toMatchObject([
      { tokenHash: first.tokenHash, endedAt: second.createdAt, endReason: "replaced" },
      { tokenHash: second.tokenHash, endedAt: null, endReason: null },
    ]);
  });

  it("leaves one active session when several start together", async () => {
    const ana = await addUser(connection.database);
    await Promise.all(Array.from({ length: 5 }, () => repository.start(ana.id, createSession())));
    const rows = await sessionsOf(ana.id);
    expect(rows).toHaveLength(5);
    expect(rows.filter(({ endedAt }) => endedAt === null)).toHaveLength(1);
  });

  it("is refused a second active session by the database", async () => {
    const ana = await addUser(connection.database);
    const { token: _token, ...session } = createSession();
    await connection.database.insert(sessions).values({ ...session, userId: ana.id });
    await expect(
      connection.database
        .insert(sessions)
        .values({ ...session, tokenHash: "another", userId: ana.id }),
    ).rejects.toMatchObject({
      cause: { code: "23505", constraint: "sessions_one_active_per_user" },
    });
  });

  it("deletes the user's sessions that are more than 30 days old", async () => {
    const ana = await addUser(connection.database);
    const recent = createSession(daysAgo(29));
    await repository.start(ana.id, createSession(daysAgo(31)));
    await repository.start(ana.id, recent);
    const latest = createSession();
    await repository.start(ana.id, latest);
    expect((await sessionsOf(ana.id)).map(({ tokenHash }) => tokenHash)).toEqual([
      recent.tokenHash,
      latest.tokenHash,
    ]);
  });

  it("starts as part of a larger transaction", async () => {
    const ana = await addUser(connection.database);
    await expect(
      connection.database.transaction(async (transaction) => {
        await new DrizzleSessions(transaction).start(ana.id, createSession());
        throw new Error("a later step failed");
      }),
    ).rejects.toThrow("a later step failed");
    expect(await sessionsOf(ana.id)).toEqual([]);
  });

  it("does not start, or end the earlier one, when the checked password changed", async () => {
    const ana = await addUser(connection.database, { passwordHash: "new hash" });
    const current = createSession(daysAgo(1));
    expect(await repository.start(ana.id, current, "new hash")).toBe(true);
    expect(await repository.start(ana.id, createSession(), "old hash")).toBe(false);
    expect(await sessionsOf(ana.id)).toMatchObject([
      { tokenHash: current.tokenHash, endedAt: null },
    ]);
  });

  it("does not extend a session that has ended", async () => {
    const ana = await addUser(connection.database);
    await repository.start(ana.id, createSession());
    const [session] = await sessionsOf(ana.id);
    await repository.start(ana.id, createSession());
    expect(await repository.extend(session!.id, new Date())).toBe(false);
  });

  it("goes away with the user", async () => {
    const ana = await addUser(connection.database);
    await repository.start(ana.id, createSession());
    await connection.database.delete(users);
    expect(await sessionsOf(ana.id)).toEqual([]);
  });
});
