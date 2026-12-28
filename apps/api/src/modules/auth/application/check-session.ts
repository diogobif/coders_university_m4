import { hashToken } from "../domain/secret-token";
import { extendedExpiry } from "../domain/session";
import type { ActiveSession, Sessions } from "./ports";

export interface CheckedSession {
  session: ActiveSession;
  /** Set when this use extended the session, so the cookie must be sent again. */
  extendedUntil?: Date;
}

export class CheckSession {
  constructor(private readonly sessions: Sessions) {}

  async execute(token: string, now = new Date()): Promise<CheckedSession | undefined> {
    const found = await this.sessions.findActive(hashToken(token), now);
    if (!found) {
      return undefined;
    }
    const session = { id: found.id, user: found.user };
    const expiresAt = extendedExpiry(found, now);
    return expiresAt && (await this.sessions.extend(found.id, expiresAt))
      ? { session, extendedUntil: expiresAt }
      : { session };
  }
}
