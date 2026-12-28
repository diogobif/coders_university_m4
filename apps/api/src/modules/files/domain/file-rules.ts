const MB = 1024 * 1024;

export const MAX_FILE_BYTES = 50 * MB;
/** Everything that one user can store. */
export const MAX_USER_BYTES = 500 * MB;
/**
 * How many replaced, refused, or deleted uploads can have an address that still works. Someone could
 * send a hidden file to each of them, because an address cannot be cancelled.
 */
export const MAX_WAITING_UPLOADS = 2;
/** An upload that began just before its address stopped working may still be arriving. */
export const CLEANUP_DELAY_MS = 60 * 60 * 1000;
/** How much of a stored file is read to check its type. */
export const BEGINNING_BYTES = 1024;
export const DOWNLOAD_ADDRESS_SECONDS = 5 * 60;

export const fileTypes = ["application/pdf", "text/markdown"] as const;
export type FileType = (typeof fileTypes)[number];

const typesByEnding: Record<string, FileType> = {
  pdf: "application/pdf",
  md: "text/markdown",
};

export function typeOfName(name: string): FileType | undefined {
  const ending = /^.+\.(\w+)$/s.exec(name)?.[1];
  return ending === undefined ? undefined : typesByEnding[ending.toLowerCase()];
}

/** Catches files that were renamed. It does not look for viruses or damage. */
export function matchesType(type: FileType, beginning: Uint8Array, isWholeFile: boolean): boolean {
  switch (type) {
    case "application/pdf":
      return new TextDecoder("latin1").decode(beginning.subarray(0, 5)) === "%PDF-";
    case "text/markdown":
      return !beginning.includes(0) && isUtf8(beginning, isWholeFile);
  }
}

function isUtf8(bytes: Uint8Array, isWholeFile: boolean): boolean {
  try {
    // `stream` allows a character that continues after these bytes.
    new TextDecoder("utf-8", { fatal: true }).decode(bytes, { stream: !isWholeFile });
    return true;
  } catch {
    return false;
  }
}
