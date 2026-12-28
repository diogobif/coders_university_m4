import { randomUUID } from "node:crypto";
import type { BackgroundTasks } from "../../shared/background/background-tasks";
import {
  type StorageService,
  UPLOAD_ADDRESS_LIFETIME_MS,
} from "../../shared/storage/storage.service";
import { CLEANUP_DELAY_MS } from "../domain/file-rules";
import { type Files, type NewUpload, type StartResult, storagePath } from "./ports";

export interface StartedUpload {
  id: string;
  uploadUrl: string;
  expiresAt: Date;
}

export type StartUploadResult =
  | { outcome: "started"; upload: StartedUpload }
  | { outcome: Exclude<StartResult, "started"> };

export class StartUpload {
  constructor(
    private readonly files: Files,
    private readonly storage: StorageService,
    private readonly background: BackgroundTasks,
  ) {}

  async execute(
    userId: string,
    file: Pick<NewUpload, "name" | "type" | "size">,
  ): Promise<StartUploadResult> {
    const id = randomUUID();
    // First, so that nothing is saved when storage is unavailable.
    const uploadUrl = await this.storage.createUploadUrl(storagePath(userId, id));
    const now = new Date();
    const expiresAt = new Date(now.getTime() + UPLOAD_ADDRESS_LIFETIME_MS);
    const outcome = await this.files.start(
      { ...file, id, userId, addressExpiresAt: expiresAt },
      now,
    );
    if (outcome !== "started") {
      return { outcome };
    }
    this.background.run("File cleanup", () => this.cleanUp(userId, now));
    return { outcome, upload: { id, uploadUrl, expiresAt } };
  }

  /** Deletes what is left of removed uploads. What fails is tried again at the next upload. */
  private async cleanUp(userId: string, now: Date): Promise<void> {
    const expiredBefore = new Date(now.getTime() - CLEANUP_DELAY_MS);
    for (const id of await this.files.findLeftovers(userId, expiredBefore)) {
      // The record goes last, because it is the only way to find the object again.
      // eslint-disable-next-line no-await-in-loop -- there are few, and storage is shared
      await this.storage.delete(storagePath(userId, id));
      // eslint-disable-next-line no-await-in-loop
      await this.files.forget(userId, id);
    }
  }
}
