import { describe, expect, it } from "vitest";
import { accountExistsEmail, confirmationEmail } from "./sign-up-emails";

describe("sign-up emails", () => {
  it("puts the link, its expiry, and the ignore note in both versions", () => {
    const email = confirmationEmail("Ana", "http://web.test/auth/confirm-account?token=abc");
    for (const content of [email.html, email.text]) {
      expect(content).toContain("http://web.test/auth/confirm-account?token=abc");
      expect(content).toContain("1 hour");
      expect(content).toContain("ignore this email");
    }
  });

  it("escapes names in HTML", () => {
    const email = confirmationEmail('<a href="http://evil.test">Win</a>', "http://web.test");
    expect(email.html).not.toContain('<a href="http://evil.test"');
    expect(email.html).toContain("&lt;a href=&quot;http://evil.test&quot;&gt;");
  });

  it("tells the owner that nothing changed", () => {
    const email = accountExistsEmail("Ana");
    expect(email.text).toContain("already have an account");
    expect(email.text).not.toContain("http");
  });
});
