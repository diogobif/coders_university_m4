import { createHash, randomBytes } from "node:crypto";

const LIFETIME_MS = 60 * 60 * 1000;

export interface NewEmailToken {
  /** Goes in the email link and is never stored. */
  token: string;
  tokenHash: string;
  expiresAt: Date;
}

export function hashEmailToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

export function createEmailToken(now = new Date()): NewEmailToken {
  const token = randomBytes(32).toString("base64url");
  return {
    token,
    tokenHash: hashEmailToken(token),
    expiresAt: new Date(now.getTime() + LIFETIME_MS),
  };
}
