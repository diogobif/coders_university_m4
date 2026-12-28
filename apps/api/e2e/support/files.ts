import request from "supertest";
import { createSession } from "../../src/modules/auth/domain/session";
import { DrizzleSessions } from "../../src/modules/auth/infrastructure/drizzle-sessions";
import type { SentFile } from "../../src/modules/shared/storage/fake-storage";
import type { TestApp } from "./test-app";
import { addUser } from "./users";

export const MB = 1024 * 1024;
export const pdf: SentFile = { type: "application/pdf", content: "%PDF-1.7 hello" };
export const pdfOf = (size: number): SentFile => ({ ...pdf, size });

/** The requests of one signed-in user. */
export async function filesOf(test: TestApp, email: string) {
  const user = await addUser(test.database, { email });
  const session = createSession();
  await new DrizzleSessions(test.database).start(user.id, session);
  const call = (method: "get" | "post" | "delete", path = "") =>
    request(test.server)[method](`/api/v1/files${path}`).set("cookie", `session=${session.token}`);

  const start = (body: object) => call("post").send(body);
  const finish = (id: string) => call("post", `/${id}/finish`);
  return {
    userId: user.id,
    start,
    finish,
    list: () => call("get"),
    download: (id: string) => call("get", `/${id}/download`),
    remove: (id: string) => call("delete", `/${id}`),
    /** Starts an upload that is expected to be accepted. */
    async started(size = 14, name = "report.pdf") {
      const { body } = await start({ name, type: "application/pdf", size }).expect(201);
      return body as { id: string; uploadUrl: string; expiresAt: string };
    },
    /** Uploads a whole file and returns its id. */
    async uploaded(size = 14, name = "report.pdf") {
      const { body } = await start({ name, type: "application/pdf", size }).expect(201);
      test.storage.send(body.uploadUrl, pdfOf(size));
      await finish(body.id).expect(200);
      return body.id as string;
    },
  };
}

export type UserFiles = Awaited<ReturnType<typeof filesOf>>;
