import type { StorageService, StoredObject } from "../../shared/storage/storage.service";
import { BEGINNING_BYTES, matchesType } from "../domain/file-rules";
import { type Files, type FoundFile, storagePath, type StoredFile } from "./ports";

export type FinishUploadResult =
  | { outcome: "finished"; file: StoredFile }
  | { outcome: "not_found" | "file_not_received" | "invalid_file" };

export class FinishUpload {
  constructor(
    private readonly files: Files,
    private readonly storage: StorageService,
  ) {}

  async execute(userId: string, id: string): Promise<FinishUploadResult> {
    const file = await this.files.find(userId, id, new Date());
    if (!file) {
      return { outcome: "not_found" };
    }
    const { storedAt } = file;
    if (storedAt) {
      return { outcome: "finished", file: { ...file, storedAt } };
    }

    const path = storagePath(userId, id);
    const stored = await this.storage.inspect(path, BEGINNING_BYTES);
    if (!stored) {
      return { outcome: "file_not_received" };
    }
    const now = new Date();
    if (!isAsRequested(file, stored)) {
      await this.storage.delete(path);
      await this.files.remove(userId, id, now);
      return { outcome: "invalid_file" };
    }
    if (await this.files.markStored(userId, id, now)) {
      return { outcome: "finished", file: { ...file, storedAt: now } };
    }
    // Another request finished or replaced the upload in the meantime.
    const current = await this.files.find(userId, id, now);
    return current?.storedAt
      ? { outcome: "finished", file: { ...current, storedAt: current.storedAt } }
      : { outcome: "not_found" };
  }
}

function isAsRequested(file: FoundFile, stored: StoredObject): boolean {
  return (
    stored.size === file.size &&
    stored.type === file.type &&
    matchesType(file.type, stored.beginning, stored.size <= stored.beginning.length)
  );
}
