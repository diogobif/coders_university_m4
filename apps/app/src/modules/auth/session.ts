import { queryOptions } from "@tanstack/react-query";
import { z } from "zod";
import { ApiError, getFromApi } from "../shared/api";

const sessionSchema = z.object({
  user: z.object({ firstName: z.string(), lastName: z.string(), email: z.string() }),
});

export type SessionUser = z.infer<typeof sessionSchema>["user"];

export interface SessionState {
  /** Null for a visitor. */
  user: SessionUser | null;
  /** Whether a sign-in on another device ended the session. The API says so only once. */
  wasReplaced: boolean;
}

/** Whether a private request was refused because the user has no active session. */
export function isSignedOutError(error: unknown): error is ApiError {
  return (
    error instanceof ApiError &&
    (error.code === "not_signed_in" || error.code === "session_replaced")
  );
}

export function wasReplaced(error: ApiError): boolean {
  return error.code === "session_replaced";
}

/** Who is signed in. Fetching it also keeps the session active. */
export const sessionQuery = queryOptions({
  queryKey: ["session"],
  queryFn: async (): Promise<SessionState> => {
    try {
      const { user } = await getFromApi("/auth/session", sessionSchema);
      return { user, wasReplaced: false };
    } catch (error) {
      if (isSignedOutError(error)) {
        return { user: null, wasReplaced: wasReplaced(error) };
      }
      throw error;
    }
  },
});
