import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

const FIXTURE = resolve("docs/fixtures/trial-7d");
const PACKET = resolve("docs/notes/kawe-trial-review.md");

describe("Kawe trial review packet (P10-2 → P10-3)", () => {
  it("ships a 7/7 fixture and records Kawe تأیید for formal birth", () => {
    expect(existsSync(PACKET)).toBe(true);
    const packet = readFileSync(PACKET, "utf8");
    expect(packet).toContain("تأیید");
    expect(packet).toContain("P10-3");
    expect(packet).not.toContain("در انتظار");

    const report = JSON.parse(
      readFileSync(resolve(FIXTURE, "trial-report.json"), "utf8"),
    );
    expect(report.ok).toBe(true);
    expect(report.succeeded).toBe(7);
    expect(report.medium).toBe("crimson-reef");
    expect(existsSync(resolve(FIXTURE, "days/day-07/events.jsonl"))).toBe(true);

    const md = readFileSync(resolve(FIXTURE, "trial-report.md"), "utf8");
    expect(md).toContain("۷ از ۷");
  });
});
