import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createMemoryHistory, RouterProvider } from "@tanstack/react-router";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ApiError } from "./modules/shared/api";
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
  return Object.assign(router, { queryClient });
}

const valid = {
  "First name": "Ana",
  "Last name": "Silva",
  Email: "ana@example.com",
  Password: "correct horse 1",
  "Repeat password": "correct horse 1",
};

function fill(values: Record<string, string>) {
  for (const [label, value] of Object.entries(values)) {
    fireEvent.change(screen.getByLabelText(label), { target: { value } });
  }
}

async function submit(values: Partial<typeof valid>) {
  await screen.findByRole("heading", { level: 1, name: "Create your account" });
  fill(values);
  fireEvent.click(screen.getByRole("button", { name: "Create account" }));
}

const credentials = { Email: "ana@example.com", Password: "correct horse 1" };

async function submitSignIn(values: Partial<typeof credentials> = credentials) {
  await screen.findByRole("heading", { level: 1, name: "Sign in" });
  fill(values);
  fireEvent.click(screen.getByRole("button", { name: "Sign in" }));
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
/** Like the API, gives the reason once: it also deletes the cookie. */
const replacedSession = async () => {
  session = noSession;
  return Response.json(
    { code: "session_replaced", message: "You were signed out." },
    { status: 401 },
  );
};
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
  it.each(["/", "/app", "/app/missing"])("sends a visitor from %s to sign in", async (path) => {
    const router = open(path);
    await screen.findByRole("heading", { level: 1, name: "Sign in" });
    expect(router.state.location.href).toBe("/auth/sign-in");
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it.each(["/", "/app", "/auth/sign-up", "/auth/sign-in", "/auth/forgot-password"])(
    "sends a signed-in user from %s home",
    async (path) => {
      session = anaSession;
      const router = open(path);
      await screen.findByRole("heading", { level: 1, name: "Welcome, Ana" });
      expect(router.state.location.pathname).toBe("/app");
    },
  );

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

const notice = /signed out because someone signed in to your account on another device/;

describe("sign-in page", () => {
  it("signs in and opens the home page", async () => {
    const request = respondWith(async () => {
      session = anaSession;
      return Response.json({ status: "signed_in" });
    });
    const router = open("/auth/sign-in");
    await submitSignIn();
    const heading = await screen.findByRole("heading", { level: 1, name: "Welcome, Ana" });
    expect(document.activeElement).toBe(heading);
    expect(router.state.location.pathname).toBe("/app");
    const [url, init] = request.mock.calls[0]!;
    expect(url).toBe("/api/v1/auth/sign-in");
    expect(JSON.parse(String(init?.body))).toEqual({
      email: "ana@example.com",
      password: "correct horse 1",
    });
  });

  it("works with password managers", async () => {
    open("/auth/sign-in");
    await screen.findByRole("heading", { level: 1, name: "Sign in" });
    expect(screen.getByLabelText("Email").getAttribute("autocomplete")).toBe("username");
    const password = screen.getByLabelText("Password");
    expect(password.getAttribute("autocomplete")).toBe("current-password");
    expect(password.getAttribute("type")).toBe("password");
  });

  it("shows every error next to its field and sends nothing", async () => {
    const request = respondWith(async () => Response.json({}));
    open("/auth/sign-in");
    await submitSignIn({ Email: "ana@" });
    await screen.findByText("Enter your password.");
    expect(describedBy("Email")).toContain("Enter a valid email address.");
    expect(describedBy("Password")).toContain("Enter your password.");
    await waitFor(() => expect(document.activeElement).toBe(screen.getByLabelText("Email")));
    expect(request).not.toHaveBeenCalled();
  });

  it.each([
    [401, "invalid_credentials", "The email or password is incorrect."],
    [429, "too_many_attempts", "Too many attempts. Try again later."],
  ])("shows the API's message for status %i and keeps the form", async (status, code, message) => {
    respondWith(async () => Response.json({ code, message }, { status }));
    const router = open("/auth/sign-in");
    await submitSignIn();
    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toBe(message);
    expect(alert.querySelector("a")).toBeNull();
    expect(screen.getByLabelText<HTMLInputElement>("Email").value).toBe("ana@example.com");
    expect(router.state.location.pathname).toBe("/auth/sign-in");
  });

  it("leads an unconfirmed user to a new link", async () => {
    respondWith(async () =>
      Response.json(
        { code: "account_not_confirmed", message: "Confirm your email before you sign in." },
        { status: 403 },
      ),
    );
    open("/auth/sign-in");
    await submitSignIn();
    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toContain("Confirm your email before you sign in.");
    expect(alert.querySelector("a")?.getAttribute("href")).toBe("/auth/sign-up");
  });

  it("explains what to do when the API cannot be reached", async () => {
    open("/auth/sign-in");
    await submitSignIn();
    expect((await screen.findByRole("alert")).textContent).toBe(
      "We couldn’t reach the server. Check your connection and try again.",
    );
  });

  it("cannot be sent twice while waiting", async () => {
    const request = respondWith(() => new Promise(() => undefined));
    open("/auth/sign-in");
    await submitSignIn();
    const button = await screen.findByRole<HTMLButtonElement>("button", { name: "Signing in…" });
    expect(button.disabled).toBe(true);
    fireEvent.click(button);
    expect(request).toHaveBeenCalledTimes(1);
  });

  it("is linked with the sign-up page in both directions", async () => {
    const router = open("/auth/sign-in");
    fireEvent.click(await screen.findByRole("link", { name: "Create an account" }));
    await screen.findByRole("heading", { level: 1, name: "Create your account" });
    fireEvent.click(screen.getByRole("link", { name: "Sign in" }));
    await screen.findByRole("heading", { level: 1, name: "Sign in" });
    expect(router.state.location.pathname).toBe("/auth/sign-in");
  });

  it.each(["/app", "/auth/sign-in"])(
    "explains once, from %s, that the account was used elsewhere",
    async (path) => {
      session = replacedSession;
      const router = open(path);
      expect((await screen.findByRole("alert")).textContent).toMatch(notice);
      await waitFor(() => expect(router.state.location.href).toBe("/auth/sign-in"));
      expect(router.history.length).toBe(1);
      expect(screen.getByRole("alert").textContent).toMatch(notice);

      cleanup();
      open(router.state.location.href);
      await screen.findByRole("heading", { level: 1, name: "Sign in" });
      expect(screen.queryByRole("alert")).toBeNull();
    },
  );

  it("still signs in when the API keeps saying that the session was replaced", async () => {
    session = async () =>
      Response.json({ code: "session_replaced", message: "You were signed out." }, { status: 401 });
    respondWith(async () => {
      session = anaSession;
      return Response.json({ status: "signed_in" });
    });
    const router = open("/app");
    await submitSignIn();
    await screen.findByRole("heading", { level: 1, name: "Welcome, Ana" });
    expect(router.state.location.pathname).toBe("/app");
  });

  it("ignores a notice that it does not know", async () => {
    const router = open("/auth/sign-in?notice=Call+555-0100");
    await screen.findByRole("heading", { level: 1, name: "Sign in" });
    expect(screen.queryByRole("alert")).toBeNull();
    expect(router.state.location.pathname).toBe("/auth/sign-in");
  });
});

const signedOut = async () => {
  session = noSession;
  return new Response(null, { status: 204 });
};

async function openHome() {
  const router = open("/app");
  await screen.findByRole("heading", { level: 1, name: "Welcome, Ana" });
  return router;
}

function changePage(type: "pagehide" | "pageshow") {
  fireEvent(window, Object.assign(new Event(type), { persisted: true }));
}

describe("private area", () => {
  beforeEach(() => {
    session = anaSession;
  });

  it("signs out, forgets private data, and leads to the sign-in page", async () => {
    const request = respondWith(signedOut);
    const router = await openHome();
    router.queryClient.setQueryData(["agents"], ["private"]);
    fireEvent.click(screen.getByRole("button", { name: "Sign out" }));

    const heading = await screen.findByRole("heading", { level: 1, name: "Sign in" });
    expect(document.activeElement).toBe(heading);
    expect(request.mock.calls[0]![0]).toBe("/api/v1/auth/sign-out");
    expect(router.state.location.href).toBe("/auth/sign-in");
    expect(router.history.length).toBe(1);
    expect(router.queryClient.getQueryData(["agents"])).toBeUndefined();
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("stays signed in and says so when signing out fails", async () => {
    await openHome();
    fireEvent.click(screen.getByRole("button", { name: "Sign out" }));
    expect((await screen.findByRole("alert")).textContent).toContain(
      "We couldn’t reach the server.",
    );
    expect(screen.getByRole<HTMLButtonElement>("button", { name: "Sign out" }).disabled).toBe(
      false,
    );
  });

  it("checks the session again when the window regains focus", async () => {
    await openHome();
    session = replacedSession;
    fireEvent.focus(window);
    expect((await screen.findByRole("alert")).textContent).toMatch(notice);
  });

  it("keeps the page when that check cannot reach the API", async () => {
    await openHome();
    const failing = vi.fn<typeof session>(networkFailure);
    session = failing;
    fireEvent.focus(window);
    await waitFor(() => expect(failing).toHaveBeenCalled());
    await new Promise((resolve) => setTimeout(resolve, 20));
    screen.getByRole("heading", { level: 1, name: "Welcome, Ana" });
  });

  it("shows the new user when another tab changed the account", async () => {
    await openHome();
    session = async () =>
      Response.json({ user: { firstName: "Bia", lastName: "Souza", email: "bia@example.com" } });
    fireEvent.focus(window);
    await screen.findByRole("heading", { level: 1, name: "Welcome, Bia" });
    expect(screen.queryByText("Welcome, Ana")).toBeNull();
  });

  it("hides a page restored by the back button until the session is checked", async () => {
    await openHome();
    changePage("pagehide");
    expect(screen.queryByRole("heading", { name: "Welcome, Ana" })).toBeNull();
    changePage("pageshow");
    await screen.findByRole("heading", { level: 1, name: "Welcome, Ana" });

    changePage("pagehide");
    session = noSession;
    changePage("pageshow");
    expect(screen.queryByRole("heading", { name: "Welcome, Ana" })).toBeNull();
    await screen.findByRole("heading", { level: 1, name: "Sign in" });
  });

  it.each([
    ["session_replaced", true],
    ["not_signed_in", false],
  ])("leaves when any private request answers 401 %s", async (code, isExplained) => {
    const router = await openHome();
    session = noSession;
    const error = new ApiError(code, "You’re not signed in.", 401);
    await router.queryClient
      .fetchQuery({ queryKey: ["agents"], queryFn: () => Promise.reject(error) })
      .catch(() => undefined);
    await screen.findByRole("heading", { level: 1, name: "Sign in" });
    expect(screen.queryByRole("alert") !== null).toBe(isExplained);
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

async function submitForgotPassword(email: string) {
  await screen.findByRole("heading", { level: 1, name: "Forgot your password?" });
  fill({ Email: email });
  fireEvent.click(screen.getByRole("button", { name: "Email me a link" }));
}

describe("forgot password page", () => {
  it("is linked from the sign-in page and leads back to it", async () => {
    const router = open("/auth/sign-in");
    fireEvent.click(await screen.findByRole("link", { name: "Forgot my password" }));
    const heading = await screen.findByRole("heading", { name: "Forgot your password?" });
    expect(document.activeElement).toBe(heading);
    expect(router.state.location.pathname).toBe("/auth/forgot-password");
    fireEvent.click(screen.getByRole("link", { name: "Back to sign in" }));
    await screen.findByRole("heading", { level: 1, name: "Sign in" });
  });

  it("sends the email and shows a next step that promises nothing about the account", async () => {
    const request = respondWith(async () =>
      Response.json({ status: "check_your_email" }, { status: 202 }),
    );
    open("/auth/forgot-password");
    await submitForgotPassword("ana@example.com");
    const heading = await screen.findByRole("heading", { level: 1, name: "Check your email" });
    expect(document.activeElement).toBe(heading);
    expect(screen.getByRole("main").textContent).toContain(
      "If ana@example.com has an account, we sent it an email.",
    );
    const [url, init] = request.mock.calls[0]!;
    expect(url).toBe("/api/v1/auth/forgot-password");
    expect(JSON.parse(String(init?.body))).toEqual({ email: "ana@example.com" });
  });

  it.each(["", "ana@"])("rejects the email “%s” and sends nothing", async (email) => {
    const request = respondWith(async () => Response.json({}));
    open("/auth/forgot-password");
    await submitForgotPassword(email);
    await screen.findByText("Enter a valid email address.");
    expect(describedBy("Email")).toContain("Enter a valid email address.");
    await waitFor(() => expect(document.activeElement).toBe(screen.getByLabelText("Email")));
    expect(request).not.toHaveBeenCalled();
  });

  it("shows an error that only the API found next to the field", async () => {
    respondWith(async () =>
      Response.json(
        {
          code: "validation_failed",
          message: "Check the highlighted fields and try again.",
          fields: { email: "The API refused it." },
        },
        { status: 400 },
      ),
    );
    open("/auth/forgot-password");
    await submitForgotPassword("ana@example.com");
    await screen.findByText("The API refused it.");
    expect(describedBy("Email")).toContain("The API refused it.");
  });

  it.each([
    [
      "too many attempts",
      async () =>
        Response.json(
          { code: "too_many_attempts", message: "Too many attempts. Try again later." },
          { status: 429 },
        ),
      "Too many attempts. Try again later.",
    ],
    [
      "an API that cannot be reached",
      networkFailure,
      "We couldn’t reach the server. Check your connection and try again.",
    ],
  ])("explains %s and keeps the form", async (_name, response, message) => {
    respondWith(response);
    open("/auth/forgot-password");
    await submitForgotPassword("ana@example.com");
    expect((await screen.findByRole("alert")).textContent).toBe(message);
    expect(screen.getByLabelText<HTMLInputElement>("Email").value).toBe("ana@example.com");
  });

  it("cannot be sent twice while waiting", async () => {
    const request = respondWith(() => new Promise(() => undefined));
    open("/auth/forgot-password");
    await submitForgotPassword("ana@example.com");
    const button = await screen.findByRole<HTMLButtonElement>("button", { name: "Sending…" });
    expect(button.disabled).toBe(true);
    fireEvent.click(button);
    expect(request).toHaveBeenCalledTimes(1);
  });
});

const resetLink = "/auth/reset-password?token=abc";
const newPassword = { "New password": "another secret 2", "Repeat password": "another secret 2" };

/** Accepts the link, and answers the form with `response`. */
function acceptLink(response: () => Promise<Response> = networkFailure) {
  const save = vi.fn<typeof fetch>(response);
  const validate = respondWith(async () => Response.json({ status: "valid" }));
  validate.mockImplementation((...call) =>
    call[0] === "/api/v1/auth/reset-password/validate"
      ? Promise.resolve(Response.json({ status: "valid" }))
      : save(...call),
  );
  return { save, validate };
}

async function submitNewPassword(values: Partial<typeof newPassword> = newPassword) {
  await screen.findByRole("heading", { level: 1, name: "Set a new password" });
  fill(values);
  fireEvent.click(screen.getByRole("button", { name: "Change password" }));
}

const leadsToNewLink = { hasFocus: true, newLink: "/auth/forgot-password", hasForm: false };

/** Waits for the page that explains a rejected link, and describes it. */
async function rejectedLink() {
  const heading = await screen.findByRole("heading", { name: "This link doesn’t work" });
  return {
    hasFocus: document.activeElement === heading,
    newLink: screen.getByRole("link", { name: "Request a new link" }).getAttribute("href"),
    hasForm: screen.queryByLabelText("New password") !== null,
  };
}

describe("reset password page", () => {
  it("checks the link, and removes the token from the address", async () => {
    const { save, validate } = acceptLink();
    const router = open(resetLink);
    const heading = await screen.findByRole("heading", { level: 1, name: "Set a new password" });
    expect(document.activeElement).toBe(heading);
    await waitFor(() => expect(router.state.location.href).toBe("/auth/reset-password"));
    expect(router.history.length).toBe(1);
    screen.getByRole("heading", { level: 1, name: "Set a new password" });

    expect(validate).toHaveBeenCalledTimes(1);
    expect(JSON.parse(String(validate.mock.calls[0]![1]?.body))).toEqual({ token: "abc" });
    expect(save).not.toHaveBeenCalled();
    for (const label of Object.keys(newPassword)) {
      expect(screen.getByLabelText(label).getAttribute("autocomplete")).toBe("new-password");
    }
  });

  it("says that the link is being checked", async () => {
    respondWith(() => new Promise(() => undefined));
    open(resetLink);
    await waitFor(() => expect(screen.getByRole("status").textContent).toBe("Checking your link…"));
    expect(screen.queryByLabelText("New password")).toBeNull();
  });

  it("changes the password and leads to the sign-in page with a message", async () => {
    session = anaSession;
    const { save } = acceptLink(async () => {
      session = noSession;
      return Response.json({ status: "password_changed" });
    });
    const router = open(resetLink);
    router.queryClient.setQueryData(["agents"], ["private"]);
    await submitNewPassword();

    const heading = await screen.findByRole("heading", { level: 1, name: "Sign in" });
    expect(document.activeElement).toBe(heading);
    expect(screen.getByRole("status").textContent).toBe(
      "Your password was changed. Sign in with the new one.",
    );
    expect(screen.queryByRole("alert")).toBeNull();
    await waitFor(() => expect(router.state.location.href).toBe("/auth/sign-in"));
    expect(router.history.length).toBe(1);
    await waitFor(() => expect(router.queryClient.getQueryData(["agents"])).toBeUndefined());

    expect(save).toHaveBeenCalledTimes(1);
    const [url, init] = save.mock.calls[0]!;
    expect(url).toBe("/api/v1/auth/reset-password");
    expect(JSON.parse(String(init?.body))).toEqual({
      token: "abc",
      password: "another secret 2",
      repeatPassword: "another secret 2",
    });
  });

  it("lets the user correct the form without a new link", async () => {
    const { save } = acceptLink(async () => Response.json({ status: "password_changed" }));
    open(resetLink);
    await submitNewPassword({ "New password": "12345678", "Repeat password": "other" });
    await screen.findByText("Add at least one letter.");
    expect(describedBy("New password")).toContain("Add at least one letter.");
    expect(describedBy("Repeat password")).toContain("The passwords don’t match.");
    await waitFor(() => expect(document.activeElement).toBe(screen.getByLabelText("New password")));
    expect(save).not.toHaveBeenCalled();

    await submitNewPassword();
    await screen.findByRole("heading", { level: 1, name: "Sign in" });
  });

  it("shows an error that only the API found next to its field", async () => {
    acceptLink(async () =>
      Response.json(
        {
          code: "validation_failed",
          message: "Check the highlighted fields and try again.",
          fields: { password: "The API refused it." },
        },
        { status: 400 },
      ),
    );
    open(resetLink);
    await submitNewPassword();
    await screen.findByText("The API refused it.");
    expect(describedBy("New password")).toContain("The API refused it.");
  });

  it("explains a rejected link", async () => {
    respondWith(invalidLink);
    open(resetLink);
    expect(await rejectedLink()).toEqual(leadsToNewLink);
  });

  it("explains a link that stopped working while the form was open", async () => {
    acceptLink(invalidLink);
    open(resetLink);
    await submitNewPassword();
    expect(await rejectedLink()).toEqual(leadsToNewLink);
  });

  it.each(["/auth/reset-password", "/auth/reset-password?token="])(
    "explains the missing token in %s",
    async (path) => {
      const request = respondWith(networkFailure);
      open(path);
      expect(await rejectedLink()).toEqual(leadsToNewLink);
      expect(request).not.toHaveBeenCalled();
    },
  );

  it("can check the link again when the API could not be reached", async () => {
    respondWith(networkFailure);
    open(resetLink);
    const heading = await screen.findByRole("heading", { name: "We couldn’t check your link" });
    expect(document.activeElement).toBe(heading);
    screen.getByText("We couldn’t reach the server. Check your connection and try again.");
    acceptLink();
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    await screen.findByRole("heading", { name: "Set a new password" });
  });

  it("keeps the form when the API cannot be reached", async () => {
    acceptLink(networkFailure);
    open(resetLink);
    await submitNewPassword();
    expect((await screen.findByRole("alert")).textContent).toBe(
      "We couldn’t reach the server. Check your connection and try again.",
    );
    expect(screen.getByLabelText<HTMLInputElement>("New password").value).toBe("another secret 2");
  });

  it("cannot be sent twice while waiting", async () => {
    const { save } = acceptLink(() => new Promise(() => undefined));
    open(resetLink);
    await submitNewPassword();
    const button = await screen.findByRole<HTMLButtonElement>("button", {
      name: "Changing password…",
    });
    expect(button.disabled).toBe(true);
    fireEvent.click(button);
    expect(save).toHaveBeenCalledTimes(1);
  });

  it("opens for a signed-in user", async () => {
    session = anaSession;
    acceptLink();
    const router = open(resetLink);
    await screen.findByRole("heading", { name: "Set a new password" });
    expect(router.state.location.pathname).toBe("/auth/reset-password");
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
