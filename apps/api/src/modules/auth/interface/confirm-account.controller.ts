import { Body, Controller, HttpCode, HttpStatus, Inject, Post, Res } from "@nestjs/common";
import { z } from "zod";
import { Public } from "../../shared/http/public";
import { ConfirmAccount } from "../application/confirm-account";
import { invalidLink } from "./invalid-link";
import { type CookieResponse, SessionCookie } from "./session-cookie";

const bodySchema = z.object({ token: z.string() });

@Public()
@Controller("auth/confirm-account")
export class ConfirmAccountController {
  constructor(
    @Inject(ConfirmAccount) private readonly confirmAccount: ConfirmAccount,
    @Inject(SessionCookie) private readonly cookie: SessionCookie,
  ) {}

  @Post()
  @HttpCode(HttpStatus.OK)
  async create(
    @Body() body: unknown,
    @Res({ passthrough: true }) response: CookieResponse,
  ): Promise<{ status: "confirmed" }> {
    const input = bodySchema.safeParse(body);
    const session = input.success ? await this.confirmAccount.execute(input.data.token) : undefined;
    if (!session) {
      throw invalidLink();
    }
    this.cookie.write(response, session);
    return { status: "confirmed" };
  }
}
