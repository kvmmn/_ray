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

/** Placeholder until P7-4 wires real Kawe notes. */
export const KAWE_NOTES_PLACEHOLDER =
  "_(خالی — یادداشت‌های کاوه در P7-4 با برچسب جدا اضافه می‌شوند.)_";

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
