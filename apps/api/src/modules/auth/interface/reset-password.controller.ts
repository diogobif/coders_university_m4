import { Body, Controller, HttpCode, HttpStatus, Inject, Post, Res } from "@nestjs/common";
import { z } from "zod";
import { Public } from "../../shared/http/public";
import { validate } from "../../shared/http/validate";
import { ResetPassword } from "../application/reset-password";
import { invalidLink } from "./invalid-link";
import { newPasswordFields, passwordsMatch, passwordsMatchOptions } from "./new-password.schema";
import { type CookieResponse, SessionCookie } from "./session-cookie";

const linkSchema = z.object({ token: z.string() });
const newPasswordSchema = z.object(newPasswordFields).refine(passwordsMatch, passwordsMatchOptions);

function tokenOf(body: unknown): string {
  const link = linkSchema.safeParse(body);
  if (!link.success) {
    throw invalidLink();
  }
  return link.data.token;
}

@Public()
@Controller("auth/reset-password")
export class ResetPasswordController {
  constructor(
    @Inject(ResetPassword) private readonly resetPassword: ResetPassword,
    @Inject(SessionCookie) private readonly cookie: SessionCookie,
  ) {}

  /** A POST, so that the token never appears in an address or a log of addresses. */
  @Post("validate")
  @HttpCode(HttpStatus.OK)
  async check(@Body() body: unknown): Promise<{ status: "valid" }> {
    if (!(await this.resetPassword.isValid(tokenOf(body)))) {
      throw invalidLink();
    }
    return { status: "valid" };
  }

  @Post()
  @HttpCode(HttpStatus.OK)
  async create(
    @Body() body: unknown,
    @Res({ passthrough: true }) response: CookieResponse,
  ): Promise<{ status: "password_changed" }> {
    const token = tokenOf(body);
    const { password } = validate(newPasswordSchema, body);
    if (!(await this.resetPassword.execute(token, password))) {
      throw invalidLink();
    }
    // The user's sessions have ended, so the cookie is of no use.
    this.cookie.clear(response);
    return { status: "password_changed" };
  }
}
