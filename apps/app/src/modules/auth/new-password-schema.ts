import { z } from "zod";
import { type PasswordProblem, passwordProblem } from "./password";

// The API checks the same rules in apps/api/src/modules/auth/interface/new-password.schema.ts.
const passwordMessages: Record<PasswordProblem, string> = {
  too_short: "Use at least 8 characters.",
  too_long: "Use a shorter password. Accents and emoji count as more than one character.",
  no_letter: "Add at least one letter.",
  no_number: "Add at least one number.",
};

export const passwordHint = "8 to 72 characters, with at least one letter and one number.";

/** The fields of every form that sets a password. Also refine it with `passwordsMatch`. */
export const newPasswordFields = {
  password: z.string().superRefine((value, context) => {
    const problem = passwordProblem(value);
    if (problem) {
      context.addIssue({ code: "custom", message: passwordMessages[problem] });
    }
  }),
  repeatPassword: z.string().min(1, "Repeat the password."),
};

export function passwordsMatch(input: { password: string; repeatPassword: string }): boolean {
  return input.password === input.repeatPassword;
}

export const passwordsMatchOptions = {
  path: ["repeatPassword"],
  message: "The passwords don’t match.",
  // Compare the passwords even when another field is invalid.
  when: () => true,
};
