import { createHash, randomBytes } from "node:crypto";

export interface SecretToken {
  /** Given to the user and never stored. */
  token: string;
  tokenHash: string;
}

export function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

export function createSecretToken(): SecretToken {
  const token = randomBytes(32).toString("base64url");
  return { token, tokenHash: hashToken(token) };
}
