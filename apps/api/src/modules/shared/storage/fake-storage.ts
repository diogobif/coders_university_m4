import { StorageService, StorageUnavailableError, type StoredObject } from "./storage.service";

const UPLOADS = "https://storage.test/upload/";

export interface SentFile {
  type: string;
  content: string | Uint8Array;
  /** Pretends that the file has this size. */
  size?: number;
}

/** Keeps files in memory. Used only when APP_ENV is "test". */
export class FakeStorage extends StorageService {
  readonly files = new Map<string, SentFile>();
  private isDown = false;
  private deletesFail = false;

  async createUploadUrl(path: string): Promise<string> {
    this.requireUp();
    return UPLOADS + path;
  }

  async createDownloadUrl(path: string, name: string, seconds: number): Promise<string> {
    this.requireUp();
    return `https://storage.test/download/${path}?seconds=${seconds}&download=${encodeURIComponent(name)}`;
  }

  async inspect(path: string, beginningBytes: number): Promise<StoredObject | undefined> {
    this.requireUp();
    const file = this.files.get(path);
    if (!file) {
      return undefined;
    }
    const content = Buffer.from(file.content);
    return {
      size: file.size ?? content.length,
      type: file.type,
      beginning: content.subarray(0, beginningBytes),
    };
  }

  async delete(path: string): Promise<void> {
    this.requireUp();
    if (this.deletesFail) {
      throw new StorageUnavailableError("The fake storage was told to fail");
    }
    this.files.delete(path);
  }

  /** What the browser does with an upload address. Like Supabase, never replaces a file. */
  send(uploadUrl: string, file: SentFile): void {
    const path = uploadUrl.slice(UPLOADS.length);
    if (!uploadUrl.startsWith(UPLOADS) || this.files.has(path)) {
      throw new Error("The fake storage refused the file");
    }
    this.files.set(path, file);
  }

  setDown(isDown: boolean): void {
    this.isDown = isDown;
  }

  setDeletesFail(deletesFail: boolean): void {
    this.deletesFail = deletesFail;
  }

  reset(): void {
    this.files.clear();
    this.deletesFail = false;
    this.isDown = false;
  }

  private requireUp(): void {
    if (this.isDown) {
      throw new StorageUnavailableError("The fake storage was told to fail");
    }
  }
}
