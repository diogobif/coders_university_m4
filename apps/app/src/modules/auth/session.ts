import { queryOptions } from "@tanstack/react-query";
import { z } from "zod";
import { ApiError, getFromApi } from "../shared/api";

const sessionSchema = z.object({
  user: z.object({ firstName: z.string(), lastName: z.string(), email: z.string() }),
});

export type SessionUser = z.infer<typeof sessionSchema>["user"];

/** The signed-in user, or null for a visitor. Fetching it also keeps the session active. */
export const sessionQuery = queryOptions({
  queryKey: ["session"],
  queryFn: async (): Promise<SessionUser | null> => {
    try {
      return (await getFromApi("/auth/session", sessionSchema)).user;
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) {
        return null;
      }
      throw error;
    }
  },
});
