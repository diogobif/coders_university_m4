import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { CircleAlertIcon } from "lucide-react";
import { useForm } from "react-hook-form";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { FieldGroup } from "@/components/ui/field";
import { Spinner } from "@/components/ui/spinner";
import { ApiError, postToApi } from "../shared/api";
import { FocusedHeading } from "../shared/focused-heading";
import { TextField } from "../shared/text-field";
import { textLink } from "../shared/text-link";
import { passwordHint } from "./new-password-schema";
import { type SignUpInput, signUpSchema } from "./sign-up-schema";

const emptyForm: SignUpInput = {
  firstName: "",
  lastName: "",
  email: "",
  password: "",
  repeatPassword: "",
};

function isField(name: string): name is keyof SignUpInput {
  return name in emptyForm;
}

export function SignUpForm({ onSuccess }: { onSuccess: (email: string) => void }) {
  const form = useForm<SignUpInput>({
    resolver: zodResolver(signUpSchema),
    defaultValues: emptyForm,
  });
  const { errors } = form.formState;

  const signUp = useMutation({
    mutationFn: (input: SignUpInput) => postToApi("/auth/sign-up", input),
    onSuccess: (_result, input) => onSuccess(input.email),
    onError: (error) => {
      const fields = error instanceof ApiError ? Object.entries(error.fields) : [];
      for (const [name, message] of fields) {
        if (isField(name)) {
          form.setError(name, { message });
        }
      }
    },
  });

  return (
    <div className="flex flex-col gap-8">
      <title>Create your account</title>
      <div className="flex flex-col gap-2">
        <FocusedHeading>Create your account</FocusedHeading>
        <p className="text-muted-foreground">We’ll email you a link to confirm your address.</p>
      </div>

      <form
        noValidate
        method="post"
        onSubmit={form.handleSubmit((input) => {
          if (!signUp.isPending) {
            signUp.mutate(input);
          }
        })}
      >
        <FieldGroup>
          {signUp.error ? (
            <Alert variant="destructive">
              <CircleAlertIcon aria-hidden="true" />
              <AlertDescription>{signUp.error.message}</AlertDescription>
            </Alert>
          ) : null}
          <div className="grid gap-7 sm:grid-cols-2 sm:gap-4">
            <TextField
              label="First name"
              autoComplete="given-name"
              error={errors.firstName?.message}
              registration={form.register("firstName")}
            />
            <TextField
              label="Last name"
              autoComplete="family-name"
              error={errors.lastName?.message}
              registration={form.register("lastName")}
            />
          </div>
          <TextField
            label="Email"
            type="email"
            autoComplete="email"
            spellCheck={false}
            error={errors.email?.message}
            registration={form.register("email")}
          />
          <TextField
            label="Password"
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
          <Button type="submit" size="lg" disabled={signUp.isPending}>
            {signUp.isPending ? (
              <>
                <Spinner data-icon="inline-start" aria-hidden="true" />
                Creating account…
              </>
            ) : (
              "Create account"
            )}
          </Button>
        </FieldGroup>
      </form>

      <p className="text-muted-foreground">
        Already have an account?{" "}
        <Link to="/auth/sign-in" className={textLink}>
          Sign in
        </Link>
      </p>
    </div>
  );
}
