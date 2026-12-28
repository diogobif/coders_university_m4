import { HttpStatus } from "@nestjs/common";
import type { z } from "zod";
import { ApiError } from "./api-error";

export function validate<Schema extends z.ZodType>(
  schema: Schema,
  input: unknown,
): z.output<Schema> {
  const result = schema.safeParse(input);
  if (result.success) {
    return result.data;
  }
  const fields: Record<string, string> = {};
  for (const issue of result.error.issues) {
    fields[issue.path.join(".") || "body"] ??= issue.message;
  }
  throw new ApiError(HttpStatus.BAD_REQUEST, {
    code: "validation_failed",
    message: "Check the highlighted fields and try again.",
    fields,
  });
}
