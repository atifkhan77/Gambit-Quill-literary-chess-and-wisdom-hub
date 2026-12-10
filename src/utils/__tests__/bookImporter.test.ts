// @vitest-environment jsdom
import JSZip from 'jszip';
import { describe, expect, it } from 'vitest';
import {
  countWords,
  detectBookFormat,
  isChapterEligibleForInk,
  MAX_BOOK_FILE_BYTES,
  MIN_INK_WORD_COUNT,
  parseBookFile,
  parseDocx,
  parseEpub,
  parseTxtOrMarkdown,
} from '../bookParser';
import { buildImportedBookWithAssets, generateOfflineChapterAssets } from '../contentGenerator';

function makeFile(content: BlobPart, name: string, type = 'text/plain'): File {
  const file = new File([content], name, { type });
  // Ensure arrayBuffer / text exist cleanly in jsdom File polyfill if needed
  if (typeof file.text !== 'function') {
    Object.defineProperty(file, 'text', {
      value: async () => (typeof content === 'string' ? content : ''),
    });
  }
  return file;
}

describe('Book Parser (TXT / MD / EPUB)', () => {
  it('splits Markdown/TXT chapters by headings and infers title and author', async () => {
    const mdContent = `# The Quiet Lantern
By Clara Vance

## Chapter 1: The First Spark
Wisdom never arrives with trumpets; it enters quietly through patient observation and steady discipline. Every choice leaves a subtle trace across the hours that follow, shaping character in silence.

## Chapter 2: The Stone Courtyard
When storms gather over the harbor, only the anchors laid in calm weather hold fast. True strength is measured not by noise, but by composure when every clock ticks faster.`;

    const file = makeFile(mdContent, 'quiet_lantern.md', 'text/markdown');
    const parsed = await parseTxtOrMarkdown(file);

    expect(parsed.title).toBe('The Quiet Lantern');
    expect(parsed.author).toBe('Clara Vance');
    expect(parsed.chapters).toHaveLength(2);
    expect(parsed.chapters[0].title).toContain('Chapter 1');
    expect(parsed.chapters[1].title).toContain('Chapter 2');
  });

  it('falls back to paragraph word-chunking when no chapter headings exist', async () => {
    const para =
      'Patient thinkers study the board before lifting a single piece from its square, knowing that hasty impulses rarely survive calm scrutiny. '.repeat(
        85
      );
    const fullText = `${para}\n\n${para}`;
    const file = makeFile(fullText, 'essay_collection.txt');
    const parsed = await parseTxtOrMarkdown(file);

    expect(parsed.title).toBe('essay collection');
    expect(parsed.author).toBe('Unknown Author');
    expect(parsed.chapters.length).toBeGreaterThanOrEqual(2);
    expect(parsed.chapters[0].title).toBe('Section 1');
    expect(parsed.chapters[1].title).toBe('Section 2');
  });

  it('parses an in-memory EPUB archive and filters short boilerplate spine items', async () => {
    const zip = new JSZip();

    zip.file(
      'META-INF/container.xml',
      `<?xml version="1.0" encoding="UTF-8"?>
<container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container">
  <rootfiles>
    <rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml"/>
  </rootfiles>
</container>`
    );

    zip.file(
      'OEBPS/content.opf',
      `<?xml version="1.0" encoding="utf-8"?>
<package xmlns="http://www.idpf.org/2007/opf" version="2.0">
  <metadata xmlns:dc="http://purl.org/dc/elements/1.1/">
    <dc:title>Clockwork Reflections</dc:title>
    <dc:creator>Arthur Pendelton</dc:creator>
  </metadata>
  <manifest>
    <item id="cover" href="Text/cover.xhtml" media-type="application/xhtml+xml"/>
    <item id="ch1" href="Text/ch1.xhtml" media-type="application/xhtml+xml"/>
    <item id="ch2" href="Text/ch2.xhtml" media-type="application/xhtml+xml"/>
  </manifest>
  <spine>
    <itemref idref="cover"/>
    <itemref idref="ch1"/>
    <itemref idref="ch2"/>
  </spine>
</package>`
    );

    // Boilerplate cover under 80 words -> should be filtered out
    zip.file(
      'OEBPS/Text/cover.xhtml',
      `<html><body><h1>Cover</h1><p>Copyright 2026 Press.</p></body></html>`
    );

    const longPara1 =
      'True strategy demands patience and careful attention to every quiet detail hidden across the desk. '.repeat(
        10
      );
    const longPara2 =
      'Resilience grows whenever a thoughtful reader pauses between stimulus and response to reflect calmly. '.repeat(
        10
      );

    zip.file(
      'OEBPS/Text/ch1.xhtml',
      `<html><head><title>Chapter One</title></head><body><h1>The Brass Compass</h1><p>${longPara1}</p></body></html>`
    );
    zip.file(
      'OEBPS/Text/ch2.xhtml',
      `<html><head><title>Chapter Two</title></head><body><h2>The Velvet Study</h2><p>${longPara2}</p></body></html>`
    );

    const arrayBuf = await zip.generateAsync({ type: 'arraybuffer' });
    const file = new File([arrayBuf], 'clockwork.epub', { type: 'application/epub+zip' });
    if (typeof file.arrayBuffer !== 'function') {
      Object.defineProperty(file, 'arrayBuffer', {
        value: async () => arrayBuf,
      });
    }

    const parsed = await parseEpub(file);

    expect(parsed.title).toBe('Clockwork Reflections');
    expect(parsed.author).toBe('Arthur Pendelton');
    expect(parsed.chapters).toHaveLength(2);
    expect(parsed.chapters[0].title).toBe('The Brass Compass');
    expect(parsed.chapters[1].title).toBe('The Velvet Study');
    expect(parsed.chapters[0].wordCount).toBeGreaterThanOrEqual(80);
  });

  it('detects .pdf, .docx, .epub, .txt, and .md formats by extension or MIME type', () => {
    expect(detectBookFormat({ name: 'book.pdf', type: '' })).toBe('pdf');
    expect(detectBookFormat({ name: 'unnamed', type: 'application/pdf' })).toBe('pdf');
    expect(detectBookFormat({ name: 'novel.DOCX', type: '' })).toBe('docx');
    expect(
      detectBookFormat({
        name: 'upload',
        type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      })
    ).toBe('docx');
    expect(detectBookFormat({ name: 'notes.md', type: '' })).toBe('txt');
    expect(detectBookFormat({ name: 'story.epub', type: '' })).toBe('epub');
    expect(detectBookFormat({ name: 'image.png', type: 'image/png' })).toBeNull();
  });

  it('parses an in-memory DOCX archive into chapters', async () => {
    const zip = new JSZip();
    zip.file(
      '[Content_Types].xml',
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>
</Types>`
    );
    zip.file(
      '_rels/.rels',
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>
</Relationships>`
    );
    zip.file(
      'word/document.xml',
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:body>
    <w:p><w:pPr><w:pStyle w:val="Heading1"/></w:pPr><w:r><w:t>Chapter 1: Brass Gears</w:t></w:r></w:p>
    <w:p><w:r><w:t>Patience in strategy reveals hidden connections across every quiet square on the board.</w:t></w:r></w:p>
    <w:p><w:pPr><w:pStyle w:val="Heading1"/></w:pPr><w:r><w:t>Chapter 2: Silver Ink</w:t></w:r></w:p>
    <w:p><w:r><w:t>Every chapter read builds composure and deepens tactical clarity in the endgame.</w:t></w:r></w:p>
  </w:body>
</w:document>`
    );

    const arrayBuf = await zip.generateAsync({ type: 'arraybuffer' });
    const file = new File([arrayBuf], 'my_manuscript.docx', {
      type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    });
    if (typeof file.arrayBuffer !== 'function') {
      Object.defineProperty(file, 'arrayBuffer', {
        value: async () => arrayBuf,
      });
    }

    const parsed = await parseDocx(file);
    expect(parsed.title).toBe('my manuscript');
    expect(parsed.chapters).toHaveLength(2);
    expect(parsed.chapters[0].title).toBe('Chapter 1: Brass Gears');
    expect(parsed.chapters[1].title).toBe('Chapter 2: Silver Ink');
  });

  it('allows files up to 50 MB and rejects files exceeding 50 MB', async () => {
    expect(MAX_BOOK_FILE_BYTES).toBe(50 * 1024 * 1024);

    const oversizedFile = {
      name: 'huge_tome.pdf',
      type: 'application/pdf',
      size: MAX_BOOK_FILE_BYTES + 1,
    } as unknown as File;

    await expect(parseBookFile(oversizedFile)).rejects.toThrow(/50 MB/i);

    const unsupportedFile = {
      name: 'photo.jpg',
      type: 'image/jpeg',
      size: 1024,
    } as unknown as File;

    await expect(parseBookFile(unsupportedFile)).rejects.toThrow(/\.pdf, \.epub, \.docx/i);
  });
});

describe('Offline Content Generator & Anti-Farm Guardrails', () => {
  it('generates valid 4-option MCQs and quotes per chapter', () => {
    const sampleChapter = `Wisdom never bows to impatience; the careful mind studies the entire horizon before committing a single pawn.
    
    Power without discipline scatters like dry leaves in autumn wind, whereas quiet preparation builds an enduring sanctuary.
    
    When fear knocks at the chamber door, courage answers not with noise, but with deliberate clarity and steady breath.
    
    Every choice carved into memory becomes a lesson for the endgame, reminding us that truth outlasts every fleeting alarm.`;

    const assets = generateOfflineChapterAssets(
      {
        id: 'test-ch-1',
        chapterNumber: 1,
        title: 'Of Patience and Clarity',
        content: sampleChapter,
      },
      {
        bookId: 'test-book',
        bookTitle: 'Test Treatise',
        author: 'Test Author',
        otherChapterSentences: [
          'Another chapter speaks of lanterns glowing beside distant riverbanks at dusk.',
          'Merchants traded brass astrolabes for maps drawn on aged parchment.',
        ],
      }
    );

    expect(assets.quotes.length).toBeGreaterThanOrEqual(1);
    expect(assets.quotes.length).toBeLessThanOrEqual(2);
    expect(assets.quiz.length).toBeGreaterThanOrEqual(3);

    for (const q of assets.quiz) {
      expect((q.prompt || q.question || '').trim().length).toBeGreaterThan(0);
      expect(q.prompt).not.toContain('_______');
      expect(q.explanation.trim().length).toBeGreaterThan(0);
      if (q.type === 'sequence_order') {
        expect(q.items.length).toBeGreaterThanOrEqual(3);
      } else if (q.type === 'concept_match') {
        expect(q.pairs).toHaveLength(3);
      } else if (q.type === 'find_move') {
        expect(q.acceptedUci.length).toBeGreaterThanOrEqual(1);
      } else {
        expect(q.options).toHaveLength(4);
        expect(new Set(q.options).size).toBe(4);
        expect(q.correctIndex).toBeGreaterThanOrEqual(0);
        expect(q.correctIndex).toBeLessThanOrEqual(3);
      }
    }
  });

  it('enforces the 150-word anti-farm rule on short imported chapters', async () => {
    const shortContent = 'A brief five-word note here.';
    const longContent =
      'Deliberate practice transforms scattered attention into lasting clarity across every disciplined hour of study. '.repeat(
        18
      );

    const parsed = {
      title: 'Mixed Length Book',
      author: 'Tester',
      description: 'Test',
      totalWords: countWords(shortContent) + countWords(longContent),
      chapters: [
        {
          id: 'c-short',
          title: 'Short Note',
          content: shortContent,
          wordCount: countWords(shortContent),
        },
        {
          id: 'c-long',
          title: 'Full Essay',
          content: longContent,
          wordCount: countWords(longContent),
        },
      ],
    };

    const { book } = await buildImportedBookWithAssets(
      parsed,
      parsed.chapters,
      { title: parsed.title, author: parsed.author, coverAccentColor: '#7c2d12' },
      {
        mode: 'semantic',
        webLlmModel: 'Qwen2.5-1.5B-Instruct-q4f16_1-MLC',
        questionCount: 4,
      }
    );

    expect(book.chapters[0].wordCount).toBeLessThan(MIN_INK_WORD_COUNT);
    expect(isChapterEligibleForInk(book.chapters[0])).toBe(false);

    expect(book.chapters[1].wordCount).toBeGreaterThanOrEqual(MIN_INK_WORD_COUNT);
    expect(isChapterEligibleForInk(book.chapters[1])).toBe(true);
  });
});
