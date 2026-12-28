import { describe, expect, it } from "vitest";
import { SessionCookie } from "./session-cookie";

const read = (header: string | undefined, appEnv: "production" | "test" = "test") =>
  new SessionCookie({ appEnv }).read({ headers: header === undefined ? {} : { cookie: header } });

describe("SessionCookie", () => {
  it("finds its value among other cookies", () => {
    expect(read("theme=light; session=abc; other=1")).toBe("abc");
    expect(read("__Host-session=abc", "production")).toBe("abc");
  });

  it.each([undefined, "", "session=", "my-session=abc", "sessions=abc", "session"])(
    "reads nothing from %j",
    (header) => {
      expect(read(header)).toBeUndefined();
    },
  );

  it("ignores the unprotected name in production", () => {
    expect(read("session=abc", "production")).toBeUndefined();
  });
});
