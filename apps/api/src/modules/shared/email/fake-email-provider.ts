import { EmailNotSentError, type EmailMessage, type EmailProvider } from "./email-provider";

/** Keeps emails in memory. Used only when APP_ENV is "test". */
export class FakeEmailProvider implements EmailProvider {
  readonly sent: EmailMessage[] = [];
  private shouldFail = false;

  async send(message: EmailMessage): Promise<void> {
    if (this.shouldFail) {
      this.shouldFail = false;
      throw new EmailNotSentError("The fake provider was told to fail");
    }
    this.sent.push(message);
  }

  failNext(): void {
    this.shouldFail = true;
  }

  reset(): void {
    this.sent.length = 0;
    this.shouldFail = false;
  }
}
