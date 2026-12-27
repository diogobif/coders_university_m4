import { z } from "zod";
import { type PasswordProblem, passwordProblem } from "../domain/password";

const passwordMessages: Record<PasswordProblem, string> = {
  too_short: "Use at least 8 characters.",
  too_long: "Use a shorter password. Accents and emoji count as more than one character.",
  no_letter: "Add at least one letter.",
  no_number: "Add at least one number.",
};

function name(label: string) {
  return z
    .string(`Enter your ${label}.`)
    .trim()
    .min(1, `Enter your ${label}.`)
    .max(100, "Use up to 100 characters.")
    .regex(/^\P{Cc}*$/u, "Remove the invalid characters.");
}

const password = z.string("Enter a password.").superRefine((value, context) => {
  const problem = passwordProblem(value);
  if (problem) {
    context.addIssue({ code: "custom", message: passwordMessages[problem] });
  }
});

export const signUpSchema = z
  .object({
    firstName: name("first name"),
    lastName: name("last name"),
    email: z
      .string("Enter your email.")
      .trim()
      .toLowerCase()
      .max(254, "Enter a valid email address.")
      .pipe(z.email("Enter a valid email address.")),
    password,
    repeatPassword: z.string("Repeat the password.").min(1, "Repeat the password."),
  })
  .refine((input) => input.password === input.repeatPassword, {
    path: ["repeatPassword"],
    message: "The passwords don’t match.",
    // Compare the passwords even when another field is invalid.
    when: ({ value }) =>
      z.object({ password: z.string(), repeatPassword: z.string() }).safeParse(value).success,
  });
