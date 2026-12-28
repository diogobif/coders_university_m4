import { hashToken } from "../domain/secret-token";
import type { Accounts, PasswordHasher } from "./ports";

export class ResetPassword {
  constructor(
    private readonly accounts: Pick<Accounts, "canResetPassword" | "resetPassword">,
    private readonly hasher: Pick<PasswordHasher, "hash">,
  ) {}

  /** Whether the link would be accepted. Does not use it up. */
  isValid(emailToken: string): Promise<boolean> {
    return this.accounts.canResetPassword(hashToken(emailToken), new Date());
  }

  /** Returns false when the link was used, expired, or changed. The password then stays the same. */
  async execute(emailToken: string, password: string): Promise<boolean> {
    // Hashing is slow on purpose, so it is done only for a valid link, and outside the transaction.
    if (!(await this.isValid(emailToken))) {
      return false;
    }
    const passwordHash = await this.hasher.hash(password);
    return this.accounts.resetPassword(hashToken(emailToken), passwordHash, new Date());
  }
}
