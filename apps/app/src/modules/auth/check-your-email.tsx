import { useEffect, useRef } from "react";

export function CheckYourEmail({ email }: { email: string }) {
  const heading = useRef<HTMLHeadingElement>(null);

  // The form is gone, so move focus here. Screen readers then announce the result.
  useEffect(() => heading.current?.focus(), []);

  return (
    <div className="flex flex-col gap-4">
      <title>Check your email</title>
      <h1
        ref={heading}
        tabIndex={-1}
        className="text-3xl font-semibold tracking-tight text-balance outline-none"
      >
        Check your email
      </h1>
      <p>
        We sent an email to <strong className="font-semibold wrap-anywhere">{email}</strong>. Follow
        the instructions in it to continue.
      </p>
      <p className="text-muted-foreground">
        If it doesn’t arrive in a few minutes, check your spam folder.
      </p>
    </div>
  );
}
