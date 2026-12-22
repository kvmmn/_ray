import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it, vi } from "vitest";
import {
  ensureDailyNotifyIssue,
  formatNotifyComment,
  inspectLifeArtifacts,
  postIssueComment,
} from "./notify";

describe("formatNotifyComment", () => {
  it("includes still and video links when present", () => {
    const body = formatNotifyComment({
      date: "2026-12-07",
      repo: "kvmmn/_ray",
      gatesOk: true,
      hasStill: true,
      hasVideo: true,
      mediumId: "crimson-reef",
      deaths: 0,
    });
    expect(body).toMatch(/crimson-reef/);
    expect(body).toMatch(/قبول/);
    expect(body).toContain(
      "https://github.com/kvmmn/_ray/blob/life/frames/2026-12-07.png",
    );
    expect(body).toContain(
      "https://github.com/kvmmn/_ray/blob/life/frames/2026-12-07.mp4",
    );
  });

  it("notes missing media when unpublished", () => {
    const body = formatNotifyComment({
      date: "2026-12-07",
      repo: "kvmmn/_ray",
      gatesOk: false,
      hasStill: false,
      hasVideo: false,
    });
    expect(body).toMatch(/رد/);
    expect(body).toMatch(/منتشر نشد/);
  });
});

describe("inspectLifeArtifacts", () => {
  it("ignores quiet_day markers from other dates", () => {
    const dir = mkdtempSync(join(tmpdir(), "ray-notify-"));
    mkdirSync(join(dir, "frames"), { recursive: true });
    mkdirSync(join(dir, "events"), { recursive: true });
    mkdirSync(join(dir, "journal"), { recursive: true });
    writeFileSync(
      join(dir, "events", "events.jsonl"),
      `${JSON.stringify({ kind: "quiet_day", at: "2026-12-06T06:00:00.000Z", reason: "quota" })}\n`,
    );
    const arts = inspectLifeArtifacts(dir, "2026-12-07");
    expect(arts.quietDay).toBe(false);
  });

  it("detects frames and quiet_day marker", () => {
    const dir = mkdtempSync(join(tmpdir(), "ray-notify-"));
    mkdirSync(join(dir, "frames"), { recursive: true });
    mkdirSync(join(dir, "events"), { recursive: true });
    mkdirSync(join(dir, "journal"), { recursive: true });
    writeFileSync(join(dir, "frames", "2026-12-07.png"), "x");
    writeFileSync(
      join(dir, "events", "events.jsonl"),
      `${JSON.stringify({ kind: "quiet_day", at: "2026-12-07T06:00:00.000Z", reason: "quota" })}\n`,
    );
    writeFileSync(
      join(dir, "journal", "2026-12-07.gates.json"),
      `${JSON.stringify({ ok: true, checks: [], at: "x", unpublished: [] })}\n`,
    );
    const arts = inspectLifeArtifacts(dir, "2026-12-07");
    expect(arts.hasStill).toBe(true);
    expect(arts.hasVideo).toBe(false);
    expect(arts.gatesOk).toBe(true);
    expect(arts.quietDay).toBe(true);
  });
});

describe("GitHub helpers", () => {
  it("ensureDailyNotifyIssue reuses an existing open issue", async () => {
    const fetchImpl = vi.fn(async () => ({
      ok: true,
      status: 200,
      json: async () => ({
        items: [
          {
            number: 12,
            title: "Ray — daily life",
            html_url: "https://github.com/kvmmn/_ray/issues/12",
          },
        ],
      }),
      text: async () => "",
    }));
    const issue = await ensureDailyNotifyIssue("kvmmn/_ray", "t", fetchImpl);
    expect(issue.number).toBe(12);
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });

  it("postIssueComment posts the body", async () => {
    const fetchImpl = vi.fn(async (_url: string, init?: { body?: string }) => {
      expect(JSON.parse(init?.body ?? "{}").body).toMatch(/ری امروز/);
      return {
        ok: true,
        status: 201,
        json: async () => ({
          id: 99,
          html_url: "https://github.com/kvmmn/_ray/issues/12#issuecomment-99",
        }),
        text: async () => "",
      };
    });
    const comment = await postIssueComment(
      "kvmmn/_ray",
      12,
      formatNotifyComment({
        date: "2026-12-07",
        repo: "kvmmn/_ray",
        gatesOk: true,
        hasStill: false,
        hasVideo: false,
      }),
      "t",
      fetchImpl,
    );
    expect(comment.id).toBe(99);
  });
});
