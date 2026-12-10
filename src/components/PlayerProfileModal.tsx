import { Chess, type Move } from 'chess.js';
import {
  Award,
  BarChart3,
  Check,
  Cloud,
  Download,
  History,
  LogOut,
  Mail,
  ShieldCheck,
  Sparkles,
  Upload,
  User,
  X,
} from 'lucide-react';
import { useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useAuth } from '../context/useAuth';
import { useGame } from '../context/useGame';
import { ACHIEVEMENTS } from '../data/achievementsData';
import { useAccessibleModal } from '../hooks/useAccessibleModal';
import type { AvatarId } from '../types/game';
import { AVATAR_OPTIONS, exportProfileBackupJson } from '../utils/profileUtils';
import { AvatarIcon } from './AvatarIcon';
import { GameReviewModal } from './GameReviewModal';

type ProfileTab = 'overview' | 'ledger' | 'backup';

interface PlayerProfileModalProps {
  onClose: () => void;
}

export function PlayerProfileModal({ onClose }: PlayerProfileModalProps) {
  const dialogRef = useAccessibleModal({ onClose });
  const { user, authMode, signOut, signInWithMagicLink } = useAuth();
  const {
    player,
    publicBadge,
    hasLegacyGuestData,
    importLegacyGuestData,
    updateProfile,
    restoreProfileBackup,
    syncStatus,
    lastSyncedAt,
    pushToast,
  } = useGame();

  const [tab, setTab] = useState<ProfileTab>('overview');
  const [username, setUsername] = useState(player.profile.username);
  const [bio, setBio] = useState(player.profile.bio);
  const [avatarId, setAvatarId] = useState<AvatarId>(player.profile.avatarId);
  const [savedNotice, setSavedNotice] = useState(false);

  const [reviewMoves, setReviewMoves] = useState<Move[] | null>(null);
  const restoreInputRef = useRef<HTMLInputElement | null>(null);

  const isCloudConfigured = authMode === 'supabase';
  const [magicEmail, setMagicEmail] = useState('');
  const [magicSent, setMagicSent] = useState(false);

  const handleSaveProfile = (e: React.FormEvent) => {
    e.preventDefault();
    if (username.trim().length < 3) {
      pushToast('Username must be at least 3 characters.', 'info');
      return;
    }
    updateProfile({ username, bio, avatarId });
    setSavedNotice(true);
    window.setTimeout(() => setSavedNotice(false), 1800);
  };

  const handleDownloadBackup = () => {
    const json = exportProfileBackupJson(player);
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `gambit-quill-profile-${player.profile.username.toLowerCase().replace(/[^a-z0-9]/g, '_')}.json`;
    a.click();
    URL.revokeObjectURL(url);
    pushToast('Profile backup downloaded.', 'info');
  };

  const handleRestoreFile = async (file: File) => {
    const text = await file.text();
    const ok = restoreProfileBackup(text);
    if (ok) {
      onClose();
    }
  };

  const handleOpenMatchReview = (pgn: string) => {
    if (!pgn.trim()) {
      pushToast('No moves recorded in that match.', 'info');
      return;
    }
    try {
      const sim = new Chess();
      sim.loadPgn(pgn);
      setReviewMoves(sim.history({ verbose: true }));
    } catch {
      pushToast('Could not parse PGN for review.', 'info');
    }
  };

  const handleSendMagicLink = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await signInWithMagicLink(magicEmail);
      setMagicSent(true);
      pushToast('Magic sign-in link sent to your email!', 'info');
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Magic link failed.', 'info');
    }
  };

  if (reviewMoves) {
    return <GameReviewModal moves={reviewMoves} onClose={() => setReviewMoves(null)} />;
  }

  const modalBody = (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-stone-950/75 backdrop-blur-sm p-4 overflow-y-auto">
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-label="Player Profile"
        className="relative w-full max-w-2xl max-h-[88vh] flex flex-col rounded-2xl bg-[#fbf8f1] text-stone-900 shadow-2xl border border-stone-300 overflow-hidden"
      >
        {/* Sticky Header */}
        <div className="shrink-0 border-b border-stone-200 px-6 py-4 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3.5 min-w-0">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-amber-800 to-stone-900 text-amber-100 shadow-md">
              <AvatarIcon avatarId={player.profile.avatarId} className="h-6 w-6" />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="font-display text-xl font-bold text-stone-900 truncate">
                  {player.profile.username}
                </h2>
                <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-semibold text-amber-900">
                  {publicBadge.literaryTitle}
                </span>
              </div>
              <p className="mt-0.5 text-xs text-stone-500 font-mono truncate">
                {user?.isGuest ? 'Guest Session' : user?.email} • Elo{' '}
                {player.profile.multiplayerStats.rating}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                onClose();
                void signOut();
              }}
              className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-1.5 text-xs font-semibold text-rose-800 hover:bg-rose-100 cursor-pointer"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span>Sign Out</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="rounded-full p-1.5 text-stone-400 hover:bg-stone-200/70 hover:text-stone-700 cursor-pointer"
              aria-label="Close profile modal"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* Independently Scrollable Body */}
        <div className="flex-1 overflow-y-auto px-6 py-4 space-y-4">

        {hasLegacyGuestData && (
          <div className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-amber-300 bg-amber-50 px-4 py-3 text-xs">
            <span className="inline-flex items-center gap-1.5 font-semibold text-amber-950">
              <Sparkles className="h-4 w-4 text-amber-700" />
              Previous unauthenticated guest progress found on this browser.
            </span>
            <button
              type="button"
              onClick={() => void importLegacyGuestData()}
              className="rounded-lg bg-stone-900 px-3 py-1.5 font-semibold text-amber-50 hover:bg-stone-800 cursor-pointer"
            >
              Import Previous Guest Progress &amp; Books
            </button>
          </div>
        )}

        {/* 3-Tab Switcher */}
        <div className="mt-5 grid grid-cols-3 gap-1.5 rounded-2xl bg-stone-100 p-1">
          <button
            type="button"
            onClick={() => setTab('overview')}
            className={`flex items-center justify-center gap-1.5 rounded-xl py-2 text-xs font-semibold transition cursor-pointer ${
              tab === 'overview'
                ? 'bg-stone-900 text-amber-50 shadow-xs'
                : 'text-stone-600 hover:text-stone-900'
            }`}
          >
            <User className="h-3.5 w-3.5" />
            <span>Profile</span>
          </button>
          <button
            type="button"
            onClick={() => setTab('ledger')}
            className={`flex items-center justify-center gap-1.5 rounded-xl py-2 text-xs font-semibold transition cursor-pointer ${
              tab === 'ledger'
                ? 'bg-stone-900 text-amber-50 shadow-xs'
                : 'text-stone-600 hover:text-stone-900'
            }`}
          >
            <History className="h-3.5 w-3.5" />
            <span>Ledger &amp; Matches</span>
          </button>
          <button
            type="button"
            onClick={() => setTab('backup')}
            className={`flex items-center justify-center gap-1.5 rounded-xl py-2 text-xs font-semibold transition cursor-pointer ${
              tab === 'backup'
                ? 'bg-stone-900 text-amber-50 shadow-xs'
                : 'text-stone-600 hover:text-stone-900'
            }`}
          >
            <Cloud className="h-3.5 w-3.5" />
            <span>Backup &amp; Sync</span>
          </button>
        </div>

        {/* Tab 1: Overview & Edit Profile */}
        {tab === 'overview' && (
          <div className="mt-5 space-y-5">
            <div className="grid grid-cols-3 gap-3">
              <div className="rounded-2xl border border-stone-200 bg-white p-3.5 text-center">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-stone-500">
                  Ink Balance
                </span>
                <p className="mt-1 font-display text-2xl font-bold text-amber-800">{player.ink}</p>
              </div>
              <div className="rounded-2xl border border-stone-200 bg-white p-3.5 text-center">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-stone-500">
                  Online Rating
                </span>
                <p className="mt-1 font-display text-2xl font-bold text-stone-900">
                  {player.profile.multiplayerStats.rating}
                </p>
              </div>
              <div className="rounded-2xl border border-stone-200 bg-white p-3.5 text-center">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-stone-500">
                  Online W/L/D
                </span>
                <p className="mt-1 font-display text-xl font-bold text-stone-900 tabular-nums">
                  {player.profile.multiplayerStats.wins}/
                  {player.profile.multiplayerStats.losses}/
                  {player.profile.multiplayerStats.draws}
                </p>
              </div>
            </div>

            <form
              onSubmit={handleSaveProfile}
              className="rounded-2xl border border-stone-200 bg-white p-5 space-y-4"
            >
              <div>
                <label
                  htmlFor="profile-username-input"
                  className="block text-xs font-semibold uppercase tracking-wider text-stone-500 mb-1"
                >
                  Username (3–20 chars)
                </label>
                <input
                  id="profile-username-input"
                  type="text"
                  minLength={3}
                  maxLength={20}
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  className="w-full rounded-xl border border-stone-200 px-3 py-2 text-sm font-semibold text-stone-900"
                />
              </div>

              <div>
                <label
                  htmlFor="profile-bio-input"
                  className="block text-xs font-semibold uppercase tracking-wider text-stone-500 mb-1"
                >
                  Literary Bio
                </label>
                <input
                  id="profile-bio-input"
                  type="text"
                  maxLength={140}
                  value={bio}
                  onChange={(e) => setBio(e.target.value)}
                  className="w-full rounded-xl border border-stone-200 px-3 py-2 text-sm text-stone-800"
                />
              </div>

              <div>
                <span className="block text-xs font-semibold uppercase tracking-wider text-stone-500 mb-2">
                  Choose Emblem
                </span>
                <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
                  {AVATAR_OPTIONS.map((opt) => {
                    const selected = avatarId === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setAvatarId(opt.id)}
                        title={opt.label}
                        className={`flex flex-col items-center gap-1 rounded-xl border p-2.5 text-[10px] font-semibold transition cursor-pointer ${
                          selected
                            ? 'border-amber-700 bg-amber-50 text-amber-950 ring-1 ring-amber-700/30'
                            : 'border-stone-200 bg-white text-stone-600 hover:bg-stone-50'
                        }`}
                      >
                        <AvatarIcon avatarId={opt.id} className="h-5 w-5" />
                        <span className="truncate w-full text-center">{opt.label.split(' ')[1]}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="flex items-center justify-between pt-2">
                <span className="inline-flex items-center gap-1 text-xs text-stone-500">
                  <Award className="h-4 w-4 text-amber-700" />
                  {player.masteredChapters.length} chapters mastered
                </span>
                <button
                  type="submit"
                  className="inline-flex items-center gap-1.5 rounded-xl bg-stone-900 px-5 py-2 text-xs font-semibold text-amber-50 hover:bg-stone-800 cursor-pointer"
                >
                  {savedNotice ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-emerald-400" />
                      <span>Saved!</span>
                    </>
                  ) : (
                    <span>Save Profile</span>
                  )}
                </button>
              </div>
            </form>

            {/* Literary & Chess Achievements */}
            <div className="pt-2">
              <div className="mb-2.5 flex items-center justify-between">
                <h3 className="font-display text-sm font-bold text-stone-900 flex items-center gap-1.5">
                  <Award className="h-4 w-4 text-amber-700" />
                  <span>
                    Achievements ({(player.unlockedAchievementIds ?? []).length}/{ACHIEVEMENTS.length})
                  </span>
                </h3>
                <span className="text-[11px] font-semibold text-amber-800">
                  Rank: {publicBadge.literaryTitle}
                </span>
              </div>
              <div className="grid gap-2 sm:grid-cols-2">
                {ACHIEVEMENTS.map((ach) => {
                  const unlocked = (player.unlockedAchievementIds ?? []).includes(ach.id);
                  return (
                    <div
                      key={ach.id}
                      className={`flex items-start gap-2.5 rounded-xl border p-2.5 text-xs ${
                        unlocked
                          ? 'border-amber-300 bg-amber-50/70 text-stone-900'
                          : 'border-stone-200 bg-stone-50/70 text-stone-500'
                      }`}
                    >
                      <span className="text-lg leading-none" aria-hidden="true">
                        {ach.icon}
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-1">
                          <span className="font-bold truncate">{ach.title}</span>
                          <span
                            className={`shrink-0 rounded-full px-1.5 py-0.5 text-[10px] font-semibold ${
                              unlocked
                                ? 'bg-emerald-100 text-emerald-800'
                                : 'bg-stone-200 text-stone-600'
                            }`}
                          >
                            +{ach.inkReward} Ink
                          </span>
                        </div>
                        <p className="mt-0.5 text-[11px] leading-snug opacity-85">
                          {ach.description}
                        </p>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        {/* Tab 2: Ink Ledger & Match History */}
        {tab === 'ledger' && (
          <div className="mt-5 space-y-5">
            {/* Match History */}
            <div>
              <h3 className="font-display text-base font-bold text-stone-900 mb-2">
                Recent Online Matches ({player.profile.recentMatches.length})
              </h3>
              {player.profile.recentMatches.length === 0 ? (
                <p className="rounded-2xl border border-dashed border-stone-200 bg-white p-5 text-center text-xs text-stone-500">
                  Play an online match in Play a Friend to record match history here.
                </p>
              ) : (
                <div className="max-h-48 overflow-y-auto space-y-2 pr-1">
                  {player.profile.recentMatches.map((m) => (
                    <div
                      key={m.matchId}
                      className="flex items-center justify-between gap-2 rounded-xl border border-stone-200 bg-white px-3.5 py-2.5 text-xs"
                    >
                      <div>
                        <p className="font-bold text-stone-900">
                          <span
                            className={`mr-1.5 inline-block rounded px-1.5 py-0.5 text-[10px] uppercase ${
                              m.result === 'win'
                                ? 'bg-emerald-100 text-emerald-800'
                                : m.result === 'draw'
                                ? 'bg-amber-100 text-amber-800'
                                : 'bg-stone-200 text-stone-700'
                            }`}
                          >
                            {m.result}
                          </span>
                          vs. {m.opponentName}
                        </p>
                        <p className="text-[11px] text-stone-500">
                          {m.reason.replace(/_/g, ' ')} • +{m.inkEarned} Ink
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleOpenMatchReview(m.pgn)}
                        className="inline-flex items-center gap-1 rounded-lg border border-stone-200 bg-stone-50 px-2.5 py-1.5 text-[11px] font-semibold text-stone-700 hover:bg-stone-100 cursor-pointer"
                      >
                        <BarChart3 className="h-3.5 w-3.5" />
                        Review Game
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Ink Ledger */}
            <div>
              <h3 className="font-display text-base font-bold text-stone-900 mb-2">
                Ink Ledger ({player.profile.inkLedger.length})
              </h3>
              {player.profile.inkLedger.length === 0 ? (
                <p className="rounded-2xl border border-dashed border-stone-200 bg-white p-5 text-center text-xs text-stone-500">
                  Earn or spend Ink to see your transaction history here.
                </p>
              ) : (
                <div className="max-h-52 overflow-y-auto space-y-1.5 pr-1">
                  {player.profile.inkLedger.map((tx) => (
                    <div
                      key={tx.id}
                      className="flex items-center justify-between rounded-xl border border-stone-100 bg-white px-3.5 py-2 text-xs"
                    >
                      <span className="truncate font-medium text-stone-800">{tx.reason}</span>
                      <span
                        className={`ml-3 shrink-0 font-bold tabular-nums ${
                          tx.amount >= 0 ? 'text-emerald-700' : 'text-amber-800'
                        }`}
                      >
                        {tx.amount >= 0 ? `+${tx.amount}` : tx.amount} Ink
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {/* Tab 3: Backup & Cloud Sync */}
        {tab === 'backup' && (
          <div className="mt-5 space-y-5">
            <div className="rounded-2xl border border-stone-200 bg-white p-5 space-y-3">
              <div className="flex items-center gap-2">
                <ShieldCheck className="h-5 w-5 text-emerald-700" />
                <h3 className="font-display text-base font-bold text-stone-900">
                  Offline Profile Backup &amp; Transfer
                </h3>
              </div>
              <p className="text-xs leading-relaxed text-stone-600">
                Export your Ink balance, mastered chapters, unlocked quotes, themes, and online
                rating as a portable JSON file to restore on another device—no internet required.
              </p>

              <input
                ref={restoreInputRef}
                type="file"
                accept=".json,application/json"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) void handleRestoreFile(f);
                  e.target.value = '';
                }}
              />

              <div className="flex flex-wrap gap-3 pt-1">
                <button
                  type="button"
                  onClick={handleDownloadBackup}
                  className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl bg-stone-900 px-4 py-2.5 text-xs font-semibold text-amber-50 hover:bg-stone-800 cursor-pointer"
                >
                  <Download className="h-4 w-4" />
                  Download Profile Backup (.json)
                </button>
                <button
                  type="button"
                  onClick={() => restoreInputRef.current?.click()}
                  className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl border border-stone-300 bg-white px-4 py-2.5 text-xs font-semibold text-stone-800 hover:bg-stone-50 cursor-pointer"
                >
                  <Upload className="h-4 w-4" />
                  Restore from Backup
                </button>
              </div>
            </div>

            <div className="rounded-2xl border border-amber-900/15 bg-amber-50/50 p-5 space-y-3">
              <div className="flex items-center gap-2">
                <Cloud className="h-5 w-5 text-amber-800" />
                <h3 className="font-display text-base font-bold text-stone-900">
                  Optional Cloud Sync
                </h3>
              </div>

              {!isCloudConfigured ? (
                <p className="text-xs leading-relaxed text-stone-700">
                  <strong>Profiles on this device active</strong> — Export a backup anytime to
                  transfer reading progress across browsers. (Configure{' '}
                  <code>VITE_SUPABASE_URL</code> and <code>VITE_SUPABASE_ANON_KEY</code> for cloud
                  sync and verified multiplayer rewards.)
                </p>
              ) : user && !user.isGuest ? (
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div className="space-y-0.5">
                    <span className="block font-semibold text-emerald-900">
                      Signed in as {user.email}
                    </span>
                    <span
                      data-testid="profile-sync-status"
                      className={`block text-[11px] ${
                        syncStatus === 'error'
                          ? 'font-semibold text-rose-700'
                          : 'text-stone-600'
                      }`}
                    >
                      {syncStatus === 'error'
                        ? 'Sync failed, retrying automatically...'
                        : syncStatus === 'syncing'
                        ? 'Syncing changes to cloud...'
                        : syncStatus === 'offline'
                        ? 'Offline — changes queued on this device'
                        : lastSyncedAt
                        ? `Last synced ${new Date(lastSyncedAt).toLocaleTimeString()}`
                        : 'Cloud profile connected'}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      void signOut();
                    }}
                    className="rounded-lg border border-stone-300 bg-white px-3 py-1.5 font-semibold text-stone-700 cursor-pointer"
                  >
                    Sign Out
                  </button>
                </div>
              ) : (
                <div className="space-y-3">
                  <form onSubmit={handleSendMagicLink} className="flex gap-2">
                    <input
                      type="email"
                      required
                      value={magicEmail}
                      onChange={(e) => setMagicEmail(e.target.value)}
                      placeholder="Enter email for Magic Link sync"
                      className="flex-1 rounded-xl border border-stone-200 bg-white px-3 py-2 text-xs text-stone-900"
                    />
                    <button
                      type="submit"
                      className="inline-flex items-center gap-1.5 rounded-xl bg-amber-800 px-4 py-2 text-xs font-semibold text-white hover:bg-amber-900 cursor-pointer"
                    >
                      <Mail className="h-3.5 w-3.5" />
                      {magicSent ? 'Sent!' : 'Send Magic Link'}
                    </button>
                  </form>
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      void signOut();
                    }}
                    className="rounded-lg border border-stone-300 bg-white px-3 py-1.5 text-xs font-semibold text-stone-700 hover:bg-stone-50 cursor-pointer"
                  >
                    Sign in to sync
                  </button>
                </div>
              )}
            </div>
          </div>
        )}
        </div>

        {/* Sticky Footer */}
        <div className="shrink-0 border-t border-stone-200 px-6 py-3 flex justify-end bg-[#f5f0e6]">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl bg-stone-900 px-5 py-2 text-sm font-semibold text-amber-50 hover:bg-stone-800 cursor-pointer"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );

  if (typeof document === 'undefined') return modalBody;
  return createPortal(modalBody, document.body);
}
