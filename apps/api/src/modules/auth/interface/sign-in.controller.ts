import { Body, Controller, HttpCode, HttpStatus, Inject, Ip, Post, Res } from "@nestjs/common";
import { z } from "zod";
import { ApiError } from "../../shared/http/api-error";
import { Public } from "../../shared/http/public";
import { validate } from "../../shared/http/validate";
import { SignIn } from "../application/sign-in";
import { emailSchema } from "./email.schema";
import { type CookieResponse, SessionCookie } from "./session-cookie";
import { tooManyAttempts } from "./too-many-attempts";

const signInSchema = z.object({
  email: emailSchema,
  // The password rules are for new passwords. Here it only has to match.
  password: z.string("Enter your password.").min(1, "Enter your password."),
});

@Public()
@Controller("auth/sign-in")
export class SignInController {
  constructor(
    @Inject(SignIn) private readonly signIn: SignIn,
    @Inject(SessionCookie) private readonly cookie: SessionCookie,
  ) {}

  @Post()
  @HttpCode(HttpStatus.OK)
  async create(
    @Body() body: unknown,
    @Ip() ipAddress: string,
    @Res({ passthrough: true }) response: CookieResponse,
  ): Promise<{ status: "signed_in" }> {
    const result = await this.signIn.execute(validate(signInSchema, body), ipAddress);
    switch (result.outcome) {
      case "too_many_attempts":
        throw tooManyAttempts();
      case "invalid_credentials":
        // The same for an unknown email and a wrong password.
        throw new ApiError(HttpStatus.UNAUTHORIZED, {
          code: "invalid_credentials",
          message: "The email or password is incorrect.",
        });
      case "account_not_confirmed":
        throw new ApiError(HttpStatus.FORBIDDEN, {
          code: "account_not_confirmed",
          message: "Confirm your email before you sign in.",
        });
      case "signed_in":
        this.cookie.write(response, result.session);
        return { status: "signed_in" };
    }
  }
}
