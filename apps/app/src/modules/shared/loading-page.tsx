import { Spinner } from "@/components/ui/spinner";

export function LoadingPage() {
  return (
    <div className="flex justify-center">
      <title>Loading…</title>
      <Spinner className="size-6" />
    </div>
  );
}
