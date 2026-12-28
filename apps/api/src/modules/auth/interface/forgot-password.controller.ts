import { Body, Controller, HttpCode, HttpStatus, Inject, Ip, Post } from "@nestjs/common";
import { z } from "zod";
import { Public } from "../../shared/http/public";
import { validate } from "../../shared/http/validate";
import { ForgotPassword } from "../application/forgot-password";
import { emailSchema } from "./email.schema";
import { tooManyAttempts } from "./too-many-attempts";

const forgotPasswordSchema = z.object({ email: emailSchema });

@Public()
@Controller("auth/forgot-password")
export class ForgotPasswordController {
  constructor(@Inject(ForgotPassword) private readonly forgotPassword: ForgotPassword) {}

  @Post()
  @HttpCode(HttpStatus.ACCEPTED)
  async create(
    @Body() body: unknown,
    @Ip() ipAddress: string,
  ): Promise<{ status: "check_your_email" }> {
    const { email } = validate(forgotPasswordSchema, body);
    if ((await this.forgotPassword.execute(email, ipAddress)) === "too_many_attempts") {
      throw tooManyAttempts();
    }
    return { status: "check_your_email" };
  }
}
