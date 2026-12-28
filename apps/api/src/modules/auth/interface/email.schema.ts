import { z } from "zod";

/** The same account must be found however the user types its email. */
export const emailSchema = z
  .string("Enter your email.")
  .trim()
  .toLowerCase()
  .max(254, "Enter a valid email address.")
  .pipe(z.email("Enter a valid email address."));
