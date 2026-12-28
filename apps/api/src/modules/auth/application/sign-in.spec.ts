import { beforeEach, describe, expect, it } from "vitest";
import type { AccountCredentials, Accounts, Attempts, PasswordHasher, Sessions } from "./ports";
import { SignIn } from "./sign-in";

const ana: AccountCredentials = { id: "ana", passwordHash: "hash of secret", isConfirmed: true };
const input = { email: "ana@example.com", password: "secret" };

describe("SignIn", () => {
  let account: AccountCredentials | undefined;
  let isBlocked: boolean;
  let hasChangedPassword: boolean;
  let events: string[];
  let signIn: SignIn;

  beforeEach(() => {
    account = ana;
    isBlocked = false;
    hasChangedPassword = false;
    events = [];
    const accounts: Pick<Accounts, "findCredentials"> = { findCredentials: async () => account };
    const attempts: Attempts = {
      record: async (kind, email) => {
        events.push(`record ${kind} ${email}`);
        return isBlocked ? undefined : "attempt";
      },
      forget: async (id) => void events.push(`forget ${id}`),
      clear: async (kind, email) => void events.push(`clear ${kind} ${email}`),
    };
    const hasher: Pick<PasswordHasher, "matches"> = {
      matches: async (password, hash) => {
        events.push(`compare with ${hash}`);
        return hash === `hash of ${password}`;
      },
    };
    const sessions: Pick<Sessions, "start"> = {
      start: async (userId, _session, checkedPasswordHash) => {
        if (userId === "broken") {
          throw new Error("no database");
        }
        events.push(`start ${userId} if ${checkedPasswordHash}`);
        return !hasChangedPassword;
      },
    };
    signIn = new SignIn(accounts, attempts, hasher, sessions);
  });

  it("records the attempt before comparing, and clears it after success", async () => {
    const result = await signIn.execute(input, "203.0.113.1");
    expect(result).toMatchObject({ outcome: "signed_in", session: { token: expect.any(String) } });
    expect(events).toEqual([
      "record sign_in ana@example.com",
      "compare with hash of secret",
      "clear sign_in ana@example.com",
      "start ana if hash of secret",
    ]);
  });

  it("keeps the attempt after a wrong password", async () => {
    const result = await signIn.execute({ ...input, password: "wrong" }, "203.0.113.1");
    expect(result).toEqual({ outcome: "invalid_credentials" });
    expect(events).toEqual(["record sign_in ana@example.com", "compare with hash of secret"]);
  });

  it("starts no session when the password changed after it was checked", async () => {
    hasChangedPassword = true;
    const result = await signIn.execute(input, "203.0.113.1");
    expect(result).toEqual({ outcome: "invalid_credentials" });
  });

  it("does the same work for an unknown email", async () => {
    account = undefined;
    const result = await signIn.execute(input, "203.0.113.1");
    expect(result).toEqual({ outcome: "invalid_credentials" });
    expect(events).toEqual(["record sign_in ana@example.com", "compare with undefined"]);
  });

  it("tells an unconfirmed user only when the password is correct", async () => {
    account = { ...ana, isConfirmed: false };
    expect(await signIn.execute({ ...input, password: "wrong" }, "203.0.113.1")).toEqual({
      outcome: "invalid_credentials",
    });
    events = [];
    expect(await signIn.execute(input, "203.0.113.1")).toEqual({
      outcome: "account_not_confirmed",
    });
    expect(events.slice(2)).toEqual(["forget attempt"]);
  });

  it("does not count an attempt when something else fails", async () => {
    account = { ...ana, id: "broken" };
    await expect(signIn.execute(input, "203.0.113.1")).rejects.toThrow("no database");
    expect(events.at(-1)).toBe("forget attempt");
  });

  it("does not compare the password when a limit is reached", async () => {
    isBlocked = true;
    expect(await signIn.execute(input, "203.0.113.1")).toEqual({ outcome: "too_many_attempts" });
    expect(events).toEqual(["record sign_in ana@example.com"]);
  });
});
