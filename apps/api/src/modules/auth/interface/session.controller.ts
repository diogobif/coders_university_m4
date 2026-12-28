import { Controller, Get } from "@nestjs/common";
import type { ActiveSession } from "../application/ports";
import { CurrentSession } from "./session.guard";

@Controller("auth/session")
export class SessionController {
  @Get()
  show(@CurrentSession() { user }: ActiveSession): {
    user: { firstName: string; lastName: string; email: string };
  } {
    const { firstName, lastName, email } = user;
    return { user: { firstName, lastName, email } };
  }
}
