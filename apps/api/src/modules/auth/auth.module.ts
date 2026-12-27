import { Module } from "@nestjs/common";
import { APP_CONFIG, type AppConfig } from "../shared/config/config";
import { DATABASE, type Database } from "../shared/database/database";
import { EmailService } from "../shared/email/email.service";
import {
  ACCOUNTS,
  type Accounts,
  PASSWORD_HASHER,
  type PasswordHasher,
  SIGN_UP_ATTEMPTS,
  type SignUpAttempts,
} from "./application/ports";
import { SignUp } from "./application/sign-up";
import { BcryptPasswordHasher } from "./infrastructure/bcrypt-password-hasher";
import { DrizzleAccounts } from "./infrastructure/drizzle-accounts";
import { DrizzleSignUpAttempts } from "./infrastructure/drizzle-sign-up-attempts";
import { SignUpController } from "./interface/sign-up.controller";

@Module({
  controllers: [SignUpController],
  providers: [
    { provide: PASSWORD_HASHER, useClass: BcryptPasswordHasher },
    {
      provide: ACCOUNTS,
      inject: [DATABASE],
      useFactory: (database: Database) => new DrizzleAccounts(database),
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
  ],
})
export class AuthModule {}
