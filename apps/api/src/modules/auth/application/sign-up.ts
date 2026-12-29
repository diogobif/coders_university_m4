import type { EmailService } from "../../shared/email/email.service";
import { minimumTime } from "./minimum-time";
import type { Accounts, Attempts, IdentityProvider } from "./ports";
import { accountExistsEmail, confirmationEmail } from "./sign-up-emails";

export interface SignUpInput {
  firstName: string;
  lastName: string;
  email: string;
  password: string;
}

type Registration =
  | { outcome: "saved"; token: string }
  | { outcome: "confirmed"; firstName: string };

export class SignUp {
  constructor(
    private readonly accounts: Accounts,
    private readonly attempts: Attempts,
    private readonly identity: IdentityProvider,
    private readonly emails: EmailService,
    private readonly webUrl: string,
  ) {}

  /** "accepted" does not say whether the email already had an account; only its owner is told. */
  async execute(input: SignUpInput, ipAddress: string): Promise<"accepted" | "too_many_attempts"> {
    const attemptId = await this.attempts.record("sign_up", input.email, ipAddress);
    if (attemptId === undefined) {
      return "too_many_attempts";
    }

    try {
      // The response time must not reveal a confirmed account, which takes less work.
      const enoughTime = minimumTime();
      const registration = await this.register(input);
      await enoughTime();

      await this.emails.send(
        input.email,
        registration.outcome === "saved"
          ? confirmationEmail(
              input.firstName,
              `${this.webUrl}/auth/confirm-account?token=${registration.token}`,
            )
          : accountExistsEmail(registration.firstName),
      );
    } catch (error) {
      // The user got no email, so the attempt should not count against them.
      await this.attempts.forget(attemptId);
      throw error;
    }
    return "accepted";
  }

  /** Can be repeated after a failure halfway, because the account is not confirmed yet. */
  private register({ password, ...person }: SignUpInput): Promise<Registration> {
    const { email } = person;
    // Otherwise two sign-ups could end with the link of one and the password of the other.
    return this.accounts.signUpAlone(email, async (accounts) => {
      if ((await this.identity.createAccount(email, password)) === undefined) {
        // A new link stops the earlier one, so nobody can confirm while the password changes.
        const existing = await this.identity.createConfirmationToken(email);
        if (existing) {
          await this.identity.setPassword(existing.userId, password);
        }
      }
      const link = await this.identity.createConfirmationToken(email);
      if (!link) {
        const owner = await accounts.find(email);
        return { outcome: "confirmed", firstName: owner?.firstName ?? "" };
      }
      await accounts.saveProfile({ id: link.userId, ...person });
      return { outcome: "saved", token: link.token };
    });
  }
}
