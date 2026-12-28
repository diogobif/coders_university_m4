import type { EmailProvider } from "./email-provider";

export interface EmailContent {
  subject: string;
  html: string;
  text: string;
}

/** The only way to send email. Callers never know which provider is used. */
export class EmailService {
  constructor(
    private readonly provider: EmailProvider,
    private readonly from: string,
  ) {}

  async send(to: string, content: EmailContent): Promise<void> {
    await this.provider.send({ from: this.from, to, ...content });
  }
}
