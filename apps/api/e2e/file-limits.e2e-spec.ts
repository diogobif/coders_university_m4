import { eq, sql } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { files } from "../src/modules/shared/database/schema";
import { filesOf, MB, pdf, type UserFiles } from "./support/files";
import { startTestApp, type TestApp } from "./support/test-app";

const HOUR = 60 * 60 * 1000;
const request = (size = 14) => ({ name: "a.pdf", type: "application/pdf", size });

describe("file limits (e2e)", () => {
  let test: TestApp;
  let ana: UserFiles;

  beforeAll(async () => {
    test = await startTestApp();
  });

  afterAll(async () => {
    await test.close();
  });

  beforeEach(async () => {
    await test.finishBackgroundTasks();
    await test.database.execute(sql`truncate app.users cascade`);
    test.storage.reset();
    ana = await filesOf(test, "ana@example.com");
  });

  const ids = async () => (await test.database.select().from(files)).map(({ id }) => id);

  /** Moves the end of an upload address into the past, or of every address. */
  const expire = (hoursAgo: number, id?: string) =>
    test.database
      .update(files)
      .set({ addressExpiresAt: new Date(Date.now() - hoursAgo * HOUR) })
      .where(id === undefined ? undefined : eq(files.id, id));

  /** Adds stored files directly, as if they were uploaded long ago. */
  const addStored = (...sizes: number[]) =>
    test.database.insert(files).values(
      sizes.map((size) => ({
        id: crypto.randomUUID(),
        userId: ana.userId,
        name: "old.pdf",
        type: "application/pdf" as const,
        size,
        addressExpiresAt: new Date(Date.now() - 24 * HOUR),
        storedAt: new Date(Date.now() - 25 * HOUR),
      })),
    );

  /** Two removed uploads, with files that arrived after they were removed. */
  async function leftovers() {
    const first = await ana.started();
    const second = await ana.started();
    const id = await ana.uploaded();
    await ana.remove(id).expect(204);
    test.storage.send(first.uploadUrl, pdf);
    test.storage.send(second.uploadUrl, pdf);
  }

  describe("storage", () => {
    it("accepts exactly 500 MB, and not one byte more", async () => {
      await addStored(...Array.from({ length: 9 }, () => 50 * MB), 40 * MB);
      const refused = await ana.start(request(10 * MB + 1)).expect(409);
      expect(refused.body).toEqual({ code: "storage_full", message: expect.any(String) });
      await ana.start(request(10 * MB)).expect(201);
    });

    it("is counted for each user", async () => {
      await addStored(500 * MB);
      const bia = await filesOf(test, "bia@example.com");
      expect((await bia.start(request())).status).toBe(201);
    });

    it("is free again as soon as a file is deleted", async () => {
      await addStored(500 * MB);
      await ana.start(request()).expect(409);
      await ana.remove((await ids())[0]!).expect(204);
      expect((await ana.start(request())).status).toBe(201);
    });

    it("does not count an upload that was replaced", async () => {
      await addStored(450 * MB);
      await ana.started(50 * MB);
      expect((await ana.start(request(50 * MB))).status).toBe(201);
    });

    it("keeps the active upload when a new one does not fit", async () => {
      await addStored(490 * MB);
      const { id, uploadUrl } = await ana.started();
      await ana.start(request(11 * MB)).expect(409);
      test.storage.send(uploadUrl, pdf);
      expect((await ana.finish(id)).status).toBe(200);
    });
  });

  describe("active uploads", () => {
    it("are replaced by a new one", async () => {
      const old = await ana.started();
      const current = await ana.started();
      test.storage.send(old.uploadUrl, pdf);
      test.storage.send(current.uploadUrl, pdf);
      await ana.finish(old.id).expect(404);
      expect((await ana.finish(current.id)).status).toBe(200);
    });

    it("do not affect other users", async () => {
      const bia = await filesOf(test, "bia@example.com");
      const { id, uploadUrl } = await bia.started();
      await ana.started();
      test.storage.send(uploadUrl, pdf);
      expect((await bia.finish(id)).status).toBe(200);
    });
  });

  describe("removed uploads", () => {
    it("stop a third replacement, and keep the active upload", async () => {
      await ana.started();
      await ana.started();
      const { id, uploadUrl } = await ana.started();
      const refused = await ana.start(request()).expect(429);
      expect(refused.body).toEqual({
        code: "too_many_uploads",
        message: "Too many uploads. Try again later.",
      });
      test.storage.send(uploadUrl, pdf);
      await ana.finish(id).expect(200);
      // Nothing is replaced now, so only the first two wait.
      await ana.start(request()).expect(201);
    });

    it("include files deleted soon after they were uploaded", async () => {
      const recent = [await ana.uploaded(), await ana.uploaded(), await ana.uploaded()];
      for (const id of recent) {
        // eslint-disable-next-line no-await-in-loop -- one connection
        await ana.remove(id).expect(204);
      }
      await ana.start(request()).expect(429);
      await expire(0, recent[0]);
      expect((await ana.start(request())).status).toBe(201);
    });

    it("include refused files", async () => {
      for (let count = 0; count < 3; count += 1) {
        /* eslint-disable no-await-in-loop -- one connection */
        const { id, uploadUrl } = await ana.started();
        test.storage.send(uploadUrl, { ...pdf, size: 99 });
        await ana.finish(id).expect(422);
        /* eslint-enable no-await-in-loop */
      }
      expect((await ana.start(request())).status).toBe(429);
    });

    it("do not include files uploaded long ago", async () => {
      await addStored(1, 1, 1);
      for (const id of await ids()) {
        // eslint-disable-next-line no-await-in-loop -- one connection
        await ana.remove(id).expect(204);
      }
      expect((await ana.start(request())).status).toBe(201);
    });
  });

  describe("cleanup", () => {
    it("deletes what is left once the addresses have stopped working", async () => {
      await leftovers();
      await expire(1.1);
      const { id } = await ana.started();
      await test.finishBackgroundTasks();
      expect(await ids()).toEqual([id]);
      expect(test.storage.files.size).toBe(0);
    });

    it("waits for uploads that may still be arriving", async () => {
      await leftovers();
      await expire(0.9);
      await ana.started();
      await test.finishBackgroundTasks();
      expect(test.storage.files.size).toBe(2);
    });

    it("leaves stored files and other users alone", async () => {
      const bia = await filesOf(test, "bia@example.com");
      const stored = await ana.uploaded();
      const replaced = await bia.started();
      await bia.started();
      test.storage.send(replaced.uploadUrl, pdf);
      await expire(48);
      await ana.started();
      await test.finishBackgroundTasks();
      await ana.download(stored).expect(200);
      expect(test.storage.files.size).toBe(2);
    });

    it("does not disturb the new upload when it fails, and is tried again", async () => {
      await leftovers();
      await expire(1.1);
      test.storage.setDeletesFail(true);
      const { id, uploadUrl } = await ana.started();
      await test.finishBackgroundTasks();
      expect(test.storage.files.size).toBe(2);
      test.storage.setDeletesFail(false);
      test.storage.send(uploadUrl, pdf);
      await ana.finish(id).expect(200);

      await ana.started();
      await test.finishBackgroundTasks();
      expect(test.storage.files.size).toBe(1);
    });
  });
});
