import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  authorizeGuardianRequest,
  evaluateLifeDay,
  formatMissedDayComment,
  runGuardianCheck,
  utcDateString,
} from "./guardian.js";

describe("nest guardian (P8-7)", () => {
  it("formats UTC dates as YYYY-MM-DD", () => {
    assert.equal(utcDateString(new Date("2026-12-07T15:30:00.000Z")), "2026-12-07");
  });

  it("marks a day missed when journal and frame are absent", () => {
    const missed = evaluateLifeDay({
      journalDates: ["2026-12-01"],
      frameDates: ["2026-12-01"],
      expectedDate: "2026-12-07",
    });
    assert.equal(missed.missed, true);
    assert.equal(missed.hasJournal, false);
    assert.equal(missed.hasFrame, false);
  });

  it("marks a day present when only the journal exists", () => {
    const ok = evaluateLifeDay({
      journalDates: ["2026-12-07"],
      frameDates: [],
      expectedDate: "2026-12-07",
    });
    assert.equal(ok.missed, false);
    assert.equal(ok.present, true);
  });

  it("builds a Persian missed-day comment", () => {
    const body = formatMissedDayComment({
      date: "2026-12-07",
      repo: "kvmmn/_ray",
      branch: "life",
      hasJournal: false,
      hasFrame: false,
    });
    assert.match(body, /نگهبان آشیانه/);
    assert.match(body, /2026-12-07/);
    assert.match(body, /P8-7/);
  });

  it("notifies on a missing-day fixture via mocked GitHub", async () => {
    const calls = [];
    const fetchImpl = async (url, init = {}) => {
      calls.push({ url, method: init.method || "GET", body: init.body });
      if (String(url).includes("/search/issues")) {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            items: [
              {
                number: 42,
                title: "Ray — daily life",
                html_url: "https://github.com/kvmmn/_ray/issues/42",
              },
            ],
          }),
          text: async () => "",
        };
      }
      if (String(url).includes("/issues/42/comments")) {
        return {
          ok: true,
          status: 201,
          json: async () => ({
            id: 99,
            html_url: "https://github.com/kvmmn/_ray/issues/42#issuecomment-99",
          }),
          text: async () => "",
        };
      }
      return { ok: false, status: 500, json: async () => ({}), text: async () => "no" };
    };

    const result = await runGuardianCheck({
      expectedDate: "2026-12-07",
      listings: { journalDates: [], frameDates: [] },
      fetchImpl,
      env: {
        LIFE_REPO: "kvmmn/_ray",
        LIFE_BRANCH: "life",
        GITHUB_TOKEN: "test-token",
      },
    });

    assert.equal(result.evaluation.missed, true);
    assert.equal(result.notified, true);
    assert.equal(result.issue.number, 42);
    assert.match(result.comment, /2026-12-07/);
    assert.ok(calls.some((c) => String(c.url).includes("/issues/42/comments")));
  });

  it("dry-run skips the notify comment on a miss", async () => {
    const result = await runGuardianCheck({
      expectedDate: "2026-12-07",
      listings: { journalDates: [], frameDates: [] },
      dryRun: true,
      env: { LIFE_REPO: "kvmmn/_ray", LIFE_BRANCH: "life", GITHUB_TOKEN: "x" },
      fetchImpl: async () => {
        throw new Error("should not fetch");
      },
    });
    assert.equal(result.evaluation.missed, true);
    assert.equal(result.notified, false);
    assert.equal(result.dryRun, true);
    assert.ok(result.comment);
  });

  it("authorizes Bearer CRON_SECRET", () => {
    const ok = authorizeGuardianRequest(
      { headers: { authorization: "Bearer s3cret" } },
      { CRON_SECRET: "s3cret" },
    );
    assert.equal(ok.ok, true);
    const bad = authorizeGuardianRequest(
      { headers: { authorization: "Bearer nope" } },
      { CRON_SECRET: "s3cret" },
    );
    assert.equal(bad.ok, false);
  });
});
