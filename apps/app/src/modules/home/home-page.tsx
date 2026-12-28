import { FocusedHeading } from "../shared/focused-heading";

export function HomePage({ firstName }: { firstName: string }) {
  return (
    <div className="flex flex-col gap-4">
      <title>Home</title>
      <FocusedHeading>Welcome, {firstName}</FocusedHeading>
      <p className="text-muted-foreground">You’re signed in.</p>
    </div>
  );
}
