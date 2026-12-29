import { randomBytes } from "node:crypto";
import { and, eq, gt } from "drizzle-orm";
import { z } from "zod";
import type { BackgroundTasks } from "../../shared/background/background-tasks";
import type { Database } from "../../shared/database/database";
import { authUsers } from "../../shared/database/supabase-auth-users";
import { AuthUnavailableError } from "../../shared/http/auth-unavailable.error";
import type { ConfirmationToken, IdentityProvider, PasswordCheck } from "../application/ports";

/** The same as `otp_expiry` in `supabase/config.jsonc`. */
const TOKEN_LIFETIME_MS = 60 * 60 * 1000;

const accountAnswer = z.object({ id: z.string() });
const linkAnswer = z.object({ id: z.string(), hashed_token: z.string().min(1) });
const sessionAnswer = z.object({ access_token: z.string(), user: accountAnswer });
const refusalAnswer = z.object({ error_code: z.string().regex(/^[a-z_]+$/) });

export interface SupabaseIdentityProviderOptions {
  url: string;
  secretKey: string;
  database: Database;
  background: BackgroundTasks;
  request: typeof fetch;
  timeoutMs: number;
}

interface Answer {
  status: number;
  body: unknown;
  /** Why Supabase refused, such as "email_exists". */
  refusal: string | undefined;
}

export class SupabaseIdentityProvider implements IdentityProvider {
  constructor(private readonly options: SupabaseIdentityProviderOptions) {}

  async createAccount(email: string, password: string): Promise<string | undefined> {
    const answer = await this.call("POST", "/admin/users", { email, password });
    return answer.refusal === "email_exists" ? undefined : this.read(accountAnswer, answer).id;
  }

  async createConfirmationToken(email: string): Promise<ConfirmationToken | undefined> {
    const answer = await this.call("POST", "/admin/generate_link", {
      type: "signup",
      email,
      // Required, but Supabase ignores it for an account that exists.
      password: `${randomBytes(24).toString("base64url")}a1`,
    });
    if (answer.refusal === "email_exists") {
      return undefined;
    }
    const { id, hashed_token } = this.read(linkAnswer, answer);
    return { userId: id, token: hashed_token };
  }

  async createResetToken(email: string): Promise<string | undefined> {
    const answer = await this.call("POST", "/admin/generate_link", { type: "recovery", email });
    return answer.refusal === "user_not_found"
      ? undefined
      : this.read(linkAnswer, answer).hashed_token;
  }

  useConfirmationToken(token: string): Promise<string | undefined> {
    return this.useToken("signup", token);
  }

  /**
   * Supabase can check a token only by using it up, so this reads the table of Supabase. If that
   * table ever changes, only this early check breaks: `useResetToken` still decides.
   */
  async isResetTokenUsable(token: string, now: Date): Promise<boolean> {
    if (token === "") {
      return false;
    }
    const found = await this.options.database
      .select({ id: authUsers.id })
      .from(authUsers)
      .where(
        and(
          eq(authUsers.recoveryToken, token),
          gt(authUsers.recoverySentAt, new Date(now.getTime() - TOKEN_LIFETIME_MS)),
        ),
      );
    return found.length > 0;
  }

  useResetToken(token: string): Promise<string | undefined> {
    return this.useToken("recovery", token);
  }

  async setPassword(userId: string, password: string): Promise<void> {
    const answer = await this.call("PUT", `/admin/users/${encodeURIComponent(userId)}`, {
      password,
    });
    this.read(accountAnswer, answer);
  }

  async checkPassword(email: string, password: string): Promise<PasswordCheck> {
    const answer = await this.call("POST", "/token?grant_type=password", { email, password });
    switch (answer.refusal) {
      case "invalid_credentials":
        return "wrong";
      case "email_not_confirmed":
        return "not_confirmed";
      default:
        this.endSession(this.read(sessionAnswer, answer).access_token);
        return "correct";
    }
  }

  private async useToken(type: "signup" | "recovery", token: string): Promise<string | undefined> {
    if (token === "") {
      return undefined;
    }
    const answer = await this.call("POST", "/verify", { type, token_hash: token });
    if (answer.refusal === "otp_expired" || answer.refusal === "validation_failed") {
      return undefined;
    }
    const session = this.read(sessionAnswer, answer);
    this.endSession(session.access_token);
    return session.user.id;
  }

  /** Supabase starts a session for every correct password or token. The API has its own sessions. */
  private endSession(accessToken: string): void {
    this.options.background.run("Ending a Supabase session", async () => {
      const answer = await this.call("POST", "/logout?scope=local", undefined, accessToken);
      // A password change can end it first.
      if (answer.refusal !== "session_not_found") {
        this.requireSuccess(answer);
      }
    });
  }

  private async call(
    method: "POST" | "PUT",
    address: string,
    body?: object,
    accessToken?: string,
  ): Promise<Answer> {
    const { url, secretKey, request, timeoutMs } = this.options;
    try {
      const response = await request(`${url}/auth/v1${address}`, {
        method,
        headers: {
          apikey: secretKey,
          ...(body && { "content-type": "application/json" }),
          ...(accessToken !== undefined && { authorization: `Bearer ${accessToken}` }),
        },
        ...(body && { body: JSON.stringify(body) }),
        signal: AbortSignal.timeout(timeoutMs),
      });
      const answer = parseJson(await response.text());
      const refusal = response.ok ? undefined : refusalAnswer.safeParse(answer).data?.error_code;
      return { status: response.status, body: answer, refusal };
    } catch (error) {
      const reason = error instanceof Error ? error.name : "unknown error";
      throw new AuthUnavailableError(`Supabase Auth could not be reached (${reason})`);
    }
  }

  private requireSuccess({ status, refusal }: Answer): void {
    if (status < 200 || status > 299) {
      const reason = refusal === undefined ? "" : ` (${refusal})`;
      throw new AuthUnavailableError(`Supabase Auth answered with status ${status}${reason}`);
    }
  }

  private read<Schema extends z.ZodType>(schema: Schema, answer: Answer): z.output<Schema> {
    this.requireSuccess(answer);
    const result = schema.safeParse(answer.body);
    if (!result.success) {
      throw new AuthUnavailableError("Supabase Auth sent an unexpected answer");
    }
    return result.data;
  }
}

function parseJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
}
