/** Messages that other pages can show on the sign-in page, through `?notice=`. */
export const signInNotices = {
  "signed-out-elsewhere":
    "You were signed out because someone signed in to your account on another device or browser.",
};

export type SignInNotice = keyof typeof signInNotices;

/** Only known values, so that a link cannot put its own text on the page. */
export function parseSignInNotice(value: unknown): SignInNotice | undefined {
  return typeof value === "string" && Object.hasOwn(signInNotices, value)
    ? (value as SignInNotice)
    : undefined;
}
