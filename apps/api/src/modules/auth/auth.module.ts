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
  PASSWORD_HASHER,
  type PasswordHasher,
  SESSIONS,
  type Sessions,
} from "./application/ports";
import { ResetPassword } from "./application/reset-password";
import { SignIn } from "./application/sign-in";
import { SignOut } from "./application/sign-out";
import { SignUp } from "./application/sign-up";
import { BcryptPasswordHasher } from "./infrastructure/bcrypt-password-hasher";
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
      provide: ATTEMPTS,
      inject: [DATABASE],
      useFactory: (database: Database) => new DrizzleAttempts(database),
    },
    {
      provide: SignUp,
      inject: [ACCOUNTS, ATTEMPTS, PASSWORD_HASHER, EmailService, APP_CONFIG],
      useFactory: (
        accounts: Accounts,
        attempts: Attempts,
        hasher: PasswordHasher,
        emails: EmailService,
        config: AppConfig,
      ) => new SignUp(accounts, attempts, hasher, emails, config.webUrl),
    },
    {
      provide: SignIn,
      inject: [ACCOUNTS, ATTEMPTS, PASSWORD_HASHER, SESSIONS],
      useFactory: (
        accounts: Accounts,
        attempts: Attempts,
        hasher: PasswordHasher,
        sessions: Sessions,
      ) => new SignIn(accounts, attempts, hasher, sessions),
    },
    {
      provide: SignOut,
      inject: [SESSIONS],
      useFactory: (sessions: Sessions) => new SignOut(sessions),
    },
    {
      provide: ForgotPassword,
      inject: [ACCOUNTS, ATTEMPTS, EmailService, BackgroundTasks, APP_CONFIG],
      useFactory: (
        accounts: Accounts,
        attempts: Attempts,
        emails: EmailService,
        background: BackgroundTasks,
        config: AppConfig,
      ) => new ForgotPassword(accounts, attempts, emails, background, config.webUrl),
    },
    {
      provide: ResetPassword,
      inject: [ACCOUNTS, PASSWORD_HASHER],
      useFactory: (accounts: Accounts, hasher: PasswordHasher) =>
        new ResetPassword(accounts, hasher),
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
