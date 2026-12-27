import { describe, expect, it } from "vitest";
import { HelloController } from "./hello.controller";

describe("HelloController", () => {
  it("returns the Hello World message", () => {
    expect(new HelloController().getHello()).toEqual({ message: "Hello World" });
  });
});
