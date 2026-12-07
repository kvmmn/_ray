import type { DayBrief, JournalPage } from "./types";

/** Draft Markdown journal page (full template polish is P7-3). */
export function renderJournalMarkdown(input: {
  brief: DayBrief;
  narrative: string;
  modelId: string;
  writtenAt: string;
  author?: string;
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

  return [
    `# دفترچه — ${brief.date}`,
    "",
    `نویسنده: ${authorLine}`,
    `مدل: \`${modelId}\` · نوشته‌شده: ${writtenAt}`,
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
    "---",
    "",
    "_پیش‌نویس قالب P7-1؛ بررسی واقعیت اعداد = P7-2؛ قالب نهایی = P7-3._",
    "",
  ].join("\n");
}

export function buildJournalPage(input: {
  brief: DayBrief;
  narrative: string;
  modelId: string;
  author?: string;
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
    }),
  };
}
