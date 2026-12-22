import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import type { QualityGateReport } from "./quality-gates";

export const DAILY_NOTIFY_ISSUE_TITLE = "Ray — daily life";
export const DAILY_NOTIFY_ISSUE_LABEL = "ray-daily";

export type NotifyPayload = {
  /** UTC YYYY-MM-DD */
  date: string;
  /** `owner/repo` */
  repo: string;
  gatesOk: boolean | null;
  hasStill: boolean;
  hasVideo: boolean;
  mediumId?: string | null;
  deaths?: number;
  quietDay?: boolean;
};

export type NotifyLinks = {
  still: string | null;
  video: string | null;
  gates: string | null;
  lifeBranch: string;
};

export function lifeMediaLinks(
  repo: string,
  date: string,
  hasStill: boolean,
  hasVideo: boolean,
): NotifyLinks {
  const base = `https://github.com/${repo}/blob/life`;
  return {
    still: hasStill ? `${base}/frames/${date}.png` : null,
    video: hasVideo ? `${base}/frames/${date}.mp4` : null,
    gates: `${base}/journal/${date}.gates.json`,
    lifeBranch: `https://github.com/${repo}/tree/life`,
  };
}

/** One short daily ping for Kawe (Persian body + raw links). */
export function formatNotifyComment(payload: NotifyPayload): string {
  const links = lifeMediaLinks(
    payload.repo,
    payload.date,
    payload.hasStill,
    payload.hasVideo,
  );
  const gateWord =
    payload.gatesOk === null
      ? "نامشخص"
      : payload.gatesOk
        ? "قبول"
        : "رد";
  const medium = payload.mediumId?.trim() || "—";
  const deaths =
    typeof payload.deaths === "number" ? String(payload.deaths) : "—";
  const quiet = payload.quietDay ? "؛ روز آرام" : "";

  const lines: string[] = [
    `ری امروز (${payload.date}) بیدار شد — medium=\`${medium}\`، دروازه=${gateWord}، مرگ‌ها=${deaths}${quiet}.`,
    "",
  ];

  if (links.still) {
    lines.push(`تصویر: ${links.still}`);
  } else {
    lines.push("تصویر: منتشر نشد (دروازه یا رندر).");
  }
  if (links.video) {
    lines.push(`ویدیو: ${links.video}`);
  } else {
    lines.push("ویدیو: منتشر نشد (دروازه یا رندر).");
  }
  lines.push(`گزارش کیفیت: ${links.gates}`);
  lines.push(`شاخه‌ی life: ${links.lifeBranch}`);
  lines.push("");
  lines.push("_خودکار از `life.yml` (P6-7)._");
  return `${lines.join("\n")}\n`;
}

export function readGatesOk(reportPath: string): boolean | null {
  if (!existsSync(reportPath)) return null;
  try {
    const raw = new TextDecoder("utf-8").decode(readFileSync(reportPath));
    const report = JSON.parse(raw) as QualityGateReport;
    return typeof report.ok === "boolean" ? report.ok : null;
  } catch {
    return null;
  }
}

export function inspectLifeArtifacts(
  lifeDir: string,
  date: string,
): {
  hasStill: boolean;
  hasVideo: boolean;
  gatesPath: string;
  gatesOk: boolean | null;
  quietDay: boolean;
} {
  const frames = join(lifeDir, "frames");
  const gatesPath = join(lifeDir, "journal", `${date}.gates.json`);
  const eventsPath = join(lifeDir, "events", "events.jsonl");
  let quietDay = false;
  if (existsSync(eventsPath)) {
    const text = new TextDecoder("utf-8").decode(readFileSync(eventsPath));
    for (const line of text.split(/\r?\n/)) {
      const trimmed = line.trim();
      if (!trimmed) continue;
      try {
        const ev = JSON.parse(trimmed) as { kind?: string; at?: string };
        if (ev.kind !== "quiet_day") continue;
        // Only count quiet_day events for the requested date (legacy rows without `at` still match).
        if (!ev.at || ev.at.slice(0, 10) === date) {
          quietDay = true;
          break;
        }
      } catch {
        /* ignore malformed lines */
      }
    }
  }
  return {
    hasStill: existsSync(join(frames, `${date}.png`)),
    hasVideo: existsSync(join(frames, `${date}.mp4`)),
    gatesPath,
    gatesOk: readGatesOk(gatesPath),
    quietDay,
  };
}

export type GithubIssue = { number: number; title: string; html_url: string };

export type GithubFetch = (
  input: string,
  init?: {
    method?: string;
    headers?: Record<string, string>;
    body?: string;
  },
) => Promise<{
  ok: boolean;
  status: number;
  json: () => Promise<unknown>;
  text: () => Promise<string>;
}>;

function apiHeaders(token: string): Record<string, string> {
  return {
    Accept: "application/vnd.github+json",
    Authorization: `Bearer ${token}`,
    "X-GitHub-Api-Version": "2022-11-28",
    "User-Agent": "ray-life-notify",
  };
}

/** Find open issue with the daily-life title, or create one. */
export async function ensureDailyNotifyIssue(
  repo: string,
  token: string,
  fetchImpl: GithubFetch = fetch as GithubFetch,
): Promise<GithubIssue> {
  const q = encodeURIComponent(
    `repo:${repo} is:issue is:open in:title "${DAILY_NOTIFY_ISSUE_TITLE}"`,
  );
  const searchRes = await fetchImpl(
    `https://api.github.com/search/issues?q=${q}&per_page=5`,
    { headers: apiHeaders(token) },
  );
  if (searchRes.ok) {
    const data = (await searchRes.json()) as {
      items?: Array<{ number: number; title: string; html_url: string }>;
    };
    const hit = data.items?.find((i) => i.title === DAILY_NOTIFY_ISSUE_TITLE);
    if (hit) {
      return {
        number: hit.number,
        title: hit.title,
        html_url: hit.html_url,
      };
    }
  }

  const createRes = await fetchImpl(`https://api.github.com/repos/${repo}/issues`, {
    method: "POST",
    headers: { ...apiHeaders(token), "Content-Type": "application/json" },
    body: JSON.stringify({
      title: DAILY_NOTIFY_ISSUE_TITLE,
      body: [
        "Pinned thread for Ray’s daily wake pings (P6-7).",
        "Each `life.yml` run adds a short comment: one sentence, still, video.",
        "Watch this issue to get GitHub notifications.",
      ].join("\n\n"),
      labels: [DAILY_NOTIFY_ISSUE_LABEL],
    }),
  });

  if (!createRes.ok) {
    // Label may not exist — retry without labels.
    const retry = await fetchImpl(`https://api.github.com/repos/${repo}/issues`, {
      method: "POST",
      headers: { ...apiHeaders(token), "Content-Type": "application/json" },
      body: JSON.stringify({
        title: DAILY_NOTIFY_ISSUE_TITLE,
        body: "Pinned thread for Ray’s daily wake pings (P6-7).",
      }),
    });
    if (!retry.ok) {
      const detail = await retry.text();
      throw new Error(
        `Failed to create notify issue (${retry.status}): ${detail.slice(0, 400)}`,
      );
    }
    const issue = (await retry.json()) as GithubIssue;
    return {
      number: issue.number,
      title: issue.title,
      html_url: issue.html_url,
    };
  }

  const issue = (await createRes.json()) as GithubIssue;
  return {
    number: issue.number,
    title: issue.title,
    html_url: issue.html_url,
  };
}

export async function postIssueComment(
  repo: string,
  issueNumber: number,
  body: string,
  token: string,
  fetchImpl: GithubFetch = fetch as GithubFetch,
): Promise<{ id: number; html_url: string }> {
  const res = await fetchImpl(
    `https://api.github.com/repos/${repo}/issues/${issueNumber}/comments`,
    {
      method: "POST",
      headers: { ...apiHeaders(token), "Content-Type": "application/json" },
      body: JSON.stringify({ body }),
    },
  );
  if (!res.ok) {
    const detail = await res.text();
    throw new Error(
      `Failed to post notify comment (${res.status}): ${detail.slice(0, 400)}`,
    );
  }
  const comment = (await res.json()) as { id: number; html_url: string };
  return { id: comment.id, html_url: comment.html_url };
}
