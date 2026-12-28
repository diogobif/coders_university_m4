import { createSecretToken, type SecretToken } from "./secret-token";

const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * HOUR_MS;

/** A session ends after this long without use. */
const IDLE_LIFETIME_MS = 7 * DAY_MS;
/** A session never lasts longer than this, and its row is kept at least this long. */
export const MAX_LIFETIME_MS = 30 * DAY_MS;
/** Extending at most once an hour means that most requests only read. */
const EXTENSION_INTERVAL_MS = HOUR_MS;

export interface SessionTimes {
  createdAt: Date;
  expiresAt: Date;
}

/** The token goes in the session cookie. */
export interface NewSession extends SecretToken, SessionTimes {}

function expiryAfterUse(createdAt: Date, now: Date): Date {
  return new Date(
    Math.min(now.getTime() + IDLE_LIFETIME_MS, createdAt.getTime() + MAX_LIFETIME_MS),
  );
}

export function createSession(now = new Date()): NewSession {
  return { ...createSecretToken(), createdAt: now, expiresAt: expiryAfterUse(now, now) };
}

/** The new expiry of a session that is being used, or undefined when it does not change yet. */
export function extendedExpiry({ createdAt, expiresAt }: SessionTimes, now: Date) {
  const extended = expiryAfterUse(createdAt, now);
  return extended.getTime() - expiresAt.getTime() >= EXTENSION_INTERVAL_MS ? extended : undefined;
}
