import {
  type DynamicModule,
  Global,
  Inject,
  Logger,
  Module,
  type OnApplicationShutdown,
} from "@nestjs/common";
import { APP_CONFIG, type AppConfig } from "./config/config";
import { connectToDatabase, DATABASE, type DatabaseConnection } from "./database/database";
import { createEmailProvider } from "./email/create-email-provider";
import { EMAIL_PROVIDER, type EmailProvider } from "./email/email-provider";
import { EmailService } from "./email/email.service";

const CONNECTION = Symbol("CONNECTION");

export interface SharedModuleOptions {
  config: AppConfig;
  /** Replaces the connection to DATABASE_URL, such as with PGlite in tests. */
  connection?: DatabaseConnection;
}

@Global()
@Module({})
export class SharedModule implements OnApplicationShutdown {
  constructor(@Inject(CONNECTION) private readonly connection: DatabaseConnection) {}

  static forRoot({ config, connection }: SharedModuleOptions): DynamicModule {
    const logger = new Logger("Database");
    return {
      module: SharedModule,
      providers: [
        { provide: APP_CONFIG, useValue: config },
        {
          provide: CONNECTION,
          useFactory: () =>
            connection ??
            connectToDatabase(config.databaseUrl, () => {
              logger.warn("An idle database connection was closed");
            }),
        },
        {
          provide: DATABASE,
          inject: [CONNECTION],
          useFactory: ({ database }: DatabaseConnection) => database,
        },
        { provide: EMAIL_PROVIDER, useFactory: () => createEmailProvider(config.email) },
        {
          provide: EmailService,
          inject: [EMAIL_PROVIDER],
          useFactory: (provider: EmailProvider) => new EmailService(provider, config.emailFrom),
        },
      ],
      exports: [APP_CONFIG, DATABASE, EmailService],
    };
  }

  async onApplicationShutdown(): Promise<void> {
    await this.connection.close();
  }
}
