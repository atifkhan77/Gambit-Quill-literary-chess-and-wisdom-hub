// @vitest-environment jsdom
import JSZip from 'jszip';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { MAX_CHAPTERS_PER_BOOK, parseBookFile } from '../bookParser';

function makeFakeFile(content: string | Uint8Array, name: string, type: string): File {
  const bytes = typeof content === 'string' ? new TextEncoder().encode(content) : content;
  return {
    name,
    type,
    size: bytes.byteLength,
    text: async () => (typeof content === 'string' ? content : new TextDecoder().decode(bytes)),
    arrayBuffer: async () =>
      bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength),
  } as unknown as File;
}

describe('Book Parser Edge Cases', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('rejects empty 0-byte files cleanly', async () => {
    const emptyFile = makeFakeFile('', 'empty.txt', 'text/plain');
    await expect(parseBookFile(emptyFile)).rejects.toThrow(/readable text/i);
  });

  it('rejects unsupported file extensions and binary extensions cleanly', async () => {
    const exeFile = makeFakeFile('MZ binary content', 'malware.exe', 'application/octet-stream');
    await expect(parseBookFile(exeFile)).rejects.toThrow(/Unsupported file format/i);

    const pngFile = makeFakeFile(new Uint8Array([137, 80, 78, 71]), 'cover.png', 'image/png');
    await expect(parseBookFile(pngFile)).rejects.toThrow(/Unsupported file format/i);
  });

  it('chunks a large single-chapter plaintext book into multiple chapters within MAX_CHAPTERS_PER_BOOK', async () => {
    const paragraph =
      'Deliberate strategic patience reveals subtle structural imbalances across long complex endgames and life decisions. '.repeat(
        18
      );
    const hugeNoHeadingsText = Array.from({ length: 16 }, () => paragraph).join('\n\n');
    const file = makeFakeFile(hugeNoHeadingsText, 'long_essay.txt', 'text/plain');

    const parsed = await parseBookFile(file);
    expect(parsed.chapters.length).toBeGreaterThan(1);
    expect(parsed.chapters.length).toBeLessThanOrEqual(MAX_CHAPTERS_PER_BOOK);
  });

  it('preserves RTL Arabic and CJK multi-script prose cleanly', async () => {
    const multiScript = `# الحكمة والشطرنج

## Chapter 1: الفكر الهادئ
الصبر والتأمل في منتصف الرقعة يصنعان الفارق الحقيقي في النهايات الصعبة. قراءة الكتب تمنح العقل هدوءاً واتزاناً عميقاً أمام التحديات.

## Chapter 2: 象棋哲学
静心思考是长远战略的根本基础。每一步棋都应当服务于整体局势的协调与发展，而不是短视的冲动。`;

    const file = makeFakeFile(multiScript, 'multiscript.md', 'text/markdown');
    const parsed = await parseBookFile(file);

    expect(parsed.chapters).toHaveLength(2);
    expect(parsed.chapters[0].content).toContain('الصبر والتأمل');
    expect(parsed.chapters[1].content).toContain('静心思考');
  });

  it('throws an explicit DRM error for encrypted EPUB containers', async () => {
    const zip = new JSZip();
    zip.file('META-INF/encryption.xml', '<encryption/>');
    zip.file(
      'META-INF/container.xml',
      '<container version="1.0"><rootfiles><rootfile full-path="OEBPS/content.opf"/></rootfiles></container>'
    );
    const bytes = await zip.generateAsync({ type: 'uint8array' });
    const drmFile = makeFakeFile(bytes, 'locked.epub', 'application/epub+zip');

    await expect(parseBookFile(drmFile)).rejects.toThrow(/DRM-protected/i);
  });

  it('returns an actionable error for scanned image-only PDFs with zero extractable text', async () => {
    vi.doMock('pdfjs-dist', () => ({
      GlobalWorkerOptions: { workerSrc: '' },
      getDocument: () => ({
        promise: Promise.resolve({
          numPages: 1,
          getMetadata: async () => ({ info: {} }),
          getPage: async () => ({
            getTextContent: async () => ({ items: [] }),
          }),
        }),
      }),
    }));

    const pdfFile = makeFakeFile(new Uint8Array([37, 80, 68, 70, 45]), 'scanned.pdf', 'application/pdf');
    await expect(parseBookFile(pdfFile)).rejects.toThrow(/scanned image PDF/i);
    vi.doUnmock('pdfjs-dist');
  });
});
