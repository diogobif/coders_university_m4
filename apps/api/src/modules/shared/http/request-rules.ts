import type { IncomingMessage, ServerResponse } from "node:http";
import { HttpStatus } from "@nestjs/common";
import { ApiError } from "./api-error";

type Next = (error?: unknown) => void;

const readOnlyMethods = new Set(["GET", "HEAD", "OPTIONS"]);

/** Protects against CSRF: browsers say where a request comes from, and a page cannot change it. */
function comesFromWebApp({ headers }: IncomingMessage, webOrigin: string): boolean {
  if (headers.origin !== undefined) {
    return headers.origin === webOrigin;
  }
  const site = headers["sec-fetch-site"];
  // Tools that are not browsers send neither header.
  return site === undefined || site === "same-origin" || site === "none";
}

/** Refuses requests that change data when they come from another site. */
export function refuseOtherSites(webUrl: string) {
  const webOrigin = new URL(webUrl).origin;
  return (request: IncomingMessage, _response: ServerResponse, next: Next): void => {
    if (readOnlyMethods.has(request.method ?? "") || comesFromWebApp(request, webOrigin)) {
      next();
      return;
    }
    next(
      new ApiError(HttpStatus.FORBIDDEN, {
        code: "origin_not_allowed",
        message: "This request came from another site.",
      }),
    );
  };
}

/** Responses can be personal, so browsers and proxies must not keep them. */
export function preventCaching(_request: IncomingMessage, response: ServerResponse, next: Next) {
  response.setHeader("Cache-Control", "no-store");
  next();
}
