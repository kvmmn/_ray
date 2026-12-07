/**
 * Life-branch media helpers (P8-6).
 * Journal + frames live on the `life` git branch, not on main.
 */

export const DEFAULT_LIFE_REPO = "kvmmn/_ray";
export const DEFAULT_LIFE_BRANCH = "life";

export function lifeConfig(env = process.env) {
  return {
    repo: String(env.LIFE_REPO || DEFAULT_LIFE_REPO).replace(/^\/+|\/+$/g, ""),
    branch: String(env.LIFE_BRANCH || DEFAULT_LIFE_BRANCH),
    token: env.GITHUB_TOKEN || env.GH_TOKEN || null,
  };
}

export function rawUrl(repo, branch, path) {
  const clean = String(path || "").replace(/^\/+/, "");
  return `https://raw.githubusercontent.com/${repo}/${branch}/${clean}`;
}

export function blobUrl(repo, branch, path) {
  const clean = String(path || "").replace(/^\/+/, "");
  return `https://github.com/${repo}/blob/${branch}/${clean}`;
}

export function contentsApiUrl(repo, branch, path = "") {
  const clean = String(path || "").replace(/^\/+|\/+$/g, "");
  const base = `https://api.github.com/repos/${repo}/contents`;
  const url = clean ? `${base}/${clean}` : base;
  return `${url}?ref=${encodeURIComponent(branch)}`;
}

/** YYYY-MM-DD.md journal filenames → newest first. */
export function listJournalDates(entries) {
  return (entries || [])
    .filter((e) => e && e.type === "file" && /\d{4}-\d{2}-\d{2}\.md$/.test(e.name || ""))
    .map((e) => e.name.replace(/\.md$/, ""))
    .sort((a, b) => (a < b ? 1 : a > b ? -1 : 0));
}

/** Dated + latest media filenames in frames/. */
export function listFrameMedia(entries) {
  const files = (entries || [])
    .filter((e) => e && e.type === "file")
    .map((e) => e.name);
  const dates = [
    ...new Set(
      files
        .map((name) => {
          const m = /^(\d{4}-\d{2}-\d{2})\.(png|mp4)$/.exec(name);
          return m ? m[1] : null;
        })
        .filter(Boolean),
    ),
  ].sort((a, b) => (a < b ? 1 : a > b ? -1 : 0));

  return {
    dates,
    hasLatestPng: files.includes("latest.png"),
    hasLatestMp4: files.includes("latest.mp4"),
  };
}

export async function githubFetchJson(url, token) {
  const headers = {
    Accept: "application/vnd.github+json",
    "User-Agent": "ray-nest",
  };
  if (token) headers.Authorization = `Bearer ${token}`;
  const res = await fetch(url, { headers });
  if (res.status === 404) return { ok: false, status: 404, data: null };
  if (!res.ok) {
    return { ok: false, status: res.status, data: null };
  }
  return { ok: true, status: res.status, data: await res.json() };
}

export async function githubFetchText(url, token) {
  const headers = { "User-Agent": "ray-nest" };
  if (token) headers.Authorization = `Bearer ${token}`;
  // raw.githubusercontent.com ignores auth for public; fine either way
  const res = await fetch(url, { headers });
  if (res.status === 404) return { ok: false, status: 404, text: null };
  if (!res.ok) return { ok: false, status: res.status, text: null };
  return { ok: true, status: res.status, text: await res.text() };
}

/** Very small Markdown → HTML (RTL journal pages). Not a full CommonMark parser. */
export function markdownToHtml(md) {
  const escaped = String(md ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");

  const lines = escaped.split(/\r?\n/);
  const out = [];
  let inList = false;
  let inCode = false;
  let para = [];

  const flushPara = () => {
    if (!para.length) return;
    out.push(`<p>${para.join("<br />")}</p>`);
    para = [];
  };
  const closeList = () => {
    if (!inList) return;
    out.push("</ul>");
    inList = false;
  };

  for (const line of lines) {
    if (line.startsWith("```")) {
      flushPara();
      closeList();
      if (inCode) {
        out.push("</code></pre>");
        inCode = false;
      } else {
        out.push("<pre><code>");
        inCode = true;
      }
      continue;
    }
    if (inCode) {
      out.push(`${line}\n`);
      continue;
    }

    const heading = /^(#{1,3})\s+(.+)$/.exec(line);
    if (heading) {
      flushPara();
      closeList();
      const level = heading[1].length;
      out.push(`<h${level}>${inlineFormat(heading[2])}</h${level}>`);
      continue;
    }

    if (/^[-*]\s+/.test(line)) {
      flushPara();
      if (!inList) {
        out.push("<ul>");
        inList = true;
      }
      out.push(`<li>${inlineFormat(line.replace(/^[-*]\s+/, ""))}</li>`);
      continue;
    }

    if (!line.trim()) {
      flushPara();
      closeList();
      continue;
    }

    closeList();
    para.push(inlineFormat(line));
  }

  flushPara();
  closeList();
  if (inCode) out.push("</code></pre>");
  return out.join("\n");
}

function inlineFormat(text) {
  return text
    .replace(/`([^`]+)`/g, "<code>$1</code>")
    .replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>")
    .replace(/\[([^\]]+)\]\((https?:[^)]+)\)/g, '<a href="$2" rel="noopener noreferrer">$1</a>');
}
