import { z } from "zod";

const errorSchema = z.object({
  code: z.string(),
  message: z.string(),
  fields: z.record(z.string(), z.string()).optional(),
});

/** Its message can be shown to the user. */
export class ApiError extends Error {
  override name = "ApiError";

  constructor(
    readonly code: string,
    message: string,
    readonly fields: Record<string, string> = {},
  ) {
    super(message);
  }
}

function unreachable(): ApiError {
  return new ApiError(
    "unreachable",
    "We couldn’t reach the server. Check your connection and try again.",
  );
}

export async function postToApi(path: string, body: object): Promise<void> {
  let response: Response;
  try {
    response = await fetch(`/api/v1${path}`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    });
  } catch {
    throw unreachable();
  }
  if (response.ok) {
    return;
  }
  // A proxy answers in its own format when the API is down.
  const error = errorSchema.safeParse(await response.json().catch(() => undefined));
  if (!error.success) {
    throw unreachable();
  }
  throw new ApiError(error.data.code, error.data.message, error.data.fields);
}
