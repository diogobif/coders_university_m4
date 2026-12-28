import type { EmailContent } from "../../shared/email/email.service";
import { escapeHtml, linkEmail, page } from "./email-content";

export function confirmationEmail(firstName: string, link: string): EmailContent {
  return linkEmail({
    subject: "Confirm your account",
    firstName,
    instruction: "Confirm your email address to finish creating your account",
    button: "Confirm account",
    link,
    ignore: "If you didn’t sign up, ignore this email.",
  });
}

export function accountExistsEmail(firstName: string): EmailContent {
  const lines = [
    "Someone tried to sign up with this email address, but you already have an account.",
    "Nothing in your account has changed. If it was you, sign in with your existing password.",
    "If it wasn’t you, ignore this email.",
  ];
  return {
    subject: "You already have an account",
    html: page([`Hi ${escapeHtml(firstName)},`, ...lines]),
    text: [`Hi ${firstName},`, ...lines].join("\n\n"),
  };
}
