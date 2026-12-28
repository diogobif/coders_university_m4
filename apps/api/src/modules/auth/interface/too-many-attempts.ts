import { HttpStatus } from "@nestjs/common";
import { ApiError } from "../../shared/http/api-error";

export function tooManyAttempts(): ApiError {
  return new ApiError(HttpStatus.TOO_MANY_REQUESTS, {
    code: "too_many_attempts",
    message: "Too many attempts. Try again later.",
  });
}
