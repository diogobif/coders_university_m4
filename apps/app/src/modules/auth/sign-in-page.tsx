import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { CircleAlertIcon, CircleCheckIcon, InfoIcon } from "lucide-react";
import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { FieldGroup } from "@/components/ui/field";
import { Spinner } from "@/components/ui/spinner";
import { ApiError, postToApi } from "../shared/api";
import { FocusedHeading } from "../shared/focused-heading";
import { TextField } from "../shared/text-field";
import { textLink } from "../shared/text-link";
import { emailSchema } from "./email-schema";
import { type SignInNotice, signInNotices } from "./sign-in-notice";

const signInSchema = z.object({
  email: emailSchema,
  password: z.string().min(1, "Enter your password."),
});

type SignInInput = z.infer<typeof signInSchema>;

interface SignInPageProps {
  notice: SignInNotice | undefined;
  /** Called once the notice is kept in memory, so that reloading does not repeat it. */
  removeNoticeFromAddress: () => void;
  onSignedIn: () => Promise<void>;
}

export function SignInPage({
  notice: noticeInAddress,
  removeNoticeFromAddress,
  onSignedIn,
}: SignInPageProps) {
  const [notice] = useState(noticeInAddress);
  useEffect(() => {
    if (noticeInAddress !== undefined) {
      removeNoticeFromAddress();
    }
  }, [noticeInAddress, removeNoticeFromAddress]);

  const form = useForm<SignInInput>({
    resolver: zodResolver(signInSchema),
    defaultValues: { email: "", password: "" },
  });
  const { errors } = form.formState;

  const signIn = useMutation({
    mutationFn: (input: SignInInput) => postToApi("/auth/sign-in", input),
    // Waits for the next page, so that the button stays busy until then.
    onSuccess: onSignedIn,
    onError: (error) => {
      const fields = error instanceof ApiError ? error.fields : {};
      for (const name of ["email", "password"] as const) {
        if (fields[name] !== undefined) {
          form.setError(name, { message: fields[name] });
        }
      }
    },
  });
  const isUnconfirmed =
    signIn.error instanceof ApiError && signIn.error.code === "account_not_confirmed";

  return (
    <div className="flex flex-col gap-8">
      <title>Sign in</title>
      <FocusedHeading>Sign in</FocusedHeading>

      <form
        noValidate
        method="post"
        onSubmit={form.handleSubmit((input) => {
          if (!signIn.isPending) {
            signIn.mutate(input);
          }
        })}
      >
        <FieldGroup>
          {notice && !signIn.error ? <Notice {...signInNotices[notice]} /> : null}
          {signIn.error ? (
            <Alert variant="destructive">
              <CircleAlertIcon aria-hidden="true" />
              <AlertDescription>
                <p>{signIn.error.message}</p>
                {isUnconfirmed ? (
                  <p>
                    Open the link we emailed you, or{" "}
                    <Link to="/auth/sign-up" className={textLink}>
                      sign up again to get a new one
                    </Link>
                    .
                  </p>
                ) : null}
              </AlertDescription>
            </Alert>
          ) : null}
          <TextField
            label="Email"
            type="email"
            autoComplete="username"
            spellCheck={false}
            error={errors.email?.message}
            registration={form.register("email")}
          />
          <TextField
            label="Password"
            type="password"
            autoComplete="current-password"
            error={errors.password?.message}
            registration={form.register("password")}
          />
          <Button type="submit" size="lg" disabled={signIn.isPending}>
            {signIn.isPending ? (
              <>
                <Spinner data-icon="inline-start" aria-hidden="true" />
                Signing in…
              </>
            ) : (
              "Sign in"
            )}
          </Button>
        </FieldGroup>
      </form>

      <div className="flex flex-col gap-3">
        <p>
          <Link to="/auth/forgot-password" className={textLink}>
            Forgot my password
          </Link>
        </p>
        <p className="text-muted-foreground">
          New here?{" "}
          <Link to="/auth/sign-up" className={textLink}>
            Create an account
          </Link>
        </p>
      </div>
    </div>
  );
}

function Notice({ message, isSuccess }: { message: string; isSuccess: boolean }) {
  const Icon = isSuccess ? CircleCheckIcon : InfoIcon;
  return (
    <Alert
      role={isSuccess ? "status" : "alert"}
      className={isSuccess ? "bg-secondary text-secondary-foreground" : undefined}
    >
      <Icon aria-hidden="true" />
      <AlertDescription className="text-foreground">{message}</AlertDescription>
    </Alert>
  );
}
