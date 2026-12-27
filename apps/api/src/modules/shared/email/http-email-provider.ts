import { EmailNotSentError, type EmailMessage, type EmailProvider } from "./email-provider";

export interface HttpEmailProviderOptions {
  name: string;
  url: string;
  token: string;
  toBody: (message: EmailMessage) => object;
  request: typeof fetch;
  timeoutMs: number;
}

export class HttpEmailProvider implements EmailProvider {
  constructor(private readonly options: HttpEmailProviderOptions) {}

  async send(message: EmailMessage): Promise<void> {
    const { name, url, token, toBody, request, timeoutMs } = this.options;
    let response: Response;
    try {
      response = await request(url, {
        method: "POST",
        headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
        body: JSON.stringify(toBody(message)),
        signal: AbortSignal.timeout(timeoutMs),
      });
      // Reading the body frees the connection. Its content may repeat the recipient, so it is dropped.
      await response.arrayBuffer();
    } catch (error) {
      const reason = error instanceof Error ? error.name : "unknown error";
      throw new EmailNotSentError(`${name} could not be reached (${reason})`);
    }
    if (!response.ok) {
      throw new EmailNotSentError(`${name} rejected the email with status ${response.status}`);
    }
  }
}
