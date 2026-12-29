import { beforeEach, describe, expect, it } from "vitest";
import type { Account, Accounts, Attempts, IdentityProvider, Sessions } from "./ports";
import { SignIn } from "./sign-in";

const ana: Account = { id: "ana", firstName: "Ana", passwordVersion: 3 };
const input = { email: "ana@example.com", password: "secret" };

describe("SignIn", () => {
  let account: Account | undefined;
  let isConfirmed: boolean;
  let isBlocked: boolean;
  let hasChangedPassword: boolean;
  let events: string[];
  let signIn: SignIn;

  beforeEach(() => {
    account = ana;
    isConfirmed = true;
    isBlocked = false;
    hasChangedPassword = false;
    events = [];
    const accounts: Pick<Accounts, "find"> = { find: async () => account };
    const attempts: Attempts = {
      record: async (kind, email) => {
        events.push(`record ${kind} ${email}`);
        return isBlocked ? undefined : "attempt";
      },
      forget: async (id) => void events.push(`forget ${id}`),
      clear: async (kind, email) => void events.push(`clear ${kind} ${email}`),
    };
    const identity: Pick<IdentityProvider, "checkPassword"> = {
      checkPassword: async (email, password) => {
        events.push(`check ${email}`);
        if (password !== "secret") {
          return "wrong";
        }
        return isConfirmed ? "correct" : "not_confirmed";
      },
    };
    const sessions: Pick<Sessions, "start"> = {
      start: async (userId, _session, passwordVersion) => {
        if (userId === "broken") {
          throw new Error("no database");
        }
        events.push(`start ${userId} if ${passwordVersion}`);
        return !hasChangedPassword;
      },
    };
    signIn = new SignIn(accounts, attempts, identity, sessions);
  });

  it("records the attempt before checking, and clears it after success", async () => {
    const result = await signIn.execute(input, "203.0.113.1");
    expect(result).toMatchObject({ outcome: "signed_in", session: { token: expect.any(String) } });
    expect(events).toEqual([
      "record sign_in ana@example.com",
      "check ana@example.com",
      "clear sign_in ana@example.com",
      "start ana if 3",
    ]);
  });

  it("keeps the attempt after a wrong password", async () => {
    const result = await signIn.execute({ ...input, password: "wrong" }, "203.0.113.1");
    expect(result).toEqual({ outcome: "invalid_credentials" });
    expect(events).toEqual(["record sign_in ana@example.com", "check ana@example.com"]);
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
    expect(events).toEqual(["record sign_in ana@example.com", "check ana@example.com"]);
  });

  it("tells an unconfirmed user only when the password is correct", async () => {
    isConfirmed = false;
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

  it("does not check the password when a limit is reached", async () => {
    isBlocked = true;
    expect(await signIn.execute(input, "203.0.113.1")).toEqual({ outcome: "too_many_attempts" });
    expect(events).toEqual(["record sign_in ana@example.com"]);
  });
});
