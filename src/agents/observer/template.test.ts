import { describe, expect, it } from "vitest";
import type { ArchiveEvent } from "../../archive/types";
import { createMockObserverModel, observeDay } from "./index";
import {
  JOURNAL_SECTION_HEADINGS,
  JOURNAL_TEMPLATE_VERSION,
  assertJournalTemplate,
} from "./template";
import { renderTechnicalJournalMarkdown } from "./technical-page";
import { summarizeDay } from "./summarize";

const EVENTS: ArchiveEvent[] = [
  {
    id: "hb1",
    at: "2026-12-07T05:20:00.000Z",
    kind: "heartbeat",
    mediumId: "crimson-reef",
    day: 1,
    deaths: 0,
  },
];

describe("journal template P7-3", () => {
  it("locks required section headings on a rendered page", async () => {
    const page = await observeDay({
      date: "2026-12-07",
      events: EVENTS,
      model: createMockObserverModel(),
    });
    expect(assertJournalTemplate(page.markdown)).toEqual([]);
    for (const heading of JOURNAL_SECTION_HEADINGS) {
      expect(page.markdown).toContain(heading);
    }
    expect(page.markdown).toContain(`قالب: \`${JOURNAL_TEMPLATE_VERSION}\``);
    expect(page.markdown).toContain("## یادداشت کاوه");
  });

  it("renders a technical companion page", () => {
    const brief = summarizeDay("2026-12-07", EVENTS);
    const tech = renderTechnicalJournalMarkdown({
      brief,
      writtenAt: "2026-12-07T06:00:00.000Z",
      gatesReportPath: "journal/2026-12-07.gates.json",
    });
    expect(tech).toMatch(/# دفترچه‌ی فنی — 2026-12-07/);
    expect(tech).toMatch(/eventCount/);
    expect(tech).toContain("journal/2026-12-07.gates.json");
  });
});
