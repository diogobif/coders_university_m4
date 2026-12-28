import { compare, hash } from "bcrypt";
import type { PasswordHasher } from "../application/ports";
import { MAX_PASSWORD_BYTES } from "../domain/password";

const COST = 12;
/** The hash of a random password that nobody knows, with the same cost as real ones. */
const UNKNOWN_PASSWORD_HASH = "$2b$12$88WnTTJ0qL/GVs6sXotko.EfgMHPZ./tu3cjSZh.6dTZzxv11JycC";

export class BcryptPasswordHasher implements PasswordHasher {
  hash(password: string): Promise<string> {
    return hash(password, COST);
  }

  async matches(password: string, passwordHash = UNKNOWN_PASSWORD_HASH): Promise<boolean> {
    const isMatch = await compare(password, passwordHash);
    // bcrypt would ignore the rest of a longer password.
    return isMatch && Buffer.byteLength(password) <= MAX_PASSWORD_BYTES;
  }
}
