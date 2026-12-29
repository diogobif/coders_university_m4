/**
 * The service that keeps the accounts did not do what was asked. The message goes in the log, so it
 * must not contain an email address, a password, a token, or a key.
 */
export class AuthUnavailableError extends Error {
  override name = "AuthUnavailableError";
}
