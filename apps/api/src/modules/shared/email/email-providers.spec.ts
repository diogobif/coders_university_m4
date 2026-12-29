import { describe, expect, it, vi } from "vitest";
import { createEmailProvider } from "./create-email-provider";
import { EmailNotSentError } from "./email-provider";
import { FakeEmailProvider } from "./fake-email-provider";

const message = {
  from: "no-reply@example.com",
  to: "ana@example.com",
  subject: "Hello",
  html: "<p>Hello</p>",
  text: "Hello",
};
const mailtrap = { provider: "mailtrap", apiToken: "mailtrap-token", inboxId: "42" } as const;
const resend = { provider: "resend", apiKey: "resend-key" } as const;

function fakeFetch(respond: () => Promise<Response>) {
  return vi.fn<typeof fetch>(respond);
}

function sentRequest(request: ReturnType<typeof fakeFetch>) {
  const [url, init] = request.mock.calls[0] ?? [];
  return {
    url,
    authorization: new Headers(init?.headers).get("authorization"),
    body: JSON.parse(String(init?.body)) as unknown,
  };
}

describe("email providers", () => {
  it("sends through the Mailtrap Sandbox inbox", async () => {
    const request = fakeFetch(async () => Response.json({ success: true }));
    await createEmailProvider(mailtrap, request).send(message);
    expect(sentRequest(request)).toEqual({
      url: "https://sandbox.api.eu.mailtrap.io/api/send/42",
      authorization: "Bearer mailtrap-token",
      body: {
        ...message,
        from: { email: "no-reply@example.com" },
        to: [{ email: "ana@example.com" }],
      },
    });
  });

  it("sends through Resend", async () => {
    const request = fakeFetch(async () => Response.json({ id: "1" }));
    await createEmailProvider(resend, request).send(message);
    expect(sentRequest(request)).toEqual({
      url: "https://api.resend.com/emails",
      authorization: "Bearer resend-key",
      body: { ...message, to: ["ana@example.com"] },
    });
  });

  it.each([mailtrap, resend])(
    "reports a rejected email from $provider safely",
    async (settings) => {
      const request = fakeFetch(
        async () => new Response("key or ana@example.com", { status: 401 }),
      );
      const error = await createEmailProvider(settings, request)
        .send(message)
        .catch((reason: unknown) => reason);
      expect(error).toBeInstanceOf(EmailNotSentError);
      expect(String(error)).toContain("401");
      expect(String(error)).not.toMatch(/ana@example|token|resend-key/);
    },
  );

  it("reports a network failure", async () => {
    const request = fakeFetch(async () => {
      throw new TypeError("fetch failed");
    });
    await expect(createEmailProvider(resend, request).send(message)).rejects.toBeInstanceOf(
      EmailNotSentError,
    );
  });

  it("stops waiting for a provider that does not answer", async () => {
    const request = vi.fn<typeof fetch>(
      (_url, init) =>
        new Promise((_resolve, reject) => {
          init?.signal?.addEventListener("abort", () => reject(new Error("timeout")));
        }),
    );
    await expect(createEmailProvider(resend, request, 20).send(message)).rejects.toBeInstanceOf(
      EmailNotSentError,
    );
  });

  it("uses the fake provider when told to", () => {
    expect(createEmailProvider({ provider: "fake" })).toBeInstanceOf(FakeEmailProvider);
  });
});
