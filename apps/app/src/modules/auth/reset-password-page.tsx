import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { useCallback, useState } from "react";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { ApiError, postToApi } from "../shared/api";
import { FocusedHeading } from "../shared/focused-heading";
import { useLinkToken } from "./link-token";
import { NewPasswordForm } from "./new-password-form";
import { RejectedLink } from "./rejected-link";

interface ResetPasswordPageProps {
  token: string | undefined;
  /** Called once the token is kept in memory. */
  removeTokenFromAddress: () => void;
  onPasswordChanged: () => Promise<void>;
}

export function ResetPasswordPage({
  token: tokenInAddress,
  removeTokenFromAddress,
  onPasswordChanged,
}: ResetPasswordPageProps) {
  const token = useLinkToken(tokenInAddress, removeTokenFromAddress);
  const [isRejected, setIsRejected] = useState(false);
  const reject = useCallback(() => setIsRejected(true), []);

  const link = useQuery({
    queryKey: ["reset-password-link", token],
    queryFn: async () => {
      await postToApi("/auth/reset-password/validate", { token });
      return true;
    },
    enabled: token !== undefined,
    // Checked once. Saving the password checks the link again.
    staleTime: Number.POSITIVE_INFINITY,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
    retry: false,
    // Says at once that there is no connection, instead of waiting for it.
    networkMode: "always",
    // The key contains the token, so it is not kept longer than the page.
    gcTime: 0,
  });
  const { refetch } = link;
  const checkAgain = useCallback(() => void refetch(), [refetch]);

  if (
    token === undefined ||
    isRejected ||
    (link.error instanceof ApiError && link.error.code === "invalid_link")
  ) {
    return (
      <RejectedLink otherwise="request a new one">
        <Button asChild size="lg">
          <Link to="/auth/forgot-password">Request a new link</Link>
        </Button>
      </RejectedLink>
    );
  }

  if (link.error) {
    return (
      <div className="flex flex-col items-start gap-6">
        <title>Link not checked</title>
        <div className="flex flex-col gap-2">
          <FocusedHeading>We couldn’t check your link</FocusedHeading>
          <p className="text-muted-foreground">{link.error.message}</p>
        </div>
        <Button size="lg" onClick={checkAgain}>
          Try again
        </Button>
      </div>
    );
  }

  if (link.isPending) {
    return (
      <output className="flex items-center gap-3 text-muted-foreground">
        <title>Set a new password</title>
        <Spinner aria-hidden="true" />
        Checking your link…
      </output>
    );
  }

  return (
    <NewPasswordForm token={token} onLinkRejected={reject} onPasswordChanged={onPasswordChanged} />
  );
}
