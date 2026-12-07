import type { DayBrief, ObserverModel } from "./types";

/**
 * Model-less Observer (P7-5): narrative is a factual report from DayBrief only.
 * Used when GEMINI_API_KEY is unset or `--auto` is passed.
 */
export function createAutoObserverModel(
  id = "auto-observer",
): ObserverModel {
  return {
    id,
    async narrate(brief: DayBrief): Promise<string> {
      return narrateFromBrief(brief);
    },
  };
}

/** Pure fact-only Persian report (no invented numbers). */
export function narrateFromBrief(brief: DayBrief): string {
  const mediums =
    brief.mediumIds.length > 0
      ? brief.mediumIds.map((m) => `\`${m}\``).join("، ")
      : "—";
  const lines = [
    `گزارش خودکار دفترچه برای ${brief.date} (بدون مدل زبانی).`,
    `mediumها: ${mediums}.`,
    `شمارش رخداد: ${brief.eventCount}؛ ضربان ${brief.heartbeats}؛ تماس ${brief.contacts}؛ جابه‌جایی ژن ${brief.geneShifts}؛ مرگ ${brief.deaths}؛ روز آرام ${brief.quietDays}.`,
  ];
  if (brief.highlights.length > 0) {
    lines.push(
      `برجستگی‌ها: ${brief.highlights.slice(0, 8).join("؛ ")}${brief.highlights.length > 8 ? "؛ …" : ""}.`,
    );
  } else {
    lines.push("برجستگی ثبت‌شده‌ای در آرشیو این روز نبود.");
  }
  lines.push(
    "اگر مدل بعداً در دسترس بود، ناظر می‌تواند همین صفحه را با روایت غنی‌تر بازنویسی کند.",
  );
  return lines.join(" ");
}
