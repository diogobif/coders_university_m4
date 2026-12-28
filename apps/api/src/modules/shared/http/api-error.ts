import { HttpException, type HttpStatus } from "@nestjs/common";

export interface ApiErrorBody {
  code: string;
  message: string;
  /** One message per invalid field. */
  fields?: Record<string, string>;
}

export class ApiError extends HttpException {
  constructor(
    status: HttpStatus,
    readonly body: ApiErrorBody,
  ) {
    super(body, status);
  }
}
