import type { Accounts, IdentityProvider } from "./ports";

export class ResetPassword {
  constructor(
    private readonly accounts: Pick<Accounts, "resetPassword">,
    private readonly identity: IdentityProvider,
  ) {}

  /** Whether the link would be accepted. Does not use it up. */
  isValid(emailToken: string): Promise<boolean> {
    return this.identity.isResetTokenUsable(emailToken, new Date());
  }

  /** Returns false when the link was used, expired, or changed. The password then stays the same. */
  async execute(emailToken: string, password: string): Promise<boolean> {
    const userId = await this.identity.useResetToken(emailToken);
    if (userId === undefined) {
      return false;
    }
    // If this fails, nothing has changed, but the user needs a new link.
    await this.accounts.resetPassword(userId, new Date(), () =>
      this.identity.setPassword(userId, password),
    );
    return true;
  }
}
