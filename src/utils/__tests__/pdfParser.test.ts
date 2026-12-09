// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';

vi.mock('pdfjs-dist', () => {
  const mockPdfDoc = {
    numPages: 2,
    getMetadata: async () => ({
      info: {
        Title: 'A Treatise on Quiet Moves',
        Author: 'Marcus Vance',
      },
    }),
    getPage: async (pageNum: number) => ({
      getTextContent: async () => ({
        items:
          pageNum === 1
            ? [
                { str: 'Chapter 1: Opening Clarity', hasEOL: true, transform: [1, 0, 0, 1, 0, 700] },
                {
                  str: 'Every move begins with calm observation and balanced development across the central squares.',
                  hasEOL: true,
                  transform: [1, 0, 0, 1, 0, 680],
                },
              ]
            : [
                { str: 'Chapter 2: Endgame Patience', hasEOL: true, transform: [1, 0, 0, 1, 0, 700] },
                {
                  str: 'When few pieces remain, the king advances boldly to guide passed pawns home.',
                  hasEOL: true,
                  transform: [1, 0, 0, 1, 0, 680],
                },
              ],
      }),
    }),
  };

  return {
    GlobalWorkerOptions: { workerSrc: '' },
    getDocument: vi.fn(() => ({ promise: Promise.resolve(mockPdfDoc) })),
  };
});

import { parseBookFile } from '../bookParser';

describe('PDF Parser', () => {
  it('routes .pdf files, extracts metadata, pages, chapters, and reports progress', async () => {
    const dummyPdfBytes = new TextEncoder().encode('%PDF-1.4 dummy');
    const file = new File([dummyPdfBytes], 'treatise.pdf', { type: 'application/pdf' });
    if (typeof file.arrayBuffer !== 'function') {
      Object.defineProperty(file, 'arrayBuffer', {
        value: async () => dummyPdfBytes.buffer,
      });
    }

    const progressMessages: string[] = [];
    const parsed = await parseBookFile(file, (msg) => progressMessages.push(msg));

    expect(parsed.title).toBe('A Treatise on Quiet Moves');
    expect(parsed.author).toBe('Marcus Vance');
    expect(parsed.chapters).toHaveLength(2);
    expect(parsed.chapters[0].title).toBe('Chapter 1: Opening Clarity');
    expect(parsed.chapters[1].title).toBe('Chapter 2: Endgame Patience');
    expect(progressMessages.some((m) => m.includes('Extracting page 1 of 2'))).toBe(true);
    expect(progressMessages.some((m) => m.includes('Extracting page 2 of 2'))).toBe(true);
  });
});
