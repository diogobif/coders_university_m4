import { MAX_PASSWORD_BYTES } from "../domain/password";
import { createSession, type NewSession } from "../domain/session";
import { minimumTime } from "./minimum-time";
import type { Accounts, Attempts, IdentityProvider, Sessions } from "./ports";

export interface SignInInput {
  email: string;
  password: string;
}

export type SignInResult =
  | { outcome: "signed_in"; session: NewSession }
  | { outcome: "invalid_credentials" | "account_not_confirmed" | "too_many_attempts" };

export class SignIn {
  constructor(
    private readonly accounts: Pick<Accounts, "find">,
    private readonly attempts: Attempts,
    private readonly identity: Pick<IdentityProvider, "checkPassword">,
    private readonly sessions: Pick<Sessions, "start">,
  ) {}

  async execute({ email, password }: SignInInput, ipAddress: string): Promise<SignInResult> {
    // Recorded before the password is checked, so that simultaneous guesses cannot pass the limit.
    const attemptId = await this.attempts.record("sign_in", email, ipAddress);
    if (attemptId === undefined) {
      return { outcome: "too_many_attempts" };
    }

    // Supabase answers faster for an unknown email, which would reveal which accounts exist.
    const enoughTime = minimumTime();
    try {
      const result = await this.check(email, password);
      if (result.outcome === "account_not_confirmed") {
        await this.attempts.forget(attemptId);
      }
      if (result.outcome !== "signed_in") {
        await enoughTime();
      }
      return result;
    } catch (error) {
      // The password was not found to be wrong, so the attempt should not count.
      await this.attempts.forget(attemptId);
      throw error;
    }
  }

  private async check(email: string, password: string): Promise<SignInResult> {
    // Read before the password is checked, to notice a reset in the meantime.
    const account = await this.accounts.find(email);
    // Supabase ignores everything after the limit, so it would accept a longer password.
    const isTooLong = Buffer.byteLength(password) > MAX_PASSWORD_BYTES;
    const check = isTooLong ? "wrong" : await this.identity.checkPassword(email, password);
    if (!account || check === "wrong") {
      return { outcome: "invalid_credentials" };
    }
    if (check === "not_confirmed") {
      return { outcome: "account_not_confirmed" };
    }
    await this.attempts.clear("sign_in", email);
    const session = createSession();
    const { token: _token, ...storedSession } = session;
    const isStarted = await this.sessions.start(account.id, storedSession, account.passwordVersion);
    return isStarted ? { outcome: "signed_in", session } : { outcome: "invalid_credentials" };
  }
}
