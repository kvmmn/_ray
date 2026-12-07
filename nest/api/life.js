import {
  blobUrl,
  contentsApiUrl,
  githubFetchJson,
  githubFetchText,
  lifeConfig,
  listFrameMedia,
  listJournalDates,
  markdownToHtml,
  rawUrl,
} from "../lib/life-media.js";
import { hasValidSession } from "../lib/session.js";

function json(res, status, body) {
  res.statusCode = status;
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.setHeader("Cache-Control", "private, max-age=60");
  res.end(JSON.stringify(body));
}

export default async function handler(req, res) {
  if (req.method !== "GET") {
    res.statusCode = 405;
    res.setHeader("Allow", "GET");
    res.end("Method Not Allowed");
    return;
  }

  if (!(await hasValidSession(req.headers.cookie))) {
    json(res, 401, { ok: false, error: "unauthorized" });
    return;
  }

  const url = new URL(req.url, "http://localhost");
  const kind = url.searchParams.get("kind") || "summary";
  const date = url.searchParams.get("date");
  const { repo, branch, token } = lifeConfig();

  if (kind === "summary") {
    const journals = await githubFetchJson(
      contentsApiUrl(repo, branch, "journal"),
      token,
    );
    const frames = await githubFetchJson(
      contentsApiUrl(repo, branch, "frames"),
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

    json(res, 200, {
      ok: true,
      repo,
      branch,
      journals: {
        dates: journalDates,
        latest: latestJournal,
      },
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
      links: {
        lifeTree: `https://github.com/${repo}/tree/${branch}`,
      },
    });
    return;
  }

  if (kind === "journal") {
    if (!date || !/^\d{4}-\d{2}-\d{2}$/.test(date)) {
      json(res, 400, { ok: false, error: "bad_date" });
      return;
    }
    const path = `journal/${date}.md`;
    const fetched = await githubFetchText(rawUrl(repo, branch, path), token);
    if (!fetched.ok || fetched.text == null) {
      json(res, fetched.status === 404 ? 404 : 502, {
        ok: false,
        error: fetched.status === 404 ? "journal_missing" : "life_fetch_failed",
      });
      return;
    }
    json(res, 200, {
      ok: true,
      date,
      path,
      markdown: fetched.text,
      html: markdownToHtml(fetched.text),
      sourceUrl: blobUrl(repo, branch, path),
      rawUrl: rawUrl(repo, branch, path),
    });
    return;
  }

  json(res, 400, { ok: false, error: "bad_kind" });
}
