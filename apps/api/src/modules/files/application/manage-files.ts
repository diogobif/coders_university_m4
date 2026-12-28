import type { StorageService } from "../../shared/storage/storage.service";
import { DOWNLOAD_ADDRESS_SECONDS } from "../domain/file-rules";
import { type Files, storagePath, type StoredFile } from "./ports";

export interface DownloadAddress {
  url: string;
  expiresAt: Date;
}

/** Listing, downloading, and deleting stored files. */
export class ManageFiles {
  constructor(
    private readonly files: Files,
    private readonly storage: StorageService,
  ) {}

  list(userId: string): Promise<StoredFile[]> {
    return this.files.list(userId);
  }

  /** Returns undefined when the user has no such file. */
  async download(userId: string, id: string): Promise<DownloadAddress | undefined> {
    const now = new Date();
    const file = await this.files.find(userId, id, now);
    if (!file?.storedAt) {
      return undefined;
    }
    const url = await this.storage.createDownloadUrl(
      storagePath(userId, id),
      file.name,
      DOWNLOAD_ADDRESS_SECONDS,
    );
    return { url, expiresAt: new Date(now.getTime() + DOWNLOAD_ADDRESS_SECONDS * 1000) };
  }

  /** Returns false when the user has no such file. */
  async delete(userId: string, id: string): Promise<boolean> {
    const now = new Date();
    const file = await this.files.find(userId, id, now);
    if (!file?.storedAt) {
      return false;
    }
    // Storage first: if it fails, the file is still listed and can be deleted again.
    await this.storage.delete(storagePath(userId, id));
    await this.files.remove(userId, id, now);
    return true;
  }
}
