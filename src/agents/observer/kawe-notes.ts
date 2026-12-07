import { KAWE_NOTES_PLACEHOLDER } from "./template";

export const KAWE_NOTES_HEADING = "## یادداشت کاوه";
export const KAWE_NOTE_AUTHOR_DEFAULT = "کاوه";

export type KaweNote = {
  author: string;
  /** ISO-8601 timestamp */
  at: string;
  body: string;
};

/** Tagged block Kawe (and later nest UI) write into the journal section. */
export function formatKaweNoteBlock(note: KaweNote): string {
  const body = note.body.trim();
  if (!body) throw new Error("Kawe note body is empty");
  return [
    `<!-- kawe-note author="${escapeAttr(note.author)}" at="${escapeAttr(note.at)}" -->`,
    `**${note.author}** · \`${note.at}\``,
    "",
    body,
    `<!-- /kawe-note -->`,
  ].join("\n");
}

function escapeAttr(value: string): string {
  return value.replace(/"/g, "&quot;");
}

/**
 * Extract the body of `## یادداشت کاوه` (exclusive of heading, up to next H2 or `---`).
 */
export function extractKaweNotesSection(markdown: string): {
  before: string;
  sectionBody: string;
  after: string;
} {
  const headingIdx = markdown.indexOf(KAWE_NOTES_HEADING);
  if (headingIdx < 0) {
    throw new Error(`Journal page missing ${KAWE_NOTES_HEADING}`);
  }
  const afterHeading = headingIdx + KAWE_NOTES_HEADING.length;
  // Skip single newline after heading
  let bodyStart = afterHeading;
  if (markdown[bodyStart] === "\r") bodyStart += 1;
  if (markdown[bodyStart] === "\n") bodyStart += 1;

  const rest = markdown.slice(bodyStart);
  const nextBoundary = rest.search(/\n(?=## |---\s*$)/m);
  let bodyEnd: number;
  let after: string;
  if (nextBoundary < 0) {
    bodyEnd = markdown.length;
    after = "";
  } else {
    bodyEnd = bodyStart + nextBoundary;
    after = markdown.slice(bodyEnd);
  }

  const before = markdown.slice(0, bodyStart);
  let sectionBody = markdown.slice(bodyStart, bodyEnd);
  // Trim trailing blank lines from section for clean re-insert
  sectionBody = sectionBody.replace(/\s+$/, "");
  return { before, sectionBody, after };
}

export function isKaweNotesPlaceholder(sectionBody: string): boolean {
  const trimmed = sectionBody.trim();
  return (
    trimmed.length === 0 ||
    trimmed === KAWE_NOTES_PLACEHOLDER ||
    trimmed.includes("با `npm run kawe-note`") ||
    trimmed.includes("یادداشت‌های کاوه در P7-4")
  );
}

export type ApplyKaweNoteMode = "append" | "replace";

/** Insert a tagged Kawe note into the journal Markdown without touching facts. */
export function applyKaweNote(
  markdown: string,
  note: KaweNote,
  mode: ApplyKaweNoteMode = "append",
): string {
  const block = formatKaweNoteBlock(note);
  const { before, sectionBody, after } = extractKaweNotesSection(markdown);

  let nextBody: string;
  if (mode === "replace" || isKaweNotesPlaceholder(sectionBody)) {
    nextBody = block;
  } else {
    nextBody = `${sectionBody.trim()}\n\n${block}`;
  }

  return `${before}${nextBody}\n${after.startsWith("\n") ? after : `\n${after}`}`;
}

export function listKaweNotes(markdown: string): KaweNote[] {
  const { sectionBody } = extractKaweNotesSection(markdown);
  const notes: KaweNote[] = [];
  const re =
    /<!-- kawe-note author="([^"]*)" at="([^"]*)" -->\n[\s\S]*?\n<!-- \/kawe-note -->/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(sectionBody)) !== null) {
    const full = m[0]!;
    const author = m[1]!.replace(/&quot;/g, '"');
    const at = m[2]!.replace(/&quot;/g, '"');
    const inner = full
      .replace(/^<!-- kawe-note[^>]*-->\n/, "")
      .replace(/\n<!-- \/kawe-note -->$/, "");
    // Drop the bold author line
    const body = inner.replace(/^\*\*[^*]+\*\* · `[^`]+`\n\n?/, "").trim();
    notes.push({ author, at, body });
  }
  return notes;
}
