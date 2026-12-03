import { useQuery } from '@tanstack/react-query';
import {
  Bomb,
  CloudOff,
  Crown,
  Flame,
  Medal,
  RefreshCw,
  Sparkles,
  Trophy,
  UserCheck,
  Users,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { GAME_SETTINGS } from '../config/gameSettings';
import { soundManager } from '../engine/SoundManager';
import { fetchLeaderboard } from '../lib/api';
import { loadLeaderboardCache, saveLeaderboardCache } from '../lib/offlineCache';
import type {
  Lang,
  LeaderboardEntry,
  LeaderboardLangFilter,
  LeaderboardResponse,
} from '../shared/schemas';

const LANG_FILTERS: Array<{ value: LeaderboardLangFilter; label: string }> = [
  { value: 'all', label: 'All (TH + EN)' },
  { value: 'th', label: '🇹🇭 Thai' },
  { value: 'en', label: '🇺🇸 English' },
];

function RankBadge({ rank }: { rank: number }) {
  if (rank === 1) {
    return (
      <span className="inline-flex size-9 items-center justify-center rounded-xl border border-amber-400/60 bg-amber-400/20 font-mono text-sm font-black text-amber-300 shadow-[0_0_16px_rgba(251,191,36,0.35)]">
        <Crown className="size-4 text-amber-300" />
      </span>
    );
  }
  if (rank === 2) {
    return (
      <span className="inline-flex size-9 items-center justify-center rounded-xl border border-zinc-300/50 bg-zinc-200/15 font-mono text-sm font-black text-zinc-200">
        <Medal className="size-4 text-zinc-200" />
      </span>
    );
  }
  if (rank === 3) {
    return (
      <span className="inline-flex size-9 items-center justify-center rounded-xl border border-orange-400/50 bg-orange-500/15 font-mono text-sm font-black text-orange-300">
        <Medal className="size-4 text-orange-300" />
      </span>
    );
  }
  return (
    <span className="inline-flex size-9 items-center justify-center rounded-xl border border-zinc-800 bg-zinc-950 font-mono text-sm font-bold text-zinc-400">
      {rank}
    </span>
  );
}

interface PlayerLeaderboardPanelProps {
  title: string;
  subtitle?: string;
  entries: LeaderboardEntry[];
  isLoading: boolean;
  showLangBadge?: boolean;
  className?: string;
}

function PlayerLeaderboardPanel({
  title,
  subtitle = 'Ranked by Bombs, then WPM',
  entries,
  isLoading,
  showLangBadge = true,
  className = '',
}: PlayerLeaderboardPanelProps) {
  const topPlayers = entries.slice(0, 10);

  return (
    <section className={`spark-card rounded-3xl p-5 sm:p-6 ${className}`}>
      <div className="mb-5 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <Trophy className="size-6 text-[#f9ae62] shrink-0" />
          <h2 className="text-lg sm:text-xl font-bold text-white">{title}</h2>
        </div>
        <span className="font-mono text-xs text-slate-400">{subtitle}</span>
      </div>

      {isLoading ? (
        <p className="py-12 text-center font-mono text-sm text-slate-400">
          Loading live rankings...
        </p>
      ) : topPlayers.length === 0 ? (
        <div className="py-14 text-center space-y-2">
          <Bomb className="mx-auto size-10 text-[#4d84f5]/50" />
          <p className="font-mono text-sm text-slate-300">No scores recorded yet.</p>
          <p className="text-xs text-slate-400">Defuse a bomb on the Game screen to claim #1!</p>
        </div>
      ) : (
        <div className="space-y-2.5">
          {topPlayers.map((entry, idx) => {
            const rank = idx + 1;
            const isTopThree = rank <= 3;
            const rowHighlight =
              rank === 1
                ? 'border-[#f68b1f]/60 bg-gradient-to-r from-[#f68b1f]/20 to-[#0050f0]/20 shadow-[0_0_24px_rgba(246,139,31,0.18)]'
                : rank === 2
                  ? 'border-[#4d84f5]/50 bg-[#0050f0]/15'
                  : rank === 3
                    ? 'border-[#f9ae62]/40 bg-[#f68b1f]/10'
                    : 'border-[#4d84f5]/20 bg-[#00122e]/65';

            return (
              <div
                key={entry.id}
                className={`flex items-center justify-between gap-3 rounded-2xl border px-4 py-3 transition ${rowHighlight}`}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <RankBadge rank={rank} />
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`truncate font-bold ${
                          isTopThree ? 'text-base sm:text-lg text-white' : 'text-slate-100'
                        }`}
                      >
                        {entry.name}
                      </span>
                      <span className="rounded-full border border-[#4d84f5]/35 bg-[#002d63]/80 px-2.5 py-0.5 text-xs font-medium text-blue-100">
                        {entry.squad}
                      </span>
                      {showLangBadge && (
                        <span className="rounded-full border border-[#4d84f5]/25 bg-[#00122e] px-2 py-0.5 font-mono text-[11px] font-semibold text-slate-200">
                          {entry.lang === 'th' ? '🇹🇭 TH' : '🇺🇸 EN'}
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-4 shrink-0">
                  <div className="text-right">
                    <p className="font-mono text-xl sm:text-2xl font-black leading-none text-[#f9ae62] tabular-nums">
                      {entry.bombs_defused}
                    </p>
                    <p className="mt-0.5 font-mono text-[10px] uppercase tracking-wider text-slate-400">
                      Bombs
                    </p>
                  </div>

                  <div className="w-14 text-right">
                    <p className="font-mono text-base sm:text-lg font-bold leading-none text-white tabular-nums">
                      {entry.wpm.toFixed(1)}
                    </p>
                    <p className="mt-0.5 font-mono text-[10px] uppercase tracking-wider text-slate-400">
                      WPM
                    </p>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}

async function fetchWithOfflineFallback(
  lang: LeaderboardLangFilter,
  bestOnly: boolean,
  onOfflineChange: (offline: boolean) => void,
): Promise<LeaderboardResponse> {
  try {
    const data = await fetchLeaderboard(lang, bestOnly);
    saveLeaderboardCache(lang, data);
    onOfflineChange(false);
    return data;
  } catch (err) {
    const cached = loadLeaderboardCache(lang);
    if (cached) {
      onOfflineChange(true);
      return cached;
    }
    throw err;
  }
}

interface NewLeaderCelebration {
  key: number;
  lang: Lang;
  entry: LeaderboardEntry;
}

const CONFETTI_PIECES = [
  { left: '6%', delay: '0s', color: 'bg-amber-400' },
  { left: '15%', delay: '0.3s', color: 'bg-emerald-400' },
  { left: '26%', delay: '0.15s', color: 'bg-cyan-400' },
  { left: '38%', delay: '0.45s', color: 'bg-pink-400' },
  { left: '50%', delay: '0.1s', color: 'bg-amber-300' },
  { left: '63%', delay: '0.35s', color: 'bg-emerald-300' },
  { left: '74%', delay: '0.2s', color: 'bg-orange-400' },
  { left: '86%', delay: '0.5s', color: 'bg-cyan-300' },
  { left: '94%', delay: '0.25s', color: 'bg-amber-400' },
];

export function LeaderboardPage() {
  const [lang, setLang] = useState<LeaderboardLangFilter>('all');
  const [bestOnly, setBestOnly] = useState(true);
  const [fanfareEnabled, setFanfareEnabled] = useState(false);
  const [usingOfflineCache, setUsingOfflineCache] = useState(false);
  const [celebration, setCelebration] = useState<NewLeaderCelebration | null>(null);

  const prevLeadersRef = useRef<{ th: number | null | undefined; en: number | null | undefined }>({
    th: undefined,
    en: undefined,
  });
  const celebrationTimerRef = useRef<number | null>(null);

  const mainQuery = useQuery<LeaderboardResponse>({
    queryKey: ['leaderboard', lang, bestOnly],
    queryFn: () => fetchWithOfflineFallback(lang, bestOnly, setUsingOfflineCache),
    refetchInterval: GAME_SETTINGS.leaderboard.pollIntervalMs,
    placeholderData: (previous) => previous,
  });

  const thSplitQuery = useQuery<LeaderboardResponse>({
    queryKey: ['leaderboard', 'th', bestOnly],
    queryFn: () => fetchWithOfflineFallback('th', bestOnly, setUsingOfflineCache),
    enabled: lang === 'all',
    refetchInterval: GAME_SETTINGS.leaderboard.pollIntervalMs,
    placeholderData: (previous) => previous,
  });

  const enSplitQuery = useQuery<LeaderboardResponse>({
    queryKey: ['leaderboard', 'en', bestOnly],
    queryFn: () => fetchWithOfflineFallback('en', bestOnly, setUsingOfflineCache),
    enabled: lang === 'all',
    refetchInterval: GAME_SETTINGS.leaderboard.pollIntervalMs,
    placeholderData: (previous) => previous,
  });

  const thTopEntry =
    lang === 'all'
      ? thSplitQuery.data?.entries[0]
      : lang === 'th'
        ? mainQuery.data?.entries[0]
        : undefined;
  const enTopEntry =
    lang === 'all'
      ? enSplitQuery.data?.entries[0]
      : lang === 'en'
        ? mainQuery.data?.entries[0]
        : undefined;

  const thLoaded =
    lang === 'all' ? thSplitQuery.isSuccess : lang === 'th' ? mainQuery.isSuccess : false;
  const enLoaded =
    lang === 'all' ? enSplitQuery.isSuccess : lang === 'en' ? mainQuery.isSuccess : false;

  useEffect(() => {
    const checkTrack = (track: Lang, loaded: boolean, topEntry: LeaderboardEntry | undefined) => {
      if (!loaded) return;
      const previousId = prevLeadersRef.current[track];
      const currentId = topEntry?.id ?? null;

      if (previousId === undefined) {
        prevLeadersRef.current[track] = currentId;
        return;
      }

      if (currentId !== null && previousId !== currentId) {
        prevLeadersRef.current[track] = currentId;
        setCelebration({ key: Date.now(), lang: track, entry: topEntry! });
        if (fanfareEnabled) {
          soundManager.playNewLeaderFanfare();
        }
        if (celebrationTimerRef.current !== null) {
          window.clearTimeout(celebrationTimerRef.current);
        }
        celebrationTimerRef.current = window.setTimeout(() => {
          setCelebration(null);
        }, 6500);
      } else if (currentId === null) {
        prevLeadersRef.current[track] = null;
      }
    };

    checkTrack('th', thLoaded, thTopEntry);
    checkTrack('en', enLoaded, enTopEntry);
  }, [thLoaded, enLoaded, thTopEntry, enTopEntry, fanfareEnabled]);

  useEffect(() => {
    return () => {
      if (celebrationTimerRef.current !== null) {
        window.clearTimeout(celebrationTimerRef.current);
      }
    };
  }, []);

  const topSquads = mainQuery.data?.top_squads ?? [];
  const leadingSquadBombs = topSquads[0]?.total_bombs_defused || 1;
  const isFetchingAny =
    mainQuery.isFetching ||
    (lang === 'all' && (thSplitQuery.isFetching || enSplitQuery.isFetching));

  const handleRefresh = () => {
    void mainQuery.refetch();
    if (lang === 'all') {
      void thSplitQuery.refetch();
      void enSplitQuery.refetch();
    }
  };

  const handleToggleFanfare = () => {
    const next = !fanfareEnabled;
    setFanfareEnabled(next);
    if (next) {
      soundManager.unlock();
      soundManager.playNewLeaderFanfare();
    }
  };

  return (
    <div className="space-y-6">
      {/* Header Bar optimized for Tablet / TV */}
      <div className="spark-card flex flex-wrap items-center justify-between gap-4 rounded-3xl px-6 py-5">
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <span className="relative flex size-2.5">
              <span
                className={`absolute inline-flex h-full w-full rounded-full opacity-75 ${
                  usingOfflineCache ? 'bg-[#f68b1f]' : 'animate-ping bg-emerald-400'
                }`}
              />
              <span
                className={`relative inline-flex size-2.5 rounded-full ${
                  usingOfflineCache ? 'bg-[#f68b1f]' : 'bg-emerald-400'
                }`}
              />
            </span>
            <p className="font-mono text-xs font-bold uppercase tracking-[0.2em] text-[#f9ae62]">
              {usingOfflineCache
                ? 'OFFLINE CACHE · RECONNECTING'
                : 'SPARKTOPIA EDM PARTY 2026 · LIVE 3S'}
            </p>
          </div>
          <h1 className="mt-1 text-2xl sm:text-3xl font-black tracking-tight text-white">
            BOMB TYPE Leaderboard
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div
            role="tablist"
            aria-label="Filter leaderboard by language"
            className="flex rounded-full border border-[#4d84f5]/30 bg-[#00122e]/85 p-1"
          >
            {LANG_FILTERS.map((filter) => (
              <button
                key={filter.value}
                type="button"
                role="tab"
                aria-selected={lang === filter.value}
                onClick={() => setLang(filter.value)}
                className={`rounded-full px-4 py-2 text-sm font-bold transition ${
                  lang === filter.value
                    ? 'bg-[#0050f0] text-white shadow-[0_0_18px_rgba(0,80,240,0.45)]'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                {filter.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => {
              prevLeadersRef.current = { th: undefined, en: undefined };
              setBestOnly((prev) => !prev);
            }}
            className={`flex items-center gap-1.5 rounded-full border px-3.5 py-2.5 text-xs font-bold transition ${
              bestOnly
                ? 'border-emerald-400/50 bg-emerald-400/15 text-emerald-200'
                : 'border-[#4d84f5]/30 bg-[#00122e]/85 text-slate-300 hover:border-[#4d84f5] hover:text-white'
            }`}
            title="Show only each player's personal best run per language"
          >
            <UserCheck className="size-4" />
            <span>{bestOnly ? 'Best / Player' : 'All Runs'}</span>
          </button>

          <button
            type="button"
            onClick={handleToggleFanfare}
            className={`flex items-center gap-1.5 rounded-full border px-3.5 py-2.5 text-xs font-bold transition ${
              fanfareEnabled
                ? 'border-[#f68b1f]/60 bg-[#f68b1f]/20 text-[#f9ae62]'
                : 'border-[#4d84f5]/30 bg-[#00122e]/85 text-slate-300 hover:border-[#4d84f5] hover:text-white'
            }`}
            title="Play fanfare sound when a new #1 takes the lead"
          >
            {fanfareEnabled ? <Volume2 className="size-4" /> : <VolumeX className="size-4" />}
            <span className="hidden sm:inline">Fanfare</span>
          </button>

          <button
            type="button"
            onClick={handleRefresh}
            aria-label="Refresh leaderboard"
            className="flex items-center gap-1.5 rounded-full border border-[#4d84f5]/30 bg-[#00122e]/85 px-3.5 py-2.5 text-xs font-semibold text-slate-200 transition hover:border-[#4d84f5] hover:text-white"
          >
            <RefreshCw className={`size-4 ${isFetchingAny ? 'animate-spin text-[#f9ae62]' : ''}`} />
            <span className="hidden sm:inline">Refresh</span>
          </button>
        </div>
      </div>

      {/* Live "New #1!" Celebration Banner */}
      {celebration && (
        <section
          key={celebration.key}
          className="relative overflow-hidden rounded-2xl border-2 border-amber-400 bg-gradient-to-r from-amber-500/20 via-amber-400/15 to-emerald-500/20 px-6 py-5 shadow-[0_0_40px_rgba(251,191,36,0.3)]"
        >
          <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
            {CONFETTI_PIECES.map((piece, idx) => (
              <span
                key={idx}
                className={`animate-confetti absolute top-0 h-3 w-2 rounded-xs ${piece.color}`}
                style={{ left: piece.left, animationDelay: piece.delay }}
              />
            ))}
          </div>

          <div className="relative flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-4">
              <div className="flex size-14 items-center justify-center rounded-2xl border-2 border-amber-300 bg-amber-400/20 text-amber-300 shadow-[0_0_24px_rgba(251,191,36,0.5)]">
                <Crown className="size-7" />
              </div>
              <div>
                <p className="inline-flex items-center gap-1.5 font-mono text-xs font-black uppercase tracking-[0.25em] text-amber-300">
                  <Sparkles className="size-4" />
                  NEW #1 CHAMPION ·{' '}
                  {celebration.lang === 'th' ? '🇹🇭 THAI TRACK' : '🇺🇸 ENGLISH TRACK'}
                </p>
                <p className="mt-0.5 text-2xl sm:text-3xl font-black text-zinc-50">
                  {celebration.entry.name}{' '}
                  <span className="text-lg font-semibold text-amber-300">
                    ({celebration.entry.squad})
                  </span>
                </p>
              </div>
            </div>

            <div className="flex items-center gap-5 font-mono">
              <div className="text-right">
                <p className="text-3xl font-black text-amber-300 tabular-nums">
                  {celebration.entry.bombs_defused}
                </p>
                <p className="text-[10px] uppercase tracking-wider text-zinc-300">Bombs Defused</p>
              </div>
              <div className="text-right">
                <p className="text-2xl font-bold text-zinc-100 tabular-nums">
                  {celebration.entry.wpm.toFixed(1)}
                </p>
                <p className="text-[10px] uppercase tracking-wider text-zinc-300">WPM</p>
              </div>
            </div>
          </div>
        </section>
      )}

      {usingOfflineCache && (
        <div className="flex items-center gap-2.5 rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-sm text-amber-200">
          <CloudOff className="size-4 shrink-0 text-amber-400" />
          <span>Connection interrupted — showing cached scores while reconnecting every 3s.</span>
        </div>
      )}

      {mainQuery.isError && !usingOfflineCache && (
        <div className="rounded-xl border border-red-500/40 bg-red-500/10 p-4 text-sm text-red-300">
          Unable to load leaderboard: {mainQuery.error.message}
        </div>
      )}

      {lang === 'all' ? (
        <div className="space-y-6">
          {/* Split View: Side-by-side Thai & English Top 10 */}
          <div className="grid gap-6 lg:grid-cols-2">
            <PlayerLeaderboardPanel
              title="🇹🇭 Top 10 Thai"
              subtitle="TH Track"
              entries={thSplitQuery.data?.entries ?? []}
              isLoading={thSplitQuery.isLoading}
              showLangBadge={false}
            />

            <PlayerLeaderboardPanel
              title="🇺🇸 Top 10 English"
              subtitle="EN Track"
              entries={enSplitQuery.data?.entries ?? []}
              isLoading={enSplitQuery.isLoading}
              showLangBadge={false}
            />
          </div>

          {/* Combined Top Squads across TH + EN */}
          <section className="spark-card rounded-3xl p-5 sm:p-6">
            <div className="mb-5 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <Users className="size-6 text-emerald-400" />
                <h2 className="text-lg sm:text-xl font-bold text-zinc-50">
                  Top Squads (All Languages)
                </h2>
              </div>
              <Flame className="size-5 text-orange-400" />
            </div>

            {mainQuery.isLoading ? (
              <p className="py-10 text-center font-mono text-sm text-zinc-500">
                Loading squad battle...
              </p>
            ) : topSquads.length === 0 ? (
              <p className="py-10 text-center font-mono text-sm text-zinc-500">
                No squad totals yet.
              </p>
            ) : (
              <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {topSquads.map((squad, idx) => {
                  const rank = idx + 1;
                  const widthPct = Math.max(
                    10,
                    Math.round((squad.total_bombs_defused / leadingSquadBombs) * 100),
                  );

                  return (
                    <li
                      key={squad.squad}
                      className={`rounded-xl border p-3.5 ${
                        rank === 1
                          ? 'border-emerald-500/40 bg-emerald-500/10'
                          : 'border-zinc-800 bg-zinc-950/70'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <span
                            className={`font-mono text-xs font-black ${
                              rank === 1
                                ? 'text-amber-300'
                                : rank === 2
                                  ? 'text-zinc-300'
                                  : rank === 3
                                    ? 'text-orange-300'
                                    : 'text-zinc-500'
                            }`}
                          >
                            #{rank}
                          </span>
                          <span className="truncate font-bold text-zinc-100">{squad.squad}</span>
                        </div>
                        <span className="shrink-0 font-mono text-base font-black text-amber-400 tabular-nums">
                          {squad.total_bombs_defused}
                          <span className="ml-1 text-[11px] font-medium text-zinc-400">bombs</span>
                        </span>
                      </div>

                      <div className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-zinc-800">
                        <div
                          className={`h-full rounded-full ${
                            rank === 1 ? 'bg-emerald-400' : 'bg-amber-400/80'
                          }`}
                          style={{ width: `${widthPct}%` }}
                        />
                      </div>

                      <div className="mt-2 flex items-center justify-between font-mono text-[11px] text-zinc-400">
                        <span>{squad.player_count} runs</span>
                        <span>{squad.avg_wpm.toFixed(1)} avg WPM</span>
                        <span>best {squad.best_bombs_defused}</span>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        </div>
      ) : (
        <div className="grid gap-6 lg:grid-cols-3">
          {/* Single-language Top 10 */}
          <PlayerLeaderboardPanel
            title={lang === 'th' ? '🇹🇭 Top 10 Thai Defusers' : '🇺🇸 Top 10 English Defusers'}
            entries={mainQuery.data?.entries ?? []}
            isLoading={mainQuery.isLoading}
            showLangBadge={false}
            className="lg:col-span-2"
          />

          {/* Side Panel: Top Squads for selected language */}
          <section className="spark-card rounded-3xl p-5 sm:p-6">
            <div className="mb-5 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <Users className="size-6 text-emerald-400" />
                <h2 className="text-lg sm:text-xl font-bold text-zinc-50">Top Squads</h2>
              </div>
              <Flame className="size-5 text-orange-400" />
            </div>

            {mainQuery.isLoading ? (
              <p className="py-12 text-center font-mono text-sm text-zinc-500">
                Loading squad battle...
              </p>
            ) : topSquads.length === 0 ? (
              <p className="py-12 text-center font-mono text-sm text-zinc-500">
                No squad totals yet.
              </p>
            ) : (
              <ul className="space-y-3">
                {topSquads.map((squad, idx) => {
                  const rank = idx + 1;
                  const widthPct = Math.max(
                    10,
                    Math.round((squad.total_bombs_defused / leadingSquadBombs) * 100),
                  );

                  return (
                    <li
                      key={squad.squad}
                      className={`rounded-xl border p-3.5 ${
                        rank === 1
                          ? 'border-emerald-500/40 bg-emerald-500/10'
                          : 'border-zinc-800 bg-zinc-950/70'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <span
                            className={`font-mono text-xs font-black ${
                              rank === 1
                                ? 'text-amber-300'
                                : rank === 2
                                  ? 'text-zinc-300'
                                  : rank === 3
                                    ? 'text-orange-300'
                                    : 'text-zinc-500'
                            }`}
                          >
                            #{rank}
                          </span>
                          <span className="truncate font-bold text-zinc-100">{squad.squad}</span>
                        </div>
                        <span className="shrink-0 font-mono text-base font-black text-amber-400 tabular-nums">
                          {squad.total_bombs_defused}
                          <span className="ml-1 text-[11px] font-medium text-zinc-400">bombs</span>
                        </span>
                      </div>

                      <div className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-zinc-800">
                        <div
                          className={`h-full rounded-full ${
                            rank === 1 ? 'bg-emerald-400' : 'bg-amber-400/80'
                          }`}
                          style={{ width: `${widthPct}%` }}
                        />
                      </div>

                      <div className="mt-2 flex items-center justify-between font-mono text-[11px] text-zinc-400">
                        <span>{squad.player_count} runs</span>
                        <span>{squad.avg_wpm.toFixed(1)} avg WPM</span>
                        <span>best {squad.best_bombs_defused}</span>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        </div>
      )}
    </div>
  );
}
