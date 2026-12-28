export interface StoredObject {
  size: number;
  type: string;
  /** The first bytes of the file. */
  beginning: Uint8Array;
}

/**
 * The only way to reach stored files. Callers never know which provider is used, and files go
 * straight between the browser and storage.
 *
 * Every method throws `StorageUnavailableError` when storage does not do what was asked.
 */
export abstract class StorageService {
  /** Creates an address that accepts one file at this path, for `UPLOAD_ADDRESS_LIFETIME_MS`. */
  abstract createUploadUrl(path: string): Promise<string>;
  /** Creates an address that downloads the file under this name. */
  abstract createDownloadUrl(path: string, name: string, seconds: number): Promise<string>;
  /** Describes a file and reads its first bytes. Returns undefined when there is no file. */
  abstract inspect(path: string, beginningBytes: number): Promise<StoredObject | undefined>;
  /** Deletes a file. Succeeds when it is already gone. */
  abstract delete(path: string): Promise<void>;
}

/** Decided by Supabase. An address cannot be cancelled before that. */
export const UPLOAD_ADDRESS_LIFETIME_MS = 2 * 60 * 60 * 1000;

/** The message goes in the log, so it must not contain a path, a name, an address, or a key. */
export class StorageUnavailableError extends Error {
  override name = "StorageUnavailableError";
}
