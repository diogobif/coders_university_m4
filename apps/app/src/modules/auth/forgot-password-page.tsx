import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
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
import { textLink } from "../shared/text-link";
import { CheckYourEmail } from "./check-your-email";
import { emailSchema } from "./email-schema";

const forgotPasswordSchema = z.object({ email: emailSchema });

type ForgotPasswordInput = z.infer<typeof forgotPasswordSchema>;

export function ForgotPasswordPage() {
  const form = useForm<ForgotPasswordInput>({
    resolver: zodResolver(forgotPasswordSchema),
    defaultValues: { email: "" },
  });

  const request = useMutation({
    mutationFn: (input: ForgotPasswordInput) => postToApi("/auth/forgot-password", input),
    onError: (error) => {
      if (error instanceof ApiError && error.fields.email !== undefined) {
        form.setError("email", { message: error.fields.email });
      }
    },
  });

  if (request.isSuccess) {
    return <CheckYourEmail email={request.variables.email} mayHaveNoAccount />;
  }

  return (
    <div className="flex flex-col gap-8">
      <title>Forgot your password?</title>
      <div className="flex flex-col gap-2">
        <FocusedHeading>Forgot your password?</FocusedHeading>
        <p className="text-muted-foreground">We’ll email you a link to set a new one.</p>
      </div>

      <form
        noValidate
        method="post"
        onSubmit={form.handleSubmit((input) => {
          if (!request.isPending) {
            request.mutate(input);
          }
        })}
      >
        <FieldGroup>
          {request.error ? (
            <Alert variant="destructive">
              <CircleAlertIcon aria-hidden="true" />
              <AlertDescription>{request.error.message}</AlertDescription>
            </Alert>
          ) : null}
          <TextField
            label="Email"
            type="email"
            autoComplete="username"
            spellCheck={false}
            error={form.formState.errors.email?.message}
            registration={form.register("email")}
          />
          <Button type="submit" size="lg" disabled={request.isPending}>
            {request.isPending ? (
              <>
                <Spinner data-icon="inline-start" aria-hidden="true" />
                Sending…
              </>
            ) : (
              "Email me a link"
            )}
          </Button>
        </FieldGroup>
      </form>

      <p>
        <Link to="/auth/sign-in" className={textLink}>
          Back to sign in
        </Link>
      </p>
    </div>
  );
}
