/**
 * Nest ops status helpers (P10-3) — env readiness flags only (no secret values).
 */

import {
  contentsApiUrl,
  githubFetchJson,
  lifeConfig,
  listFrameMedia,
  listJournalDates,
  rawUrl,
} from "./life-media.js";

/**
 * Env keys that must be visible on ordinary Nest API routes (e.g. /api/status).
 * `CRON_SECRET` is intentionally excluded: Vercel injects/uses it for the Cron
 * route `/api/guardian`. Absence on /api/status is not a misconfiguration.
 */
export const REQUIRED_NEST_ENV = [
  "NEST_PASSWORD",
  "BLOB_READ_WRITE_TOKEN",
  "GITHUB_TOKEN",
];

/** Boolean presence map — never include values. */
export function envReadiness(env = process.env) {
  const hasGithub = Boolean(env.GITHUB_TOKEN || env.GH_TOKEN);
  return {
    NEST_PASSWORD: Boolean(env.NEST_PASSWORD),
    BLOB_READ_WRITE_TOKEN: Boolean(env.BLOB_READ_WRITE_TOKEN),
    GITHUB_TOKEN: hasGithub,
    CRON_SECRET: Boolean(env.CRON_SECRET),
    LIFE_REPO: Boolean(env.LIFE_REPO),
    LIFE_BRANCH: Boolean(env.LIFE_BRANCH),
  };
}

export function missingRequiredEnv(env = process.env) {
  const flags = envReadiness(env);
  return REQUIRED_NEST_ENV.filter((key) => !flags[key]);
}

export async function buildNestStatus(env = process.env) {
  const { repo, branch, token } = lifeConfig(env);
  const ready = envReadiness(env);
  const missing = missingRequiredEnv(env);

  const journals = await githubFetchJson(
    contentsApiUrl(repo, branch, "journal"),
    token,
  );
  const frames = await githubFetchJson(
    contentsApiUrl(repo, branch, "frames"),
    token,
  );
  const events = await githubFetchJson(
    contentsApiUrl(repo, branch, "events"),
    token,
  );

  const journalDates =
    journals.ok && Array.isArray(journals.data)
      ? listJournalDates(journals.data)
      : [];
  const media =
    frames.ok && Array.isArray(frames.data)
      ? listFrameMedia(frames.data)
      : { dates: [], hasLatestPng: false, hasLatestMp4: false };

  const latestJournal = journalDates[0] || null;
  const latestMediaDate = media.dates[0] || null;
  const hasEvents =
    events.ok &&
    Array.isArray(events.data) &&
    events.data.some(
      (e) => e && e.type === "file" && /events\.jsonl|lineage\.json/.test(e.name),
    );

  const utcToday = new Date().toISOString().slice(0, 10);
  const dayRecorded =
    latestJournal === utcToday ||
    latestMediaDate === utcToday ||
    false;

  return {
    ok: true,
    phase: "P10-3",
    formalBirth: true,
    utcToday,
    dayRecorded,
    life: {
      repo,
      branch,
      journals: { dates: journalDates, latest: latestJournal },
      media: {
        dates: media.dates,
        latestDate: latestMediaDate,
        latestPng: media.hasLatestPng
          ? rawUrl(repo, branch, "frames/latest.png")
          : latestMediaDate
            ? rawUrl(repo, branch, `frames/${latestMediaDate}.png`)
            : null,
        latestMp4: media.hasLatestMp4
          ? rawUrl(repo, branch, "frames/latest.mp4")
          : latestMediaDate
            ? rawUrl(repo, branch, `frames/${latestMediaDate}.mp4`)
            : null,
      },
      hasEvents,
      fetch: {
        journalOk: Boolean(journals.ok),
        framesOk: Boolean(frames.ok),
        eventsOk: Boolean(events.ok),
      },
    },
    env: {
      ready,
      missingRequired: missing,
      nestConfigured: ready.NEST_PASSWORD,
      // Guardian needs GITHUB_TOKEN here; CRON_SECRET is enforced on /api/guardian.
      guardianConfigured: ready.GITHUB_TOKEN,
      cronSecretOnThisRoute: ready.CRON_SECRET,
    },
    links: {
      nestHome: "/home",
      journal: "/journal",
      video: "/video",
      lifeTree: `https://github.com/${repo}/tree/${branch}`,
      lifeActions: `https://github.com/${repo}/actions/workflows/life.yml`,
      dailyIssueSearch: `https://github.com/${repo}/issues?q=Ray+%E2%80%94+daily+life`,
      vercelProject: "https://vercel.com/kercel274/ray-nest",
    },
  };
}
