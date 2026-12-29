import { randomUUID } from "node:crypto";
import { Logger } from "@nestjs/common";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createIdentityProvider } from "../src/modules/auth/infrastructure/create-identity-provider";
import { BackgroundTasks } from "../src/modules/shared/background/background-tasks";
import type { DatabaseConnection } from "../src/modules/shared/database/database";
import { authUsers } from "../src/modules/shared/database/supabase-auth-users";
import { createTestDatabase } from "./support/test-database";

const minutesAgo = (minutes: number) => new Date(Date.now() - minutes * 60_000);

describe("checking a reset token in the table of Supabase Auth (e2e)", () => {
  let connection: DatabaseConnection;

  beforeAll(async () => {
    connection = await createTestDatabase();
    await connection.database.insert(authUsers).values([
      { id: randomUUID(), recoveryToken: "usable", recoverySentAt: minutesAgo(59) },
      { id: randomUUID(), recoveryToken: "expired", recoverySentAt: minutesAgo(61) },
      // Supabase stores an empty text when there is no token.
      { id: randomUUID(), recoveryToken: "", recoverySentAt: minutesAgo(1) },
    ]);
  });

  afterAll(async () => {
    await connection.close();
  });

  it.each([
    ["usable", true],
    ["expired", false],
    ["unknown", false],
    ["", false],
  ])("answers for the token '%s': %s", async (token, isUsable) => {
    const identity = createIdentityProvider(
      { provider: "supabase", url: "http://unused.test", secretKey: "unused" },
      connection.database,
      new BackgroundTasks(new Logger()),
    );
    expect(await identity.isResetTokenUsable(token, new Date())).toBe(isUsable);
  });
});
