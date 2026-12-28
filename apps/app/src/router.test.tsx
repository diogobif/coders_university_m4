import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createMemoryHistory, RouterProvider } from "@tanstack/react-router";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createAppRouter } from "./router";

function open(path: string) {
  const queryClient = new QueryClient();
  const history = createMemoryHistory({ initialEntries: [path] });
  const router = createAppRouter(queryClient, history);
  render(
    <QueryClientProvider client={queryClient}>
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

const noSession = async () =>
  Response.json({ code: "not_signed_in", message: "You’re not signed in." }, { status: 401 });
const anaSession = async () =>
  Response.json({ user: { firstName: "Ana", lastName: "Silva", email: "ana@example.com" } });
const networkFailure = () => Promise.reject(new TypeError("fetch failed"));

let session: () => Promise<Response>;

/** Answers every request except the session check, which `session` answers. */
function respondWith(response: () => Promise<Response>) {
  const request = vi.fn<typeof fetch>(response);
  vi.stubGlobal("fetch", (...call: Parameters<typeof fetch>) =>
    call[0] === "/api/v1/auth/session" ? session() : request(...call),
  );
  return request;
}

beforeEach(() => {
  // jsdom has no scrolling.
  vi.stubGlobal("scrollTo", vi.fn());
  session = noSession;
  respondWith(networkFailure);
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("routes", () => {
  it.each(["/", "/app", "/app/missing"])("sends a visitor from %s to sign up", async (path) => {
    const router = open(path);
    await screen.findByRole("heading", { level: 1, name: "Create your account" });
    expect(router.state.location.pathname).toBe("/auth/sign-up");
  });

  it.each(["/", "/app", "/auth/sign-up"])("sends a signed-in user from %s home", async (path) => {
    session = anaSession;
    const router = open(path);
    await screen.findByRole("heading", { level: 1, name: "Welcome, Ana" });
    expect(router.state.location.pathname).toBe("/app");
  });

  it("shows nothing private while the session is being checked", async () => {
    session = async () => {
      await new Promise((resolve) => setTimeout(resolve, 1500));
      return anaSession();
    };
    open("/app");
    // Shown only when the check is slow.
    await screen.findByRole("status", { name: "Loading" }, { timeout: 3000 });
    expect(screen.queryByText(/Welcome/)).toBeNull();
    await screen.findByRole("heading", { name: "Welcome, Ana" }, { timeout: 3000 });
  });

  it("offers a retry instead of redirecting when the session cannot be checked", async () => {
    session = networkFailure;
    const router = open("/app");
    const heading = await screen.findByRole("heading", { name: "We couldn’t load this page" });
    expect(document.activeElement).toBe(heading);
    expect(router.state.location.pathname).toBe("/app");
    screen.getByText("We couldn’t reach the server. Check your connection and try again.");

    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    await waitFor(() =>
      expect(screen.getByRole<HTMLButtonElement>("button", { name: "Try again" }).disabled).toBe(
        false,
      ),
    );
    session = anaSession;
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    await screen.findByRole("heading", { level: 1, name: "Welcome, Ana" });
  });

  it("opens the sign-up page when the session cannot be checked", async () => {
    session = networkFailure;
    const router = open("/auth/sign-up");
    await screen.findByRole("heading", { level: 1, name: "Create your account" });
    expect(router.state.location.pathname).toBe("/auth/sign-up");
  });

  it("shows a not found page for unknown addresses", async () => {
    open("/missing");
    await screen.findByRole("heading", { level: 1, name: "Page not found" });
    expect(screen.getByRole("link", { name: "Create an account" }).getAttribute("href")).toBe(
      "/auth/sign-up",
    );
  });

  it("shows a signed-in user a not found page for unknown private addresses", async () => {
    session = anaSession;
    const router = open("/app/missing");
    await screen.findByRole("heading", { level: 1, name: "Page not found" });
    expect(router.state.location.pathname).toBe("/app/missing");
  });
});

const link = "/auth/confirm-account?token=abc";
const confirmed = async () => Response.json({ status: "confirmed" });
const invalidLink = async () =>
  Response.json({ code: "invalid_link", message: "This link is invalid." }, { status: 400 });

function findConfirmButton() {
  return screen.findByRole<HTMLButtonElement>("button", { name: "Confirm my account" });
}

describe("confirm account page", () => {
  it("removes the token from the address and waits for the button", async () => {
    const request = respondWith(confirmed);
    const router = open(link);
    await findConfirmButton();
    await waitFor(() => expect(router.state.location.href).toBe("/auth/confirm-account"));
    expect(router.history.length).toBe(1);
    await findConfirmButton();
    expect(request).not.toHaveBeenCalled();
  });

  it("confirms the account and opens the home page", async () => {
    const request = respondWith(async () => {
      session = anaSession;
      return confirmed();
    });
    const router = open(link);
    fireEvent.click(await findConfirmButton());

    const heading = await screen.findByRole("heading", { level: 1, name: "Welcome, Ana" });
    expect(document.activeElement).toBe(heading);
    expect(router.state.location.pathname).toBe("/app");
    expect(request).toHaveBeenCalledTimes(1);
    const [url, init] = request.mock.calls[0]!;
    expect(url).toBe("/api/v1/auth/confirm-account");
    expect(JSON.parse(String(init?.body))).toEqual({ token: "abc" });
  });

  it("cannot be sent twice while waiting", async () => {
    const request = respondWith(() => new Promise(() => undefined));
    open(link);
    fireEvent.click(await findConfirmButton());
    const button = await screen.findByRole<HTMLButtonElement>("button", {
      name: "Confirming your account…",
    });
    expect(button.disabled).toBe(true);
    fireEvent.click(button);
    expect(request).toHaveBeenCalledTimes(1);
  });

  it("explains a rejected link and leads to sign-up", async () => {
    respondWith(invalidLink);
    open(link);
    fireEvent.click(await findConfirmButton());
    const heading = await screen.findByRole("heading", { name: "This link doesn’t work" });
    expect(document.activeElement).toBe(heading);
    expect(screen.getByRole("link", { name: "Sign up again" }).getAttribute("href")).toBe(
      "/auth/sign-up",
    );
  });

  it.each(["/auth/confirm-account", "/auth/confirm-account?token="])(
    "explains the missing token in %s",
    async (path) => {
      const request = respondWith(confirmed);
      open(path);
      await screen.findByRole("heading", { name: "This link doesn’t work" });
      expect(request).not.toHaveBeenCalled();
    },
  );

  it("keeps the link usable when the network fails", async () => {
    respondWith(networkFailure);
    open(link);
    fireEvent.click(await findConfirmButton());
    expect((await screen.findByRole("alert")).textContent).toContain(
      "We couldn’t reach the server. Check your connection and try again.",
    );
    const request = respondWith(confirmed);
    fireEvent.click(await findConfirmButton());
    await waitFor(() => expect(request).toHaveBeenCalledTimes(1));
  });

  it("opens for a signed-in user", async () => {
    session = anaSession;
    const router = open(link);
    await findConfirmButton();
    expect(router.state.location.pathname).toBe("/auth/confirm-account");
  });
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
    ["the network fails", networkFailure],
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
