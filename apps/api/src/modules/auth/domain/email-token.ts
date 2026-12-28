import { createSecretToken, type SecretToken } from "./secret-token";

const LIFETIME_MS = 60 * 60 * 1000;

/** The token goes in the email link. */
export interface NewEmailToken extends SecretToken {
  expiresAt: Date;
}

export function createEmailToken(now = new Date()): NewEmailToken {
  return { ...createSecretToken(), expiresAt: new Date(now.getTime() + LIFETIME_MS) };
}
