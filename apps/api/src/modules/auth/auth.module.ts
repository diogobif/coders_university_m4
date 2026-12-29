import { Module } from "@nestjs/common";
import { APP_GUARD, Reflector } from "@nestjs/core";
import { BackgroundTasks } from "../shared/background/background-tasks";
import { APP_CONFIG, type AppConfig } from "../shared/config/config";
import { DATABASE, type Database } from "../shared/database/database";
import { EmailService } from "../shared/email/email.service";
import { CheckSession } from "./application/check-session";
import { ConfirmAccount } from "./application/confirm-account";
import { ForgotPassword } from "./application/forgot-password";
import {
  ACCOUNTS,
  type Accounts,
  ATTEMPTS,
  type Attempts,
  IDENTITY_PROVIDER,
  type IdentityProvider,
  SESSIONS,
  type Sessions,
} from "./application/ports";
import { ResetPassword } from "./application/reset-password";
import { SignIn } from "./application/sign-in";
import { SignOut } from "./application/sign-out";
import { SignUp } from "./application/sign-up";
import { createIdentityProvider } from "./infrastructure/create-identity-provider";
import { DrizzleAccounts } from "./infrastructure/drizzle-accounts";
import { DrizzleAttempts } from "./infrastructure/drizzle-attempts";
import { DrizzleSessions } from "./infrastructure/drizzle-sessions";
import { ConfirmAccountController } from "./interface/confirm-account.controller";
import { ForgotPasswordController } from "./interface/forgot-password.controller";
import { ResetPasswordController } from "./interface/reset-password.controller";
import { SessionCookie } from "./interface/session-cookie";
import { SessionController } from "./interface/session.controller";
import { SessionGuard } from "./interface/session.guard";
import { SignInController } from "./interface/sign-in.controller";
import { SignOutController } from "./interface/sign-out.controller";
import { SignUpController } from "./interface/sign-up.controller";

@Module({
  controllers: [
    SignUpController,
    ConfirmAccountController,
    SignInController,
    SignOutController,
    ForgotPasswordController,
    ResetPasswordController,
    SessionController,
  ],
  providers: [
    {
      provide: IDENTITY_PROVIDER,
      inject: [APP_CONFIG, DATABASE, BackgroundTasks],
      useFactory: (config: AppConfig, database: Database, background: BackgroundTasks) =>
        createIdentityProvider(config.supabase, database, background),
    },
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
      provide: ATTEMPTS,
      inject: [DATABASE],
      useFactory: (database: Database) => new DrizzleAttempts(database),
    },
    {
      provide: SignUp,
      inject: [ACCOUNTS, ATTEMPTS, IDENTITY_PROVIDER, EmailService, APP_CONFIG],
      useFactory: (
        accounts: Accounts,
        attempts: Attempts,
        identity: IdentityProvider,
        emails: EmailService,
        config: AppConfig,
      ) => new SignUp(accounts, attempts, identity, emails, config.webUrl),
    },
    {
      provide: SignIn,
      inject: [ACCOUNTS, ATTEMPTS, IDENTITY_PROVIDER, SESSIONS],
      useFactory: (
        accounts: Accounts,
        attempts: Attempts,
        identity: IdentityProvider,
        sessions: Sessions,
      ) => new SignIn(accounts, attempts, identity, sessions),
    },
    {
      provide: SignOut,
      inject: [SESSIONS],
      useFactory: (sessions: Sessions) => new SignOut(sessions),
    },
    {
      provide: ForgotPassword,
      inject: [ACCOUNTS, ATTEMPTS, IDENTITY_PROVIDER, EmailService, BackgroundTasks, APP_CONFIG],
      useFactory: (
        accounts: Accounts,
        attempts: Attempts,
        identity: IdentityProvider,
        emails: EmailService,
        background: BackgroundTasks,
        config: AppConfig,
      ) => new ForgotPassword(accounts, attempts, identity, emails, background, config.webUrl),
    },
    {
      provide: ResetPassword,
      inject: [ACCOUNTS, IDENTITY_PROVIDER],
      useFactory: (accounts: Accounts, identity: IdentityProvider) =>
        new ResetPassword(accounts, identity),
    },
    {
      provide: ConfirmAccount,
      inject: [IDENTITY_PROVIDER, SESSIONS],
      useFactory: (identity: IdentityProvider, sessions: Sessions) =>
        new ConfirmAccount(identity, sessions),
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
