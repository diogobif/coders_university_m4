import { DrizzleQueryError } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import { describeError } from "./api-exception.filter";

describe("describeError", () => {
  it("leaves query values out of the log", () => {
    const cause = Object.assign(new Error("connection lost for ana@example.com"), {
      code: "08006",
    });
    const error = new DrizzleQueryError(
      "insert into users",
      ["ana@example.com", "$2b$hash"],
      cause,
    );
    const description = describeError(error);
    expect(description).toContain("08006");
    expect(description).not.toMatch(/ana@example|\$2b\$/);
  });

  it("keeps the stack of other errors", () => {
    expect(describeError(new TypeError("x is undefined"))).toContain("x is undefined");
  });
});
