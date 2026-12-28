import { hashToken } from "../domain/secret-token";
import { createSession, type NewSession } from "../domain/session";
import type { Accounts } from "./ports";

export class ConfirmAccount {
  constructor(private readonly accounts: Accounts) {}

  /** Returns the started session, or undefined when the link was used, expired, or changed. */
  async execute(emailToken: string): Promise<NewSession | undefined> {
    const session = createSession();
    const { token: _token, ...storedSession } = session;
    const confirmed = await this.accounts.confirm(hashToken(emailToken), storedSession);
    return confirmed ? session : undefined;
  }
}
