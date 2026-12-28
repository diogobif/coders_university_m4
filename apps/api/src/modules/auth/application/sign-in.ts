import { createSession, type NewSession } from "../domain/session";
import type { Accounts, Attempts, PasswordHasher, Sessions } from "./ports";

export interface SignInInput {
  email: string;
  password: string;
}

export type SignInResult =
  | { outcome: "signed_in"; session: NewSession }
  | { outcome: "invalid_credentials" | "account_not_confirmed" | "too_many_attempts" };

export class SignIn {
  constructor(
    private readonly accounts: Pick<Accounts, "findCredentials">,
    private readonly attempts: Attempts,
    private readonly hasher: Pick<PasswordHasher, "matches">,
    private readonly sessions: Pick<Sessions, "start">,
  ) {}

  async execute({ email, password }: SignInInput, ipAddress: string): Promise<SignInResult> {
    // Recorded before the password is checked, so that simultaneous guesses cannot pass the limit.
    const attemptId = await this.attempts.record("sign_in", email, ipAddress);
    if (attemptId === undefined) {
      return { outcome: "too_many_attempts" };
    }

    try {
      const account = await this.accounts.findCredentials(email);
      // Always compare, so that the response time does not reveal which accounts exist.
      const matches = await this.hasher.matches(password, account?.passwordHash);
      if (!account || !matches) {
        return { outcome: "invalid_credentials" };
      }
      if (!account.isConfirmed) {
        await this.attempts.forget(attemptId);
        return { outcome: "account_not_confirmed" };
      }
      await this.attempts.clear("sign_in", email);
      const session = createSession();
      const { token: _token, ...storedSession } = session;
      const isStarted = await this.sessions.start(account.id, storedSession, account.passwordHash);
      return isStarted
        ? { outcome: "signed_in", session }
        : // The password was reset while this one was being checked.
          { outcome: "invalid_credentials" };
    } catch (error) {
      // The password was not found to be wrong, so the attempt should not count.
      await this.attempts.forget(attemptId);
      throw error;
    }
  }
}
