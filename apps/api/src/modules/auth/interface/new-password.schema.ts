import { z } from "zod";
import { type PasswordProblem, passwordProblem } from "../domain/password";

const passwordMessages: Record<PasswordProblem, string> = {
  too_short: "Use at least 8 characters.",
  too_long: "Use a shorter password. Accents and emoji count as more than one character.",
  no_letter: "Add at least one letter.",
  no_number: "Add at least one number.",
};

/** The fields of every form that sets a password. Also refine it with `passwordsMatch`. */
export const newPasswordFields = {
  password: z.string("Enter a password.").superRefine((value, context) => {
    const problem = passwordProblem(value);
    if (problem) {
      context.addIssue({ code: "custom", message: passwordMessages[problem] });
    }
  }),
  repeatPassword: z.string("Repeat the password.").min(1, "Repeat the password."),
};

const bothTyped = z.object({ password: z.string(), repeatPassword: z.string() });

export function passwordsMatch(input: z.infer<typeof bothTyped>): boolean {
  return input.password === input.repeatPassword;
}

export const passwordsMatchOptions = {
  path: ["repeatPassword"],
  message: "The passwords don’t match.",
  // Compare the passwords even when another field is invalid.
  when: ({ value }: { value: unknown }) => bothTyped.safeParse(value).success,
};
