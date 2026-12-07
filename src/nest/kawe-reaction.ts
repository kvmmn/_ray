import {
  appendFileSync,
  existsSync,
  mkdirSync,
  readFileSync,
  writeFileSync,
} from "node:fs";
import { dirname } from "node:path";

export const KAWE_REACTION_AUTHOR_DEFAULT = "کاوه";
export const KAWE_REACTION_VERSION = "p9-4";
export const KAWE_REACTION_SCORE_MIN = 1;
export const KAWE_REACTION_SCORE_MAX = 5;

/** Append-only Kawe reaction on a weekly contact sheet (P9-4). */
export type KaweReaction = {
  id: string;
  /** Schema version. */
  version: typeof KAWE_REACTION_VERSION;
  /** ISO-8601 timestamp (UTC). */
  at: string;
  author: string;
  /** Week range (UTC YYYY-MM-DD). */
  weekStart: string;
  weekEnd: string;
  /** Path to the weekly sheet Markdown (optional but preferred). */
  sheet?: string;
  /** Aesthetic score 1–5. */
  score: number;
  /** Optional free-text note (Persian OK; no secrets). */
  note?: string;
  /** Searchable labels/tags. */
  labels: string[];
};

export type KaweReactionInput = {
  weekStart: string;
  weekEnd: string;
  score: number;
  note?: string;
  labels?: string[];
  sheet?: string;
  author?: string;
  at?: string;
  id?: string;
};

export type SearchKaweReactionsQuery = {
  label?: string;
  labels?: string[];
  minScore?: number;
  maxScore?: number;
  weekStart?: string;
  weekEnd?: string;
  sheet?: string;
  author?: string;
};

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function assertDate(value: string, label: string): string {
  if (!DATE_RE.test(value)) {
    throw new RangeError(`${label} must be YYYY-MM-DD, got ${value}`);
  }
  return value;
}

function normalizeLabel(raw: string): string {
  return raw.trim().replace(/\s+/g, " ");
}

function uniqueLabels(labels: string[] | undefined): string[] {
  const out: string[] = [];
  const seen = new Set<string>();
  for (const raw of labels ?? []) {
    const label = normalizeLabel(raw);
    if (!label) continue;
    const key = label.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(label);
  }
  return out;
}

export function createKaweReactionId(at: string = new Date().toISOString()): string {
  const stamp = at.replace(/[^0-9]/g, "").slice(0, 14) || Date.now().toString();
  const rand = Math.random().toString(36).slice(2, 8);
  return `kr-${stamp}-${rand}`;
}

/** Validate and normalize a reaction record. */
export function normalizeKaweReaction(input: KaweReactionInput): KaweReaction {
  const weekStart = assertDate(input.weekStart, "weekStart");
  const weekEnd = assertDate(input.weekEnd, "weekEnd");
  if (weekStart > weekEnd) {
    throw new RangeError(`weekStart ${weekStart} is after weekEnd ${weekEnd}`);
  }
  const score = Number(input.score);
  if (
    !Number.isInteger(score) ||
    score < KAWE_REACTION_SCORE_MIN ||
    score > KAWE_REACTION_SCORE_MAX
  ) {
    throw new RangeError(
      `score must be an integer ${KAWE_REACTION_SCORE_MIN}–${KAWE_REACTION_SCORE_MAX}, got ${input.score}`,
    );
  }
  const at = input.at?.trim() || new Date().toISOString();
  const note = input.note?.trim() || undefined;
  const labels = uniqueLabels(input.labels);
  return {
    id: input.id?.trim() || createKaweReactionId(at),
    version: KAWE_REACTION_VERSION,
    at,
    author: input.author?.trim() || KAWE_REACTION_AUTHOR_DEFAULT,
    weekStart,
    weekEnd,
    sheet: input.sheet?.trim() || undefined,
    score,
    note,
    labels,
  };
}

export function parseKaweReaction(raw: unknown): KaweReaction {
  if (!raw || typeof raw !== "object") {
    throw new RangeError("reaction must be an object");
  }
  const obj = raw as Record<string, unknown>;
  return normalizeKaweReaction({
    id: typeof obj.id === "string" ? obj.id : undefined,
    weekStart: String(obj.weekStart ?? ""),
    weekEnd: String(obj.weekEnd ?? ""),
    score: Number(obj.score),
    note: typeof obj.note === "string" ? obj.note : undefined,
    labels: Array.isArray(obj.labels)
      ? obj.labels.map((l) => String(l))
      : undefined,
    sheet: typeof obj.sheet === "string" ? obj.sheet : undefined,
    author: typeof obj.author === "string" ? obj.author : undefined,
    at: typeof obj.at === "string" ? obj.at : undefined,
  });
}

export function readKaweReactions(storePath: string): KaweReaction[] {
  if (!existsSync(storePath)) return [];
  const raw = readFileSync(storePath, "utf8");
  const rows: KaweReaction[] = [];
  for (const line of raw.split("\n").map((l) => l.trim()).filter(Boolean)) {
    rows.push(parseKaweReaction(JSON.parse(line)));
  }
  return rows;
}

/** Append one reaction to a JSONL store (creates parent dirs). */
export function appendKaweReaction(
  storePath: string,
  input: KaweReactionInput,
): KaweReaction {
  const reaction = normalizeKaweReaction(input);
  const dir = dirname(storePath);
  if (dir && dir !== ".") mkdirSync(dir, { recursive: true });
  appendFileSync(storePath, `${JSON.stringify(reaction)}\n`);
  return reaction;
}

/** Replace store contents (tests / fixtures). */
export function writeKaweReactions(
  storePath: string,
  reactions: KaweReaction[],
): void {
  const dir = dirname(storePath);
  if (dir && dir !== ".") mkdirSync(dir, { recursive: true });
  const body = reactions.map((r) => JSON.stringify(normalizeKaweReaction(r))).join("\n");
  writeFileSync(storePath, body ? `${body}\n` : "");
}

/**
 * Search reactions by label, score band, week, sheet, author.
 * Label match is case-insensitive substring on any label.
 */
export function searchKaweReactions(
  reactions: KaweReaction[],
  query: SearchKaweReactionsQuery = {},
): KaweReaction[] {
  const labelNeedles = [
    ...(query.label ? [query.label] : []),
    ...(query.labels ?? []),
  ].map((l) => normalizeLabel(l).toLowerCase()).filter(Boolean);

  return reactions.filter((r) => {
    if (query.minScore !== undefined && r.score < query.minScore) return false;
    if (query.maxScore !== undefined && r.score > query.maxScore) return false;
    if (query.weekStart && r.weekStart !== query.weekStart) return false;
    if (query.weekEnd && r.weekEnd !== query.weekEnd) return false;
    if (query.sheet && r.sheet !== query.sheet) return false;
    if (query.author && r.author !== query.author) return false;
    if (labelNeedles.length === 0) return true;
    const hay = r.labels.map((l) => l.toLowerCase());
    return labelNeedles.every((needle) =>
      hay.some((h) => h === needle || h.includes(needle)),
    );
  });
}

/** HTML-comment block embeddable under the weekly sheet’s Kawe section. */
export function formatKaweReactionBlock(reaction: KaweReaction): string {
  const labelsAttr = reaction.labels.join(",");
  const lines = [
    `<!-- kawe-reaction id="${reaction.id}" score="${reaction.score}" labels="${labelsAttr}" at="${reaction.at}" week="${reaction.weekStart}…${reaction.weekEnd}" -->`,
    `**${reaction.author}** · امتیاز \`${reaction.score}/${KAWE_REACTION_SCORE_MAX}\`${reaction.labels.length ? ` · برچسب: ${reaction.labels.map((l) => `\`${l}\``).join("، ")}` : ""}`,
    ``,
  ];
  if (reaction.note?.trim()) {
    lines.push(reaction.note.trim(), ``);
  }
  lines.push(`<!-- /kawe-reaction -->`);
  return lines.join("\n");
}

const SECTION_RE = /(##\s*یادداشت برای کاوه\s*\n)([\s\S]*?)(?=\n##\s|\n<\/div>|$)/;

/**
 * Append a reaction block under `## یادداشت برای کاوه` on a weekly sheet.
 * Creates the section if missing (before closing </div> or at end).
 */
export function applyKaweReactionToSheet(
  markdown: string,
  reaction: KaweReaction,
): string {
  const block = formatKaweReactionBlock(reaction);
  const match = markdown.match(SECTION_RE);
  if (match && match.index !== undefined) {
    const head = markdown.slice(0, match.index);
    const heading = match[1]!;
    const body = match[2] ?? "";
    const tail = markdown.slice(match.index + match[0].length);
    const nextBody = `${body.trimEnd()}\n\n${block}\n`;
    return `${head}${heading}${nextBody}${tail}`;
  }
  const insert = `\n## یادداشت برای کاوه\n\n${block}\n`;
  const close = markdown.lastIndexOf("</div>");
  if (close >= 0) {
    return `${markdown.slice(0, close).trimEnd()}\n${insert}\n${markdown.slice(close)}`;
  }
  return `${markdown.trimEnd()}\n${insert}`;
}

/** Parse embedded <!-- kawe-reaction ... --> blocks from a sheet. */
export function listKaweReactionBlocks(markdown: string): KaweReaction[] {
  const re =
    /<!--\s*kawe-reaction\s+([^>]*?)-->([\s\S]*?)<!--\s*\/kawe-reaction\s*-->/g;
  const out: KaweReaction[] = [];
  let m: RegExpExecArray | null;
  while ((m = re.exec(markdown)) !== null) {
    const attrs = m[1] ?? "";
    const body = (m[2] ?? "").trim();
    const id = /id="([^"]*)"/.exec(attrs)?.[1] ?? createKaweReactionId();
    const score = Number(/score="([^"]*)"/.exec(attrs)?.[1] ?? "0");
    const labelsRaw = /labels="([^"]*)"/.exec(attrs)?.[1] ?? "";
    const at = /at="([^"]*)"/.exec(attrs)?.[1] ?? new Date().toISOString();
    const week = /week="([^"]*)"/.exec(attrs)?.[1] ?? "";
    const [weekStart, weekEnd] = week.includes("…")
      ? week.split("…")
      : week.split("...");
    const noteLines = body
      .split("\n")
      .filter((line) => !line.startsWith("**") && line.trim() !== "");
    out.push(
      normalizeKaweReaction({
        id,
        score,
        labels: labelsRaw ? labelsRaw.split(",").map((s) => s.trim()) : [],
        at,
        weekStart: weekStart || "1970-01-01",
        weekEnd: weekEnd || weekStart || "1970-01-01",
        note: noteLines.join("\n").trim() || undefined,
      }),
    );
  }
  return out;
}
