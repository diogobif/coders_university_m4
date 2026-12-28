import { useMutation } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { CircleAlertIcon } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { ApiError, postToApi } from "../shared/api";
import { FocusedHeading } from "../shared/focused-heading";

interface ConfirmAccountPageProps {
  token: string | undefined;
  /** Called once the token is kept in memory. */
  removeTokenFromAddress: () => void;
  onConfirmed: () => Promise<void>;
}

export function ConfirmAccountPage({
  token: tokenInAddress,
  removeTokenFromAddress,
  onConfirmed,
}: ConfirmAccountPageProps) {
  const [token] = useState(tokenInAddress);
  useEffect(() => {
    if (tokenInAddress !== undefined) {
      removeTokenFromAddress();
    }
  }, [tokenInAddress, removeTokenFromAddress]);

  const confirm = useMutation({
    mutationFn: () => postToApi("/auth/confirm-account", { token }),
    // Waits for the next page, so that the button stays busy until then.
    onSuccess: onConfirmed,
  });
  const { mutate } = confirm;
  const send = useCallback(() => mutate(), [mutate]);

  if (
    token === undefined ||
    (confirm.error instanceof ApiError && confirm.error.code === "invalid_link")
  ) {
    return <RejectedLink />;
  }

  return (
    <div className="flex flex-col items-start gap-6">
      <title>Confirm your account</title>
      <div className="flex flex-col gap-2">
        <h1 className="text-3xl font-semibold tracking-tight text-balance">Confirm your account</h1>
        <p className="text-muted-foreground">Press the button to confirm it and sign in.</p>
      </div>
      {confirm.error ? (
        <Alert variant="destructive">
          <CircleAlertIcon aria-hidden="true" />
          <AlertDescription>{confirm.error.message}</AlertDescription>
        </Alert>
      ) : null}
      <Button size="lg" disabled={confirm.isPending} onClick={send}>
        {confirm.isPending ? (
          <>
            <Spinner data-icon="inline-start" aria-hidden="true" />
            Confirming your account…
          </>
        ) : (
          "Confirm my account"
        )}
      </Button>
    </div>
  );
}

function RejectedLink() {
  return (
    <div className="flex flex-col items-start gap-6">
      <title>Link not accepted</title>
      <div className="flex flex-col gap-2">
        <FocusedHeading>This link doesn’t work</FocusedHeading>
        <p className="text-muted-foreground">
          It may be incomplete, expired, or already used. Open the link in your email again, or sign
          up again to get a new one.
        </p>
      </div>
      <Button asChild size="lg">
        <Link to="/auth/sign-up">Sign up again</Link>
      </Button>
    </div>
  );
}
