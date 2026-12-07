import {
  mkdtempSync,
  readFileSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { describe, expect, it } from "vitest";
import {
  appendKaweReaction,
  applyKaweReactionToSheet,
  formatKaweReactionBlock,
  listKaweReactionBlocks,
  normalizeKaweReaction,
  readKaweReactions,
  searchKaweReactions,
  writeKaweReactions,
} from "./kawe-reaction";
import {
  formatKaweReactionSummary,
  parseKaweReactionArgs,
  runKaweReactionCli,
} from "./kawe-reaction-cli";

const FIXTURE = resolve("docs/fixtures/weekly-sheet");

describe("kawe reaction (P9-4)", () => {
  it("normalizes score and labels", () => {
    const r = normalizeKaweReaction({
      weekStart: "2026-12-01",
      weekEnd: "2026-12-07",
      score: 4,
      labels: [" رنگ ", "گرما", "رنگ"],
      note: "قرمز این هفته قشنگ بود",
      at: "2026-12-07T15:00:00.000Z",
      id: "kr-fixture",
    });
    expect(r.labels).toEqual(["رنگ", "گرما"]);
    expect(r.version).toBe("p9-4");
    expect(() =>
      normalizeKaweReaction({
        weekStart: "2026-12-01",
        weekEnd: "2026-12-07",
        score: 9,
      }),
    ).toThrow(/score/);
  });

  it("appends JSONL and searches by label / score", () => {
    const dir = mkdtempSync(join(tmpdir(), "ray-kr-"));
    const store = join(dir, "reactions.jsonl");
    appendKaweReaction(store, {
      weekStart: "2026-12-01",
      weekEnd: "2026-12-07",
      score: 4,
      labels: ["رنگ", "گرما"],
      note: "خوب",
      at: "2026-12-07T15:00:00.000Z",
      id: "kr-1",
    });
    appendKaweReaction(store, {
      weekStart: "2026-12-01",
      weekEnd: "2026-12-07",
      score: 2,
      labels: ["مرگ", "سرد"],
      at: "2026-12-07T16:00:00.000Z",
      id: "kr-2",
    });
    const all = readKaweReactions(store);
    expect(all).toHaveLength(2);
    expect(searchKaweReactions(all, { label: "رنگ" }).map((r) => r.id)).toEqual([
      "kr-1",
    ]);
    expect(searchKaweReactions(all, { minScore: 4 }).map((r) => r.id)).toEqual([
      "kr-1",
    ]);
    expect(
      searchKaweReactions(all, { labels: ["مرگ"], maxScore: 2 }).map((r) => r.id),
    ).toEqual(["kr-2"]);
  });

  it("embeds a searchable block into the weekly sheet", () => {
    const sheet = readFileSync(resolve(FIXTURE, "sheet.md"), "utf8").replace(
      /<!--\s*kawe-reaction[\s\S]*?<!--\s*\/kawe-reaction\s*-->\n*/g,
      "",
    );
    const reaction = normalizeKaweReaction({
      id: "kr-embed",
      weekStart: "2026-12-01",
      weekEnd: "2026-12-07",
      score: 5,
      labels: ["آرام"],
      note: "نفس هفته آرام بود",
      at: "2026-12-07T15:00:00.000Z",
    });
    const updated = applyKaweReactionToSheet(sheet, reaction);
    expect(updated).toContain('<!-- kawe-reaction id="kr-embed"');
    const blocks = listKaweReactionBlocks(updated);
    expect(blocks.find((b) => b.id === "kr-embed")?.labels).toContain("آرام");
    expect(formatKaweReactionBlock(reaction)).toContain("امتیاز `5/5`");
  });

  it("fixture reactions.jsonl is searchable", () => {
    const store = resolve(FIXTURE, "reactions.jsonl");
    const all = readKaweReactions(store);
    expect(all.length).toBeGreaterThanOrEqual(1);
    const hit = searchKaweReactions(all, { label: "رنگ" });
    expect(hit.length).toBeGreaterThanOrEqual(1);
    expect(hit[0]?.weekStart).toBe("2026-12-01");
    expect(hit[0]?.sheet).toContain("sheet.md");
  });

  it("CLI add + search round-trip", () => {
    const dir = mkdtempSync(join(tmpdir(), "ray-kr-cli-"));
    const sheetPath = join(dir, "sheet.md");
    const storePath = join(dir, "reactions.jsonl");
    writeFileSync(
      sheetPath,
      `<div dir="rtl">\n\n# برگه\n\n## یادداشت برای کاوه\n\nجای خالی\n\n</div>\n`,
    );

    const added = runKaweReactionCli(
      parseKaweReactionArgs([
        "add",
        "--end",
        "2026-12-07",
        "--score",
        "3",
        "--label",
        "آزمایش",
        "--note",
        "تست",
        "--sheet",
        sheetPath,
        "--store",
        storePath,
        "--at",
        "2026-12-07T18:00:00.000Z",
        "--author",
        "کاوه",
      ]),
    );
    expect(added.mode).toBe("add");
    expect(formatKaweReactionSummary(added)).toMatch(/kawe-react add/);
    expect(readFileSync(sheetPath, "utf8")).toContain("kawe-reaction");
    expect(readKaweReactions(storePath)).toHaveLength(1);

    const found = runKaweReactionCli(
      parseKaweReactionArgs([
        "search",
        "--store",
        storePath,
        "--label",
        "آزمایش",
        "--min-score",
        "3",
      ]),
    );
    expect(found.mode).toBe("search");
    if (found.mode === "search") {
      expect(found.matches).toHaveLength(1);
      expect(found.matches[0]?.note).toBe("تست");
    }
  });

  it("can rewrite fixture store deterministically", () => {
    // Guards the checked-in sample shape without mutating it in CI.
    const sample = normalizeKaweReaction({
      id: "kr-20261207-fixture",
      at: "2026-12-07T15:00:00.000Z",
      author: "کاوه",
      weekStart: "2026-12-01",
      weekEnd: "2026-12-07",
      sheet: "docs/fixtures/weekly-sheet/sheet.md",
      score: 4,
      note: "قرمز این هفته قشنگ بود؛ مرگ روز پنجم تند بود.",
      labels: ["رنگ", "گرما", "مرگ-تند"],
    });
    const dir = mkdtempSync(join(tmpdir(), "ray-kr-fix-"));
    const path = join(dir, "reactions.jsonl");
    writeKaweReactions(path, [sample]);
    expect(readKaweReactions(path)[0]).toEqual(sample);
  });
});
