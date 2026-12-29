import {
  type DynamicModule,
  Global,
  Inject,
  Logger,
  Module,
  type OnApplicationShutdown,
} from "@nestjs/common";
import { BackgroundTasks } from "./background/background-tasks";
import { APP_CONFIG, type AppConfig } from "./config/config";
import { connectToDatabase, DATABASE, type DatabaseConnection } from "./database/database";
import { createEmailProvider } from "./email/create-email-provider";
import { EMAIL_PROVIDER, type EmailProvider } from "./email/email-provider";
import { EmailService } from "./email/email.service";
import { createStorage } from "./storage/create-storage";
import { StorageService } from "./storage/storage.service";

const CONNECTION = Symbol("CONNECTION");

export interface SharedModuleOptions {
  config: AppConfig;
  /** Replaces the connection to DATABASE_URL, such as with PGlite in tests. */
  connection?: DatabaseConnection;
}

@Global()
@Module({})
export class SharedModule implements OnApplicationShutdown {
  constructor(
    @Inject(CONNECTION) private readonly connection: DatabaseConnection,
    @Inject(BackgroundTasks) private readonly background: BackgroundTasks,
  ) {}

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
        {
          provide: BackgroundTasks,
          useFactory: () => new BackgroundTasks(new Logger("Background")),
        },
        { provide: EMAIL_PROVIDER, useFactory: () => createEmailProvider(config.email) },
        {
          provide: EmailService,
          inject: [EMAIL_PROVIDER],
          useFactory: (provider: EmailProvider) => new EmailService(provider, config.emailFrom),
        },
        { provide: StorageService, useFactory: () => createStorage(config.supabase) },
      ],
      exports: [APP_CONFIG, BackgroundTasks, DATABASE, EmailService, StorageService],
    };
  }

  async onApplicationShutdown(): Promise<void> {
    // New requests are no longer accepted. The remaining work still needs the database.
    await this.background.finish();
    await this.connection.close();
  }
}
