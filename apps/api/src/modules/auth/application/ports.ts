import type { NewEmailToken } from "../domain/email-token";
import type { NewSession, SessionTimes } from "../domain/session";

export const ACCOUNTS = Symbol("ACCOUNTS");
export const SESSIONS = Symbol("SESSIONS");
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

  /**
   * Uses up a confirmation token, confirms its account, and starts the session, all or nothing.
   * Returns false when the token does not exist or has expired.
   */
  confirm(tokenHash: string, session: StoredSession): Promise<boolean>;
}

/** The token itself is never stored. */
export type StoredSession = Omit<NewSession, "token">;

export interface ActiveSession {
  id: string;
  user: { id: string; firstName: string; lastName: string; email: string };
}

export interface Sessions {
  /** Starts a session and ends the user's earlier one as replaced. */
  start(userId: string, session: StoredSession): Promise<void>;
  /** Finds a session that has not ended or expired. */
  findActive(tokenHash: string, now: Date): Promise<(ActiveSession & SessionTimes) | undefined>;
  /** Returns false when the session ended in the meantime. */
  extend(id: string, expiresAt: Date): Promise<boolean>;
}

export interface SignUpAttempts {
  /** Records an attempt and returns its id, or returns undefined when a limit is reached. */
  record(email: string, ipAddress: string): Promise<string | undefined>;
  forget(id: string): Promise<void>;
}

export interface PasswordHasher {
  hash(password: string): Promise<string>;
}
