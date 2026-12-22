/**
 * Nest missed-day guardian (P8-7).
 * If life artifacts for the expected UTC day are absent, notify Kawe.
 */

import {
  contentsApiUrl,
  githubFetchJson,
  lifeConfig,
  listFrameMedia,
  listJournalDates,
} from "./life-media.js";

export const GUARDIAN_ISSUE_TITLE = "Ray — daily life";
export const GUARDIAN_ISSUE_LABEL = "ray-daily";

/** UTC calendar date YYYY-MM-DD. */
export function utcDateString(date = new Date()) {
  return date.toISOString().slice(0, 10);
}

/** UTC calendar date YYYY-MM-DD for the previous completed UTC day. */
export function yesterdayUtcDateString(date = new Date()) {
  const prev = new Date(
    Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate() - 1),
  );
  return utcDateString(prev);
}

/**
 * A day is present if journal markdown or a dated still frame exists.
 * (Video-only without still still counts if png exists; journal alone is enough.)
 */
export function evaluateLifeDay({ journalDates, frameDates, expectedDate }) {
  const date = String(expectedDate || "");
  const hasJournal = (journalDates || []).includes(date);
  const hasFrame = (frameDates || []).includes(date);
  const present = hasJournal || hasFrame;
  return {
    expectedDate: date,
    hasJournal,
    hasFrame,
    present,
    missed: !present,
  };
}

export function formatMissedDayComment({
  date,
  repo,
  branch,
  hasJournal,
  hasFrame,
}) {
  const lifeTree = `https://github.com/${repo}/tree/${branch}`;
  const lines = [
    `⚠️ نگهبان آشیانه: برای روز کامل‌شده‌ی \`${date}\` (UTC) هنوز ثبت زندگی روی شاخه‌ی \`${branch}\` دیده نشد.`,
    "",
    `- دفترچه (\`journal/${date}.md\`): ${hasJournal ? "هست" : "نیست"}`,
    `- فریم (\`frames/${date}.png\`): ${hasFrame ? "هست" : "نیست"}`,
    "",
    "اگر Actions → Life خاموش یا قرمز است، Enable / Run workflow بزن.",
    `شاخه‌ی life: ${lifeTree}`,
    "",
    "_خودکار از nest guardian (P8-7)._",
  ];
  return `${lines.join("\n")}\n`;
}

function apiHeaders(token) {
  return {
    Accept: "application/vnd.github+json",
    Authorization: `Bearer ${token}`,
    "X-GitHub-Api-Version": "2022-11-28",
    "User-Agent": "ray-nest-guardian",
  };
}

export async function ensureDailyNotifyIssue(
  repo,
  token,
  fetchImpl = fetch,
) {
  const q = encodeURIComponent(
    `repo:${repo} is:issue is:open in:title "${GUARDIAN_ISSUE_TITLE}"`,
  );
  const searchRes = await fetchImpl(
    `https://api.github.com/search/issues?q=${q}&per_page=5`,
    { headers: apiHeaders(token) },
  );
  if (searchRes.ok) {
    const data = await searchRes.json();
    const hit = (data.items || []).find((i) => i.title === GUARDIAN_ISSUE_TITLE);
    if (hit) {
      return {
        number: hit.number,
        title: hit.title,
        html_url: hit.html_url,
      };
    }
  }

  const body = {
    title: GUARDIAN_ISSUE_TITLE,
    body: [
      "Pinned thread for Ray’s daily wake pings (P6-7) and nest guardian misses (P8-7).",
      "Watch this issue to get GitHub notifications.",
    ].join("\n\n"),
    labels: [GUARDIAN_ISSUE_LABEL],
  };

  let createRes = await fetchImpl(`https://api.github.com/repos/${repo}/issues`, {
    method: "POST",
    headers: { ...apiHeaders(token), "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!createRes.ok) {
    createRes = await fetchImpl(`https://api.github.com/repos/${repo}/issues`, {
      method: "POST",
      headers: { ...apiHeaders(token), "Content-Type": "application/json" },
      body: JSON.stringify({
        title: body.title,
        body: body.body,
      }),
    });
  }
  if (!createRes.ok) {
    const detail = await createRes.text();
    throw new Error(
      `Failed to create notify issue (${createRes.status}): ${detail.slice(0, 400)}`,
    );
  }
  const issue = await createRes.json();
  return {
    number: issue.number,
    title: issue.title,
    html_url: issue.html_url,
  };
}

export async function postIssueComment(
  repo,
  issueNumber,
  body,
  token,
  fetchImpl = fetch,
) {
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
      `Failed to post guardian comment (${res.status}): ${detail.slice(0, 400)}`,
    );
  }
  const comment = await res.json();
  return { id: comment.id, html_url: comment.html_url };
}

/**
 * Inspect life-branch listings and optionally post a missed-day notify.
 * @param {object} options
 * @param {string} [options.expectedDate] UTC YYYY-MM-DD (default: yesterday UTC)
 * @param {Date} [options.now] reference clock when expectedDate is omitted
 * @param {boolean} [options.dryRun] skip GitHub comment
 * @param {boolean} [options.notifyOnMiss] default true
 * @param {typeof fetch} [options.fetchImpl]
 * @param {object} [options.env]
 */
export async function runGuardianCheck(options = {}) {
  const env = options.env || process.env;
  const fetchImpl = options.fetchImpl || fetch;
  const { repo, branch, token: listToken } = lifeConfig(env);
  const notifyToken = env.GITHUB_TOKEN || env.GH_TOKEN || listToken;
  const expectedDate =
    options.expectedDate || yesterdayUtcDateString(options.now);
  const dryRun = Boolean(options.dryRun);
  const notifyOnMiss = options.notifyOnMiss !== false;

  let journalDates;
  let frameDates;
  if (options.listings) {
    journalDates = options.listings.journalDates || [];
    frameDates = options.listings.frameDates || [];
  } else {
    const journals = await githubFetchJson(
      contentsApiUrl(repo, branch, "journal"),
      listToken,
    );
    const frames = await githubFetchJson(
      contentsApiUrl(repo, branch, "frames"),
      listToken,
    );
    journalDates =
      journals.ok && Array.isArray(journals.data)
        ? listJournalDates(journals.data)
        : [];
    frameDates =
      frames.ok && Array.isArray(frames.data)
        ? listFrameMedia(frames.data).dates
        : [];
  }

  const evaluation = evaluateLifeDay({
    journalDates,
    frameDates,
    expectedDate,
  });

  const result = {
    ok: true,
    repo,
    branch,
    evaluation,
    notified: false,
    dryRun,
    comment: null,
    issue: null,
  };

  if (!evaluation.missed) {
    return result;
  }

  const comment = formatMissedDayComment({
    date: expectedDate,
    repo,
    branch,
    hasJournal: evaluation.hasJournal,
    hasFrame: evaluation.hasFrame,
  });
  result.comment = comment;

  if (!notifyOnMiss || dryRun) {
    return result;
  }

  if (!notifyToken) {
    result.ok = false;
    result.error = "github_token_missing";
    return result;
  }

  const issue = await ensureDailyNotifyIssue(repo, notifyToken, fetchImpl);
  const posted = await postIssueComment(
    repo,
    issue.number,
    comment,
    notifyToken,
    fetchImpl,
  );
  result.notified = true;
  result.issue = issue;
  result.commentUrl = posted.html_url;
  return result;
}

/** Authorize Vercel Cron or manual Bearer secret. */
export function authorizeGuardianRequest(req, env = process.env) {
  const secret = env.CRON_SECRET;
  if (!secret) {
    // Without CRON_SECRET, only allow dry-run style local checks in non-vercel.
    return { ok: !env.VERCEL, reason: "cron_secret_missing" };
  }
  const header = req.headers?.authorization || req.headers?.Authorization || "";
  if (header === `Bearer ${secret}`) {
    return { ok: true };
  }
  return { ok: false, reason: "unauthorized" };
}
