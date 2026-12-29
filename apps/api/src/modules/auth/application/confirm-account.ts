import { createSession, type NewSession } from "../domain/session";
import type { IdentityProvider, Sessions } from "./ports";

export class ConfirmAccount {
  constructor(
    private readonly identity: Pick<IdentityProvider, "useConfirmationToken">,
    private readonly sessions: Pick<Sessions, "start">,
  ) {}

  /** Returns the started session, or undefined when the link was used, expired, or changed. */
  async execute(emailToken: string): Promise<NewSession | undefined> {
    const userId = await this.identity.useConfirmationToken(emailToken);
    if (userId === undefined) {
      return undefined;
    }
    // If this fails, the account is confirmed and the user can sign in with the password.
    const session = createSession();
    const { token: _token, ...storedSession } = session;
    await this.sessions.start(userId, storedSession);
    return session;
  }
}
