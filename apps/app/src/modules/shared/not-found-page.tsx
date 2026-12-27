import { Link } from "@tanstack/react-router";
import { Button } from "@/components/ui/button";

export function NotFoundPage() {
  return (
    <div className="flex flex-col items-start gap-6">
      <title>Page not found</title>
      <div className="flex flex-col gap-2">
        <h1 className="text-3xl font-semibold tracking-tight text-balance">Page not found</h1>
        <p className="text-muted-foreground">Check the address, or start from the sign-up page.</p>
      </div>
      <Button asChild size="lg">
        <Link to="/auth/sign-up">Create an account</Link>
      </Button>
    </div>
  );
}
