export type AttemptKind = "sign_up" | "sign_in" | "forgot_password";

export interface AttemptLimits {
  perEmail: number;
  perIpAddress: number;
  windowMinutes: number;
}

export const attemptLimits: Record<AttemptKind, AttemptLimits> = {
  sign_up: { perEmail: 3, perIpAddress: 10, windowMinutes: 60 },
  // Only failures count, because a correct password removes the attempt.
  sign_in: { perEmail: 5, perIpAddress: 20, windowMinutes: 15 },
  forgot_password: { perEmail: 3, perIpAddress: 10, windowMinutes: 60 },
};
