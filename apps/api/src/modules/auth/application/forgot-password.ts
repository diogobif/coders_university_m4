import type { BackgroundTasks } from "../../shared/background/background-tasks";
import type { EmailService } from "../../shared/email/email.service";
import type { Accounts, Attempts, IdentityProvider } from "./ports";
import { resetPasswordEmail } from "./reset-password-email";
import { confirmationEmail } from "./sign-up-emails";

export class ForgotPassword {
  constructor(
    private readonly accounts: Pick<Accounts, "find">,
    private readonly attempts: Pick<Attempts, "record" | "forget">,
    private readonly identity: IdentityProvider,
    private readonly emails: EmailService,
    private readonly background: BackgroundTasks,
    private readonly webUrl: string,
  ) {}

  /**
   * Answers before the account is looked up. The result, the response time, and a failure
   * therefore never reveal whether the email has an account.
   */
  async execute(email: string, ipAddress: string): Promise<"accepted" | "too_many_attempts"> {
    const attemptId = await this.attempts.record("forgot_password", email, ipAddress);
    if (attemptId === undefined) {
      return "too_many_attempts";
    }
    this.background.run("Password reset email", async () => {
      try {
        await this.sendLink(email);
      } catch (error) {
        // The user got no email, so the attempt should not count against them.
        await this.attempts.forget(attemptId);
        throw error;
      }
    });
    return "accepted";
  }

  private async sendLink(email: string): Promise<void> {
    const account = await this.accounts.find(email);
    if (!account) {
      return;
    }
    // Only a confirmed account can reset its password. Any other gets a new confirmation link.
    const confirmation = await this.identity.createConfirmationToken(email);
    if (confirmation) {
      const link = `${this.webUrl}/auth/confirm-account?token=${confirmation.token}`;
      await this.emails.send(email, confirmationEmail(account.firstName, link));
      return;
    }
    const token = await this.identity.createResetToken(email);
    if (token !== undefined) {
      const link = `${this.webUrl}/auth/reset-password?token=${token}`;
      await this.emails.send(email, resetPasswordEmail(account.firstName, link));
    }
  }
}
