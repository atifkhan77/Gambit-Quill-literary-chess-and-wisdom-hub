import { Check, Copy, Heart, Lock, Quote as QuoteIcon, Share2, Sparkles } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useGame } from '../context/useGame';

type FilterTab = 'all' | 'unlocked' | 'favorites';

export function QuoteVault() {
  const { player, allQuotes, activeTheme, toggleFavoriteQuote, pushToast } = useGame();
  const [filterTab, setFilterTab] = useState<FilterTab>('all');
  const [selectedTag, setSelectedTag] = useState<string>('All');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [sharingId, setSharingId] = useState<string | null>(null);

  const handleShareCard = async (quote: (typeof allQuotes)[number]) => {
    if (sharingId) return;
    setSharingId(quote.id);
    try {
      const { renderQuoteCardPng } = await import('../features/quoteCards/renderQuoteCard');
      const blob = await renderQuoteCardPng({
        quote,
        boardTheme: activeTheme,
        paperTheme: player.readerPreferences.paperTheme,
      });
      const filename = `gambit-quill-quote-${quote.id}.png`;
      const file = new File([blob], filename, { type: 'image/png' });

      if (
        typeof navigator !== 'undefined' &&
        typeof navigator.share === 'function' &&
        typeof navigator.canShare === 'function' &&
        navigator.canShare({ files: [file] })
      ) {
        await navigator.share({
          files: [file],
          title: `Quote by ${quote.author}`,
          text: `"${quote.text}" — ${quote.author}`,
        });
        pushToast('Quote card shared!', 'unlock');
      } else {
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = filename;
        document.body.appendChild(a);
        a.click();
        a.remove();
        URL.revokeObjectURL(url);
        pushToast('Quote card PNG downloaded!', 'unlock');
      }
    } catch {
      pushToast('Could not generate quote card.', 'info');
    } finally {
      setSharingId(null);
    }
  };

  const tags = useMemo(() => {
    const unique = Array.from(new Set(allQuotes.map((q) => q.tag)));
    return ['All', ...unique];
  }, [allQuotes]);

  const filteredQuotes = useMemo(() => {
    return allQuotes.filter((q) => {
      const isUnlocked = player.unlockedQuotes.includes(q.id);
      const isFavorite = player.favoriteQuotes.includes(q.id);

      if (filterTab === 'unlocked' && !isUnlocked) return false;
      if (filterTab === 'favorites' && (!isUnlocked || !isFavorite)) return false;
      if (selectedTag !== 'All' && q.tag !== selectedTag) return false;
      return true;
    });
  }, [allQuotes, filterTab, player.favoriteQuotes, player.unlockedQuotes, selectedTag]);

  const handleCopy = async (id: string, text: string, author: string) => {
    try {
      await navigator.clipboard.writeText(`"${text}" — ${author}`);
      setCopiedId(id);
      pushToast('Quote copied to clipboard.', 'info');
      window.setTimeout(() => setCopiedId(null), 2000);
    } catch {
      pushToast('Clipboard permission unavailable.', 'info');
    }
  };

  return (
    <div className="mx-auto max-w-7xl space-y-6 px-4 py-8 sm:px-6">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <span className="text-xs font-semibold uppercase tracking-widest text-amber-800">
            Collected Wisdom
          </span>
          <h1 className="mt-1 font-display text-3xl font-bold text-stone-900">Quote Vault</h1>
          <p className="mt-1 font-serif text-base text-stone-600">
            Discover passages while reading, master chapter quizzes, and claim victories in the
            Chess Arena to complete your deck.
          </p>
        </div>

        <div className="flex items-center gap-2 rounded-2xl border border-amber-900/15 bg-white px-4 py-2.5 shadow-xs">
          <Sparkles className="h-4 w-4 text-amber-700" />
          <span className="text-sm font-bold text-stone-900 tabular-nums">
            {player.unlockedQuotes.length} / {allQuotes.length}
          </span>
          <span className="text-xs text-stone-500">Quotes Unlocked</span>
        </div>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-amber-900/15 bg-white p-4 shadow-xs">
        <div className="flex items-center gap-1.5 rounded-xl bg-stone-100 p-1">
          {(
            [
              { id: 'all', label: `All (${allQuotes.length})` },
              { id: 'unlocked', label: `Unlocked (${player.unlockedQuotes.length})` },
              { id: 'favorites', label: `Favorites (${player.favoriteQuotes.length})` },
            ] as { id: FilterTab; label: string }[]
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilterTab(tab.id)}
              className={`rounded-lg px-3.5 py-1.5 text-xs font-semibold transition cursor-pointer ${
                filterTab === tab.id
                  ? 'bg-stone-900 text-amber-50 shadow-xs'
                  : 'text-stone-600 hover:text-stone-900'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {tags.map((tag) => (
            <button
              key={tag}
              type="button"
              onClick={() => setSelectedTag(tag)}
              className={`rounded-full border px-3 py-1 text-xs font-medium transition cursor-pointer ${
                selectedTag === tag
                  ? 'border-amber-700 bg-amber-800 text-white'
                  : 'border-stone-200 bg-stone-50 text-stone-600 hover:bg-stone-100'
              }`}
            >
              {tag}
            </button>
          ))}
        </div>
      </div>

      {/* Quote Grid */}
      {filteredQuotes.length === 0 ? (
        <div className="rounded-3xl border border-dashed border-stone-300 bg-white/70 p-12 text-center">
          <QuoteIcon className="mx-auto h-8 w-8 text-stone-300" />
          <p className="mt-3 font-display text-lg font-semibold text-stone-700">
            No quotes match this filter yet
          </p>
          <p className="mt-1 text-sm text-stone-500">
            {filterTab === 'favorites'
              ? 'Tap the heart icon on any unlocked quote to save it here.'
              : 'Explore the Library or Chess Arena to unlock more quotes.'}
          </p>
        </div>
      ) : (
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {filteredQuotes.map((quote) => {
            const isUnlocked = player.unlockedQuotes.includes(quote.id);
            const isFav = player.favoriteQuotes.includes(quote.id);

            if (!isUnlocked) {
              return (
                <div
                  key={quote.id}
                  className="relative flex flex-col justify-between rounded-3xl border border-stone-200 bg-stone-100/80 p-6 shadow-xs"
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 rounded-full bg-stone-200 px-2.5 py-0.5 text-[11px] font-semibold text-stone-600">
                        <Lock className="h-3 w-3" />
                        Locked • {quote.tag}
                      </span>
                    </div>
                    <p
                      aria-hidden="true"
                      className="mt-4 select-none font-serif text-base italic leading-relaxed text-stone-600 blur-[4px]"
                    >
                      “{quote.text}”
                    </p>
                  </div>

                  <div className="mt-5 rounded-xl border border-stone-200 bg-white/80 p-3 text-xs text-stone-600">
                    <span className="font-semibold text-stone-800">How to unlock: </span>
                    {quote.unlockHint}
                  </div>
                </div>
              );
            }

            return (
              <div
                key={quote.id}
                className="flex flex-col justify-between rounded-3xl border border-amber-900/15 bg-[#fffcf5] p-6 shadow-sm transition hover:shadow-md"
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-[11px] font-semibold text-amber-900">
                      {quote.tag}
                    </span>

                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => toggleFavoriteQuote(quote.id)}
                        aria-label={isFav ? 'Remove from favorites' : 'Add to favorites'}
                        className="rounded-lg p-1.5 text-stone-400 transition hover:bg-rose-50 hover:text-rose-600 cursor-pointer"
                      >
                        <Heart
                          className={`h-4 w-4 ${isFav ? 'fill-rose-500 text-rose-500' : ''}`}
                        />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleCopy(quote.id, quote.text, quote.author)}
                        aria-label="Copy quote"
                        className="rounded-lg p-1.5 text-stone-400 transition hover:bg-stone-100 hover:text-stone-700 cursor-pointer"
                      >
                        {copiedId === quote.id ? (
                          <Check className="h-4 w-4 text-emerald-600" />
                        ) : (
                          <Copy className="h-4 w-4" />
                        )}
                      </button>
                      <button
                        type="button"
                        data-testid={`share-card-${quote.id}`}
                        disabled={sharingId === quote.id}
                        onClick={() => void handleShareCard(quote)}
                        aria-label="Share card"
                        title="Share card"
                        className="rounded-lg p-1.5 text-stone-400 transition hover:bg-amber-50 hover:text-amber-800 disabled:opacity-40 cursor-pointer"
                      >
                        <Share2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>

                  <blockquote className="mt-4 font-serif text-base italic leading-relaxed text-stone-800">
                    “{quote.text}”
                  </blockquote>
                </div>

                <div className="mt-5 border-t border-amber-900/10 pt-3">
                  <p className="text-xs font-bold text-stone-800">{quote.author}</p>
                  <p className="text-[11px] italic text-stone-500">{quote.bookTitle}</p>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
