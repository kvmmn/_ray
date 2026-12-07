import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { ArchiveEvent } from "../../archive/types";
import { buildJournalPage } from "./page";
import { summarizeDay } from "./summarize";
import type { JournalPage, ObserveDayInput, ObserverModel } from "./types";

/** Run the Observer for one UTC day: brief → model → Markdown page. */
export async function observeDay(
  input: ObserveDayInput,
): Promise<JournalPage> {
  const brief = summarizeDay(input.date, input.events);
  const narrative = await input.model.narrate(brief);
  return buildJournalPage({
    brief,
    narrative,
    modelId: input.model.id,
    author: input.author,
  });
}

export function writeJournalPage(
  page: JournalPage,
  outDir: string,
): string {
  mkdirSync(outDir, { recursive: true });
  const path = join(outDir, `${page.date}.md`);
  writeFileSync(path, page.markdown);
  return path;
}

export async function observeDayFromEvents(input: {
  date: string;
  events: ArchiveEvent[];
  model: ObserverModel;
  outDir?: string;
  author?: string;
}): Promise<{ page: JournalPage; path?: string }> {
  const page = await observeDay({
    date: input.date,
    events: input.events,
    model: input.model,
    author: input.author,
  });
  if (!input.outDir) return { page };
  const path = writeJournalPage(page, input.outDir);
  return { page, path };
}
