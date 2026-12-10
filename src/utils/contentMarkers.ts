export type ContentBlock =
  | { type: 'paragraph'; text: string }
  | { type: 'quote'; quoteId: string; text: string }
  | { type: 'board'; ply: number };

const QUOTE_MARKER_RE = /^\[\[quote:([^|\]]+)\|(.+)\]\]$/;
const BOARD_MARKER_RE = /^\[\[board:ply=(\d+)\]\]$/;

/**
 * Parses chapter content into structured paragraphs, inline quotes (`[[quote:ID|text]]`),
 * and inline chess boards (`[[board:ply=N]]`).
 */
export function parseChapterContentBlocks(content: string): ContentBlock[] {
  const rawBlocks = content.split(/\n\s*\n/);
  const blocks: ContentBlock[] = [];

  for (const raw of rawBlocks) {
    const trimmed = raw.trim();
    if (!trimmed) continue;

    const quoteMatch = trimmed.match(QUOTE_MARKER_RE);
    if (quoteMatch) {
      blocks.push({
        type: 'quote',
        quoteId: quoteMatch[1],
        text: quoteMatch[2],
      });
      continue;
    }

    const boardMatch = trimmed.match(BOARD_MARKER_RE);
    if (boardMatch) {
      const ply = Number(boardMatch[1]);
      if (Number.isInteger(ply) && ply >= 0) {
        blocks.push({ type: 'board', ply });
        continue;
      }
    }

    blocks.push({ type: 'paragraph', text: trimmed });
  }

  return blocks;
}

export function stripContentMarkers(text: string): string {
  return text
    .replace(/\[\[quote:[^|\]]+\|([^\]]+)\]\]/g, '$1')
    .replace(/\[\[board:ply=\d+\]\]/g, '')
    .trim();
}
