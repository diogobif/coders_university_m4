import { describe, expect, it } from "vitest";
import { resetPasswordEmail } from "./reset-password-email";

const link = "http://web.test/auth/reset-password?token=abc";

describe("reset password email", () => {
  it("puts the link, its expiry, and the ignore note in both versions", () => {
    const email = resetPasswordEmail("Ana", link);
    expect(email.subject).toBe("Reset your password");
    for (const content of [email.html, email.text]) {
      expect(content).toContain(link);
      expect(content).toContain("1 hour");
      expect(content).toContain("ignore this email");
    }
  });

  it("escapes names in HTML", () => {
    const email = resetPasswordEmail("<b>Ana</b>", link);
    expect(email.html).toContain("Hi &lt;b&gt;Ana&lt;/b&gt;,");
  });
});
