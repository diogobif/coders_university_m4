import "reflect-metadata";
import { existsSync } from "node:fs";
import path from "node:path";
import { Logger } from "@nestjs/common";
import { NestFactory } from "@nestjs/core";
import type { NestExpressApplication } from "@nestjs/platform-express";
import { AppModule } from "./app.module";
import { configureApp } from "./configure-app";
import { type AppConfig, loadConfig } from "./modules/shared/config/config";

function readConfig(): AppConfig | undefined {
  const envFile = path.resolve(__dirname, "../../../.env");
  if (existsSync(envFile)) {
    process.loadEnvFile(envFile);
  }
  try {
    return loadConfig(process.env);
  } catch (error) {
    new Logger("Config").error(error instanceof Error ? error.message : "Invalid configuration");
    return undefined;
  }
}

async function bootstrap(): Promise<void> {
  const config = readConfig();
  if (!config) {
    process.exitCode = 1;
    return;
  }
  const app = await NestFactory.create<NestExpressApplication>(AppModule.forRoot({ config }));
  configureApp(app, config);
  await app.listen(config.port);
}

void bootstrap();
