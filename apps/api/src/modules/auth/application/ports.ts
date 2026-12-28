import type { AttemptKind } from "../domain/attempt-limits";
import type { NewEmailToken } from "../domain/email-token";
import type { NewSession, SessionTimes } from "../domain/session";

export const ACCOUNTS = Symbol("ACCOUNTS");
export const SESSIONS = Symbol("SESSIONS");
export const ATTEMPTS = Symbol("ATTEMPTS");
export const PASSWORD_HASHER = Symbol("PASSWORD_HASHER");

export interface UnconfirmedAccount {
  firstName: string;
  lastName: string;
  email: string;
  passwordHash: string;
}

export interface AccountCredentials {
  id: string;
  passwordHash: string;
  isConfirmed: boolean;
}

export type SaveResult = { outcome: "saved" } | { outcome: "already_confirmed"; firstName: string };

/** The link an account needs: only a confirmed account can reset its password. */
export interface AccountLink {
  purpose: "confirm_account" | "reset_password";
  firstName: string;
}

/** The token itself is never stored. */
export type StoredEmailToken = Pick<NewEmailToken, "tokenHash" | "expiresAt">;

export interface Accounts {
  /**
   * Creates the account, or replaces it and its confirmation token when it was never confirmed.
   * A confirmed account is not changed.
   */
  saveUnconfirmed(account: UnconfirmedAccount, token: StoredEmailToken): Promise<SaveResult>;

  /**
   * Stores the token for the link that the account needs, in place of the earlier one. Changes
   * nothing else. Returns undefined when the email has no account.
   */
  replaceEmailToken(email: string, token: StoredEmailToken): Promise<AccountLink | undefined>;

  /**
   * Uses up a confirmation token, confirms its account, and starts the session, all or nothing.
   * Returns false when the token does not exist or has expired.
   */
  confirm(tokenHash: string, session: StoredSession): Promise<boolean>;

  /** Whether a reset token exists and has not expired. */
  canResetPassword(tokenHash: string, now: Date): Promise<boolean>;

  /**
   * Uses up a reset token, changes the password, and ends the user's sessions, all or nothing.
   * Returns false when the token does not exist or has expired.
   */
  resetPassword(tokenHash: string, passwordHash: string, now: Date): Promise<boolean>;

  findCredentials(email: string): Promise<AccountCredentials | undefined>;
}

/** The token itself is never stored. */
export type StoredSession = Omit<NewSession, "token">;

export interface ActiveSession {
  id: string;
  user: { id: string; firstName: string; lastName: string; email: string };
}

export interface Sessions {
  /**
   * Starts a session and ends the user's earlier one as replaced. After checking a password, pass
   * its hash: if the password changed in the meantime, nothing happens and the result is false.
   */
  start(userId: string, session: StoredSession, checkedPasswordHash?: string): Promise<boolean>;
  /** Finds a session that has not ended or expired. */
  findActive(tokenHash: string, now: Date): Promise<(ActiveSession & SessionTimes) | undefined>;
  /** Whether the session ended because the user started another one. */
  wasReplaced(tokenHash: string): Promise<boolean>;
  /** Ends the session if it has not ended yet. */
  end(tokenHash: string, reason: "signed_out", endedAt: Date): Promise<void>;
  /** Returns false when the session ended in the meantime. */
  extend(id: string, expiresAt: Date): Promise<boolean>;
}

/** Limits how often something can be tried. Each kind has its own limits and is counted on its own. */
export interface Attempts {
  /** Records an attempt and returns its id, or returns undefined when a limit is reached. */
  record(kind: AttemptKind, email: string, ipAddress: string): Promise<string | undefined>;
  forget(id: string): Promise<void>;
  /** Forgets every attempt of this kind for an email. */
  clear(kind: AttemptKind, email: string): Promise<void>;
}

export interface PasswordHasher {
  hash(password: string): Promise<string>;
  /** Takes as long without a hash as with one, and is then always false. */
  matches(password: string, passwordHash: string | undefined): Promise<boolean>;
}
