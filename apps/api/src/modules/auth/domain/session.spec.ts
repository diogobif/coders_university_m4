import { describe, expect, it } from "vitest";
import { hashToken } from "./secret-token";
import { createSession, extendedExpiry } from "./session";

const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;
const start = new Date("2027-01-01T00:00:00Z");
const after = (milliseconds: number) => new Date(start.getTime() + milliseconds);

describe("sessions", () => {
  it("start with a random token and last 7 days", () => {
    const session = createSession(start);
    expect(session.token).toMatch(/^[\w-]{43}$/);
    expect(session.tokenHash).toBe(hashToken(session.token));
    expect(session.token).not.toBe(createSession(start).token);
    expect(session.expiresAt).toEqual(after(7 * DAY));
  });

  it("are extended to 7 days from now, at most once an hour", () => {
    const session = { createdAt: start, expiresAt: after(7 * DAY) };
    expect(extendedExpiry(session, after(HOUR - 1))).toBeUndefined();
    expect(extendedExpiry(session, after(HOUR))).toEqual(after(7 * DAY + HOUR));
  });

  it("never last more than 30 days", () => {
    const session = { createdAt: start, expiresAt: after(28 * DAY) };
    expect(extendedExpiry(session, after(27 * DAY))).toEqual(after(30 * DAY));
    const longest = { createdAt: start, expiresAt: after(30 * DAY) };
    expect(extendedExpiry(longest, after(29 * DAY))).toBeUndefined();
  });
});
