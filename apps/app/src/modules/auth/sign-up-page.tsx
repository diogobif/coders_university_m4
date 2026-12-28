import { useCallback, useState } from "react";
import { CheckYourEmail } from "./check-your-email";
import { SignUpForm } from "./sign-up-form";

export function SignUpPage() {
  const [sentTo, setSentTo] = useState<string>();
  const showNextStep = useCallback((email: string) => setSentTo(email), []);

  return sentTo === undefined ? (
    <SignUpForm onSuccess={showNextStep} />
  ) : (
    <CheckYourEmail email={sentTo} />
  );
}
