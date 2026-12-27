import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createMemoryHistory, RouterProvider } from "@tanstack/react-router";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createAppRouter } from "./router";

function open(path: string) {
  const router = createAppRouter(createMemoryHistory({ initialEntries: [path] }));
  render(
    <QueryClientProvider client={new QueryClient()}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
  return router;
}

const valid = {
  "First name": "Ana",
  "Last name": "Silva",
  Email: "ana@example.com",
  Password: "correct horse 1",
  "Repeat password": "correct horse 1",
};

async function submit(values: Partial<typeof valid>) {
  await screen.findByRole("heading", { level: 1, name: "Create your account" });
  for (const [label, value] of Object.entries(values)) {
    fireEvent.change(screen.getByLabelText(label), { target: { value } });
  }
  fireEvent.click(screen.getByRole("button", { name: "Create account" }));
}

/** Checks that the field is marked invalid, and returns the text it is described by. */
function describedBy(label: string) {
  const field = screen.getByLabelText(label);
  expect(field.getAttribute("aria-invalid")).toBe("true");
  return (field.getAttribute("aria-describedby") ?? "")
    .split(" ")
    .map((id) => document.querySelector(`#${id}`)?.textContent)
    .join(" ");
}

function respondWith(response: () => Promise<Response>) {
  const request = vi.fn<typeof fetch>(response);
  vi.stubGlobal("fetch", request);
  return request;
}

beforeEach(() => {
  // jsdom has no scrolling.
  vi.stubGlobal("scrollTo", vi.fn());
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("routes", () => {
  it("sends the bare address to the sign-up page", async () => {
    const router = open("/");
    await screen.findByRole("heading", { level: 1, name: "Create your account" });
    expect(router.state.location.pathname).toBe("/auth/sign-up");
  });

  it.each(["/missing", "/auth/confirm-account?token=abc", "/app"])(
    "shows a not found page for %s",
    async (path) => {
      open(path);
      await screen.findByRole("heading", { level: 1, name: "Page not found" });
      expect(screen.getByRole("link", { name: "Create an account" }).getAttribute("href")).toBe(
        "/auth/sign-up",
      );
    },
  );
});

describe("sign-up page", () => {
  it("sends the form and replaces it with the next step", async () => {
    const request = respondWith(async () =>
      Response.json({ status: "check_your_email" }, { status: 202 }),
    );
    open("/auth/sign-up");
    await submit(valid);

    const heading = await screen.findByRole("heading", { level: 1, name: "Check your email" });
    expect(document.activeElement).toBe(heading);
    expect(screen.getByText("ana@example.com")).toBeDefined();
    expect(screen.queryByLabelText("Password")).toBeNull();
    const [url, init] = request.mock.calls[0]!;
    expect(url).toBe("/api/v1/auth/sign-up");
    expect(JSON.parse(String(init?.body))).toEqual({
      firstName: "Ana",
      lastName: "Silva",
      email: "ana@example.com",
      password: "correct horse 1",
      repeatPassword: "correct horse 1",
    });
  });

  it("shows every error next to its field and sends nothing", async () => {
    const request = respondWith(async () => Response.json({}));
    open("/auth/sign-up");
    await submit({ Email: "ana@", Password: "short", "Repeat password": "other" });

    await screen.findByText("Enter your first name.");
    expect(describedBy("First name")).toContain("Enter your first name.");
    expect(describedBy("Last name")).toContain("Enter your last name.");
    expect(describedBy("Email")).toContain("Enter a valid email address.");
    expect(describedBy("Password")).toContain("Use at least 8 characters.");
    expect(describedBy("Repeat password")).toContain("The passwords don’t match.");
    await waitFor(() => expect(document.activeElement).toBe(screen.getByLabelText("First name")));
    expect(request).not.toHaveBeenCalled();
  });

  it("asks for every field when the form is empty", async () => {
    open("/auth/sign-up");
    await submit({});
    await screen.findByText("Repeat the password.");
    for (const label of Object.keys(valid)) {
      expect(describedBy(label)).not.toBe("");
    }
  });

  it("shows an error that only the API found next to its field", async () => {
    respondWith(async () =>
      Response.json(
        {
          code: "validation_failed",
          message: "Check the highlighted fields and try again.",
          fields: { email: "Enter a valid email address." },
        },
        { status: 400 },
      ),
    );
    open("/auth/sign-up");
    await submit(valid);
    await screen.findByText("Enter a valid email address.");
    expect(screen.getByLabelText("Email").getAttribute("aria-invalid")).toBe("true");
  });

  it.each([
    [429, "too_many_attempts", "Too many attempts. Try again later."],
    [503, "email_not_sent", "We couldn’t send the email. Try again in a few minutes."],
  ])("shows the API's message for status %i and keeps the form", async (status, code, message) => {
    respondWith(async () => Response.json({ code, message }, { status }));
    open("/auth/sign-up");
    await submit(valid);
    expect((await screen.findByRole("alert")).textContent).toContain(message);
    expect(screen.getByLabelText<HTMLInputElement>("Email").value).toBe("ana@example.com");
  });

  it.each([
    ["the network fails", () => Promise.reject(new TypeError("fetch failed"))],
    [
      "a proxy answers instead of the API",
      async () => new Response("Bad gateway", { status: 502 }),
    ],
  ])("explains what to do when %s", async (_name, response) => {
    respondWith(response);
    open("/auth/sign-up");
    await submit(valid);
    expect((await screen.findByRole("alert")).textContent).toContain(
      "We couldn’t reach the server. Check your connection and try again.",
    );
    expect(screen.getByLabelText<HTMLInputElement>("First name").value).toBe("Ana");
  });

  it("cannot be sent twice while waiting", async () => {
    const request = respondWith(() => new Promise(() => undefined));
    open("/auth/sign-up");
    await submit(valid);
    const button = await screen.findByRole<HTMLButtonElement>("button", {
      name: "Creating account…",
    });
    expect(button.disabled).toBe(true);
    fireEvent.click(button);
    expect(request).toHaveBeenCalledTimes(1);
  });
});
