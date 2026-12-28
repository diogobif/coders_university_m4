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
    /** Undefined when the API did not answer. */
    readonly status?: number,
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

async function callApi(path: string, init?: RequestInit): Promise<Response> {
  let response: Response;
  try {
    response = await fetch(`/api/v1${path}`, init);
  } catch {
    throw unreachable();
  }
  if (response.ok) {
    return response;
  }
  // A proxy answers in its own format when the API is down.
  const error = errorSchema.safeParse(await response.json().catch(() => undefined));
  if (!error.success) {
    throw unreachable();
  }
  const { code, message, fields } = error.data;
  throw new ApiError(code, message, response.status, fields);
}

export async function postToApi(path: string, body: object): Promise<void> {
  await callApi(path, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
}

export async function getFromApi<Schema extends z.ZodType>(
  path: string,
  schema: Schema,
): Promise<z.output<Schema>> {
  const response = await callApi(path);
  const body = schema.safeParse(await response.json().catch(() => undefined));
  if (!body.success) {
    throw unreachable();
  }
  return body.data;
}
