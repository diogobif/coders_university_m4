import type { SupabaseSettings } from "../config/config";
import { FakeStorage } from "./fake-storage";
import type { StorageService } from "./storage.service";
import { SupabaseStorage } from "./supabase-storage";

const TIMEOUT_MS = 10_000;

export function createStorage(
  settings: SupabaseSettings,
  request: typeof fetch = fetch,
  timeoutMs = TIMEOUT_MS,
): StorageService {
  switch (settings.provider) {
    case "fake":
      return new FakeStorage();
    case "supabase":
      return new SupabaseStorage({ ...settings, request, timeoutMs });
  }
}
