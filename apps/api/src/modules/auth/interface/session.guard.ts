import type { IncomingMessage } from "node:http";
import {
  type CanActivate,
  createParamDecorator,
  type ExecutionContext,
  HttpStatus,
} from "@nestjs/common";
import type { Reflector } from "@nestjs/core";
import { ApiError } from "../../shared/http/api-error";
import { IS_PUBLIC } from "../../shared/http/public";
import type { CheckSession } from "../application/check-session";
import type { ActiveSession } from "../application/ports";
import type { CookieResponse, SessionCookie } from "./session-cookie";

interface RequestWithSession extends IncomingMessage {
  session?: ActiveSession;
}

/** Requires an active session on every endpoint that is not marked with `@Public()`. */
export class SessionGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly checkSession: CheckSession,
    private readonly cookie: SessionCookie,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const targets = [context.getHandler(), context.getClass()];
    if (this.reflector.getAllAndOverride<boolean | undefined>(IS_PUBLIC, targets)) {
      return true;
    }

    const http = context.switchToHttp();
    const request = http.getRequest<RequestWithSession>();
    const token = this.cookie.read(request);
    const checked = token === undefined ? undefined : await this.checkSession.execute(token);
    if (token === undefined || !checked) {
      throw new ApiError(HttpStatus.UNAUTHORIZED, {
        code: "not_signed_in",
        message: "You’re not signed in.",
      });
    }

    if (checked.extendedUntil) {
      this.cookie.write(http.getResponse<CookieResponse>(), {
        token,
        expiresAt: checked.extendedUntil,
      });
    }
    request.session = checked.session;
    return true;
  }
}

/** Gives a private endpoint the current session and its user. */
export const CurrentSession = createParamDecorator((_data: unknown, context: ExecutionContext) => {
  const { session } = context.switchToHttp().getRequest<RequestWithSession>();
  if (!session) {
    throw new Error("@CurrentSession() needs an endpoint without @Public()");
  }
  return session;
});
