import { Module } from "@nestjs/common";
import { APP_GUARD, Reflector } from "@nestjs/core";
import { APP_CONFIG, type AppConfig } from "../shared/config/config";
import { DATABASE, type Database } from "../shared/database/database";
import { EmailService } from "../shared/email/email.service";
import { CheckSession } from "./application/check-session";
import { ConfirmAccount } from "./application/confirm-account";
import {
  ACCOUNTS,
  type Accounts,
  PASSWORD_HASHER,
  type PasswordHasher,
  SESSIONS,
  type Sessions,
  SIGN_UP_ATTEMPTS,
  type SignUpAttempts,
} from "./application/ports";
import { SignUp } from "./application/sign-up";
import { BcryptPasswordHasher } from "./infrastructure/bcrypt-password-hasher";
import { DrizzleAccounts } from "./infrastructure/drizzle-accounts";
import { DrizzleSessions } from "./infrastructure/drizzle-sessions";
import { DrizzleSignUpAttempts } from "./infrastructure/drizzle-sign-up-attempts";
import { ConfirmAccountController } from "./interface/confirm-account.controller";
import { SessionCookie } from "./interface/session-cookie";
import { SessionController } from "./interface/session.controller";
import { SessionGuard } from "./interface/session.guard";
import { SignUpController } from "./interface/sign-up.controller";

@Module({
  controllers: [SignUpController, ConfirmAccountController, SessionController],
  providers: [
    { provide: PASSWORD_HASHER, useClass: BcryptPasswordHasher },
    {
      provide: ACCOUNTS,
      inject: [DATABASE],
      useFactory: (database: Database) => new DrizzleAccounts(database),
    },
    {
      provide: SESSIONS,
      inject: [DATABASE],
      useFactory: (database: Database) => new DrizzleSessions(database),
    },
    {
      provide: SIGN_UP_ATTEMPTS,
      inject: [DATABASE],
      useFactory: (database: Database) => new DrizzleSignUpAttempts(database),
    },
    {
      provide: SignUp,
      inject: [ACCOUNTS, SIGN_UP_ATTEMPTS, PASSWORD_HASHER, EmailService, APP_CONFIG],
      useFactory: (
        accounts: Accounts,
        attempts: SignUpAttempts,
        hasher: PasswordHasher,
        emails: EmailService,
        config: AppConfig,
      ) => new SignUp(accounts, attempts, hasher, emails, config.webUrl),
    },
    {
      provide: ConfirmAccount,
      inject: [ACCOUNTS],
      useFactory: (accounts: Accounts) => new ConfirmAccount(accounts),
    },
    {
      provide: CheckSession,
      inject: [SESSIONS],
      useFactory: (sessions: Sessions) => new CheckSession(sessions),
    },
    {
      provide: SessionCookie,
      inject: [APP_CONFIG],
      useFactory: (config: AppConfig) => new SessionCookie(config),
    },
    {
      // Applies to every endpoint of the API, also outside this module.
      provide: APP_GUARD,
      inject: [Reflector, CheckSession, SessionCookie],
      useFactory: (reflector: Reflector, checkSession: CheckSession, cookie: SessionCookie) =>
        new SessionGuard(reflector, checkSession, cookie),
    },
  ],
})
export class AuthModule {}
