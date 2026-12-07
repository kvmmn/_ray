import type { DayBrief, ObserverModel } from "./types";

/** Deterministic Observer model for CI (no network, no secrets). */
export function createMockObserverModel(
  id = "mock-observer",
): ObserverModel {
  return {
    id,
    async narrate(brief: DayBrief): Promise<string> {
      const medium =
        brief.mediumIds[0] !== undefined
          ? `در medium \`${brief.mediumIds[0]}\``
          : "بدون medium مشخص";
      const quiet =
        brief.quietDays > 0
          ? `؛ ${brief.quietDays} نشانه‌ی روز آرام`
          : "";
      const death =
        brief.deaths > 0 ? `؛ مرگ‌های ثبت‌شده تا کنون ${brief.deaths}` : "";
      return (
        `ری در ${brief.date} ${medium} بیدار شد: ` +
        `${brief.heartbeats} ضربان، ${brief.contacts} تماس، ` +
        `${brief.geneShifts} جابه‌جایی ژن` +
        quiet +
        death +
        `. (${brief.eventCount} رخداد)`
      );
    },
  };
}
