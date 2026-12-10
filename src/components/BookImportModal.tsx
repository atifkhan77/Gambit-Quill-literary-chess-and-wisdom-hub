import {
  AlertTriangle,
  BookPlus,
  Brain,
  Check,
  Cpu,
  FileText,
  KeyRound,
  Loader2,
  Sparkles,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { GEMINI_MODEL, readGeminiKey, writeGeminiKey } from '../ai/geminiKeyStore';
import { useAuth } from '../context/useAuth';
import { useGame } from '../context/useGame';
import { useAccessibleModal } from '../hooks/useAccessibleModal';
import type { GeneratorConfig } from '../types/game';
import {
  MIN_INK_WORD_COUNT,
  type ParsedRawBook,
  type ParsedRawChapter,
} from '../utils/bookParser';
import { buildImportedBookWithAssets } from '../utils/contentGenerator';
import { countPliesInPgn } from '../utils/profileUtils';

const ACCENT_PALETTE = [
  '#7c2d12', // Burnt Sienna
  '#1e3a5f', // Oxford Navy
  '#3f6212', // Moss Olive
  '#581c87', // Plum Folio
  '#0f766e', // Verdigris Teal
  '#881337', // Crimson Velvet
];

interface BookImportModalProps {
  onClose: () => void;
  onImported: (bookId: string, firstChapterId?: string) => void;
}

export function BookImportModal({ onClose, onImported }: BookImportModalProps) {
  const { user } = useAuth();
  const keyUserId = user?.id ?? 'default';
  const { player, importCustomBook, updateGeneratorConfig, pushToast } = useGame();
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [isDragging, setIsDragging] = useState(false);
  const [isParsing, setIsParsing] = useState(false);
  const [parseStatus, setParseStatus] = useState<string>('Extracting pages...');
  const [sourceFormat, setSourceFormat] = useState<string>('txt');
  const [isGenerating, setIsGenerating] = useState(false);
  const dialogRef = useAccessibleModal({ onClose, disabled: isGenerating });
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Parsed preview state
  const [parsedBook, setParsedBook] = useState<ParsedRawBook | null>(null);
  const [title, setTitle] = useState('');
  const [author, setAuthor] = useState('');
  const [coverAccent, setCoverAccent] = useState(ACCENT_PALETTE[0]);
  const [chapters, setChapters] = useState<ParsedRawChapter[]>([]);

  // Generator config & browser-local Gemini key state
  const [genConfig, setGenConfig] = useState<GeneratorConfig>(player.generatorConfig);
  const initialGemini = readGeminiKey(keyUserId);
  const [geminiKeyDraft, setGeminiKeyDraft] = useState(initialGemini.apiKey);
  const [rememberGeminiKey, setRememberGeminiKey] = useState(initialGemini.rememberOnDevice);

  const handleConfigChange = (patch: Partial<GeneratorConfig>) => {
    const next = { ...genConfig, ...patch };
    setGenConfig(next);
    updateGeneratorConfig(next);
  };

  const handleFile = async (file: File) => {
    setError(null);
    setParseStatus('Extracting pages...');
    const ext = file.name.split('.').pop()?.toLowerCase() ?? 'txt';
    setSourceFormat(ext);
    setIsParsing(true);
    try {
      const { parseBookFile } = await import('../utils/bookParser');
      const parsed = await parseBookFile(file, (status) => setParseStatus(status));
      setParsedBook(parsed);
      setTitle(parsed.title);
      setAuthor(parsed.author);
      setChapters(parsed.chapters);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to parse book file.';
      setError(msg);
      pushToast(msg, 'info');
    } finally {
      setIsParsing(false);
    }
  };

  const handleRemoveChapter = (chapterId: string) => {
    setChapters((prev) => prev.filter((c) => c.id !== chapterId));
  };

  const handleConfirmImport = async () => {
    if (!parsedBook || chapters.length === 0) return;
    if (genConfig.mode === 'gemini_api' && !geminiKeyDraft.trim()) {
      setError('Please enter a Gemini API key or select Auto Capability Ladder / Standard Engine.');
      return;
    }

    writeGeminiKey(keyUserId, geminiKeyDraft, rememberGeminiKey);
    setError(null);
    setIsGenerating(true);
    setProgress({ done: 0, total: chapters.length });

    try {
      const { book, quotes, fallbackCount } = await buildImportedBookWithAssets(
        parsedBook,
        chapters,
        {
          title: title.trim() || parsedBook.title,
          author: author.trim() || 'Unknown Author',
          coverAccentColor: coverAccent,
        },
        genConfig,
        (done, total) => setProgress({ done, total }),
        { userId: keyUserId, geminiApiKey: geminiKeyDraft.trim() || undefined }
      );

      if (fallbackCount > 0) {
        pushToast(
          `AI request failed on ${fallbackCount} chapter(s); used Offline Generator fallback.`,
          'info'
        );
      }

      const saved = await importCustomBook(book, quotes, sourceFormat);
      if (saved) {
        onImported(book.id, book.chapters[0]?.id);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Import failed.');
    } finally {
      setIsGenerating(false);
      setProgress(null);
    }
  };

  const totalSelectedWords = chapters.reduce((sum, ch) => sum + ch.wordCount, 0);

  const modalBody = (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-stone-950/75 backdrop-blur-sm p-4 overflow-y-auto">
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-label="Import Your Own Book"
        className="relative w-full max-w-2xl max-h-[88vh] flex flex-col rounded-2xl bg-[#fbf8f1] text-stone-900 shadow-2xl border border-stone-300 overflow-hidden"
      >
        {/* Sticky Modal Header */}
        <div className="shrink-0 border-b border-stone-200 px-6 py-4 flex items-start justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-1.5 rounded-full bg-amber-100 px-3 py-1 text-xs font-semibold text-amber-900">
              <BookPlus className="h-3.5 w-3.5" />
              <span>Custom Book Importer</span>
            </div>
            <h2 className="mt-1.5 font-display text-xl sm:text-2xl font-bold text-stone-900">
              Import Your Own Book
            </h2>
            <p className="mt-0.5 text-xs sm:text-sm text-stone-600">
              Supports <code className="rounded bg-stone-100 px-1 py-0.5 text-xs">.pdf</code>,{' '}
              <code className="rounded bg-stone-100 px-1 py-0.5 text-xs">.epub</code>,{' '}
              <code className="rounded bg-stone-100 px-1 py-0.5 text-xs">.docx</code>,{' '}
              <code className="rounded bg-stone-100 px-1 py-0.5 text-xs">.txt</code>, and{' '}
              <code className="rounded bg-stone-100 px-1 py-0.5 text-xs">.md</code> files up to 50
              MB. Parsed privately in your browser.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={isGenerating}
            className="shrink-0 rounded-full p-1.5 text-stone-400 hover:bg-stone-200/70 hover:text-stone-700 cursor-pointer disabled:opacity-40"
            aria-label="Close importer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Independently Scrollable Body */}
        <div className="flex-1 overflow-y-auto px-6 py-4 space-y-4">

        {/* Generator Mode Toggle */}
        <div className="mt-5 rounded-2xl border border-stone-200 bg-white p-4">
          <span className="block text-xs font-semibold uppercase tracking-wider text-stone-500">
            Quiz &amp; Quote AI Engine
          </span>
          <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2">
            <button
              type="button"
              disabled={isGenerating}
              onClick={() => handleConfigChange({ mode: 'auto' })}
              className={`flex items-start gap-2.5 rounded-xl border p-3 text-left transition cursor-pointer ${
                genConfig.mode === 'auto'
                  ? 'border-amber-700 bg-amber-50/70'
                  : 'border-stone-200 hover:bg-stone-50'
              }`}
            >
              <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
              <div>
                <p className="text-xs font-bold text-stone-900">
                  Auto Capability Ladder (Recommended)
                </p>
                <p className="mt-0.5 text-[11px] text-stone-600">
                  Uses Gemini Key, Chrome AI, Cached WebGPU LLM, or TF-IDF Semantic fallback.
                </p>
              </div>
            </button>

            <button
              type="button"
              disabled={isGenerating}
              onClick={() => handleConfigChange({ mode: 'webllm' })}
              className={`flex items-start gap-2.5 rounded-xl border p-3 text-left transition cursor-pointer ${
                genConfig.mode === 'webllm'
                  ? 'border-emerald-700 bg-emerald-50/70'
                  : 'border-stone-200 hover:bg-stone-50'
              }`}
            >
              <Brain className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700" />
              <div>
                <p className="text-xs font-bold text-stone-900">Local Neural AI (WebGPU)</p>
                <p className="mt-0.5 text-[11px] text-stone-600">
                  Private offline Qwen/Llama GPU model in a Web Worker.
                </p>
              </div>
            </button>

            <button
              type="button"
              disabled={isGenerating}
              onClick={() => handleConfigChange({ mode: 'gemini_api' })}
              className={`flex items-start gap-2.5 rounded-xl border p-3 text-left transition cursor-pointer ${
                genConfig.mode === 'gemini_api'
                  ? 'border-stone-900 bg-stone-900 text-amber-50'
                  : 'border-stone-200 hover:bg-stone-50 text-stone-900'
              }`}
            >
              <KeyRound className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
              <div>
                <p className="text-xs font-bold">Gemini Cloud Structured API</p>
                <p
                  className={`mt-0.5 text-[11px] ${
                    genConfig.mode === 'gemini_api' ? 'text-amber-100/75' : 'text-stone-600'
                  }`}
                >
                  Fast {GEMINI_MODEL} JSON schema generation with your API key.
                </p>
              </div>
            </button>

            <button
              type="button"
              disabled={isGenerating}
              onClick={() => handleConfigChange({ mode: 'semantic' })}
              className={`flex items-start gap-2.5 rounded-xl border p-3 text-left transition cursor-pointer ${
                genConfig.mode === 'semantic'
                  ? 'border-amber-700 bg-amber-50/70'
                  : 'border-stone-200 hover:bg-stone-50'
              }`}
            >
              <Cpu className="mt-0.5 h-4 w-4 shrink-0 text-stone-700" />
              <div>
                <p className="text-xs font-bold text-stone-900">
                  Instant TF-IDF Semantic (CPU)
                </p>
                <p className="mt-0.5 text-[11px] text-stone-600">
                  Zero download, zero network. Extracts conceptual scenarios &amp; chains.
                </p>
              </div>
            </button>
          </div>

          {(genConfig.mode === 'gemini_api' || genConfig.mode === 'auto') && (
            <div className="mt-3 space-y-2 border-t border-stone-100 pt-3">
              <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                <span className="text-xs font-semibold text-stone-600 shrink-0">
                  Optional Gemini API Key:
                </span>
                <input
                  type="password"
                  value={geminiKeyDraft}
                  onChange={(e) => {
                    setGeminiKeyDraft(e.target.value);
                    writeGeminiKey(keyUserId, e.target.value, rememberGeminiKey);
                  }}
                  disabled={isGenerating}
                  placeholder="Paste restricted Google AI Studio key (optional)"
                  className="flex-1 rounded-xl border border-stone-200 bg-white px-3 py-2 text-xs text-stone-900 placeholder:text-stone-400"
                />
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-stone-500">
                <span>
                  Stored only in this browser. Create a key restricted to the Generative Language
                  API in Google AI Studio.
                </span>
                <label className="inline-flex items-center gap-1.5 font-medium text-stone-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={rememberGeminiKey}
                    disabled={isGenerating}
                    onChange={(e) => {
                      const checked = e.target.checked;
                      setRememberGeminiKey(checked);
                      writeGeminiKey(keyUserId, geminiKeyDraft, checked);
                    }}
                  />
                  Remember on this device
                </label>
              </div>
            </div>
          )}
        </div>

        {/* Error Alert */}
        {error && (
          <div className="mt-4 flex items-start gap-2.5 rounded-2xl border border-rose-200 bg-rose-50 p-3.5 text-xs text-rose-900">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
            <span>{error}</span>
          </div>
        )}

        {/* Step 1: Dropzone OR Step 2: Metadata & Chapter Preview */}
        {!parsedBook ? (
          <div className="mt-5">
            <input
              ref={fileInputRef}
              type="file"
              accept=".txt,.md,.epub,.pdf,.docx,.pgn,text/plain,text/markdown,application/epub+zip,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,application/x-chess-pgn,application/vnd.chess-pgn"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) void handleFile(f);
                e.target.value = '';
              }}
            />

            <div
              role="button"
              tabIndex={0}
              onClick={() => fileInputRef.current?.click()}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  fileInputRef.current?.click();
                }
              }}
              onDragOver={(e) => {
                e.preventDefault();
                setIsDragging(true);
              }}
              onDragLeave={() => setIsDragging(false)}
              onDrop={(e) => {
                e.preventDefault();
                setIsDragging(false);
                const f = e.dataTransfer.files?.[0];
                if (f) void handleFile(f);
              }}
              className={`flex flex-col items-center justify-center rounded-3xl border-2 border-dashed p-10 text-center transition cursor-pointer ${
                isDragging
                  ? 'border-amber-700 bg-amber-50'
                  : 'border-stone-300 bg-white hover:border-amber-600 hover:bg-amber-50/40'
              }`}
            >
              {isParsing ? (
                <>
                  <Loader2 className="h-9 w-9 animate-spin text-amber-700" />
                  <p className="mt-3 text-sm font-semibold text-stone-800">{parseStatus}</p>
                </>
              ) : (
                <>
                  <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-amber-100 text-amber-800">
                    <Upload className="h-6 w-6" />
                  </div>
                  <p className="mt-3 text-sm font-bold text-stone-900">
                    Drop a book file here, or click to browse
                  </p>
                  <p className="mt-1 text-xs text-stone-500">
                    Supports .pdf, .epub, .docx, .pgn, .txt, and .md files up to 50 MB.
                  </p>
                </>
              )}
            </div>
          </div>
        ) : (
          <div className="mt-5 space-y-5">
            {parsedBook.importSummary && (
              <div className="rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs font-medium text-amber-900">
                {parsedBook.importSummary}
              </div>
            )}
            {/* Editable Metadata */}
            <div className="rounded-2xl border border-stone-200 bg-white p-4 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold uppercase tracking-wider text-stone-500">
                  Book Metadata Preview
                </span>
                <button
                  type="button"
                  disabled={isGenerating}
                  onClick={() => {
                    setParsedBook(null);
                    setChapters([]);
                    setError(null);
                  }}
                  className="text-xs font-semibold text-amber-800 hover:underline cursor-pointer"
                >
                  Choose another file
                </button>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-semibold text-stone-700 mb-1">
                    Title
                  </label>
                  <input
                    type="text"
                    value={title}
                    disabled={isGenerating}
                    onChange={(e) => setTitle(e.target.value)}
                    className="w-full rounded-xl border border-stone-200 px-3 py-2 text-sm text-stone-900"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-stone-700 mb-1">
                    Author
                  </label>
                  <input
                    type="text"
                    value={author}
                    disabled={isGenerating}
                    onChange={(e) => setAuthor(e.target.value)}
                    className="w-full rounded-xl border border-stone-200 px-3 py-2 text-sm text-stone-900"
                  />
                </div>
              </div>

              <div>
                <span className="block text-xs font-semibold text-stone-700 mb-1.5">
                  Cover Spine Color
                </span>
                <div className="flex flex-wrap gap-2">
                  {ACCENT_PALETTE.map((hex) => (
                    <button
                      key={hex}
                      type="button"
                      disabled={isGenerating}
                      onClick={() => setCoverAccent(hex)}
                      style={{ backgroundColor: hex }}
                      className={`flex h-7 w-7 items-center justify-center rounded-full border-2 transition cursor-pointer ${
                        coverAccent === hex ? 'border-stone-900 scale-110' : 'border-white'
                      }`}
                      aria-label={`Select color ${hex}`}
                    >
                      {coverAccent === hex && <Check className="h-3.5 w-3.5 text-white" />}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Chapter List Review */}
            <div className="rounded-2xl border border-stone-200 bg-white p-4">
              <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                <span className="text-xs font-semibold uppercase tracking-wider text-stone-500">
                  Detected Chapters ({chapters.length}) • {totalSelectedWords.toLocaleString()} words
                </span>
                <span className="text-[11px] text-stone-500">
                  Chapters &lt;{MIN_INK_WORD_COUNT} words enter Practice Mode (0 Ink)
                </span>
              </div>

              {chapters.length === 0 ? (
                <p className="py-4 text-center text-xs text-rose-700">
                  All chapters removed. Choose another file to re-import.
                </p>
              ) : (
                <div className="max-h-52 space-y-1.5 overflow-y-auto pr-1">
                  {chapters.map((ch, idx) => {
                    const isChessChapter = Boolean(ch.game);
                    const plyCount = ch.game ? countPliesInPgn(ch.game.pgn) : 0;
                    const isShort = isChessChapter
                      ? plyCount < 20
                      : ch.wordCount < MIN_INK_WORD_COUNT;
                    return (
                      <div
                        key={ch.id}
                        className="flex items-center justify-between gap-2 rounded-xl border border-stone-100 bg-stone-50 px-3 py-2 text-xs"
                      >
                        <div className="flex min-w-0 items-center gap-2">
                          <FileText className="h-3.5 w-3.5 shrink-0 text-stone-400" />
                          <span className="truncate font-semibold text-stone-800">
                            {idx + 1}. {ch.title}
                          </span>
                        </div>
                        <div className="flex shrink-0 items-center gap-2">
                          <span
                            className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                              isShort
                                ? 'bg-amber-100 text-amber-900'
                                : 'bg-emerald-100 text-emerald-800'
                            }`}
                          >
                            {isChessChapter
                              ? `${plyCount} plies`
                              : `${ch.wordCount}w`}{' '}
                            {isShort ? '• Practice' : '• Ink Eligible'}
                          </span>
                          <button
                            type="button"
                            disabled={isGenerating || chapters.length <= 1}
                            onClick={() => handleRemoveChapter(ch.id)}
                            title="Remove front-matter / unwanted chapter"
                            className="rounded p-1 text-stone-400 hover:bg-rose-50 hover:text-rose-600 disabled:opacity-30 cursor-pointer"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        )}
        </div>

        {/* Sticky Footer */}
        <div className="shrink-0 border-t border-stone-200 px-6 py-3 flex flex-wrap items-center justify-end gap-3 bg-[#f5f0e6]">
          <button
            type="button"
            disabled={isGenerating}
            onClick={onClose}
            className="rounded-xl border border-stone-300 bg-white px-4 py-2 text-sm font-semibold text-stone-700 hover:bg-stone-50 cursor-pointer"
          >
            Cancel
          </button>
          {parsedBook && (
            <button
              type="button"
              disabled={isGenerating || chapters.length === 0}
              onClick={() => void handleConfirmImport()}
              className="inline-flex items-center gap-2 rounded-xl bg-stone-900 px-5 py-2 text-sm font-semibold text-amber-50 hover:bg-stone-800 disabled:opacity-50 cursor-pointer"
            >
              {isGenerating ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>
                    Generating Quizzes ({progress?.done ?? 0}/{progress?.total ?? chapters.length}
                    )...
                  </span>
                </>
              ) : (
                <>
                  <Sparkles className="h-4 w-4 text-amber-300" />
                  <span>Import &amp; Generate Quizzes</span>
                </>
              )}
            </button>
          )}
        </div>
      </div>
    </div>
  );

  if (typeof document === 'undefined') return modalBody;
  return createPortal(modalBody, document.body);
}
