import { sql } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { AttemptKind } from "../src/modules/auth/domain/attempt-limits";
import { DrizzleAttempts } from "../src/modules/auth/infrastructure/drizzle-attempts";
import type { DatabaseConnection } from "../src/modules/shared/database/database";
import { attempts } from "../src/modules/shared/database/schema";
import { createTestDatabase } from "./support/test-database";

const email = "ana@example.com";
const ip = "203.0.113.1";

describe("attempts in the database (e2e)", () => {
  let connection: DatabaseConnection;
  let repository: DrizzleAttempts;

  beforeAll(async () => {
    connection = await createTestDatabase();
    repository = new DrizzleAttempts(connection.database);
  });

  afterAll(async () => {
    await connection.close();
  });

  beforeEach(async () => {
    await connection.database.execute(sql`truncate app.attempts`);
  });

  async function addAttempts(kind: AttemptKind, total: number, minutesAgo: number) {
    const createdAt = new Date(Date.now() - minutesAgo * 60_000);
    await connection.database
      .insert(attempts)
      .values(Array.from({ length: total }, () => ({ kind, email, ipAddress: ip, createdAt })));
  }

  it.each<[AttemptKind, number, number]>([
    ["sign_up", 3, 60],
    ["sign_in", 5, 15],
  ])("limits %s to %i per email in %i minutes", async (kind, limit, minutes) => {
    await addAttempts(kind, limit - 1, minutes - 1);
    expect(await repository.record(kind, email, "203.0.113.2")).toBeDefined();
    expect(await repository.record(kind, email, "203.0.113.3")).toBeUndefined();

    await connection.database.execute(sql`truncate app.attempts`);
    await addAttempts(kind, limit, minutes + 1);
    expect(await repository.record(kind, email, ip)).toBeDefined();
    // The old attempts are deleted.
    expect(await connection.database.select().from(attempts)).toHaveLength(1);
  });

  it.each<[AttemptKind, number]>([
    ["sign_up", 10],
    ["sign_in", 20],
  ])("limits %s to %i per IP address, even when sent together", async (kind, limit) => {
    const ids = await Promise.all(
      Array.from({ length: limit + 1 }, (_, index) =>
        repository.record(kind, `user${index}@example.com`, ip),
      ),
    );
    expect(ids.filter((id) => id === undefined)).toHaveLength(1);
    expect(await repository.record(kind, email, "203.0.113.2")).toBeDefined();
  });

  it("counts each kind on its own", async () => {
    // Old enough for the window of sign-ins, but not for the one of sign-ups.
    await addAttempts("sign_up", 3, 20);
    await addAttempts("sign_in", 4, 1);
    expect(await repository.record("sign_in", email, ip)).toBeDefined();
    expect(await repository.record("sign_in", email, ip)).toBeUndefined();
    expect(await repository.record("sign_up", email, ip)).toBeUndefined();
  });

  it("clears the attempts of one kind and email", async () => {
    await addAttempts("sign_up", 1, 1);
    await addAttempts("sign_in", 5, 1);
    await repository.record("sign_in", "bia@example.com", ip);
    await repository.clear("sign_in", email);
    const rest = await connection.database.select().from(attempts);
    expect(rest.map((row) => [row.kind, row.email]).toSorted()).toEqual([
      ["sign_in", "bia@example.com"],
      ["sign_up", email],
    ]);
  });
});
