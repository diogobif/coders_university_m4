import { type ArgumentsHost, Catch, type ExceptionFilter, Logger } from "@nestjs/common";
import { DrizzleQueryError } from "drizzle-orm";
import { EmailNotSentError } from "../email/email-provider";
import { StorageUnavailableError } from "../storage/storage.service";
import { AuthUnavailableError } from "./auth-unavailable.error";
import { ApiError, type ApiErrorBody } from "./api-error";

interface JsonResponse {
  status(code: number): { json(body: ApiErrorBody): void };
}

const clientErrors: Record<number, ApiErrorBody> = {
  404: { code: "not_found", message: "Not found." },
  413: { code: "too_large", message: "The request is too large." },
};

/** Describes an error for the log. Drizzle's own message lists the query's values, so it is not used. */
export function describeError(error: unknown): string {
  if (error instanceof DrizzleQueryError) {
    const code = error.cause && "code" in error.cause ? String(error.cause.code) : "unknown";
    return `Database query failed (code ${code})`;
  }
  return error instanceof Error ? (error.stack ?? error.message) : "Unknown error";
}

function statusOf(error: unknown): number {
  const status = error instanceof Error && "status" in error ? Number(error.status) : 500;
  return status >= 400 && status < 500 ? status : 500;
}

@Catch()
export class ApiExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger("Api");

  catch(error: unknown, host: ArgumentsHost): void {
    const response = host.switchToHttp().getResponse<JsonResponse>();

    if (error instanceof ApiError) {
      response.status(error.getStatus()).json(error.body);
      return;
    }
    if (error instanceof EmailNotSentError) {
      this.logger.error(`Email not sent: ${error.message}`);
      response.status(503).json({
        code: "email_not_sent",
        message: "We couldn’t send the email. Try again in a few minutes.",
      });
      return;
    }

    if (error instanceof StorageUnavailableError) {
      this.logger.error(`Storage unavailable: ${error.message}`);
      response.status(503).json({
        code: "storage_unavailable",
        message: "We couldn’t reach the file storage. Try again in a few minutes.",
      });
      return;
    }

    if (error instanceof AuthUnavailableError) {
      this.logger.error(`Authentication unavailable: ${error.message}`);
      response.status(503).json({
        code: "auth_unavailable",
        message: "We couldn’t reach the account service. Try again in a few minutes.",
      });
      return;
    }

    const status = statusOf(error);
    if (status === 500) {
      this.logger.error(describeError(error));
      response.status(500).json({
        code: "internal_error",
        message: "Something went wrong. Try again in a few minutes.",
      });
      return;
    }
    response.status(status).json(
      clientErrors[status] ?? {
        code: "bad_request",
        message: "The request could not be processed.",
      },
    );
  }
}
