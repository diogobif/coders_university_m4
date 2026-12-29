const MIN_CHARACTERS = 8;
/** Supabase ignores everything after 72 bytes. */
export const MAX_PASSWORD_BYTES = 72;

export type PasswordProblem = "too_short" | "too_long" | "no_letter" | "no_number";

export function passwordProblem(password: string): PasswordProblem | undefined {
  if ([...password].length < MIN_CHARACTERS) {
    return "too_short";
  }
  if (new TextEncoder().encode(password).length > MAX_PASSWORD_BYTES) {
    return "too_long";
  }
  if (!/\p{L}/u.test(password)) {
    return "no_letter";
  }
  return /\d/.test(password) ? undefined : "no_number";
}
