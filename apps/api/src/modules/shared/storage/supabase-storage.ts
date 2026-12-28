import { z } from "zod";
import { StorageService, StorageUnavailableError, type StoredObject } from "./storage.service";

/** Defined in `supabase/config.jsonc`. */
const BUCKET = "user-files";

const uploadAnswer = z.object({ url: z.string().startsWith("/") });
const downloadAnswer = z.object({ signedURL: z.string().startsWith("/") });
const infoAnswer = z.object({ size: z.number(), content_type: z.string() });
const missingAnswer = z.object({ code: z.literal("NoSuchKey") });

export interface SupabaseStorageOptions {
  url: string;
  secretKey: string;
  request: typeof fetch;
  timeoutMs: number;
}

interface Call {
  method?: "POST" | "DELETE";
  body?: object;
  headers?: Record<string, string>;
}

export class SupabaseStorage extends StorageService {
  private readonly baseUrl: string;

  constructor(private readonly options: SupabaseStorageOptions) {
    super();
    this.baseUrl = `${options.url}/storage/v1`;
  }

  async createUploadUrl(path: string): Promise<string> {
    const answer = await this.call(`/object/upload/sign/${BUCKET}/${path}`, {
      method: "POST",
      body: {},
    });
    return this.baseUrl + this.read(uploadAnswer, answer).url;
  }

  async createDownloadUrl(path: string, name: string, seconds: number): Promise<string> {
    const answer = await this.call(`/object/sign/${BUCKET}/${path}`, {
      method: "POST",
      body: { expiresIn: seconds },
    });
    const { signedURL } = this.read(downloadAnswer, answer);
    return `${this.baseUrl}${signedURL}&download=${encodeURIComponent(name)}`;
  }

  async inspect(path: string, beginningBytes: number): Promise<StoredObject | undefined> {
    const info = await this.call(`/object/info/${BUCKET}/${path}`);
    if (info.status >= 400 && missingAnswer.safeParse(parseJson(info.body)).success) {
      return undefined;
    }
    const { size, content_type } = this.read(infoAnswer, info);
    const type = content_type.split(";")[0]!.trim();
    if (size === 0) {
      return { size, type, beginning: new Uint8Array() };
    }
    const beginning = await this.call(`/object/authenticated/${BUCKET}/${path}`, {
      headers: { range: `bytes=0-${beginningBytes - 1}` },
    });
    this.requireSuccess(beginning);
    return { size, type, beginning: beginning.body };
  }

  async delete(path: string): Promise<void> {
    this.requireSuccess(
      await this.call(`/object/${BUCKET}`, { method: "DELETE", body: { prefixes: [path] } }),
    );
  }

  private async call(address: string, { method, body, headers }: Call = {}): Promise<Answer> {
    const { secretKey, request, timeoutMs } = this.options;
    try {
      const response = await request(this.baseUrl + address, {
        method: method ?? "GET",
        headers: {
          apikey: secretKey,
          ...(body && { "content-type": "application/json" }),
          ...headers,
        },
        ...(body && { body: JSON.stringify(body) }),
        signal: AbortSignal.timeout(timeoutMs),
      });
      return {
        status: response.status,
        body: new Uint8Array(await response.arrayBuffer()),
      };
    } catch (error) {
      const reason = error instanceof Error ? error.name : "unknown error";
      throw new StorageUnavailableError(`Supabase Storage could not be reached (${reason})`);
    }
  }

  private requireSuccess({ status }: Answer): void {
    if (status < 200 || status > 299) {
      throw new StorageUnavailableError(`Supabase Storage answered with status ${status}`);
    }
  }

  private read<Schema extends z.ZodType>(schema: Schema, answer: Answer): z.output<Schema> {
    this.requireSuccess(answer);
    const result = schema.safeParse(parseJson(answer.body));
    if (!result.success) {
      throw new StorageUnavailableError("Supabase Storage sent an unexpected answer");
    }
    return result.data;
  }
}

interface Answer {
  status: number;
  body: Uint8Array;
}

function parseJson(body: Uint8Array): unknown {
  try {
    return JSON.parse(new TextDecoder().decode(body));
  } catch {
    return undefined;
  }
}
