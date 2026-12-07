import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  listFrameMedia,
  listJournalDates,
  markdownToHtml,
  rawUrl,
  lifeConfig,
} from "./life-media.js";

describe("life media (P8-6)", () => {
  it("builds raw URLs for the life branch", () => {
    assert.equal(
      rawUrl("kvmmn/_ray", "life", "journal/2026-12-07.md"),
      "https://raw.githubusercontent.com/kvmmn/_ray/life/journal/2026-12-07.md",
    );
  });

  it("lists journal dates newest first", () => {
    const dates = listJournalDates([
      { type: "file", name: ".gitkeep" },
      { type: "file", name: "2026-12-01.md" },
      { type: "file", name: "2026-12-07.md" },
      { type: "dir", name: "archive" },
    ]);
    assert.deepEqual(dates, ["2026-12-07", "2026-12-01"]);
  });

  it("lists frame media dates and latest flags", () => {
    const media = listFrameMedia([
      { type: "file", name: "latest.png" },
      { type: "file", name: "latest.mp4" },
      { type: "file", name: "2026-12-07.png" },
      { type: "file", name: "2026-12-07.mp4" },
      { type: "file", name: ".gitkeep" },
    ]);
    assert.equal(media.hasLatestMp4, true);
    assert.equal(media.hasLatestPng, true);
    assert.deepEqual(media.dates, ["2026-12-07"]);
  });

  it("renders a minimal RTL journal markdown subset", () => {
    const html = markdownToHtml(
      "# عنوان\n\n- مورد\n\nمتن **ضخیم** و `کد`.\n",
    );
    assert.match(html, /<h1>عنوان<\/h1>/);
    assert.match(html, /<li>مورد<\/li>/);
    assert.match(html, /<strong>ضخیم<\/strong>/);
    assert.match(html, /<code>کد<\/code>/);
  });

  it("reads LIFE_REPO / LIFE_BRANCH from env", () => {
    const cfg = lifeConfig({
      LIFE_REPO: "acme/ray",
      LIFE_BRANCH: "life-staging",
    });
    assert.equal(cfg.repo, "acme/ray");
    assert.equal(cfg.branch, "life-staging");
  });
});
