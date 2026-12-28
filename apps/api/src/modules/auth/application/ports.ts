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

  findCredentials(email: string): Promise<AccountCredentials | undefined>;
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
