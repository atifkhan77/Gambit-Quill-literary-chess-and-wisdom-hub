import {
  BookOpen,
  Cloud,
  CloudOff,
  Crown,
  Feather,
  Home,
  Quote,
  RefreshCw,
  Sparkles,
  Target,
  WifiOff,
  X,
} from 'lucide-react';
import { useAuth } from '../context/useAuth';
import { useGame } from '../context/useGame';
import { useOnlineStatus } from '../hooks/useOnlineStatus';
import type { NavTab } from '../types/game';
import { AiBrainStatusPill } from './AiBrainStatusPill';
import { AvatarIcon } from './AvatarIcon';
import { PlayerProfileModal } from './PlayerProfileModal';

const NAV_ITEMS: { id: NavTab; label: string; icon: typeof Home }[] = [
  { id: 'sanctuary', label: 'Sanctuary', icon: Home },
  { id: 'chess', label: 'Chess Arena', icon: Crown },
  { id: 'tactics', label: 'Tactics', icon: Target },
  { id: 'library', label: 'Library & Reader', icon: BookOpen },
  { id: 'quotes', label: 'Quote Vault', icon: Quote },
];

export function Navbar() {
  const { user, authMode } = useAuth();
  const {
    player,
    publicBadge,
    activeTab,
    setActiveTab,
    profileModalOpen,
    setProfileModalOpen,
    syncStatus,
    lastSyncedAt,
    toasts,
    dismissToast,
  } = useGame();
  const isOnline = useOnlineStatus();
  const showCloudBadge = authMode === 'supabase' && Boolean(user && !user.isGuest);
  const lastSyncLabel = lastSyncedAt
    ? new Date(lastSyncedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
    : 'Not synced yet';

  return (
    <>
      <header className="sticky top-0 z-40 border-b border-amber-900/15 bg-[#f7f1e5]/95 backdrop-blur-md">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
          {/* Brand */}
          <button
            type="button"
            onClick={() => setActiveTab('sanctuary')}
            className="flex items-center gap-2.5 text-left group cursor-pointer"
          >
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-amber-800 to-stone-900 text-amber-100 shadow-sm transition-transform group-hover:scale-105">
              <Feather className="h-5 w-5" />
            </div>
            <div>
              <span className="block font-display text-lg font-bold tracking-tight text-stone-900 leading-tight">
                Gambit &amp; Quill
              </span>
              <span className="hidden text-[11px] font-medium uppercase tracking-widest text-amber-900 sm:block">
                Literary Chess &amp; Wisdom Hub
              </span>
            </div>
          </button>

          {/* Navigation Tabs */}
          <nav
            aria-label="Primary Navigation"
            className="order-3 flex w-full items-center justify-between gap-1 overflow-x-auto rounded-xl border border-amber-900/10 bg-[#efe6d5]/70 p-1 md:order-2 md:w-auto"
          >
            {NAV_ITEMS.map(({ id, label, icon: Icon }) => {
              const isActive = activeTab === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => setActiveTab(id)}
                  className={`flex flex-1 items-center justify-center gap-2 whitespace-nowrap rounded-lg px-3 py-2 text-sm font-medium transition-all cursor-pointer md:flex-initial ${
                    isActive
                      ? 'bg-stone-900 text-amber-50 shadow-sm'
                      : 'text-stone-700 hover:bg-amber-900/10 hover:text-stone-900'
                  }`}
                >
                  <Icon className="h-4 w-4 shrink-0" />
                  <span>{label}</span>
                </button>
              );
            })}
          </nav>

          {/* Clickable Profile Pill + Live Ink HUD & AI/Offline/Sync Indicators */}
          <div className="order-2 flex items-center gap-2 md:order-3">
            <AiBrainStatusPill compact />
            {showCloudBadge && (
              <div
                data-testid="cloud-sync-badge"
                title={
                  syncStatus === 'error'
                    ? 'Cloud sync failed; automatic retry scheduled'
                    : `Cloud sync (${syncStatus}) · Last synced: ${lastSyncLabel}`
                }
                className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-semibold shadow-xs ${
                  syncStatus === 'error'
                    ? 'border-rose-500/40 bg-rose-100 text-rose-900'
                    : syncStatus === 'syncing'
                    ? 'border-amber-500/40 bg-amber-100 text-amber-900'
                    : syncStatus === 'offline'
                    ? 'border-stone-400/40 bg-stone-100 text-stone-700'
                    : 'border-emerald-500/35 bg-emerald-100/80 text-emerald-900'
                }`}
              >
                {syncStatus === 'error' || syncStatus === 'offline' ? (
                  <CloudOff className="h-3 w-3" />
                ) : syncStatus === 'syncing' ? (
                  <RefreshCw className="h-3 w-3 animate-spin" />
                ) : (
                  <Cloud className="h-3 w-3" />
                )}
                <span className="hidden sm:inline">
                  {syncStatus === 'error'
                    ? 'Sync retrying'
                    : syncStatus === 'syncing'
                    ? 'Syncing'
                    : syncStatus === 'offline'
                    ? 'Sync paused'
                    : 'Synced'}
                </span>
              </div>
            )}
            {!isOnline && (
              <div
                data-testid="offline-badge"
                title="All books, chess AI, tactics, and progress work offline"
                className="inline-flex items-center gap-1.5 rounded-full border border-amber-500/40 bg-amber-100 px-3 py-1 text-xs font-semibold text-amber-950 shadow-xs"
              >
                <WifiOff className="h-3.5 w-3.5 text-amber-800" />
                <span>Offline Ready</span>
              </div>
            )}

            <button
              type="button"
              data-testid="profile-pill-btn"
              onClick={() => setProfileModalOpen(true)}
              title="Open Player Profile, Ink Ledger & Backup"
              className="flex items-center gap-2.5 rounded-full border border-amber-700/25 bg-gradient-to-r from-amber-50 to-amber-100/80 py-1 pl-2 pr-3.5 shadow-sm transition hover:border-amber-700/50 cursor-pointer"
            >
              <span className="flex h-7 w-7 items-center justify-center rounded-full bg-stone-900 text-amber-100">
                <AvatarIcon avatarId={publicBadge.avatarId} className="h-3.5 w-3.5" />
              </span>
              <span className="hidden text-left sm:block">
                <span className="block text-xs font-bold leading-tight text-stone-900">
                  {publicBadge.username}
                </span>
                <span className="block text-[10px] leading-tight text-amber-900/75">
                  {publicBadge.literaryTitle} • {publicBadge.rating}
                </span>
              </span>
              <span className="flex items-center gap-1 border-l border-amber-900/15 pl-2.5">
                <Sparkles className="h-3.5 w-3.5 text-amber-700" />
                <span
                  data-testid="ink-balance"
                  className="font-display text-base font-bold text-stone-900 tabular-nums"
                >
                  {player.ink}
                </span>
              </span>
            </button>
          </div>
        </div>
      </header>

      {/* Player Profile Modal */}
      {profileModalOpen && <PlayerProfileModal onClose={() => setProfileModalOpen(false)} />}

      {/* Toast Notifications Overlay */}
      {toasts.length > 0 && (
        <div
          aria-live="polite"
          className="pointer-events-none fixed right-4 top-20 z-50 flex w-full max-w-sm flex-col gap-2"
        >
          {toasts.map((toast) => {
            const badgeStyle =
              toast.variant === 'earn'
                ? 'border-emerald-700/30 bg-emerald-950 text-emerald-50'
                : toast.variant === 'spend'
                ? 'border-amber-600/40 bg-stone-900 text-amber-50'
                : toast.variant === 'unlock'
                ? 'border-amber-500/40 bg-amber-950 text-amber-50'
                : 'border-stone-700/30 bg-stone-800 text-stone-50';

            return (
              <div
                key={toast.id}
                className={`animate-toast pointer-events-auto flex items-center justify-between gap-3 rounded-xl border px-4 py-3 shadow-lg ${badgeStyle}`}
              >
                <div className="flex items-center gap-2.5 text-sm font-medium">
                  <Sparkles className="h-4 w-4 shrink-0 text-amber-300" />
                  <span>{toast.message}</span>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  {typeof toast.inkDelta === 'number' && toast.inkDelta !== 0 && (
                    <span
                      className={`rounded-full px-2 py-0.5 text-xs font-bold tabular-nums ${
                        toast.inkDelta > 0
                          ? 'bg-emerald-500/25 text-emerald-200'
                          : 'bg-amber-500/25 text-amber-200'
                      }`}
                    >
                      {toast.inkDelta > 0 ? `+${toast.inkDelta}` : toast.inkDelta} Ink
                    </span>
                  )}
                  <button
                    type="button"
                    onClick={() => dismissToast(toast.id)}
                    className="rounded p-0.5 text-white/60 hover:text-white cursor-pointer"
                    aria-label="Dismiss notification"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </>
  );
}
