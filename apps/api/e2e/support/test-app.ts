import "reflect-metadata";
import type { Server } from "node:http";
import type { NestExpressApplication } from "@nestjs/platform-express";
import { NestFactory } from "@nestjs/core";
import { AppModule } from "../../src/app.module";
import { configureApp } from "../../src/configure-app";
import { loadConfig } from "../../src/modules/shared/config/config";
import type { Database } from "../../src/modules/shared/database/database";
import { EMAIL_PROVIDER } from "../../src/modules/shared/email/email-provider";
import type { FakeEmailProvider } from "../../src/modules/shared/email/fake-email-provider";
import { createTestDatabase } from "./test-database";

export interface TestApp {
  app: NestExpressApplication;
  server: Server;
  database: Database;
  emails: FakeEmailProvider;
  close: () => Promise<void>;
}

export async function startTestApp(): Promise<TestApp> {
  const connection = await createTestDatabase();
  const config = loadConfig({
    APP_ENV: "test",
    WEB_URL: "http://web.test",
    DATABASE_URL: "postgresql://unused.test/unused",
    EMAIL_FROM: "no-reply@web.test",
    TRUST_PROXY_HOPS: "1",
  });
  const app = await NestFactory.create<NestExpressApplication>(
    AppModule.forRoot({ config, connection }),
    { logger: false },
  );
  configureApp(app, config);
  await app.init();
  return {
    app,
    server: app.getHttpServer() as Server,
    database: connection.database,
    emails: app.get<FakeEmailProvider>(EMAIL_PROVIDER),
    close: () => app.close(),
  };
}
