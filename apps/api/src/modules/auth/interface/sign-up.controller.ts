import { Body, Controller, HttpCode, HttpStatus, Inject, Ip, Post } from "@nestjs/common";
import { Public } from "../../shared/http/public";
import { validate } from "../../shared/http/validate";
import { SignUp } from "../application/sign-up";
import { signUpSchema } from "./sign-up.schema";
import { tooManyAttempts } from "./too-many-attempts";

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
      throw tooManyAttempts();
    }
    return { status: "check_your_email" };
  }
}
