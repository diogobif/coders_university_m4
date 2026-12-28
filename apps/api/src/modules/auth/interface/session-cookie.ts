import type { IncomingMessage } from "node:http";
import type { AppConfig } from "../../shared/config/config";
import type { NewSession } from "../domain/session";

export interface CookieResponse {
  cookie(name: string, value: string, options: object): unknown;
}

/** Keeps the session token in a cookie that scripts on the page cannot read. */
export class SessionCookie {
  private readonly name: string;
  private readonly options: object;

  constructor({ appEnv }: Pick<AppConfig, "appEnv">) {
    const secure = appEnv === "production";
    // Browsers accept a `__Host-` cookie only when it is secure and belongs to exactly this host.
    this.name = secure ? "__Host-session" : "session";
    this.options = { httpOnly: true, sameSite: "lax", path: "/", secure };
  }

  read({ headers }: Pick<IncomingMessage, "headers">): string | undefined {
    const prefix = `${this.name}=`;
    const cookie = headers.cookie
      ?.split(";")
      .map((part) => part.trim())
      .find((part) => part.startsWith(prefix));
    return cookie?.slice(prefix.length) || undefined;
  }

  write(
    response: CookieResponse,
    { token, expiresAt }: Pick<NewSession, "token" | "expiresAt">,
  ): void {
    response.cookie(this.name, token, { ...this.options, expires: expiresAt });
  }

  clear(response: CookieResponse): void {
    // Browsers delete a cookie when it is sent again with the same options and an old date.
    response.cookie(this.name, "", { ...this.options, expires: new Date(0) });
  }
}
