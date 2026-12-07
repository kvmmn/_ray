import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

const NOTE = resolve("docs/notes/quarterly-review.md");

describe("quarterly review checkpoint (P10-4)", () => {
  it("records a concrete Europe/Berlin date ~90 days after formal birth", () => {
    expect(existsSync(NOTE)).toBe(true);
    const body = readFileSync(NOTE, "utf8");
    expect(body).toContain("2027-03-07");
    expect(body).toContain("۲۰۲۷-۰۳-۰۷");
    expect(body).toContain("Europe/Berlin");
    expect(body).toContain("formal-birth.md");
    expect(body).toContain("زیبایی‌شناسی");
    expect(body).toContain("GPU");
    expect(body).toContain("دفترچه");
    expect(body).toContain("Nest");
    expect(body).toContain("مرگ");
  });
});
