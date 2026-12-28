import { describe, expect, it } from "vitest";
import { matchesType, typeOfName } from "./file-rules";

const bytes = (text: string) => new TextEncoder().encode(text);

describe("typeOfName", () => {
  it.each([
    ["report.pdf", "application/pdf"],
    ["REPORT.PDF", "application/pdf"],
    ["notes.v2.md", "text/markdown"],
    ["report.pdf.exe", undefined],
    ["pdf", undefined],
    [".md", undefined],
  ])("reads %s as %s", (name, type) => {
    expect(typeOfName(name)).toBe(type);
  });
});

describe("matchesType", () => {
  it("knows a PDF by its signature", () => {
    expect(matchesType("application/pdf", bytes("%PDF-1.7\n..."), true)).toBe(true);
    expect(matchesType("application/pdf", bytes("PK zip"), true)).toBe(false);
    expect(matchesType("application/pdf", bytes(""), true)).toBe(false);
  });

  it("accepts readable text as Markdown", () => {
    expect(matchesType("text/markdown", bytes("# Olá, 世界 🎉"), true)).toBe(true);
  });

  it("refuses binary content as Markdown", () => {
    expect(matchesType("text/markdown", new Uint8Array([0x23, 0x00, 0x41]), true)).toBe(false);
    expect(matchesType("text/markdown", new Uint8Array([0xff, 0xfe, 0x41]), true)).toBe(false);
  });

  it("allows a character that is cut where the beginning ends, but not where the file ends", () => {
    const cut = bytes("Olá").subarray(0, 3);
    expect(matchesType("text/markdown", cut, false)).toBe(true);
    expect(matchesType("text/markdown", cut, true)).toBe(false);
  });
});
