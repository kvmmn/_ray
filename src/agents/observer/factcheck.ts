import type { ArchiveEvent } from "../../archive/types";
import { summarizeDay } from "./summarize";
import type { DayBrief } from "./types";

/** Numeric facts the Observer must not invent (P7-2). */
export const JOURNAL_FACT_KEYS = [
  "eventCount",
  "heartbeats",
  "contacts",
  "geneShifts",
  "deaths",
  "quietDays",
] as const;

export type JournalFactKey = (typeof JOURNAL_FACT_KEYS)[number];

export type FactMismatch = {
  key: string;
  expected: number | string;
  found: number | string | null;
  where: "facts" | "kinds" | "mediums" | "missing";
};

export type FactCheckReport = {
  ok: boolean;
  date: string;
  mismatches: FactMismatch[];
  /** Keys present in the page facts block. */
  foundKeys: string[];
};

const FACT_LINE =
  /^-\s*(eventCount|heartbeats|contacts|geneShifts|deaths|quietDays):\s*(-?\d+)\s*$/;
const KIND_LINE = /^-\s*`([a-z_]+)`:\s*(-?\d+)\s*$/;
const MEDIUMS_LINE = /^-\s*mediums:\s*(.+)\s*$/;

export function expectedFactsFromBrief(
  brief: DayBrief,
): Record<JournalFactKey, number> {
  return {
    eventCount: brief.eventCount,
    heartbeats: brief.heartbeats,
    contacts: brief.contacts,
    geneShifts: brief.geneShifts,
    deaths: brief.deaths,
    quietDays: brief.quietDays,
  };
}

/** Parse structured fact / kind lines from a journal Markdown page. */
export function parseJournalFacts(markdown: string): {
  facts: Partial<Record<JournalFactKey, number>>;
  kinds: Partial<Record<string, number>>;
  mediumsRaw: string | null;
} {
  const facts: Partial<Record<JournalFactKey, number>> = {};
  const kinds: Partial<Record<string, number>> = {};
  let mediumsRaw: string | null = null;

  for (const line of markdown.split("\n")) {
    const trimmed = line.trim();
    const fact = FACT_LINE.exec(trimmed);
    if (fact) {
      facts[fact[1] as JournalFactKey] = Number(fact[2]);
      continue;
    }
    const kind = KIND_LINE.exec(trimmed);
    if (kind) {
      kinds[kind[1]!] = Number(kind[2]);
      continue;
    }
    const mediums = MEDIUMS_LINE.exec(trimmed);
    if (mediums) {
      mediumsRaw = mediums[1]!.trim();
    }
  }

  return { facts, kinds, mediumsRaw };
}

function normalizeMediumsList(raw: string | null): string[] | null {
  if (raw === null) return null;
  if (raw === "—" || raw === "-" || raw === "") return [];
  const ids: string[] = [];
  const re = /`([^`]+)`/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(raw)) !== null) {
    ids.push(m[1]!);
  }
  return ids.sort();
}

/**
 * Compare a journal Markdown page against the authoritative DayBrief.
 * Fails if any listed number disagrees or a required fact key is missing.
 */
export function factCheckJournal(
  markdown: string,
  brief: DayBrief,
): FactCheckReport {
  const expected = expectedFactsFromBrief(brief);
  const parsed = parseJournalFacts(markdown);
  const mismatches: FactMismatch[] = [];
  const foundKeys = Object.keys(parsed.facts);

  for (const key of JOURNAL_FACT_KEYS) {
    const found = parsed.facts[key];
    if (found === undefined) {
      mismatches.push({
        key,
        expected: expected[key],
        found: null,
        where: "missing",
      });
      continue;
    }
    if (found !== expected[key]) {
      mismatches.push({
        key,
        expected: expected[key],
        found,
        where: "facts",
      });
    }
  }

  for (const [kind, count] of Object.entries(brief.kinds)) {
    const found = parsed.kinds[kind];
    if (found === undefined) {
      mismatches.push({
        key: kind,
        expected: count ?? 0,
        found: null,
        where: "missing",
      });
      continue;
    }
    if (found !== (count ?? 0)) {
      mismatches.push({
        key: kind,
        expected: count ?? 0,
        found,
        where: "kinds",
      });
    }
  }

  // Extra kind lines that disagree with zero expected.
  for (const [kind, found] of Object.entries(parsed.kinds)) {
    if (brief.kinds[kind as ArchiveEvent["kind"]] !== undefined) continue;
    if (found !== 0) {
      mismatches.push({
        key: kind,
        expected: 0,
        found: found ?? null,
        where: "kinds",
      });
    }
  }

  const mediumsFound = normalizeMediumsList(parsed.mediumsRaw);
  if (mediumsFound !== null) {
    const expectedMediums = [...brief.mediumIds].sort();
    if (mediumsFound.join("\0") !== expectedMediums.join("\0")) {
      mismatches.push({
        key: "mediums",
        expected: expectedMediums.join(", ") || "—",
        found: mediumsFound.join(", ") || "—",
        where: "mediums",
      });
    }
  } else {
    mismatches.push({
      key: "mediums",
      expected: brief.mediumIds.join(", ") || "—",
      found: null,
      where: "missing",
    });
  }

  // Date in H1 when present.
  const title = /^#\s*دفترچه\s*[—-]\s*(\d{4}-\d{2}-\d{2})\s*$/m.exec(markdown);
  if (title && title[1] !== brief.date) {
    mismatches.push({
      key: "date",
      expected: brief.date,
      found: title[1]!,
      where: "facts",
    });
  }

  return {
    ok: mismatches.length === 0,
    date: brief.date,
    mismatches,
    foundKeys,
  };
}

export function factCheckJournalAgainstEvents(
  markdown: string,
  date: string,
  events: ArchiveEvent[],
): FactCheckReport {
  return factCheckJournal(markdown, summarizeDay(date, events));
}

export function formatFactCheckReport(report: FactCheckReport): string {
  if (report.ok) {
    return `factcheck ok date=${report.date} keys=${report.foundKeys.length}`;
  }
  const lines = report.mismatches.map(
    (m) =>
      `  - ${m.key} (${m.where}): expected=${m.expected} found=${m.found ?? "∅"}`,
  );
  return [
    `factcheck FAIL date=${report.date} mismatches=${report.mismatches.length}`,
    ...lines,
  ].join("\n");
}
