import type { ReactNode } from "react";
import { FocusedHeading } from "../shared/focused-heading";

interface RejectedLinkProps {
  /** Completes the sentence "Open the link in your email again, or …". */
  otherwise: string;
  /** The button that leads to a new link. */
  children: ReactNode;
}

/** Shown when the link in an email is incomplete, expired, or already used. */
export function RejectedLink({ otherwise, children }: RejectedLinkProps) {
  return (
    <div className="flex flex-col items-start gap-6">
      <title>Link not accepted</title>
      <div className="flex flex-col gap-2">
        <FocusedHeading>This link doesn’t work</FocusedHeading>
        <p className="text-muted-foreground">
          It may be incomplete, expired, or already used. Open the link in your email again, or{" "}
          {otherwise}.
        </p>
      </div>
      {children}
    </div>
  );
}
