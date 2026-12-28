import { FocusedHeading } from "../shared/focused-heading";

export function CheckYourEmail({ email }: { email: string }) {
  return (
    <div className="flex flex-col gap-4">
      <title>Check your email</title>
      <FocusedHeading>Check your email</FocusedHeading>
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
