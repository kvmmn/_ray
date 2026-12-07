import {
  JOURNAL_FOOTER,
  JOURNAL_TEMPLATE_VERSION,
  KAWE_NOTES_PLACEHOLDER,
  assertJournalTemplate,
} from "./template";
import type { DayBrief, JournalPage } from "./types";

/** Render the locked P7-3 journal Markdown page. */
export function renderJournalMarkdown(input: {
  brief: DayBrief;
  narrative: string;
  modelId: string;
  writtenAt: string;
  author?: string;
  /** Optional Kawe notes block body (default placeholder until P7-4). */
  kaweNotes?: string;
}): string {
  const { brief, narrative, modelId, writtenAt, author } = input;
  const kindLines = Object.entries(brief.kinds)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([k, n]) => `- \`${k}\`: ${n}`)
    .join("\n");

  const factBlock = [
    `- eventCount: ${brief.eventCount}`,
    `- heartbeats: ${brief.heartbeats}`,
    `- contacts: ${brief.contacts}`,
    `- geneShifts: ${brief.geneShifts}`,
    `- deaths: ${brief.deaths}`,
    `- quietDays: ${brief.quietDays}`,
    `- mediums: ${brief.mediumIds.length ? brief.mediumIds.map((m) => `\`${m}\``).join(", ") : "—"}`,
  ].join("\n");

  const highlightBlock =
    brief.highlights.length > 0
      ? brief.highlights.map((h) => `- ${h}`).join("\n")
      : "- (بدون برجستگی ثبت‌شده)";

  const authorLine = author?.trim() || "ناظر (ایجنت)";
  const kaweBody = input.kaweNotes?.trim() || KAWE_NOTES_PLACEHOLDER;

  const markdown = [
    `# دفترچه — ${brief.date}`,
    "",
    `نویسنده: ${authorLine}`,
    `مدل: \`${modelId}\` · نوشته‌شده: ${writtenAt} · قالب: \`${JOURNAL_TEMPLATE_VERSION}\``,
    "",
    "## خلاصه",
    "",
    narrative.trim(),
    "",
    "## اعداد (منبع رخداد)",
    "",
    factBlock,
    "",
    "## شمارش kind",
    "",
    kindLines || "- (خالی)",
    "",
    "## برجستگی‌ها",
    "",
    highlightBlock,
    "",
    "## یادداشت کاوه",
    "",
    kaweBody,
    "",
    JOURNAL_FOOTER,
    "",
  ].join("\n");

  const missing = assertJournalTemplate(markdown);
  if (missing.length > 0) {
    throw new Error(
      `Journal template missing sections: ${missing.join(", ")}`,
    );
  }
  return markdown;
}

export function buildJournalPage(input: {
  brief: DayBrief;
  narrative: string;
  modelId: string;
  author?: string;
  kaweNotes?: string;
}): JournalPage {
  const writtenAt = new Date().toISOString();
  return {
    date: input.brief.date,
    brief: input.brief,
    modelId: input.modelId,
    writtenAt,
    markdown: renderJournalMarkdown({
      brief: input.brief,
      narrative: input.narrative,
      modelId: input.modelId,
      writtenAt,
      author: input.author,
      kaweNotes: input.kaweNotes,
    }),
  };
}
