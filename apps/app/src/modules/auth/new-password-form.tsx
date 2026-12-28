import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation } from "@tanstack/react-query";
import { CircleAlertIcon } from "lucide-react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { FieldGroup } from "@/components/ui/field";
import { Spinner } from "@/components/ui/spinner";
import { ApiError, postToApi } from "../shared/api";
import { FocusedHeading } from "../shared/focused-heading";
import { TextField } from "../shared/text-field";
import {
  newPasswordFields,
  passwordHint,
  passwordsMatch,
  passwordsMatchOptions,
} from "./new-password-schema";

const newPasswordSchema = z.object(newPasswordFields).refine(passwordsMatch, passwordsMatchOptions);

type NewPasswordInput = z.infer<typeof newPasswordSchema>;

interface NewPasswordFormProps {
  token: string;
  /** Called when the link stopped working after it was checked. */
  onLinkRejected: () => void;
  onPasswordChanged: () => Promise<void>;
}

export function NewPasswordForm({
  token,
  onLinkRejected,
  onPasswordChanged,
}: NewPasswordFormProps) {
  const form = useForm<NewPasswordInput>({
    resolver: zodResolver(newPasswordSchema),
    defaultValues: { password: "", repeatPassword: "" },
  });
  const { errors } = form.formState;

  const change = useMutation({
    mutationFn: (input: NewPasswordInput) => postToApi("/auth/reset-password", { token, ...input }),
    // Waits for the next page, so that the button stays busy until then.
    onSuccess: onPasswordChanged,
    onError: (error) => {
      if (!(error instanceof ApiError)) {
        return;
      }
      if (error.code === "invalid_link") {
        onLinkRejected();
        return;
      }
      for (const name of ["password", "repeatPassword"] as const) {
        if (error.fields[name] !== undefined) {
          form.setError(name, { message: error.fields[name] });
        }
      }
    },
  });

  return (
    <div className="flex flex-col gap-8">
      <title>Set a new password</title>
      <div className="flex flex-col gap-2">
        <FocusedHeading>Set a new password</FocusedHeading>
        <p className="text-muted-foreground">After this, you’ll sign in again on every device.</p>
      </div>

      <form
        noValidate
        method="post"
        onSubmit={form.handleSubmit((input) => {
          if (!change.isPending) {
            change.mutate(input);
          }
        })}
      >
        <FieldGroup>
          {change.error ? (
            <Alert variant="destructive">
              <CircleAlertIcon aria-hidden="true" />
              <AlertDescription>{change.error.message}</AlertDescription>
            </Alert>
          ) : null}
          <TextField
            label="New password"
            type="password"
            autoComplete="new-password"
            hint={passwordHint}
            error={errors.password?.message}
            registration={form.register("password", { deps: ["repeatPassword"] })}
          />
          <TextField
            label="Repeat password"
            type="password"
            autoComplete="new-password"
            error={errors.repeatPassword?.message}
            registration={form.register("repeatPassword")}
          />
          <Button type="submit" size="lg" disabled={change.isPending}>
            {change.isPending ? (
              <>
                <Spinner data-icon="inline-start" aria-hidden="true" />
                Changing password…
              </>
            ) : (
              "Change password"
            )}
          </Button>
        </FieldGroup>
      </form>
    </div>
  );
}
