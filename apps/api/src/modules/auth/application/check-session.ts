import { hashToken } from "../domain/secret-token";
import { extendedExpiry } from "../domain/session";
import type { ActiveSession, Sessions } from "./ports";

export type CheckedSession =
  | {
      outcome: "active";
      session: ActiveSession;
      /** Set when this use extended the session, so the cookie must be sent again. */
      extendedUntil?: Date;
    }
  | { outcome: "session_replaced" | "not_signed_in" };

export class CheckSession {
  constructor(private readonly sessions: Sessions) {}

  async execute(token: string, now = new Date()): Promise<CheckedSession> {
    const tokenHash = hashToken(token);
    const found = await this.sessions.findActive(tokenHash, now);
    if (!found) {
      const isReplaced = await this.sessions.wasReplaced(tokenHash);
      return { outcome: isReplaced ? "session_replaced" : "not_signed_in" };
    }
    const session = { id: found.id, user: found.user };
    const expiresAt = extendedExpiry(found, now);
    return expiresAt && (await this.sessions.extend(found.id, expiresAt))
      ? { outcome: "active", session, extendedUntil: expiresAt }
      : { outcome: "active", session };
  }
}
