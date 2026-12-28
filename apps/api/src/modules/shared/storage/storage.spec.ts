import { describe, expect, it, vi } from "vitest";
import { createStorage } from "./create-storage";
import { FakeStorage } from "./fake-storage";
import { StorageUnavailableError } from "./storage.service";

const settings = {
  provider: "supabase",
  url: "https://project.test",
  secretKey: "secret-key",
} as const;
const path = "ana/file-1";

/** Answers each request in order, and keeps what was asked. */
function storageThatAnswers(...answers: Response[]) {
  const request = vi.fn<typeof fetch>(async () => answers.shift()!);
  const asked = () =>
    request.mock.calls.map(([url, init]) => ({
      call: `${init?.method ?? "GET"} ${String(url)}`,
      key: new Headers(init?.headers).get("apikey"),
      range: new Headers(init?.headers).get("range"),
      body: init?.body === undefined ? undefined : (JSON.parse(String(init.body)) as unknown),
    }));
  return { storage: createStorage(settings, request), asked };
}

// Supabase answers 400 and puts the real status in the body.
const missing = () =>
  Response.json(
    { statusCode: "404", error: "not_found", message: "Object not found", code: "NoSuchKey" },
    { status: 400 },
  );

describe("Supabase storage", () => {
  it("creates an address for one upload", async () => {
    const { storage, asked } = storageThatAnswers(
      Response.json({ url: "/object/upload/sign/user-files/ana/file-1?token=abc", token: "abc" }),
    );
    expect(await storage.createUploadUrl(path)).toBe(
      "https://project.test/storage/v1/object/upload/sign/user-files/ana/file-1?token=abc",
    );
    expect(asked()).toMatchObject([
      {
        call: "POST https://project.test/storage/v1/object/upload/sign/user-files/ana/file-1",
        key: "secret-key",
      },
    ]);
  });

  it("creates a download address that keeps the original name", async () => {
    const { storage, asked } = storageThatAnswers(
      Response.json({ signedURL: "/object/sign/user-files/ana/file-1?token=abc" }),
    );
    expect(await storage.createDownloadUrl(path, "Relatório & 1.pdf", 300)).toBe(
      "https://project.test/storage/v1/object/sign/user-files/ana/file-1?token=abc&download=Relat%C3%B3rio%20%26%201.pdf",
    );
    expect(asked()).toMatchObject([{ body: { expiresIn: 300 } }]);
  });

  it("describes a stored file and reads only its beginning", async () => {
    const { storage, asked } = storageThatAnswers(
      Response.json({ size: 5000, content_type: "text/markdown; charset=utf-8" }),
      new Response("# Hello", { status: 206 }),
    );
    expect(await storage.inspect(path, 1024)).toEqual({
      size: 5000,
      type: "text/markdown",
      beginning: new TextEncoder().encode("# Hello"),
    });
    expect(asked()).toMatchObject([
      { call: "GET https://project.test/storage/v1/object/info/user-files/ana/file-1" },
      {
        call: "GET https://project.test/storage/v1/object/authenticated/user-files/ana/file-1",
        range: "bytes=0-1023",
      },
    ]);
  });

  it("does not ask for the beginning of an empty file", async () => {
    const { storage } = storageThatAnswers(
      Response.json({ size: 0, content_type: "application/pdf" }),
    );
    expect(await storage.inspect(path, 1024)).toMatchObject({ size: 0 });
  });

  it("finds nothing when no file was stored", async () => {
    const { storage } = storageThatAnswers(missing());
    expect(await storage.inspect(path, 1024)).toBeUndefined();
  });

  it("deletes a file, also when it is already gone", async () => {
    const { storage, asked } = storageThatAnswers(Response.json([]));
    await storage.delete(path);
    expect(asked()).toMatchObject([
      {
        call: "DELETE https://project.test/storage/v1/object/user-files",
        body: { prefixes: [path] },
      },
    ]);
  });

  it("does not take a missing bucket for a missing file", async () => {
    const { storage } = storageThatAnswers(
      Response.json({ statusCode: "404", code: "NoSuchBucket" }, { status: 400 }),
    );
    await expect(storage.inspect(path, 1024)).rejects.toBeInstanceOf(StorageUnavailableError);
  });

  it("reports a refusal without the key, the path, or the answer", async () => {
    const { storage } = storageThatAnswers(new Response("secret-key ana/file-1", { status: 403 }));
    const error = await storage.createUploadUrl(path).catch((reason: unknown) => reason);
    expect(error).toBeInstanceOf(StorageUnavailableError);
    expect(String(error)).toContain("403");
    expect(String(error)).not.toMatch(/secret-key|ana/);
  });

  it("reports an answer that it does not understand", async () => {
    const { storage } = storageThatAnswers(Response.json({}));
    await expect(storage.createUploadUrl(path)).rejects.toBeInstanceOf(StorageUnavailableError);
  });

  it("stops waiting when storage does not answer", async () => {
    const request = vi.fn<typeof fetch>(
      (_url, init) =>
        new Promise((_resolve, reject) => {
          init?.signal?.addEventListener("abort", () => reject(new Error("timeout")));
        }),
    );
    await expect(createStorage(settings, request, 20).delete(path)).rejects.toBeInstanceOf(
      StorageUnavailableError,
    );
  });

  it("uses the fake storage when told to", () => {
    expect(createStorage({ provider: "fake" })).toBeInstanceOf(FakeStorage);
  });
});
