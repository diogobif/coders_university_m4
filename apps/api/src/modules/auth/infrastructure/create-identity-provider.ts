import type { BackgroundTasks } from "../../shared/background/background-tasks";
import type { SupabaseSettings } from "../../shared/config/config";
import type { Database } from "../../shared/database/database";
import type { IdentityProvider } from "../application/ports";
import { FakeIdentityProvider } from "./fake-identity-provider";
import { SupabaseIdentityProvider } from "./supabase-identity-provider";

const TIMEOUT_MS = 10_000;

export function createIdentityProvider(
  settings: SupabaseSettings,
  database: Database,
  background: BackgroundTasks,
  request: typeof fetch = fetch,
  timeoutMs = TIMEOUT_MS,
): IdentityProvider {
  switch (settings.provider) {
    case "fake":
      return new FakeIdentityProvider();
    case "supabase":
      return new SupabaseIdentityProvider({
        ...settings,
        database,
        background,
        request,
        timeoutMs,
      });
  }
}
