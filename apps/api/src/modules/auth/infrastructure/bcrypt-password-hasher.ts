import { hash } from "bcrypt";
import type { PasswordHasher } from "../application/ports";

const COST = 12;

export class BcryptPasswordHasher implements PasswordHasher {
  hash(password: string): Promise<string> {
    return hash(password, COST);
  }
}
