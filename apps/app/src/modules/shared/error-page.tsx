import { type ErrorComponentProps, useRouter } from "@tanstack/react-router";
import { useCallback, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { ApiError } from "./api";
import { FocusedHeading } from "./focused-heading";

export function ErrorPage({ error }: ErrorComponentProps) {
  const router = useRouter();
  const [isRetrying, startRetry] = useTransition();
  const retry = useCallback(() => startRetry(() => router.invalidate()), [router]);

  return (
    <div className="flex flex-col items-start gap-6">
      <title>Page not loaded</title>
      <div className="flex flex-col gap-2">
        <FocusedHeading>We couldn’t load this page</FocusedHeading>
        <p className="text-muted-foreground">
          {error instanceof ApiError ? error.message : "Something went wrong. Try again."}
        </p>
      </div>
      <Button size="lg" disabled={isRetrying} onClick={retry}>
        Try again
      </Button>
    </div>
  );
}
