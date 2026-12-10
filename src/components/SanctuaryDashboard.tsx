import {
  ArrowRight,
  Award,
  BookOpen,
  Check,
  Copy,
  Crown,
  Heart,
  Lock,
  Quote as QuoteIcon,
  RotateCcw,
  Sparkles,
} from 'lucide-react';
import { lazy, Suspense, useMemo, useState } from 'react';
import { BOARD_THEMES } from '../data/seedData';
import { useGame } from '../context/useGame';
import type { Book } from '../types/game';

const DailyFolioCard = lazy(() =>
  import('../features/folio/DailyFolioCard').then((m) => ({ default: m.DailyFolioCard }))
);
const ReviewSessionModal = lazy(() =>
  import('../features/review/ReviewSessionModal').then((m) => ({ default: m.ReviewSessionModal }))
);

const TODAY_SEED = (() => {
  const now = new Date();
  return now.getFullYear() * 1000 + (now.getMonth() + 1) * 32 + now.getDate();
})();

function getResumeTarget(books: Book[], readChapters: string[], masteredChapters: string[]) {
  for (const book of books) {
    for (const chapter of book.chapters) {
      if (!readChapters.includes(chapter.id)) {
        return { book, chapter, status: 'Continue Reading' as const };
      }
    }
  }
  for (const book of books) {
    for (const chapter of book.chapters) {
      if (!masteredChapters.includes(chapter.id)) {
        return { book, chapter, status: 'Ready for Quiz' as const };
      }
    }
  }
  return { book: books[0], chapter: books[0].chapters[0], status: 'Revisit Classic' as const };
}

export function SanctuaryDashboard() {
  const {
    player,
    allBooks,
    allQuotes,
    activeTheme,
    dueReviewItems,
    reviewItems,
    setActiveTab,
    openBookChapter,
    toggleFavoriteQuote,
    unlockAndSelectTheme,
    resetAllProgress,
    pushToast,
  } = useGame();

  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);
  const [reviewOpen, setReviewOpen] = useState(false);

  const totalChapters = useMemo(
    () => allBooks.reduce((acc, b) => acc + b.chapters.length, 0),
    [allBooks]
  );

  // Deterministic "Quote of the Day" from unlocked quotes
  const quoteOfTheDay = useMemo(() => {
    const unlocked = allQuotes.filter((q) => player.unlockedQuotes.includes(q.id));
    const pool = unlocked.length > 0 ? unlocked : allQuotes;
    return pool[TODAY_SEED % pool.length];
  }, [allQuotes, player.unlockedQuotes]);

  // Quick-resume reading target: first unread chapter, else first unmastered, else Book 1 Ch 1
  const resumeTarget = getResumeTarget(allBooks, player.readChapters, player.masteredChapters);

  const handleCopyQuote = async () => {
    try {
      await navigator.clipboard.writeText(`"${quoteOfTheDay.text}" — ${quoteOfTheDay.author}`);
      setCopiedId(quoteOfTheDay.id);
      pushToast('Quote copied to clipboard.', 'info');
      window.setTimeout(() => setCopiedId(null), 2000);
    } catch {
      pushToast('Could not access clipboard.', 'info');
    }
  };

  const isFav = player.favoriteQuotes.includes(quoteOfTheDay.id);

  return (
    <div className="mx-auto max-w-7xl space-y-8 px-4 py-8 sm:px-6">
      {/* Welcome / Status Banner */}
      <section className="relative overflow-hidden rounded-3xl border border-amber-900/15 bg-gradient-to-br from-[#2b2119] via-[#3a2b20] to-[#1e1712] p-6 text-amber-50 shadow-xl sm:p-8">
        <div className="absolute -right-12 -top-12 h-56 w-56 rounded-full bg-amber-500/10 blur-3xl" />
        <div className="relative flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between">
          <div className="max-w-2xl space-y-3">
            <div className="inline-flex items-center gap-2 rounded-full border border-amber-400/25 bg-amber-500/10 px-3 py-1 text-xs font-semibold uppercase tracking-widest text-amber-200">
              <Sparkles className="h-3.5 w-3.5" />
              <span>Your Literary Sanctuary</span>
            </div>
            <h1 className="font-display text-3xl font-bold tracking-tight text-white sm:text-4xl">
              Sharpen the Mind, Savor the Page
            </h1>
            <p className="font-serif text-base leading-relaxed text-amber-100/80">
              Read philosophical treatises and clockwork mysteries to earn{' '}
              <strong className="text-amber-300">Ink</strong>, master chapter quizzes to unlock
              timeless quotes, and spend your wisdom on tactical hints and board themes in the
              Chess Arena.
            </p>
          </div>

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-2">
            <div className="rounded-2xl border border-white/10 bg-white/5 px-4 py-3 backdrop-blur-sm">
              <span className="text-xs uppercase tracking-wider text-amber-200/70">Ink Balance</span>
              <div className="mt-1 flex items-center gap-1.5 font-display text-2xl font-bold text-amber-300">
                <Sparkles className="h-5 w-5" />
                {player.ink}
              </div>
            </div>
            <div className="rounded-2xl border border-white/10 bg-white/5 px-4 py-3 backdrop-blur-sm">
              <span className="text-xs uppercase tracking-wider text-amber-200/70">Chapters Read</span>
              <div className="mt-1 font-display text-2xl font-bold text-white">
                {player.readChapters.length}
                <span className="text-sm font-normal text-amber-200/60"> / {totalChapters}</span>
              </div>
            </div>
            <div className="rounded-2xl border border-white/10 bg-white/5 px-4 py-3 backdrop-blur-sm">
              <span className="text-xs uppercase tracking-wider text-amber-200/70">Mastered</span>
              <div className="mt-1 font-display text-2xl font-bold text-emerald-300">
                {player.masteredChapters.length}
                <span className="text-sm font-normal text-amber-200/60"> / {totalChapters}</span>
              </div>
            </div>
            <div className="rounded-2xl border border-white/10 bg-white/5 px-4 py-3 backdrop-blur-sm">
              <span className="text-xs uppercase tracking-wider text-amber-200/70">Chess W/L/D</span>
              <div className="mt-1 font-display text-xl font-bold text-white tabular-nums">
                {player.chessStats.wins}/{player.chessStats.losses}/{player.chessStats.draws}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Today's Daily Folio */}
      <Suspense fallback={null}>
        <DailyFolioCard />
      </Suspense>

      {/* Spaced-Repetition Review Queue */}
      <section
        data-testid="review-queue-card"
        className="flex flex-wrap items-center justify-between gap-4 rounded-3xl border border-amber-900/15 bg-white px-6 py-4 shadow-sm"
      >
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-amber-100 text-amber-800">
            <RotateCcw className="h-5 w-5" />
          </div>
          <div>
            <h2 className="font-display text-base font-bold text-stone-900">
              Review &middot; {dueReviewItems.length} due
            </h2>
            <p className="text-xs text-stone-600">
              {dueReviewItems.length > 0
                ? 'Master missed quiz questions and puzzles to earn +10 Ink (5+ items/day).'
                : `All caught up! ${reviewItems.filter((r) => r.retired).length} retired items mastered.`}
            </p>
          </div>
        </div>
        <button
          type="button"
          data-testid="start-review-btn"
          disabled={dueReviewItems.length === 0}
          onClick={() => setReviewOpen(true)}
          className="inline-flex items-center gap-2 rounded-xl bg-stone-900 px-4 py-2 text-xs font-bold text-amber-50 transition hover:bg-stone-800 disabled:cursor-not-allowed disabled:opacity-40 cursor-pointer"
        >
          <span>{dueReviewItems.length > 0 ? 'Start Review' : 'No Items Due'}</span>
          <ArrowRight className="h-3.5 w-3.5" />
        </button>
      </section>

      {reviewOpen && (
        <Suspense fallback={null}>
          <ReviewSessionModal dueItems={dueReviewItems} onClose={() => setReviewOpen(false)} />
        </Suspense>
      )}

      {/* Quote of the Day */}
      <section className="rounded-3xl border border-amber-900/15 bg-[#fffcf5] p-6 shadow-sm sm:p-8">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-widest text-amber-800">
            <QuoteIcon className="h-4 w-4" />
            <span>Quote of the Day</span>
            <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-[11px] font-medium text-amber-900">
              {quoteOfTheDay.tag}
            </span>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => toggleFavoriteQuote(quoteOfTheDay.id)}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition cursor-pointer ${isFav
                  ? 'border-rose-200 bg-rose-50 text-rose-700'
                  : 'border-stone-200 bg-white text-stone-600 hover:bg-stone-50'
                }`}
            >
              <Heart className={`h-3.5 w-3.5 ${isFav ? 'fill-rose-500 text-rose-500' : ''}`} />
              <span>{isFav ? 'Favorited' : 'Favorite'}</span>
            </button>
            <button
              type="button"
              onClick={handleCopyQuote}
              className="inline-flex items-center gap-1.5 rounded-lg border border-stone-200 bg-white px-3 py-1.5 text-xs font-medium text-stone-600 transition hover:bg-stone-50 cursor-pointer"
            >
              {copiedId === quoteOfTheDay.id ? (
                <>
                  <Check className="h-3.5 w-3.5 text-emerald-600" />
                  <span>Copied</span>
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5" />
                  <span>Copy</span>
                </>
              )}
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('quotes')}
              className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-amber-900 hover:bg-amber-100/70 cursor-pointer"
            >
              <span>Vault ({player.unlockedQuotes.length}/{allQuotes.length})</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
        <blockquote className="mt-4 font-serif text-xl italic leading-relaxed text-stone-800 sm:text-2xl">
          “{quoteOfTheDay.text}”
        </blockquote>
        <p className="mt-3 text-sm font-medium text-stone-500">
          — {quoteOfTheDay.author}, <span className="italic">{quoteOfTheDay.bookTitle}</span>
        </p>
      </section>

      {/* Primary Action Cards: Quick-Resume Reading & Quick-Start Chess */}
      <div className="grid gap-6 md:grid-cols-2">
        {/* Quick-Resume Reading */}
        <div className="flex flex-col justify-between rounded-3xl border border-amber-900/15 bg-white p-6 shadow-sm">
          <div>
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-100 px-3 py-1 text-xs font-semibold text-amber-900">
                <BookOpen className="h-3.5 w-3.5" />
                {resumeTarget.status}
              </span>
              <span className="text-xs font-medium text-stone-500">
                +10 Ink Read • +25 Ink Quiz
              </span>
            </div>

            <div className="mt-5 flex items-start gap-4">
              <div
                className="flex h-20 w-14 shrink-0 flex-col justify-between rounded-lg p-2 text-white shadow-md"
                style={{ backgroundColor: resumeTarget.book.coverAccentColor }}
              >
                <span className="text-[9px] font-bold uppercase tracking-wider opacity-80">
                  Ch. {resumeTarget.chapter.chapterNumber}
                </span>
                <BookOpen className="h-4 w-4 opacity-90" />
              </div>
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-stone-500">
                  {resumeTarget.book.title}
                </p>
                <h2 className="mt-1 font-display text-xl font-bold text-stone-900">
                  Chapter {resumeTarget.chapter.chapterNumber}: {resumeTarget.chapter.title}
                </h2>
                <p className="mt-1.5 line-clamp-2 font-serif text-sm text-stone-600">
                  {resumeTarget.book.description}
                </p>
              </div>
            </div>
          </div>

          <div className="mt-6 flex flex-wrap items-center gap-3 pt-4 border-t border-stone-100">
            <button
              type="button"
              onClick={() => openBookChapter(resumeTarget.book.id, resumeTarget.chapter.id)}
              className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl bg-stone-900 px-5 py-2.5 text-sm font-semibold text-amber-50 transition hover:bg-stone-800 cursor-pointer"
            >
              <span>Open Reader</span>
              <ArrowRight className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('library')}
              className="rounded-xl border border-stone-200 px-4 py-2.5 text-sm font-medium text-stone-700 transition hover:bg-stone-50 cursor-pointer"
            >
              All Books
            </button>
          </div>
        </div>

        {/* Quick-Start Chess Match */}
        <div className="flex flex-col justify-between rounded-3xl border border-amber-900/15 bg-white p-6 shadow-sm">
          <div>
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-stone-900 px-3 py-1 text-xs font-semibold text-amber-200">
                <Crown className="h-3.5 w-3.5" />
                Chess Arena
              </span>
              <span className="text-xs font-medium text-stone-500">
                Win up to +50 Ink per match
              </span>
            </div>

            <div className="mt-5 flex items-start gap-4">
              {/* Mini 4x4 preview of active board theme */}
              <div
                className="grid h-20 w-20 shrink-0 grid-cols-4 grid-rows-4 overflow-hidden rounded-lg border-4 shadow-md"
                style={{ borderColor: activeTheme.borderColor }}
                aria-hidden="true"
              >
                {Array.from({ length: 16 }).map((_, idx) => {
                  const r = Math.floor(idx / 4);
                  const c = idx % 4;
                  const light = (r + c) % 2 === 0;
                  return (
                    <div
                      key={idx}
                      style={{
                        backgroundColor: light ? activeTheme.lightSquare : activeTheme.darkSquare,
                      }}
                    />
                  );
                })}
              </div>
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-stone-500">
                  Active Board: {activeTheme.name}
                </p>
                <h2 className="mt-1 font-display text-xl font-bold text-stone-900">
                  Challenge the Literary AI
                </h2>
                <p className="mt-1.5 font-serif text-sm text-stone-600">
                  Test your patience against Novice, Tactician, or Grandmaster opponents—or invite a
                  friend for Pass &amp; Play. Spend Ink for Tactical Hints and Undos.
                </p>
              </div>
            </div>
          </div>

          <div className="mt-6 flex flex-wrap items-center gap-3 pt-4 border-t border-stone-100">
            <button
              type="button"
              onClick={() => setActiveTab('chess')}
              className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl bg-amber-800 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-amber-900 cursor-pointer"
            >
              <span>Play Chess Now</span>
              <ArrowRight className="h-4 w-4" />
            </button>
          </div>
        </div>
      </div>

      {/* Board Theme Collection */}
      <section className="rounded-3xl border border-amber-900/15 bg-white p-6 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
          <div>
            <h2 className="font-display text-xl font-bold text-stone-900 flex items-center gap-2">
              <Award className="h-5 w-5 text-amber-700" />
              Study Board Themes
            </h2>
            <p className="text-sm text-stone-500">
              Unlock handcrafted chess palettes with Ink earned from reading and matches.
            </p>
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {BOARD_THEMES.map((theme) => {
            const isUnlocked = player.unlockedThemes.includes(theme.id);
            const isActive = player.activeThemeId === theme.id;

            return (
              <div
                key={theme.id}
                className={`flex flex-col justify-between rounded-2xl border p-4 transition ${isActive
                    ? 'border-amber-700 bg-amber-50/50 ring-1 ring-amber-700/30'
                    : 'border-stone-200 bg-stone-50/40'
                  }`}
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <div
                      className="grid h-10 w-10 grid-cols-2 grid-rows-2 overflow-hidden rounded-md border-2 shadow-sm"
                      style={{ borderColor: theme.borderColor }}
                    >
                      <div style={{ backgroundColor: theme.lightSquare }} />
                      <div style={{ backgroundColor: theme.darkSquare }} />
                      <div style={{ backgroundColor: theme.darkSquare }} />
                      <div style={{ backgroundColor: theme.lightSquare }} />
                    </div>
                    {isActive ? (
                      <span className="rounded-full bg-amber-800 px-2.5 py-0.5 text-[11px] font-semibold text-white">
                        Active
                      </span>
                    ) : isUnlocked ? (
                      <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-800">
                        Owned
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 rounded-full bg-stone-200/80 px-2.5 py-0.5 text-[11px] font-semibold text-stone-700">
                        <Lock className="h-3 w-3" />
                        {theme.cost} Ink
                      </span>
                    )}
                  </div>
                  <h3 className="mt-3 font-display text-base font-bold text-stone-900">
                    {theme.name}
                  </h3>
                  <p className="mt-1 text-xs leading-relaxed text-stone-600">{theme.description}</p>
                </div>

                <button
                  type="button"
                  onClick={() => void unlockAndSelectTheme(theme.id)}
                  disabled={isActive || (!isUnlocked && player.ink < theme.cost)}
                  className={`mt-4 w-full rounded-xl px-3 py-2 text-xs font-semibold transition cursor-pointer disabled:cursor-not-allowed ${isActive
                      ? 'bg-amber-800/15 text-amber-900'
                      : isUnlocked
                        ? 'bg-stone-900 text-white hover:bg-stone-800'
                        : player.ink >= theme.cost
                          ? 'bg-amber-700 text-white hover:bg-amber-800'
                          : 'bg-stone-200 text-stone-500'
                    }`}
                >
                  {isActive
                    ? 'Equipped'
                    : isUnlocked
                      ? 'Equip Theme'
                      : player.ink >= theme.cost
                        ? `Unlock (${theme.cost} Ink)`
                        : `Need ${theme.cost} Ink`}
                </button>
              </div>
            );
          })}
        </div>
      </section>

      {/* Subtle footer reset option */}
      <div className="flex items-center justify-end pt-2">
        {!confirmReset ? (
          <button
            type="button"
            onClick={() => setConfirmReset(true)}
            className="inline-flex items-center gap-1.5 text-xs text-stone-600 hover:text-stone-800 cursor-pointer"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>Reset saved progress</span>
          </button>
        ) : (
          <div className="flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs">
            <span className="font-medium text-rose-800">Reset all Ink, reading &amp; chess stats?</span>
            <button
              type="button"
              onClick={() => {
                resetAllProgress();
                setConfirmReset(false);
              }}
              className="rounded-lg bg-rose-700 px-2.5 py-1 font-semibold text-white hover:bg-rose-800 cursor-pointer"
            >
              Confirm
            </button>
            <button
              type="button"
              onClick={() => setConfirmReset(false)}
              className="rounded-lg px-2 py-1 font-medium text-stone-600 hover:bg-white cursor-pointer"
            >
              Cancel
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
