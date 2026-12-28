import { z } from "zod";

export const emailSchema = z
  .string()
  .trim()
  .max(254, "Enter a valid email address.")
  .pipe(z.email("Enter a valid email address."));
