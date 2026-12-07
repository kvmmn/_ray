import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { ArchiveEvent } from "../../archive/types";
import { buildJournalPage } from "./page";
import { summarizeDay } from "./summarize";
import {
  narrativeJournalFileName,
  technicalJournalFileName,
} from "./template";
import { renderTechnicalJournalMarkdown } from "./technical-page";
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
  const path = join(outDir, narrativeJournalFileName(page.date));
  writeFileSync(path, page.markdown);
  return path;
}

export function writeTechnicalJournalPage(
  page: JournalPage,
  outDir: string,
  links?: {
    gatesReportPath?: string | null;
    notifyPath?: string | null;
    frameStill?: string | null;
    frameVideo?: string | null;
  },
): string {
  mkdirSync(outDir, { recursive: true });
  const path = join(outDir, technicalJournalFileName(page.date));
  const markdown = renderTechnicalJournalMarkdown({
    brief: page.brief,
    writtenAt: page.writtenAt,
    gatesReportPath: links?.gatesReportPath,
    notifyPath: links?.notifyPath,
    frameStill: links?.frameStill,
    frameVideo: links?.frameVideo,
  });
  writeFileSync(path, markdown);
  return path;
}

export async function observeDayFromEvents(input: {
  date: string;
  events: ArchiveEvent[];
  model: ObserverModel;
  outDir?: string;
  author?: string;
  /** Also write YYYY-MM-DD.tech.md (P7-3). Default true when outDir set. */
  writeTechnical?: boolean;
}): Promise<{ page: JournalPage; path?: string; techPath?: string }> {
  const page = await observeDay({
    date: input.date,
    events: input.events,
    model: input.model,
    author: input.author,
  });
  if (!input.outDir) return { page };
  const path = writeJournalPage(page, input.outDir);
  let techPath: string | undefined;
  if (input.writeTechnical !== false) {
    techPath = writeTechnicalJournalPage(page, input.outDir, {
      gatesReportPath: `journal/${page.date}.gates.json`,
      notifyPath: `journal/${page.date}.notify.md`,
      frameStill: `frames/${page.date}.png`,
      frameVideo: `frames/${page.date}.mp4`,
    });
  }
  return { page, path, techPath };
}
