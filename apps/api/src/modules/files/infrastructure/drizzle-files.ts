import { and, count, desc, eq, gt, isNotNull, isNull, lt, or, sum } from "drizzle-orm";
import type { Database } from "../../shared/database/database";
import { files, users } from "../../shared/database/schema";
import type { Files, FoundFile, NewUpload, StartResult, StoredFile } from "../application/ports";
import { MAX_USER_BYTES, MAX_WAITING_UPLOADS } from "../domain/file-rules";

const columns = {
  id: files.id,
  name: files.name,
  type: files.type,
  size: files.size,
  storedAt: files.storedAt,
};

const isActive = (now: Date) =>
  and(isNull(files.storedAt), isNull(files.removedAt), gt(files.addressExpiresAt, now));
const isStored = and(isNotNull(files.storedAt), isNull(files.removedAt));
const isFile = (userId: string, id: string) => and(eq(files.id, id), eq(files.userId, userId));

export class DrizzleFiles implements Files {
  constructor(private readonly database: Database) {}

  start(upload: NewUpload, now: Date): Promise<StartResult> {
    const { userId, size } = upload;
    return this.database.transaction(async (transaction) => {
      // Uploads of the same user start one after the other, so they cannot pass a limit together.
      await transaction
        .select({ id: users.id })
        .from(users)
        .where(eq(users.id, userId))
        .for("update");

      const [stored] = await transaction
        .select({ bytes: sum(files.size).mapWith(Number) })
        .from(files)
        .where(and(eq(files.userId, userId), isStored));
      if ((stored?.bytes ?? 0) + size > MAX_USER_BYTES) {
        return "storage_full";
      }

      // The active upload is counted too, because it is about to be replaced.
      const [waiting] = await transaction
        .select({ total: count() })
        .from(files)
        .where(
          and(
            eq(files.userId, userId),
            gt(files.addressExpiresAt, now),
            or(isNotNull(files.removedAt), isNull(files.storedAt)),
          ),
        );
      if ((waiting?.total ?? 0) > MAX_WAITING_UPLOADS) {
        return "too_many_uploads";
      }

      await transaction
        .update(files)
        .set({ removedAt: now })
        .where(and(eq(files.userId, userId), isNull(files.storedAt), isNull(files.removedAt)));
      await transaction.insert(files).values({ ...upload, createdAt: now });
      return "started";
    });
  }

  async find(userId: string, id: string, now: Date): Promise<FoundFile | undefined> {
    const [file] = await this.database
      .select(columns)
      .from(files)
      .where(and(isFile(userId, id), or(isStored, isActive(now))));
    return file;
  }

  async markStored(userId: string, id: string, now: Date): Promise<boolean> {
    const marked = await this.database
      .update(files)
      .set({ storedAt: now })
      .where(and(isFile(userId, id), isActive(now)))
      .returning({ id: files.id });
    return marked.length > 0;
  }

  async list(userId: string): Promise<StoredFile[]> {
    const stored = await this.database
      .select(columns)
      .from(files)
      .where(and(eq(files.userId, userId), isStored))
      .orderBy(desc(files.storedAt), desc(files.id));
    return stored.map(({ id, name, type, size, storedAt }) => ({
      id,
      name,
      type,
      size,
      storedAt: storedAt!,
    }));
  }

  async remove(userId: string, id: string, now: Date): Promise<void> {
    await this.database
      .update(files)
      .set({ removedAt: now })
      .where(and(isFile(userId, id), isNull(files.removedAt)));
  }

  async findLeftovers(userId: string, expiredBefore: Date): Promise<string[]> {
    const leftovers = await this.database
      .select({ id: files.id })
      .from(files)
      .where(
        and(
          eq(files.userId, userId),
          isNotNull(files.removedAt),
          lt(files.addressExpiresAt, expiredBefore),
        ),
      );
    return leftovers.map(({ id }) => id);
  }

  async forget(userId: string, id: string): Promise<void> {
    await this.database.delete(files).where(and(isFile(userId, id), isNotNull(files.removedAt)));
  }
}
