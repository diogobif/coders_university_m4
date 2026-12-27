import type { EmailService } from "../../shared/email/email.service";
import { createEmailToken } from "../domain/email-token";
import type { Accounts, PasswordHasher, SignUpAttempts } from "./ports";
import { accountExistsEmail, confirmationEmail } from "./sign-up-emails";

export interface SignUpInput {
  firstName: string;
  lastName: string;
  email: string;
  password: string;
}

export class SignUp {
  constructor(
    private readonly accounts: Accounts,
    private readonly attempts: SignUpAttempts,
    private readonly hasher: PasswordHasher,
    private readonly emails: EmailService,
    private readonly webUrl: string,
  ) {}

  /** "accepted" does not say whether the email already had an account; only its owner is told. */
  async execute(input: SignUpInput, ipAddress: string): Promise<"accepted" | "too_many_attempts"> {
    const attemptId = await this.attempts.record(input.email, ipAddress);
    if (attemptId === undefined) {
      return "too_many_attempts";
    }

    try {
      const { password, ...person } = input;
      // Always hash, so that the response time does not reveal a confirmed account.
      const passwordHash = await this.hasher.hash(password);
      const { token, ...storedToken } = createEmailToken();
      const result = await this.accounts.saveUnconfirmed({ ...person, passwordHash }, storedToken);

      await this.emails.send(
        input.email,
        result.outcome === "saved"
          ? confirmationEmail(input.firstName, `${this.webUrl}/auth/confirm-account?token=${token}`)
          : accountExistsEmail(result.firstName),
      );
    } catch (error) {
      // The user got no email, so the attempt should not count against them.
      await this.attempts.forget(attemptId);
      throw error;
    }
    return "accepted";
  }
}
