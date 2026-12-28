import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Outlet, useRouter } from "@tanstack/react-router";
import { CircleAlertIcon } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { flushSync } from "react-dom";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { postToApi } from "../shared/api";
import { sessionQuery } from "./session";

interface PrivateLayoutProps {
  /** The email of the user that the page was loaded for. */
  email: string;
  /** Leaves the private area. Must not change between renders. */
  onSignedOut: (wasReplaced: boolean) => Promise<void>;
}

/** What every private page has in common. */
export function PrivateLayout({ email, onSignedOut }: PrivateLayoutProps) {
  useSessionCheckOnReturn(email, onSignedOut);
  const isHidden = useHiddenUntilChecked();

  const signOut = useMutation({
    mutationFn: () => postToApi("/auth/sign-out", {}),
    onSuccess: () => onSignedOut(false),
  });
  const { mutate } = signOut;
  const send = useCallback(() => mutate(), [mutate]);

  return (
    <>
      <header className="absolute end-4 top-3">
        <Button variant="outline" disabled={signOut.isPending} onClick={send}>
          {signOut.isPending ? (
            <>
              <Spinner data-icon="inline-start" aria-hidden="true" />
              Signing out…
            </>
          ) : (
            "Sign out"
          )}
        </Button>
      </header>
      {signOut.error ? (
        <Alert variant="destructive" className="mb-8">
          <CircleAlertIcon aria-hidden="true" />
          <AlertDescription>{signOut.error.message}</AlertDescription>
        </Alert>
      ) : null}
      <div hidden={isHidden}>
        <Outlet />
      </div>
    </>
  );
}

/** Notices a session that ended elsewhere when the user returns to this window or tab. */
function useSessionCheckOnReturn(email: string, onSignedOut: PrivateLayoutProps["onSignedOut"]) {
  const queryClient = useQueryClient();
  const router = useRouter();

  useEffect(() => {
    let isActive = true;
    const check = async () => {
      if (document.visibilityState !== "visible") {
        return;
      }
      // When the API cannot be reached, the page stays: nothing new is known.
      const result = await queryClient.fetchQuery(sessionQuery).catch(() => undefined);
      if (!result || !isActive) {
        return;
      }
      if (!result.user) {
        await onSignedOut(result.wasReplaced);
      } else if (result.user.email !== email) {
        // Someone else signed in from another tab of this browser.
        queryClient.removeQueries();
        await router.invalidate();
      }
    };
    const listener = () => void check();
    window.addEventListener("focus", listener);
    document.addEventListener("visibilitychange", listener);
    return () => {
      isActive = false;
      window.removeEventListener("focus", listener);
      document.removeEventListener("visibilitychange", listener);
    };
  }, [email, onSignedOut, queryClient, router]);
}

/**
 * The browser can keep a page in memory and show it again with the back button, without loading
 * it. The page is hidden before it is kept, and shown again once the session is checked.
 */
function useHiddenUntilChecked(): boolean {
  const router = useRouter();
  const [isHidden, setIsHidden] = useState(false);

  useEffect(() => {
    const hide = ({ persisted }: PageTransitionEvent) => {
      if (persisted) {
        flushSync(() => setIsHidden(true));
      }
    };
    const checkAgain = ({ persisted }: PageTransitionEvent) => {
      if (persisted) {
        void router.invalidate().finally(() => setIsHidden(false));
      }
    };
    window.addEventListener("pagehide", hide);
    window.addEventListener("pageshow", checkAgain);
    return () => {
      window.removeEventListener("pagehide", hide);
      window.removeEventListener("pageshow", checkAgain);
    };
  }, [router]);

  return isHidden;
}
