import { z } from "zod";
import { emailSchema } from "./email-schema";
import { newPasswordFields, passwordsMatch, passwordsMatchOptions } from "./new-password-schema";

// The API checks the same rules in apps/api/src/modules/auth/interface/sign-up.schema.ts.
function name(label: string) {
  return z
    .string()
    .trim()
    .min(1, `Enter your ${label}.`)
    .max(100, "Use up to 100 characters.")
    .regex(/^\P{Cc}*$/u, "Remove the invalid characters.");
}

export const signUpSchema = z
  .object({
    firstName: name("first name"),
    lastName: name("last name"),
    email: emailSchema,
    ...newPasswordFields,
  })
  .refine(passwordsMatch, passwordsMatchOptions);

export type SignUpInput = z.infer<typeof signUpSchema>;
