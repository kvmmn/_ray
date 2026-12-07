/**
 * Locked journal Markdown template (P7-3).
 * Fact-check keys and heading strings must stay stable.
 */

export const JOURNAL_TEMPLATE_VERSION = "p7-3";

/** Required H2 headings in order (after title + meta). */
export const JOURNAL_SECTION_HEADINGS = [
  "## خلاصه",
  "## اعداد (منبع رخداد)",
  "## شمارش kind",
  "## برجستگی‌ها",
  "## یادداشت کاوه",
] as const;

export type JournalSectionHeading = (typeof JOURNAL_SECTION_HEADINGS)[number];

/** Empty Kawe section body until `npm run kawe-note` (or nest UI) fills it. */
export const KAWE_NOTES_PLACEHOLDER =
  "_(خالی — با `npm run kawe-note` یا بعداً از آشیانه پر می‌شود.)_";

export const JOURNAL_FOOTER = [
  "---",
  "",
  `_قالب دفترچه \`${JOURNAL_TEMPLATE_VERSION}\` · اعداد با \`journal-factcheck\` سنجیده می‌شوند._`,
].join("\n");

/** Technical day log filename beside the narrative page. */
export function technicalJournalFileName(date: string): string {
  return `${date}.tech.md`;
}

export function narrativeJournalFileName(date: string): string {
  return `${date}.md`;
}

/** Assert a rendered page contains every required section heading. */
export function assertJournalTemplate(markdown: string): string[] {
  const missing: string[] = [];
  for (const heading of JOURNAL_SECTION_HEADINGS) {
    if (!markdown.includes(heading)) missing.push(heading);
  }
  if (!markdown.includes(`# دفترچه —`)) {
    missing.push("# دفترچه — <date>");
  }
  return missing;
}
