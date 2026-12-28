import { hashToken } from "../domain/secret-token";
import type { Sessions } from "./ports";

export class SignOut {
  constructor(private readonly sessions: Pick<Sessions, "end">) {}

  async execute(token: string): Promise<void> {
    await this.sessions.end(hashToken(token), "signed_out", new Date());
  }
}
