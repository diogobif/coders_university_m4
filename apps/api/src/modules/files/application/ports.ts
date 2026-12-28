import type { FileType } from "../domain/file-rules";

export const FILES = Symbol("FILES");

export interface NewUpload {
  id: string;
  userId: string;
  name: string;
  type: FileType;
  size: number;
  addressExpiresAt: Date;
}

export type StartResult = "started" | "storage_full" | "too_many_uploads";

export interface StoredFile {
  id: string;
  name: string;
  type: FileType;
  size: number;
  storedAt: Date;
}

/** An upload that is still active when `storedAt` is null, and a stored file otherwise. */
export type FoundFile = Omit<StoredFile, "storedAt"> & { storedAt: Date | null };

/** Every method works only on the files of the given user. */
export interface Files {
  /**
   * Saves a new upload in place of the user's active one. Changes nothing when the file does not fit
   * or too many removed uploads have an address that still works.
   */
  start(upload: NewUpload, now: Date): Promise<StartResult>;
  /** Finds a stored file or an active upload. */
  find(userId: string, id: string, now: Date): Promise<FoundFile | undefined>;
  /** Returns false when the upload is no longer active. */
  markStored(userId: string, id: string, now: Date): Promise<boolean>;
  /** Newest first, without unfinished uploads. */
  list(userId: string): Promise<StoredFile[]>;
  /** Takes away a stored file or an active upload. Its object must be deleted from storage first. */
  remove(userId: string, id: string, now: Date): Promise<void>;
  /** The ids of removed uploads whose address stopped working before the given time. */
  findLeftovers(userId: string, expiredBefore: Date): Promise<string[]>;
  /** Deletes the record of a removed upload. */
  forget(userId: string, id: string): Promise<void>;
}

/** Where a file is in storage. The original name is not part of it. */
export function storagePath(userId: string, id: string): string {
  return `${userId}/${id}`;
}
