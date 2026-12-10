import {
  ArrowLeft,
  Award,
  BookOpen,
  BookPlus,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  GraduationCap,
  RefreshCw,
  Sparkles,
  Swords,
  Trash2,
  Type,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { useGame } from '../context/useGame';
import { getChapterChallenge } from '../data/chapterChallenges';
import type { AIDifficulty, ReaderFontSize, ReaderPaperTheme } from '../types/game';
import { isChapterEligibleForInk } from '../utils/bookParser';
import { parseChapterContentBlocks, stripContentMarkers } from '../utils/contentMarkers';
import { splitSentences } from '../utils/contentGenerator';
import { setAmbientVolume, startAmbientSound, stopAmbientSound } from '../utils/soundEffects';
import { AiBrainStatusPill } from './AiBrainStatusPill';
import { ChapterQuizModal } from './ChapterQuizModal';

const BookImportModal = lazy(() =>
  import('./BookImportModal').then((m) => ({ default: m.BookImportModal }))
);

const InlineGameBoard = lazy(() =>
  import('../features/chessBooks/InlineGameBoard').then((m) => ({ default: m.InlineGameBoard }))
);

const ChapterChallengeCard = lazy(() =>
  import('../features/challenges/ChapterChallengeCard').then((m) => ({
    default: m.ChapterChallengeCard,
  }))
);

const FONT_SIZE_CLASS: Record<ReaderFontSize, string> = {
  small: 'text-[15px] leading-relaxed',
  medium: 'text-[17px] leading-[1.8]',
  large: 'text-[19px] leading-[1.85]',
};

const PAPER_THEME_STYLE: Record<
  ReaderPaperTheme,
  { container: string; muted: string; quoteLocked: string; quoteSaved: string; divider: string }
> = {
  light: {
    container: 'bg-white text-stone-800 border-stone-200',
    muted: 'text-stone-500',
    quoteLocked: 'border-amber-500/60 bg-amber-50/80 text-stone-900 hover:bg-amber-100/90',
    quoteSaved: 'border-emerald-500/50 bg-emerald-50/70 text-stone-800',
    divider: 'border-stone-200',
  },
  sepia: {
    container: 'bg-[#f8f0df] text-[#33271e] border-[#e2d3b8]',
    muted: 'text-[#74604d]',
    quoteLocked: 'border-amber-700/50 bg-[#efe2c6] text-[#2b2016] hover:bg-[#e9d7b1]',
    quoteSaved: 'border-emerald-700/40 bg-[#e6ebd9] text-[#26311f]',
    divider: 'border-[#dfd0b3]',
  },
  dark: {
    container: 'bg-[#1f1c19] text-[#e7dfd3] border-[#38312b]',
    muted: 'text-[#a39686]',
    quoteLocked: 'border-amber-400/50 bg-[#2c251d] text-amber-100 hover:bg-[#382e23]',
    quoteSaved: 'border-emerald-500/40 bg-[#1d2b22] text-emerald-100',
    divider: 'border-[#38312b]',
  },
};

export function LibraryReader() {
  const {
    player,
    allBooks,
    selectedBookId,
    selectedChapterId,
    pendingReaderOpen,
    consumePendingReaderOpen,
    openBookChapter,
    openChessPosition,
    activeTheme,
    markChapterRead,
    unlockQuote,
    setReaderPreferences,
    regenerateChapterQuiz,
    deleteCustomBook,
    challengeBookAuthor,
  } = useGame();

  // Toggle between Bookshelf overview and active Reader view
  const [viewMode, setViewMode] = useState<'shelf' | 'reader'>(() =>
    pendingReaderOpen ? 'reader' : 'shelf'
  );

  useEffect(() => {
    if (pendingReaderOpen) {
      consumePendingReaderOpen();
    }
  }, [pendingReaderOpen, consumePendingReaderOpen]);
  const [quizOpen, setQuizOpen] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [regeneratingQuiz, setRegeneratingQuiz] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [authorStrength, setAuthorStrength] = useState<AIDifficulty>('tactician');
  const [speechPlaying, setSpeechPlaying] = useState(false);
  const [speechRate, setSpeechRate] = useState<number>(1);
  const [activeSpokenText, setActiveSpokenText] = useState<string | null>(null);
  const [ambientEnabled, setAmbientEnabled] = useState(false);
  const [ambientVolume, setAmbientVolumeState] = useState(0.5);
  const speechQueueRef = useRef<string[]>([]);
  const speechActiveRef = useRef(false);

  const hasSpeechApi =
    typeof window !== 'undefined' &&
    'speechSynthesis' in window &&
    typeof SpeechSynthesisUtterance !== 'undefined';

  useEffect(() => {
    return () => {
      speechActiveRef.current = false;
      if (hasSpeechApi) {
        try {
          window.speechSynthesis.cancel();
        } catch {
          // Ignore
        }
      }
      stopAmbientSound();
    };
  }, [hasSpeechApi]);

  useEffect(() => {
    if (ambientEnabled) {
      startAmbientSound(player.readerPreferences.paperTheme, ambientVolume);
    } else {
      stopAmbientSound();
    }
  }, [ambientEnabled, ambientVolume, player.readerPreferences.paperTheme]);

  const stopReadAloud = () => {
    speechActiveRef.current = false;
    speechQueueRef.current = [];
    setSpeechPlaying(false);
    setActiveSpokenText(null);
    if (hasSpeechApi) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // Ignore
      }
    }
  };

  const speakNextSentence = (rateOverride?: number) => {
    if (!hasSpeechApi || !speechActiveRef.current) return;
    const next = speechQueueRef.current.shift();
    if (!next) {
      speechActiveRef.current = false;
      setSpeechPlaying(false);
      setActiveSpokenText(null);
      return;
    }
    setActiveSpokenText(next);
    const utt = new SpeechSynthesisUtterance(next);
    utt.rate = rateOverride ?? speechRate;
    utt.onend = () => {
      if (speechActiveRef.current) speakNextSentence(rateOverride);
    };
    utt.onerror = () => {
      speechActiveRef.current = false;
      setSpeechPlaying(false);
      setActiveSpokenText(null);
    };
    window.speechSynthesis.speak(utt);
  };

  const toggleReadAloud = () => {
    if (!hasSpeechApi) return;
    if (speechPlaying) {
      stopReadAloud();
      return;
    }
    const cleanText = stripContentMarkers(activeChapter.content);
    const sentences = splitSentences(cleanText);
    if (sentences.length === 0) return;
    window.speechSynthesis.cancel();
    speechQueueRef.current = sentences;
    speechActiveRef.current = true;
    setSpeechPlaying(true);
    speakNextSentence();
  };

  const activeBook = useMemo(
    () => allBooks.find((b) => b.id === selectedBookId) ?? allBooks[0],
    [allBooks, selectedBookId]
  );

  const activeChapterIndex = useMemo(() => {
    const idx = activeBook.chapters.findIndex((c) => c.id === selectedChapterId);
    return idx >= 0 ? idx : 0;
  }, [activeBook, selectedChapterId]);

  const activeChapter = activeBook.chapters[activeChapterIndex];

  const isChapterRead = player.readChapters.includes(activeChapter.id);
  const isChapterMastered = player.masteredChapters.includes(activeChapter.id);
  const isShortExcerpt = !isChapterEligibleForInk(activeChapter);
  const paper = PAPER_THEME_STYLE[player.readerPreferences.paperTheme];

  const handleOpenBook = (bookId: string, chapterId?: string) => {
    openBookChapter(bookId, chapterId);
    setViewMode('reader');
  };

  // Render chapter paragraphs with inline [[quote:id|text]] and [[board:ply=N]] blocks
  const renderedParagraphs = useMemo(() => {
    const blocks = parseChapterContentBlocks(activeChapter.content);
    return blocks.map((block, idx) => {
      if (block.type === 'quote') {
        const { quoteId, text: quoteText } = block;
        const isUnlocked = player.unlockedQuotes.includes(quoteId);
        return (
          <button
            key={idx}
            type="button"
            onClick={() => unlockQuote(quoteId, 'Passage collected into your Quote Vault!')}
            className={`my-6 block w-full rounded-2xl border-l-4 px-5 py-4 text-left transition cursor-pointer ${isUnlocked ? paper.quoteSaved : paper.quoteLocked
              }`}
          >
            <div className="mb-1.5 flex items-center justify-between gap-2 text-xs font-sans font-semibold uppercase tracking-wider">
              <span className="inline-flex items-center gap-1.5">
                <Sparkles className="h-3.5 w-3.5 text-amber-600" />
                {isUnlocked ? 'Collected Passage' : 'Highlighted Passage — Click to Collect'}
              </span>
              {isUnlocked && (
                <span className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-300">
                  <Check className="h-3.5 w-3.5" /> Saved
                </span>
              )}
            </div>
            <p className="font-serif italic leading-relaxed">“{quoteText}”</p>
          </button>
        );
      }

      if (block.type === 'board' && activeChapter.game) {
        return (
          <Suspense
            key={`board-${idx}-${block.ply}`}
            fallback={
              <div className="my-6 flex h-72 items-center justify-center rounded-2xl border border-stone-700/40 bg-stone-900/60 text-xs text-stone-400">
                Loading interactive chess diagram...
              </div>
            }
          >
            <InlineGameBoard
              game={activeChapter.game}
              initialPly={block.ply}
              activeTheme={activeTheme}
              onPlayFromHere={openChessPosition}
            />
          </Suspense>
        );
      }

      if (block.type === 'paragraph') {
        const highlight =
          activeSpokenText && block.text.includes(activeSpokenText) ? activeSpokenText : null;
        if (highlight) {
          const splitAt = block.text.indexOf(highlight);
          const before = block.text.slice(0, splitAt);
          const after = block.text.slice(splitAt + highlight.length);
          return (
            <p key={idx} className="mb-5 font-serif">
              {before}
              <mark className="rounded bg-amber-300/60 px-0.5 text-stone-900">{highlight}</mark>
              {after}
            </p>
          );
        }
        return (
          <p key={idx} className="mb-5 font-serif">
            {block.text}
          </p>
        );
      }

      return null;
    });
  }, [
    activeChapter.content,
    activeChapter.game,
    activeSpokenText,
    activeTheme,
    openChessPosition,
    paper.quoteLocked,
    paper.quoteSaved,
    player.unlockedQuotes,
    unlockQuote,
  ]);

  if (viewMode === 'shelf') {
    return (
      <div className="mx-auto max-w-7xl space-y-8 px-4 py-8 sm:px-6">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <span className="text-xs font-semibold uppercase tracking-widest text-amber-800">
              The Grand Archive
            </span>
            <h1 className="mt-1 font-display text-3xl font-bold text-stone-900">
              Library &amp; Book Reader
            </h1>
            <p className="mt-1 font-serif text-base text-stone-600">
              Choose a volume to study. Earn +10 Ink for every chapter read and +25 Ink for
              mastering its quiz.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            <AiBrainStatusPill />
            <button
              type="button"
              onClick={() => setImportOpen(true)}
              className="inline-flex items-center gap-2 rounded-xl bg-amber-800 px-4 py-2.5 text-sm font-semibold text-white hover:bg-amber-900 shadow-xs cursor-pointer"
            >
              <BookPlus className="h-4 w-4" />
              + Import Book
            </button>
            <button
              type="button"
              onClick={() => setViewMode('reader')}
              className="inline-flex items-center gap-2 rounded-xl bg-stone-900 px-4 py-2.5 text-sm font-semibold text-amber-50 hover:bg-stone-800 cursor-pointer"
            >
              <BookOpen className="h-4 w-4" />
              Resume Current Chapter
            </button>
          </div>
        </div>

        {/* Books Grid */}
        <div className="grid gap-6 md:grid-cols-3">
          {allBooks.map((book) => {
            const readCount = book.chapters.filter((c) =>
              player.readChapters.includes(c.id)
            ).length;
            const masteredCount = book.chapters.filter((c) =>
              player.masteredChapters.includes(c.id)
            ).length;
            const total = book.chapters.length;
            const masteryPercent = Math.round((masteredCount / total) * 100);

            // Find next unfinished chapter for smart resume
            const nextChapter =
              book.chapters.find((c) => !player.masteredChapters.includes(c.id)) ??
              book.chapters[0];

            return (
              <div
                key={book.id}
                className="flex flex-col justify-between overflow-hidden rounded-3xl border border-amber-900/15 bg-white shadow-sm transition hover:shadow-md"
              >
                <div>
                  {/* Cover Spine Banner */}
                  <div
                    className="relative px-6 py-6 text-white"
                    style={{ backgroundColor: book.coverAccentColor }}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-block rounded-full bg-white/15 px-2.5 py-0.5 text-[11px] font-semibold uppercase tracking-wider">
                        {book.genre}
                      </span>
                      {book.source === 'custom' && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-amber-300/25 border border-amber-200/40 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-amber-100">
                          Custom
                        </span>
                      )}
                    </div>
                    <h2 className="mt-3 font-display text-2xl font-bold leading-snug">
                      {book.title}
                    </h2>
                    <p className="mt-1 text-sm text-white/80">by {book.author}</p>
                  </div>

                  <div className="p-6">
                    <p className="font-serif text-sm leading-relaxed text-stone-600">
                      {book.description}
                    </p>

                    {/* Progress Bars */}
                    <div className="mt-5 space-y-2">
                      <div className="flex items-center justify-between text-xs font-semibold">
                        <span className="text-stone-700">
                          {masteredCount}/{total} Chapters Mastered
                        </span>
                        <span className="text-stone-500">{readCount}/{total} Read</span>
                      </div>
                      <div className="h-2 w-full overflow-hidden rounded-full bg-stone-100">
                        <div
                          className="h-full rounded-full bg-emerald-600 transition-all"
                          style={{ width: `${masteryPercent}%` }}
                        />
                      </div>
                    </div>

                    {/* Chapter Quick Links */}
                    <div className="mt-5 space-y-1.5">
                      {book.chapters.map((ch) => {
                        const chRead = player.readChapters.includes(ch.id);
                        const chMastered = player.masteredChapters.includes(ch.id);
                        return (
                          <button
                            key={ch.id}
                            type="button"
                            onClick={() => handleOpenBook(book.id, ch.id)}
                            className="flex w-full items-center justify-between rounded-xl border border-stone-100 bg-stone-50/70 px-3 py-2 text-left text-xs transition hover:border-amber-300 hover:bg-amber-50/60 cursor-pointer"
                          >
                            <span className="truncate font-medium text-stone-800">
                              {ch.chapterNumber}. {ch.title}
                            </span>
                            <span className="ml-2 shrink-0">
                              {chMastered ? (
                                <Award className="h-4 w-4 text-emerald-600" aria-label="Mastered" />
                              ) : chRead ? (
                                <CheckCircle2
                                  className="h-4 w-4 text-amber-600"
                                  aria-label="Read"
                                />
                              ) : (
                                <ChevronRight className="h-4 w-4 text-stone-400" />
                              )}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>

                <div className="border-t border-stone-100 p-5 pt-4 space-y-2">
                  <button
                    type="button"
                    onClick={() => handleOpenBook(book.id, nextChapter.id)}
                    className="w-full rounded-xl bg-stone-900 px-4 py-2.5 text-sm font-semibold text-amber-50 transition hover:bg-stone-800 cursor-pointer"
                  >
                    {masteredCount === total
                      ? 'Revisit Book'
                      : readCount === 0
                        ? 'Start Chapter 1'
                        : `Continue Chapter ${nextChapter.chapterNumber}`}
                  </button>

                  {book.source === 'custom' && (
                    <div>
                      {confirmDeleteId === book.id ? (
                        <div className="flex items-center justify-between gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3 py-1.5 text-xs">
                          <span className="font-semibold text-rose-900">Delete book?</span>
                          <div className="flex gap-1.5">
                            <button
                              type="button"
                              onClick={() => {
                                deleteCustomBook(book.id);
                                setConfirmDeleteId(null);
                              }}
                              className="rounded-lg bg-rose-700 px-2.5 py-1 font-semibold text-white hover:bg-rose-800 cursor-pointer"
                            >
                              Delete
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(null)}
                              className="rounded-lg px-2 py-1 font-medium text-stone-600 hover:bg-white cursor-pointer"
                            >
                              Cancel
                            </button>
                          </div>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(book.id)}
                          className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl border border-stone-200 px-3 py-1.5 text-xs font-medium text-stone-500 hover:border-rose-200 hover:bg-rose-50 hover:text-rose-700 cursor-pointer"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          Remove Custom Book
                        </button>
                      )}
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        {importOpen && (
          <Suspense fallback={null}>
            <BookImportModal
              onClose={() => setImportOpen(false)}
              onImported={() => {
                setImportOpen(false);
                setViewMode('reader');
              }}
            />
          </Suspense>
        )}
      </div>
    );
  }

  // Distraction-Free Reader View
  return (
    <div className="mx-auto max-w-5xl px-4 py-6 sm:px-6">
      {/* Top Reader Toolbar */}
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-900/15 bg-white px-4 py-3 shadow-sm">
        <div className="flex min-w-0 items-center gap-3">
          <button
            type="button"
            onClick={() => setViewMode('shelf')}
            className="inline-flex shrink-0 items-center gap-1.5 rounded-xl border border-stone-200 px-3 py-1.5 text-xs font-semibold text-stone-700 hover:bg-stone-50 cursor-pointer"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Bookshelf
          </button>
          <div className="hidden min-w-0 sm:block">
            <p className="max-w-xs truncate text-xs font-semibold text-stone-700">
              {activeBook.title}
            </p>
            <p className="max-w-xs truncate text-xs text-stone-600">by {activeBook.author}</p>
          </div>
        </div>

        {/* AI Pill + Typography & Paper Controls */}
        <div className="flex flex-wrap items-center gap-2.5">
          {activeBook.source === 'custom' && activeBook.kind !== 'chess' && (
            <div className="flex items-center gap-1 rounded-xl border border-amber-300 bg-amber-50 p-1">
              <select
                aria-label="Author AI strength"
                value={authorStrength}
                onChange={(e) => setAuthorStrength(e.target.value as AIDifficulty)}
                className="rounded-lg bg-white px-2 py-1 text-xs font-semibold text-stone-800 border border-amber-200 cursor-pointer"
              >
                <option value="novice">Novice</option>
                <option value="tactician">Tactician</option>
                <option value="grandmaster">Grandmaster</option>
              </select>
              <button
                type="button"
                data-testid="challenge-author-btn"
                onClick={() => void challengeBookAuthor(activeBook.id, authorStrength)}
                className="inline-flex items-center gap-1.5 rounded-lg bg-stone-900 px-2.5 py-1 text-xs font-bold text-amber-50 hover:bg-stone-800 cursor-pointer"
              >
                <Swords className="h-3.5 w-3.5 text-amber-300" />
                <span>Challenge the Author</span>
              </button>
            </div>
          )}
          <AiBrainStatusPill compact />
          {/* Font Size */}
          <div className="flex items-center gap-1 rounded-xl bg-stone-100 p-1">
            <Type className="ml-1.5 h-3.5 w-3.5 text-stone-500" />
            {(['small', 'medium', 'large'] as ReaderFontSize[]).map((size) => (
              <button
                key={size}
                type="button"
                onClick={() => setReaderPreferences({ fontSize: size })}
                className={`rounded-lg px-2.5 py-1 text-xs font-semibold capitalize transition cursor-pointer ${player.readerPreferences.fontSize === size
                  ? 'bg-white text-stone-900 shadow-xs'
                  : 'text-stone-600 hover:text-stone-900'
                  }`}
              >
                {size}
              </button>
            ))}
          </div>

          {/* Paper Theme */}
          <div className="flex items-center gap-1 rounded-xl bg-stone-100 p-1">
            {(['light', 'sepia', 'dark'] as ReaderPaperTheme[]).map((theme) => (
              <button
                key={theme}
                type="button"
                onClick={() => setReaderPreferences({ paperTheme: theme })}
                className={`rounded-lg px-2.5 py-1 text-xs font-semibold capitalize transition cursor-pointer ${player.readerPreferences.paperTheme === theme
                  ? 'bg-stone-900 text-amber-50'
                  : 'text-stone-600 hover:text-stone-900'
                  }`}
              >
                {theme}
              </button>
            ))}
          </div>

          {/* Read-Aloud (Web Speech API) */}
          {hasSpeechApi && (
            <div className="flex items-center gap-1 rounded-xl bg-stone-100 p-1">
              <button
                type="button"
                data-testid="read-aloud-btn"
                onClick={toggleReadAloud}
                className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition cursor-pointer ${
                  speechPlaying
                    ? 'bg-amber-800 text-white'
                    : 'text-stone-700 hover:bg-white'
                }`}
              >
                {speechPlaying ? 'Pause' : 'Listen'}
              </button>
              <select
                aria-label="Read aloud rate"
                value={speechRate}
                onChange={(e) => setSpeechRate(Number(e.target.value))}
                className="rounded-lg bg-white px-1.5 py-1 text-xs font-semibold text-stone-700 cursor-pointer"
              >
                <option value={0.85}>0.85x</option>
                <option value={1}>1x</option>
                <option value={1.25}>1.25x</option>
              </select>
            </div>
          )}

          {/* Ambient Soundscape */}
          <div className="flex items-center gap-1.5 rounded-xl bg-stone-100 px-2 py-1">
            <button
              type="button"
              data-testid="ambient-toggle-btn"
              onClick={() => setAmbientEnabled((v) => !v)}
              aria-label={ambientEnabled ? 'Mute ambient sound' : 'Play ambient sound'}
              title={
                player.readerPreferences.paperTheme === 'light'
                  ? 'Switch to Sepia (Rain) or Dark (Fireplace) for ambient sound'
                  : 'Toggle ambient sound'
              }
              className={`inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-semibold transition cursor-pointer ${
                ambientEnabled ? 'bg-stone-900 text-amber-100' : 'text-stone-700 hover:bg-white'
              }`}
            >
              {ambientEnabled ? <Volume2 className="h-3.5 w-3.5" /> : <VolumeX className="h-3.5 w-3.5" />}
              <span>Ambient</span>
            </button>
            {ambientEnabled && (
              <input
                type="range"
                aria-label="Ambient sound volume"
                min={0}
                max={1}
                step={0.1}
                value={ambientVolume}
                onChange={(e) => {
                  const val = Number(e.target.value);
                  setAmbientVolumeState(val);
                  setAmbientVolume(val);
                }}
                className="w-16 accent-amber-800 cursor-pointer"
              />
            )}
          </div>
        </div>
      </div>

      {/* Compact Chapter Dropdown & Prev/Next Bar */}
      <div className="mb-5 flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex min-w-0 flex-1 items-center gap-2">
          <label htmlFor="reader-chapter-select" className="sr-only">
            Select Chapter
          </label>
          <select
            id="reader-chapter-select"
            data-testid="reader-chapter-select"
            value={activeChapter.id}
            onChange={(e) => openBookChapter(activeBook.id, e.target.value)}
            className="w-full max-w-md truncate rounded-xl border border-stone-200 bg-white px-3 py-2 text-xs font-semibold text-stone-800 shadow-xs focus:border-amber-700 focus:outline-none cursor-pointer"
          >
            {activeBook.chapters.map((ch) => {
              const chMastered = player.masteredChapters.includes(ch.id);
              const chRead = player.readChapters.includes(ch.id);
              const statusTag = chMastered ? ' (Mastered)' : chRead ? ' (Read)' : '';
              return (
                <option key={ch.id} value={ch.id}>
                  Ch. {ch.chapterNumber}: {ch.title}
                  {statusTag}
                </option>
              );
            })}
          </select>
          <span className="hidden shrink-0 text-xs font-medium text-stone-600 sm:inline">
            {activeChapterIndex + 1} / {activeBook.chapters.length}
          </span>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          <button
            type="button"
            disabled={activeChapterIndex === 0}
            onClick={() =>
              openBookChapter(activeBook.id, activeBook.chapters[activeChapterIndex - 1].id)
            }
            className="inline-flex items-center gap-1 rounded-xl border border-stone-200 bg-white px-3 py-1.5 text-xs font-semibold text-stone-700 hover:bg-stone-50 disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
          >
            <ChevronLeft className="h-3.5 w-3.5" />
            Prev
          </button>
          <button
            type="button"
            disabled={activeChapterIndex >= activeBook.chapters.length - 1}
            onClick={() =>
              openBookChapter(activeBook.id, activeBook.chapters[activeChapterIndex + 1].id)
            }
            className="inline-flex items-center gap-1 rounded-xl border border-stone-200 bg-white px-3 py-1.5 text-xs font-semibold text-stone-700 hover:bg-stone-50 disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
          >
            Next
            <ChevronRight className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Book Page Surface */}
      <article
        className={`rounded-3xl border p-6 shadow-md transition-colors sm:p-10 md:p-12 ${paper.container}`}
      >
        <header className={`border-b pb-6 ${paper.divider}`}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className={`text-xs font-semibold uppercase tracking-widest ${paper.muted}`}>
              {activeBook.title} — Chapter {activeChapter.chapterNumber}
            </span>
            <div className="flex flex-wrap items-center gap-2">
              {isShortExcerpt && (
                <span className="rounded-full bg-amber-500/20 px-2.5 py-0.5 text-xs font-semibold text-amber-950">
                  Short Excerpt (&lt;150 words) — Practice Mode
                </span>
              )}
              {isChapterRead && (
                <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/20 px-2.5 py-0.5 text-xs font-semibold text-amber-950">
                  <Check className="h-3 w-3" /> Read
                </span>
              )}
              {isChapterMastered && (
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/20 px-2.5 py-0.5 text-xs font-semibold text-emerald-700">
                  <Award className="h-3 w-3" /> Mastered
                </span>
              )}
            </div>
          </div>
          <h1 className="mt-2 font-display text-2xl font-bold sm:text-3xl">
            {activeChapter.title}
          </h1>
        </header>

        <div className={`mt-7 max-w-none ${FONT_SIZE_CLASS[player.readerPreferences.fontSize]}`}>
          {renderedParagraphs}
        </div>

        {(() => {
          const challenge = getChapterChallenge(activeBook.id, activeChapter.id);
          if (!challenge) return null;
          return (
            <Suspense fallback={null}>
              <ChapterChallengeCard challenge={challenge} unlocked={isChapterRead} />
            </Suspense>
          );
        })()}

        {/* End-of-Chapter Action Bar */}
        <footer
          className={`mt-10 flex flex-col gap-3 border-t pt-6 sm:flex-row sm:items-center sm:justify-between ${paper.divider}`}
        >
          <div className="flex flex-wrap gap-3">
            <button
              type="button"
              disabled={isChapterRead}
              onClick={() => markChapterRead(activeChapter.id, activeBook.id)}
              className={`inline-flex items-center gap-2 rounded-xl px-5 py-2.5 text-sm font-semibold transition cursor-pointer disabled:cursor-default ${isChapterRead
                ? 'bg-emerald-600/15 text-emerald-700 border border-emerald-500/30'
                : 'bg-amber-700 text-white hover:bg-amber-800 shadow-sm'
                }`}
            >
              {isChapterRead ? (
                <>
                  <CheckCircle2 className="h-4 w-4" />
                  {isShortExcerpt ? 'Excerpt Completed (Practice)' : 'Chapter Read (+10 Ink Claimed)'}
                </>
              ) : (
                <>
                  <Sparkles className="h-4 w-4" />
                  {isShortExcerpt ? 'Mark as Read (Practice • 0 Ink)' : 'Mark as Read (+10 Ink)'}
                </>
              )}
            </button>

            <button
              type="button"
              onClick={() => setQuizOpen(true)}
              className="inline-flex items-center gap-2 rounded-xl bg-stone-900 px-5 py-2.5 text-sm font-semibold text-amber-50 transition hover:bg-stone-800 shadow-sm cursor-pointer"
            >
              <GraduationCap className="h-4 w-4" />
              {isChapterMastered
                ? 'Retake Quiz (Mastered)'
                : isShortExcerpt
                  ? 'Take Practice Quiz (0 Ink)'
                  : 'Take Chapter Quiz (+25 Ink)'}
            </button>

            {activeBook.source === 'custom' && (
              <button
                type="button"
                data-testid="regenerate-quiz-btn"
                disabled={regeneratingQuiz}
                onClick={async () => {
                  setRegeneratingQuiz(true);
                  try {
                    await regenerateChapterQuiz(activeBook.id, activeChapter.id);
                  } finally {
                    setRegeneratingQuiz(false);
                  }
                }}
                className="inline-flex items-center gap-2 rounded-xl border border-amber-700/35 bg-amber-50 px-4 py-2.5 text-xs sm:text-sm font-semibold text-amber-950 transition hover:bg-amber-100 disabled:opacity-50 cursor-pointer"
              >
                <RefreshCw className={`h-4 w-4 ${regeneratingQuiz ? 'animate-spin' : ''}`} />
                {regeneratingQuiz ? 'Regenerating Quiz...' : '↻ Regenerate Conceptual Quiz'}
              </button>
            )}
          </div>

          {activeChapterIndex < activeBook.chapters.length - 1 && (
            <button
              type="button"
              onClick={() =>
                openBookChapter(activeBook.id, activeBook.chapters[activeChapterIndex + 1].id)
              }
              className={`inline-flex items-center gap-1.5 text-sm font-semibold hover:underline cursor-pointer ${paper.muted}`}
            >
              <span>Next: {activeBook.chapters[activeChapterIndex + 1].title}</span>
              <ChevronRight className="h-4 w-4" />
            </button>
          )}
        </footer>
      </article>

      {quizOpen && (
        <ChapterQuizModal
          book={activeBook}
          chapter={activeChapter}
          onClose={() => setQuizOpen(false)}
        />
      )}
    </div>
  );
}
