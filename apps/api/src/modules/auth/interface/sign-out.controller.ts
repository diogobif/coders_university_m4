import type { IncomingMessage } from "node:http";
import { Controller, HttpCode, HttpStatus, Inject, Post, Req, Res } from "@nestjs/common";
import { Public } from "../../shared/http/public";
import { SignOut } from "../application/sign-out";
import { type CookieResponse, SessionCookie } from "./session-cookie";

/** Public, so that signing out also works when the session has already ended. */
@Public()
@Controller("auth/sign-out")
export class SignOutController {
  constructor(
    @Inject(SignOut) private readonly signOut: SignOut,
    @Inject(SessionCookie) private readonly cookie: SessionCookie,
  ) {}

  @Post()
  @HttpCode(HttpStatus.NO_CONTENT)
  async create(
    @Req() request: IncomingMessage,
    @Res({ passthrough: true }) response: CookieResponse,
  ): Promise<void> {
    const token = this.cookie.read(request);
    if (token !== undefined) {
      await this.signOut.execute(token);
    }
    this.cookie.clear(response);
  }
}
