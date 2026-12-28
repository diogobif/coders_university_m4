import type { BackgroundTasks } from "../../shared/background/background-tasks";
import type { EmailService } from "../../shared/email/email.service";
import { createEmailToken } from "../domain/email-token";
import type { Accounts, Attempts } from "./ports";
import { resetPasswordEmail } from "./reset-password-email";
import { confirmationEmail } from "./sign-up-emails";

export class ForgotPassword {
  constructor(
    private readonly accounts: Pick<Accounts, "replaceEmailToken">,
    private readonly attempts: Pick<Attempts, "record" | "forget">,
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
    const { token, ...storedToken } = createEmailToken();
    const account = await this.accounts.replaceEmailToken(email, storedToken);
    if (!account) {
      return;
    }
    await this.emails.send(
      email,
      account.purpose === "reset_password"
        ? resetPasswordEmail(account.firstName, `${this.webUrl}/auth/reset-password?token=${token}`)
        : confirmationEmail(
            account.firstName,
            `${this.webUrl}/auth/confirm-account?token=${token}`,
          ),
    );
  }
}
