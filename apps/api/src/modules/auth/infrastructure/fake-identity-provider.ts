import { randomBytes, randomUUID } from "node:crypto";
import { AuthUnavailableError } from "../../shared/http/auth-unavailable.error";
import type { ConfirmationToken, IdentityProvider, PasswordCheck } from "../application/ports";

const TOKEN_LIFETIME_MS = 60 * 60 * 1000;

interface StoredToken {
  value: string;
  createdAt: number;
}

interface Account {
  id: string;
  email: string;
  password: string;
  isConfirmed: boolean;
  confirmation?: StoredToken | undefined;
  recovery?: StoredToken | undefined;
}

export type NewAccount = Pick<Account, "email" | "password"> &
  Partial<Pick<Account, "id" | "isConfirmed">>;

/** Behaves like Supabase Auth, but keeps accounts in memory. Used only when APP_ENV is "test". */
export class FakeIdentityProvider implements IdentityProvider {
  private accounts: Account[] = [];
  private isDown = false;

  async createAccount(email: string, password: string): Promise<string | undefined> {
    this.requireUp();
    return this.find(email) ? undefined : this.add({ email, password, isConfirmed: false });
  }

  async createConfirmationToken(email: string): Promise<ConfirmationToken | undefined> {
    this.requireUp();
    const account = this.find(email);
    if (!account || account.isConfirmed) {
      return undefined;
    }
    account.confirmation = createToken();
    return { userId: account.id, token: account.confirmation.value };
  }

  async createResetToken(email: string): Promise<string | undefined> {
    this.requireUp();
    const account = this.find(email);
    if (!account) {
      return undefined;
    }
    account.recovery = createToken();
    return account.recovery.value;
  }

  async useConfirmationToken(token: string): Promise<string | undefined> {
    this.requireUp();
    const account = this.accounts.find(({ confirmation }) => isUsable(confirmation, token));
    if (account) {
      account.confirmation = undefined;
      account.isConfirmed = true;
    }
    return account?.id;
  }

  async isResetTokenUsable(token: string, now: Date): Promise<boolean> {
    return this.accounts.some(({ recovery }) => isUsable(recovery, token, now.getTime()));
  }

  async useResetToken(token: string): Promise<string | undefined> {
    this.requireUp();
    const account = this.accounts.find(({ recovery }) => isUsable(recovery, token));
    if (account) {
      account.recovery = undefined;
    }
    return account?.id;
  }

  async setPassword(userId: string, password: string): Promise<void> {
    this.requireUp();
    const account = this.accounts.find(({ id }) => id === userId);
    if (!account) {
      throw new AuthUnavailableError("The fake identity provider has no such account");
    }
    // Like Supabase, stops the links that were sent earlier.
    Object.assign(account, { password, confirmation: undefined, recovery: undefined });
  }

  async checkPassword(email: string, password: string): Promise<PasswordCheck> {
    this.requireUp();
    const account = this.find(email);
    if (account?.password !== password) {
      return "wrong";
    }
    return account.isConfirmed ? "correct" : "not_confirmed";
  }

  /** Adds a confirmed account and returns its id. */
  add({ id = randomUUID(), isConfirmed = true, ...account }: NewAccount): string {
    this.accounts.push({ id, isConfirmed, ...account });
    return id;
  }

  find(email: string): Account | undefined {
    return this.accounts.find((account) => account.email === email);
  }

  /** Pretends that every link was sent more than an hour ago. */
  expireTokens(): void {
    for (const { confirmation, recovery } of this.accounts) {
      for (const token of [confirmation, recovery]) {
        if (token) {
          token.createdAt -= TOKEN_LIFETIME_MS + 1000;
        }
      }
    }
  }

  setDown(isDown: boolean): void {
    this.isDown = isDown;
  }

  reset(): void {
    this.accounts = [];
    this.isDown = false;
  }

  private requireUp(): void {
    if (this.isDown) {
      throw new AuthUnavailableError("The fake identity provider was told to fail");
    }
  }
}

function createToken(): StoredToken {
  // As long as the tokens of Supabase.
  return { value: randomBytes(28).toString("hex"), createdAt: Date.now() };
}

function isUsable(stored: StoredToken | undefined, token: string, now = Date.now()): boolean {
  return stored?.value === token && now - stored.createdAt < TOKEN_LIFETIME_MS;
}
