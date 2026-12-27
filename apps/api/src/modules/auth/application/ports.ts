import type { NewEmailToken } from "../domain/email-token";

export const ACCOUNTS = Symbol("ACCOUNTS");
export const SIGN_UP_ATTEMPTS = Symbol("SIGN_UP_ATTEMPTS");
export const PASSWORD_HASHER = Symbol("PASSWORD_HASHER");

export interface UnconfirmedAccount {
  firstName: string;
  lastName: string;
  email: string;
  passwordHash: string;
}

export type SaveResult = { outcome: "saved" } | { outcome: "already_confirmed"; firstName: string };

export interface Accounts {
  /**
   * Creates the account, or replaces it and its confirmation token when it was never confirmed.
   * A confirmed account is not changed.
   */
  saveUnconfirmed(
    account: UnconfirmedAccount,
    token: Pick<NewEmailToken, "tokenHash" | "expiresAt">,
  ): Promise<SaveResult>;
}

export interface SignUpAttempts {
  /** Records an attempt and returns its id, or returns undefined when a limit is reached. */
  record(email: string, ipAddress: string): Promise<string | undefined>;
  forget(id: string): Promise<void>;
}

export interface PasswordHasher {
  hash(password: string): Promise<string>;
}
