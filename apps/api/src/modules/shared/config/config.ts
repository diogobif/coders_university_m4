import { z } from "zod";

export const APP_CONFIG = Symbol("APP_CONFIG");

const required = z.string().min(1);

const common = {
  PORT: z.coerce.number().int().min(1).max(65_535).default(4000),
  WEB_URL: z.url({ protocol: /^https?$/ }),
  DATABASE_URL: z.url({ protocol: /^postgres(ql)?$/ }),
  EMAIL_FROM: z.email(),
  TRUST_PROXY_HOPS: z.coerce.number().int().min(0).default(0),
};

const supabase = {
  SUPABASE_URL: z.url({ protocol: /^https?$/ }),
  SUPABASE_SECRET_KEY: required,
};

const environmentSchema = z.discriminatedUnion("APP_ENV", [
  z.object({
    APP_ENV: z.literal("production"),
    ...common,
    ...supabase,
    RESEND_API_KEY: required,
  }),
  z.object({
    APP_ENV: z.literal("development"),
    ...common,
    ...supabase,
    MAILTRAP_API_TOKEN: required,
    MAILTRAP_INBOX_ID: z.string().regex(/^\d+$/),
  }),
  z.object({ APP_ENV: z.literal("test"), ...common }),
]);

export type EmailSettings =
  | { provider: "resend"; apiKey: string }
  | { provider: "mailtrap"; apiToken: string; inboxId: string }
  | { provider: "fake" };

export type SupabaseSettings =
  | { provider: "supabase"; url: string; secretKey: string }
  | { provider: "fake" };

export interface AppConfig {
  appEnv: "production" | "development" | "test";
  port: number;
  webUrl: string;
  databaseUrl: string;
  emailFrom: string;
  trustProxyHops: number;
  email: EmailSettings;
  supabase: SupabaseSettings;
}

type Environment = z.infer<typeof environmentSchema>;

function emailSettings(environment: Environment): EmailSettings {
  switch (environment.APP_ENV) {
    case "production":
      return { provider: "resend", apiKey: environment.RESEND_API_KEY };
    case "development":
      return {
        provider: "mailtrap",
        apiToken: environment.MAILTRAP_API_TOKEN,
        inboxId: environment.MAILTRAP_INBOX_ID,
      };
    case "test":
      return { provider: "fake" };
  }
}

function supabaseSettings(environment: Environment): SupabaseSettings {
  if (environment.APP_ENV === "test") {
    return { provider: "fake" };
  }
  return {
    provider: "supabase",
    url: withoutTrailingSlash(environment.SUPABASE_URL),
    secretKey: environment.SUPABASE_SECRET_KEY,
  };
}

function withoutTrailingSlash(url: string): string {
  return url.replace(/\/+$/, "");
}

export function loadConfig(source: Record<string, string | undefined>): AppConfig {
  // An empty line in a .env file means "not set".
  const values = Object.fromEntries(Object.entries(source).filter(([, value]) => value !== ""));
  const result = environmentSchema.safeParse(values);

  if (!result.success) {
    // Names only: the values can be secrets.
    const names = [...new Set(result.error.issues.map((issue) => issue.path.join(".")))];
    throw new Error(`Missing or invalid environment variables: ${names.join(", ")}`);
  }

  const environment = result.data;
  return {
    appEnv: environment.APP_ENV,
    port: environment.PORT,
    webUrl: withoutTrailingSlash(environment.WEB_URL),
    databaseUrl: environment.DATABASE_URL,
    emailFrom: environment.EMAIL_FROM,
    trustProxyHops: environment.TRUST_PROXY_HOPS,
    email: emailSettings(environment),
    supabase: supabaseSettings(environment),
  };
}
