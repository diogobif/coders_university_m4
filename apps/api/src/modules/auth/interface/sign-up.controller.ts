import { Body, Controller, HttpCode, HttpStatus, Inject, Ip, Post } from "@nestjs/common";
import { ApiError } from "../../shared/http/api-error";
import { Public } from "../../shared/http/public";
import { validate } from "../../shared/http/validate";
import { SignUp } from "../application/sign-up";
import { signUpSchema } from "./sign-up.schema";

@Public()
@Controller("auth/sign-up")
export class SignUpController {
  constructor(@Inject(SignUp) private readonly signUp: SignUp) {}

  @Post()
  @HttpCode(HttpStatus.ACCEPTED)
  async create(
    @Body() body: unknown,
    @Ip() ipAddress: string,
  ): Promise<{ status: "check_your_email" }> {
    const { firstName, lastName, email, password } = validate(signUpSchema, body);
    const result = await this.signUp.execute({ firstName, lastName, email, password }, ipAddress);
    if (result === "too_many_attempts") {
      throw new ApiError(HttpStatus.TOO_MANY_REQUESTS, {
        code: "too_many_attempts",
        message: "Too many attempts. Try again later.",
      });
    }
    return { status: "check_your_email" };
  }
}
