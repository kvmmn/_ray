import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import {
  DAILY_NOTIFY_ISSUE_TITLE,
  ensureDailyNotifyIssue,
  formatNotifyComment,
  inspectLifeArtifacts,
  postIssueComment,
  type NotifyPayload,
} from "./notify";
import { parseLifeState } from "./state";

export type NotifyCliOptions = {
  repo: string;
  lifeDir: string;
  date: string;
  token: string;
  dryRun: boolean;
  help: boolean;
};

export const NOTIFY_USAGE = [
  "Usage: npm run notify-day -- [options]",
  "",
  "Post Kawe’s daily ping as a GitHub issue comment (P6-7).",
  "",
  "Options:",
  "  --repo <owner/name>   Repository (default: $GITHUB_REPOSITORY)",
  "  --life-dir <path>     Checked-out life branch root (required)",
  "  --date <YYYY-MM-DD>   Day stamp (default: UTC today)",
  "  --token <token>       GitHub token (default: $GITHUB_TOKEN / $GH_TOKEN)",
  "  --dry-run             Print comment body; do not call the API",
  "  -h, --help            Show this help",
].join("\n");

export function parseNotifyArgs(argv: string[]): NotifyCliOptions {
  let repo = process.env.GITHUB_REPOSITORY?.trim() || "";
  let lifeDir = "";
  let date = new Date().toISOString().slice(0, 10);
  let token =
    process.env.GITHUB_TOKEN?.trim() || process.env.GH_TOKEN?.trim() || "";
  let dryRun = false;
  let help = false;

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i]!;
    if (arg === "-h" || arg === "--help") {
      help = true;
      continue;
    }
    if (arg === "--repo") {
      const raw = argv[++i];
      if (!raw) throw new Error("--repo requires owner/name");
      repo = raw;
      continue;
    }
    if (arg === "--life-dir") {
      const raw = argv[++i];
      if (!raw) throw new Error("--life-dir requires a path");
      lifeDir = raw;
      continue;
    }
    if (arg === "--date") {
      const raw = argv[++i];
      if (!raw) throw new Error("--date requires YYYY-MM-DD");
      date = raw;
      continue;
    }
    if (arg === "--token") {
      const raw = argv[++i];
      if (!raw) throw new Error("--token requires a value");
      token = raw;
      continue;
    }
    if (arg === "--dry-run") {
      dryRun = true;
      continue;
    }
    throw new Error(`Unknown argument: ${arg}`);
  }

  if (!help) {
    if (!lifeDir.trim()) throw new Error("--life-dir is required");
    if (!repo.trim()) throw new Error("--repo or GITHUB_REPOSITORY is required");
    if (!dryRun && !token.trim()) {
      throw new Error("--token or GITHUB_TOKEN is required unless --dry-run");
    }
  }

  return { repo, lifeDir, date, token, dryRun, help };
}

export async function runNotifyCli(options: NotifyCliOptions): Promise<{
  body: string;
  issueNumber?: number;
  commentUrl?: string;
  dryRun: boolean;
}> {
  const arts = inspectLifeArtifacts(options.lifeDir, options.date);
  let mediumId: string | null = null;
  let deaths: number | undefined;
  const statePath = join(options.lifeDir, "state", "life-state.json");
  if (existsSync(statePath)) {
    try {
      const state = parseLifeState(
        new TextDecoder("utf-8").decode(readFileSync(statePath)),
      );
      mediumId = state.turn?.mediumId ?? null;
      deaths = state.deaths;
    } catch {
      // optional snapshot
    }
  }

  const payload: NotifyPayload = {
    date: options.date,
    repo: options.repo,
    gatesOk: arts.gatesOk,
    hasStill: arts.hasStill,
    hasVideo: arts.hasVideo,
    mediumId,
    deaths,
    quietDay: arts.quietDay,
  };
  const body = formatNotifyComment(payload);

  const journalDir = join(options.lifeDir, "journal");
  mkdirSync(journalDir, { recursive: true });
  writeFileSync(join(journalDir, `${options.date}.notify.md`), body);

  if (options.dryRun) {
    return { body, dryRun: true };
  }

  const issue = await ensureDailyNotifyIssue(options.repo, options.token);
  const comment = await postIssueComment(
    options.repo,
    issue.number,
    body,
    options.token,
  );
  return {
    body,
    issueNumber: issue.number,
    commentUrl: comment.html_url,
    dryRun: false,
  };
}

export function formatNotifySummary(result: {
  dryRun: boolean;
  issueNumber?: number;
  commentUrl?: string;
}): string {
  if (result.dryRun) {
    return `notify-day dry-run issue="${DAILY_NOTIFY_ISSUE_TITLE}"`;
  }
  return (
    `notify-day ok issue=#${result.issueNumber} ` +
    `comment=${result.commentUrl ?? "-"}`
  );
}
