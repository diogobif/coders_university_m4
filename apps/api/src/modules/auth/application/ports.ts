import type { AttemptKind } from "../domain/attempt-limits";
import type { NewSession, SessionTimes } from "../domain/session";

export const ACCOUNTS = Symbol("ACCOUNTS");
export const SESSIONS = Symbol("SESSIONS");
export const ATTEMPTS = Symbol("ATTEMPTS");
export const IDENTITY_PROVIDER = Symbol("IDENTITY_PROVIDER");

/** What the API keeps about an account. The identity provider has the rest. */
export interface Profile {
  /** Chosen by the identity provider. */
  id: string;
  firstName: string;
  lastName: string;
  email: string;
}

export interface Account {
  id: string;
  firstName: string;
  /** Increases every time the password is reset. */
  passwordVersion: number;
}

export interface Accounts {
  find(email: string): Promise<Account | undefined>;

  /** Adds the profile of an account, or replaces its names. */
  saveProfile(profile: Profile): Promise<void>;

  /**
   * Runs the work while no other sign-up with this email runs. Use only the accounts that it is
   * given. Save the profile last: saving locks the account for the identity provider.
   */
  signUpAlone<Result>(
    email: string,
    work: (accounts: Pick<Accounts, "find" | "saveProfile">) => Promise<Result>,
  ): Promise<Result>;

  /**
   * Ends the user's sessions and changes the password. If the change fails, the sessions stay. No
   * session starts in the meantime, and none starts later for a password that was checked before.
   */
  resetPassword(userId: string, now: Date, changePassword: () => Promise<void>): Promise<void>;
}

/** The token goes in the email link. */
export interface ConfirmationToken {
  userId: string;
  token: string;
}

export type PasswordCheck = "correct" | "wrong" | "not_confirmed";

/**
 * Keeps accounts, passwords, and the tokens of email links. A token works once, for 1 hour, and
 * only for its purpose. A newer token, or a new password, stops the earlier ones.
 *
 * Every method throws `AuthUnavailableError` when the provider does not do what was asked.
 */
export interface IdentityProvider {
  /** Creates an unconfirmed account and returns its id, or undefined when the email has one. */
  createAccount(email: string, password: string): Promise<string | undefined>;
  /** Returns undefined when the account is already confirmed. Call it only for an account. */
  createConfirmationToken(email: string): Promise<ConfirmationToken | undefined>;
  /** Returns undefined when the email has no account. */
  createResetToken(email: string): Promise<string | undefined>;
  /** Uses up the token, confirms its account, and returns its id. */
  useConfirmationToken(token: string): Promise<string | undefined>;
  /** Whether the token would be accepted. Does not use it up. */
  isResetTokenUsable(token: string, now: Date): Promise<boolean>;
  /** Uses up the token and returns the id of its account. */
  useResetToken(token: string): Promise<string | undefined>;
  setPassword(userId: string, password: string): Promise<void>;
  /** Says "not_confirmed" only when the password is correct. */
  checkPassword(email: string, password: string): Promise<PasswordCheck>;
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
   * the version read before the check: if the password was reset in the meantime, nothing happens
   * and the result is false.
   */
  start(userId: string, session: StoredSession, passwordVersion?: number): Promise<boolean>;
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
