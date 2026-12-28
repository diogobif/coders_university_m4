import { HttpStatus } from "@nestjs/common";
import { ApiError } from "../../shared/http/api-error";

/** The same for a missing, changed, used, or expired token. */
export function invalidLink(): ApiError {
  return new ApiError(HttpStatus.BAD_REQUEST, {
    code: "invalid_link",
    message: "This link is invalid, expired, or already used.",
  });
}
