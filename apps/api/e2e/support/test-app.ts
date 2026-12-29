import "reflect-metadata";
import type { Server } from "node:http";
import type { LoggerService, Type } from "@nestjs/common";
import { NestFactory } from "@nestjs/core";
import type { NestExpressApplication } from "@nestjs/platform-express";
import { AppModule } from "../../src/app.module";
import { configureApp } from "../../src/configure-app";
import { IDENTITY_PROVIDER } from "../../src/modules/auth/application/ports";
import type { FakeIdentityProvider } from "../../src/modules/auth/infrastructure/fake-identity-provider";
import { type AppConfig, loadConfig } from "../../src/modules/shared/config/config";
import { BackgroundTasks } from "../../src/modules/shared/background/background-tasks";
import type { Database } from "../../src/modules/shared/database/database";
import { EMAIL_PROVIDER } from "../../src/modules/shared/email/email-provider";
import type { FakeEmailProvider } from "../../src/modules/shared/email/fake-email-provider";
import type { FakeStorage } from "../../src/modules/shared/storage/fake-storage";
import { StorageService } from "../../src/modules/shared/storage/storage.service";
import { createTestDatabase } from "./test-database";

export interface TestApp {
  app: NestExpressApplication;
  server: Server;
  database: Database;
  emails: FakeEmailProvider;
  storage: FakeStorage;
  identity: FakeIdentityProvider;
  /** Waits for work that continues after a response, such as sending an email. */
  finishBackgroundTasks: () => Promise<void>;
  close: () => Promise<void>;
}

export interface TestAppOptions {
  /** Added to the test environment variables, or replacing them. */
  environment?: Record<string, string>;
  logger?: LoggerService;
  extraModules?: Type[];
}

export async function startTestApp({
  environment,
  logger,
  extraModules = [],
}: TestAppOptions = {}): Promise<TestApp> {
  const connection = await createTestDatabase();
  const settings = loadConfig({
    APP_ENV: "test",
    WEB_URL: "http://web.test",
    DATABASE_URL: "postgresql://unused.test/unused",
    EMAIL_FROM: "no-reply@web.test",
    TRUST_PROXY_HOPS: "1",
    ...environment,
  });
  // Also with the settings of production, tests never call Supabase.
  const config: AppConfig = { ...settings, supabase: { provider: "fake" } };
  const { imports = [], ...appModule } = AppModule.forRoot({ config, connection });
  const app = await NestFactory.create<NestExpressApplication>(
    { ...appModule, imports: [...imports, ...extraModules] },
    { logger: logger ?? false },
  );
  configureApp(app, config);
  await app.init();
  return {
    app,
    server: app.getHttpServer() as Server,
    database: connection.database,
    emails: app.get<FakeEmailProvider>(EMAIL_PROVIDER),
    storage: app.get<FakeStorage>(StorageService),
    identity: app.get<FakeIdentityProvider>(IDENTITY_PROVIDER, { strict: false }),
    finishBackgroundTasks: () => app.get(BackgroundTasks).finish(),
    close: () => app.close(),
  };
}
