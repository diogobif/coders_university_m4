// @vitest-environment node
import { describe, expect, it } from "vitest";
import { passwordProblem } from "./password";

// Keep these examples the same as in apps/api/src/modules/auth/domain/password.spec.ts.
const examples: [string, string, ReturnType<typeof passwordProblem>][] = [
  ["eight characters", "abcdefg1", undefined],
  ["72 bytes", `${"a".repeat(71)}1`, undefined],
  ["accented letters", "ééééééé1", undefined],
  ["spaces and symbols", "a b-c_d 1", undefined],
  ["seven characters", "abcdef1", "too_short"],
  ["four emoji and two others", "😀😀😀😀a1", "too_short"],
  ["73 bytes", `${"a".repeat(72)}1`, "too_long"],
  ["37 characters that take 73 bytes", `${"é".repeat(36)}1`, "too_long"],
  ["no number", "abcdefgh", "no_number"],
  ["no letter", "12345678", "no_letter"],
];

describe("passwordProblem", () => {
  it.each(examples)("checks a password with %s", (_name, password, problem) => {
    expect(passwordProblem(password)).toBe(problem);
  });
});
