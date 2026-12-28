import type { EmailContent } from "../../shared/email/email.service";
import { linkEmail } from "./email-content";

export function resetPasswordEmail(firstName: string, link: string): EmailContent {
  return linkEmail({
    subject: "Reset your password",
    firstName,
    instruction: "Choose a new password for your account",
    button: "Reset password",
    link,
    ignore: "If you didn’t ask for this, ignore this email. Your password won’t change.",
  });
}
