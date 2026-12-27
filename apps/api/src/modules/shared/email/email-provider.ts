export const EMAIL_PROVIDER = Symbol("EMAIL_PROVIDER");

export interface EmailMessage {
  from: string;
  to: string;
  subject: string;
  html: string;
  text: string;
}

export interface EmailProvider {
  /** Resolves when the provider accepts the message, and throws `EmailNotSentError` otherwise. */
  send(message: EmailMessage): Promise<void>;
}

export class EmailNotSentError extends Error {
  override name = "EmailNotSentError";
}
