import type { DayBrief } from "./types";
import { JOURNAL_TEMPLATE_VERSION, technicalJournalFileName } from "./template";

/**
 * Companion technical day log (P7-3).
 * Machine-oriented; narrative stays in YYYY-MM-DD.md.
 */
export function renderTechnicalJournalMarkdown(input: {
  brief: DayBrief;
  writtenAt: string;
  gatesReportPath?: string | null;
  notifyPath?: string | null;
  frameStill?: string | null;
  frameVideo?: string | null;
}): string {
  const { brief } = input;
  const kinds = Object.entries(brief.kinds)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([k, n]) => `| \`${k}\` | ${n} |`)
    .join("\n");

  return [
    `# دفترچه‌ی فنی — ${brief.date}`,
    "",
    `قالب: \`${JOURNAL_TEMPLATE_VERSION}\` · نوشته‌شده: ${input.writtenAt}`,
    "",
    "## خلاصه‌ی کمی",
    "",
    "| سنجه | مقدار |",
    "| --- | --- |",
    `| eventCount | ${brief.eventCount} |`,
    `| heartbeats | ${brief.heartbeats} |`,
    `| contacts | ${brief.contacts} |`,
    `| geneShifts | ${brief.geneShifts} |`,
    `| deaths | ${brief.deaths} |`,
    `| quietDays | ${brief.quietDays} |`,
    `| mediums | ${brief.mediumIds.join(", ") || "—"} |`,
    "",
    "## kind",
    "",
    "| kind | n |",
    "| --- | --- |",
    kinds || "| — | 0 |",
    "",
    "## پیوندهای روز",
    "",
    `- narrative: \`${brief.date}.md\``,
    `- gates: ${input.gatesReportPath ? `\`${input.gatesReportPath}\`` : "—"}`,
    `- notify: ${input.notifyPath ? `\`${input.notifyPath}\`` : "—"}`,
    `- still: ${input.frameStill ? `\`${input.frameStill}\`` : "—"}`,
    `- video: ${input.frameVideo ? `\`${input.frameVideo}\`` : "—"}`,
    "",
    "## برجستگی‌های خام",
    "",
    ...(brief.highlights.length
      ? brief.highlights.map((h) => `- ${h}`)
      : ["- (خالی)"]),
    "",
    "---",
    "",
    "_این صفحه برای انسان/مانیتورینگ است؛ حقیقت اعداد همان `DayBrief` و factcheck است._",
    "",
  ].join("\n");
}

export { technicalJournalFileName };
