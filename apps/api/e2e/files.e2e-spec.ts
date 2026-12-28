import { eq, sql } from "drizzle-orm";
import request from "supertest";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { files } from "../src/modules/shared/database/schema";
import { filesOf, MB, pdf, type UserFiles } from "./support/files";
import { startTestApp, type TestApp } from "./support/test-app";

const HOUR = 60 * 60 * 1000;
const notFound = { code: "not_found", message: "Not found." };
const unavailable = { code: "storage_unavailable", message: expect.any(String) };
const unknownId = "00000000-0000-4000-8000-000000000000";

describe("files (e2e)", () => {
  let test: TestApp;
  let ana: UserFiles;
  let logged: string[];

  beforeAll(async () => {
    const log = (...values: unknown[]) => void logged.push(values.map(String).join(" "));
    logged = [];
    test = await startTestApp({ logger: { log, warn: log, error: log } });
  });

  afterAll(async () => {
    await test.close();
  });

  beforeEach(async () => {
    await test.finishBackgroundTasks();
    await test.database.execute(sql`truncate app.users cascade`);
    test.storage.reset();
    logged = [];
    ana = await filesOf(test, "ana@example.com");
  });

  it("stores a PDF", async () => {
    const before = Date.now();
    const started = await ana
      .start({ name: " Relatório.PDF ", type: "application/pdf", size: 14 })
      .expect(201);
    expect(started.body).toEqual({
      id: expect.any(String),
      uploadUrl: expect.any(String),
      expiresAt: expect.any(String),
    });
    const lifetime = Date.parse(started.body.expiresAt) - before;
    expect(lifetime).toBeGreaterThanOrEqual(2 * HOUR);
    expect(lifetime).toBeLessThan(2 * HOUR + 60_000);
    expect(started.body.uploadUrl).not.toMatch(/relat/i);

    test.storage.send(started.body.uploadUrl, pdf);
    const finished = await ana.finish(started.body.id).expect(200);
    const file = {
      id: started.body.id,
      name: "Relatório.PDF",
      type: "application/pdf",
      size: 14,
      uploadedAt: expect.any(String),
    };
    expect(finished.body).toEqual({ file });
    expect((await ana.list().expect(200)).body).toEqual({ files: [file] });
  });

  it("stores a Markdown file", async () => {
    const { body } = await ana.start({ name: "a.md", type: "text/markdown", size: 4 }).expect(201);
    test.storage.send(body.uploadUrl, { type: "text/markdown", content: "# Oi" });
    expect((await ana.finish(body.id)).status).toBe(200);
  });

  it("accepts a file of exactly 50 MB", async () => {
    expect(await ana.uploaded(50 * MB)).toEqual(expect.any(String));
  });

  it.each([
    ["another type", { name: "a.png", type: "image/png" }, ["name", "type"]],
    ["a type that does not match the name", { name: "a.md" }, ["type"]],
    ["an empty file", { size: 0 }, ["size"]],
    ["a file over 50 MB", { size: 50 * MB + 1 }, ["size"]],
    ["part of a byte", { size: 1.5 }, ["size"]],
    ["a missing name", { name: undefined }, ["name"]],
    ["a name with a folder", { name: "../a.pdf" }, ["name"]],
    ["a name with a line break", { name: "a\nb.pdf" }, ["name"]],
    ["a long name", { name: `${"a".repeat(252)}.pdf` }, ["name"]],
  ])("refuses %s", async (_name, changes, fields) => {
    const response = await ana
      .start({ name: "a.pdf", type: "application/pdf", size: 14, ...changes })
      .expect(400);
    expect(response.body.code).toBe("validation_failed");
    expect(Object.keys(response.body.fields).toSorted()).toEqual(fields);
    expect(await test.database.select().from(files)).toEqual([]);
  });

  it("can be finished again after the file arrives", async () => {
    const { id, uploadUrl } = await ana.started();
    expect((await ana.finish(id).expect(409)).body.code).toBe("file_not_received");
    test.storage.send(uploadUrl, pdf);
    await ana.finish(id).expect(200);
  });

  it("finishes twice without a second file", async () => {
    const id = await ana.uploaded();
    const again = await ana.finish(id).expect(200);
    expect((await ana.list()).body.files).toEqual([again.body.file]);
  });

  it.each([
    ["of another size", { ...pdf, size: 15 }],
    ["of another type", { ...pdf, type: "text/markdown" }],
    ["with other contents", { ...pdf, content: "PK not a pdf.." }],
  ])("refuses and deletes a stored file %s", async (_name, file) => {
    const { id, uploadUrl } = await ana.started();
    test.storage.send(uploadUrl, file);
    expect((await ana.finish(id).expect(422)).body.code).toBe("invalid_file");
    expect(test.storage.files.size).toBe(0);
    expect((await ana.list()).body).toEqual({ files: [] });
    await ana.finish(id).expect(404, notFound);
  });

  it("does not list or download an unfinished upload", async () => {
    const { id, uploadUrl } = await ana.started();
    test.storage.send(uploadUrl, pdf);
    expect((await ana.list().expect(200)).body).toEqual({ files: [] });
    await ana.download(id).expect(404, notFound);
    await ana.remove(id).expect(404, notFound);
  });

  it("does not finish an upload after 2 hours", async () => {
    const { id, uploadUrl } = await ana.started();
    test.storage.send(uploadUrl, pdf);
    await test.database.update(files).set({ addressExpiresAt: new Date(Date.now() - 1000) });
    expect((await ana.finish(id)).status).toBe(404);
  });

  it("lists files newest first, and keeps files with the same name", async () => {
    const first = await ana.uploaded();
    const second = await ana.uploaded();
    await test.database
      .update(files)
      .set({ storedAt: new Date(Date.now() - HOUR) })
      .where(eq(files.id, second));
    const { body } = await ana.list();
    expect(body.files.map(({ id }: { id: string }) => id)).toEqual([first, second]);
    expect(test.storage.files.size).toBe(2);
  });

  it("gives a download address for 5 minutes, with the original name", async () => {
    const id = await ana.uploaded(14, "Relatório.pdf");
    const { body } = await ana.download(id).expect(200);
    expect(body.url).toContain("seconds=300&download=Relat%C3%B3rio.pdf");
    const remaining = Date.parse(body.expiresAt) - Date.now();
    expect(remaining).toBeGreaterThan(290_000);
    expect(remaining).toBeLessThanOrEqual(300_000);
  });

  it("deletes a file from the list and from storage", async () => {
    const id = await ana.uploaded();
    expect((await ana.remove(id).expect(204)).text).toBe("");
    expect((await ana.list()).body).toEqual({ files: [] });
    expect(test.storage.files.size).toBe(0);
    await ana.download(id).expect(404, notFound);
    await ana.remove(id).expect(404, notFound);
    await ana.finish(id).expect(404, notFound);
  });

  it("hides the files of other users", async () => {
    const bia = await filesOf(test, "bia@example.com");
    const stored = await ana.uploaded();
    const { id: unfinished, uploadUrl } = await ana.started();
    test.storage.send(uploadUrl, pdf);

    expect((await bia.list()).body).toEqual({ files: [] });
    await bia.finish(unfinished).expect(404, notFound);
    for (const id of [stored, unknownId, "not-an-id"]) {
      /* eslint-disable no-await-in-loop -- one connection */
      await bia.finish(id).expect(404, notFound);
      await bia.download(id).expect(404, notFound);
      await bia.remove(id).expect(404, notFound);
      /* eslint-enable no-await-in-loop */
    }
    expect(test.storage.files.size).toBe(2);
    await ana.finish(unfinished).expect(200);
  });

  it("needs a session", async () => {
    const path = `/api/v1/files/${unknownId}`;
    const api = request(test.server);
    await api.get("/api/v1/files").expect(401);
    await api.post("/api/v1/files").expect(401);
    await api.post(`${path}/finish`).expect(401);
    await api.get(`${path}/download`).expect(401);
    expect((await api.delete(path)).status).toBe(401);
  });

  it("changes nothing when storage is unavailable, and can be tried again", async () => {
    const stored = await ana.uploaded();
    const { id, uploadUrl } = await ana.started();
    test.storage.send(uploadUrl, pdf);

    test.storage.setDown(true);
    const start = { name: "b.pdf", type: "application/pdf", size: 14 };
    expect((await ana.start(start).expect(503)).body).toEqual(unavailable);
    expect((await ana.finish(id).expect(503)).body).toEqual(unavailable);
    expect((await ana.download(stored).expect(503)).body).toEqual(unavailable);
    expect((await ana.remove(stored).expect(503)).body).toEqual(unavailable);
    expect((await ana.list()).body.files).toHaveLength(1);

    test.storage.setDown(false);
    await ana.finish(id).expect(200);
    await ana.remove(stored).expect(204);
  });

  it("keeps names and addresses out of the log", async () => {
    const id = await ana.uploaded(14, "private-name.pdf");
    test.storage.setDown(true);
    await ana.download(id).expect(503);
    expect(logged.join("\n")).toContain("Storage unavailable");
    expect(logged.join("\n")).not.toMatch(/private-name|storage\.test/);
  });
});
