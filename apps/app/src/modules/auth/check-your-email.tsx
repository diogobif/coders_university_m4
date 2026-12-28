import { FocusedHeading } from "../shared/focused-heading";

interface CheckYourEmailProps {
  email: string;
  /** The email is sent only when an account exists, and the page must not say which is true. */
  mayHaveNoAccount?: boolean;
}

export function CheckYourEmail({ email, mayHaveNoAccount = false }: CheckYourEmailProps) {
  const address = <strong className="font-semibold wrap-anywhere">{email}</strong>;
  return (
    <div className="flex flex-col gap-4">
      <title>Check your email</title>
      <FocusedHeading>Check your email</FocusedHeading>
      <p>
        {mayHaveNoAccount ? (
          <>If {address} has an account, we sent it an email.</>
        ) : (
          <>We sent an email to {address}.</>
        )}{" "}
        Follow the instructions in it to continue.
      </p>
      <p className="text-muted-foreground">
        If it doesn’t arrive in a few minutes, check your spam folder.
      </p>
    </div>
  );
}
