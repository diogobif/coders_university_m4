import type { EmailSettings } from "../config/config";
import type { EmailProvider } from "./email-provider";
import { FakeEmailProvider } from "./fake-email-provider";
import { HttpEmailProvider } from "./http-email-provider";

const TIMEOUT_MS = 10_000;

export function createEmailProvider(
  settings: EmailSettings,
  request: typeof fetch = fetch,
  timeoutMs = TIMEOUT_MS,
): EmailProvider {
  switch (settings.provider) {
    case "fake":
      return new FakeEmailProvider();
    case "mailtrap":
      return new HttpEmailProvider({
        name: "Mailtrap",
        url: `https://sandbox.api.eu.mailtrap.io/api/send/${settings.inboxId}`,
        token: settings.apiToken,
        toBody: ({ from, to, ...content }) => ({
          ...content,
          from: { email: from },
          to: [{ email: to }],
        }),
        request,
        timeoutMs,
      });
    case "resend":
      return new HttpEmailProvider({
        name: "Resend",
        url: "https://api.resend.com/emails",
        token: settings.apiKey,
        toBody: ({ to, ...message }) => ({ ...message, to: [to] }),
        request,
        timeoutMs,
      });
  }
}
