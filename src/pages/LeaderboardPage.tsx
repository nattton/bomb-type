import { useQuery } from '@tanstack/react-query';
import { Bomb, CloudOff, Crown, Flame, Medal, RefreshCw, Trophy, Users } from 'lucide-react';
import { useState } from 'react';
import { GAME_SETTINGS } from '../config/gameSettings';
import { fetchLeaderboard } from '../lib/api';
import { loadLeaderboardCache, saveLeaderboardCache } from '../lib/offlineCache';
import type {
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
    <section
      className={`rounded-2xl border border-zinc-800 bg-zinc-900/70 p-5 sm:p-6 ${className}`}
    >
      <div className="mb-5 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <Trophy className="size-6 text-amber-400 shrink-0" />
          <h2 className="text-lg sm:text-xl font-bold text-zinc-50">{title}</h2>
        </div>
        <span className="font-mono text-xs text-zinc-500">{subtitle}</span>
      </div>

      {isLoading ? (
        <p className="py-12 text-center font-mono text-sm text-zinc-500">
          Loading live rankings...
        </p>
      ) : topPlayers.length === 0 ? (
        <div className="py-14 text-center space-y-2">
          <Bomb className="mx-auto size-10 text-zinc-700" />
          <p className="font-mono text-sm text-zinc-400">No scores recorded yet.</p>
          <p className="text-xs text-zinc-500">Defuse a bomb on the Game screen to claim #1!</p>
        </div>
      ) : (
        <div className="space-y-2.5">
          {topPlayers.map((entry, idx) => {
            const rank = idx + 1;
            const isTopThree = rank <= 3;
            const rowHighlight =
              rank === 1
                ? 'border-amber-400/40 bg-amber-400/10'
                : rank === 2
                  ? 'border-zinc-400/30 bg-zinc-800/60'
                  : rank === 3
                    ? 'border-orange-400/30 bg-orange-500/10'
                    : 'border-zinc-800/80 bg-zinc-950/60';

            return (
              <div
                key={entry.id}
                className={`flex items-center justify-between gap-3 rounded-xl border px-4 py-3 transition ${rowHighlight}`}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <RankBadge rank={rank} />
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`truncate font-bold ${
                          isTopThree ? 'text-base sm:text-lg text-zinc-50' : 'text-zinc-100'
                        }`}
                      >
                        {entry.name}
                      </span>
                      <span className="rounded-md border border-zinc-700/80 bg-zinc-900 px-2 py-0.5 text-xs font-medium text-zinc-300">
                        {entry.squad}
                      </span>
                      {showLangBadge && (
                        <span className="rounded-md border border-zinc-800 bg-zinc-950 px-1.5 py-0.5 font-mono text-[11px] font-semibold text-zinc-300">
                          {entry.lang === 'th' ? '🇹🇭 TH' : '🇺🇸 EN'}
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-4 shrink-0">
                  <div className="text-right">
                    <p className="font-mono text-xl sm:text-2xl font-black leading-none text-amber-400 tabular-nums">
                      {entry.bombs_defused}
                    </p>
                    <p className="mt-0.5 font-mono text-[10px] uppercase tracking-wider text-zinc-500">
                      Bombs
                    </p>
                  </div>

                  <div className="w-14 text-right">
                    <p className="font-mono text-base sm:text-lg font-bold leading-none text-zinc-100 tabular-nums">
                      {entry.wpm.toFixed(1)}
                    </p>
                    <p className="mt-0.5 font-mono text-[10px] uppercase tracking-wider text-zinc-500">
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
  onOfflineChange: (offline: boolean) => void,
): Promise<LeaderboardResponse> {
  try {
    const data = await fetchLeaderboard(lang);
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

export function LeaderboardPage() {
  const [lang, setLang] = useState<LeaderboardLangFilter>('all');
  const [usingOfflineCache, setUsingOfflineCache] = useState(false);

  const mainQuery = useQuery<LeaderboardResponse>({
    queryKey: ['leaderboard', lang],
    queryFn: () => fetchWithOfflineFallback(lang, setUsingOfflineCache),
    refetchInterval: GAME_SETTINGS.leaderboard.pollIntervalMs,
    placeholderData: (previous) => previous,
  });

  const thSplitQuery = useQuery<LeaderboardResponse>({
    queryKey: ['leaderboard', 'th'],
    queryFn: () => fetchWithOfflineFallback('th', setUsingOfflineCache),
    enabled: lang === 'all',
    refetchInterval: GAME_SETTINGS.leaderboard.pollIntervalMs,
    placeholderData: (previous) => previous,
  });

  const enSplitQuery = useQuery<LeaderboardResponse>({
    queryKey: ['leaderboard', 'en'],
    queryFn: () => fetchWithOfflineFallback('en', setUsingOfflineCache),
    enabled: lang === 'all',
    refetchInterval: GAME_SETTINGS.leaderboard.pollIntervalMs,
    placeholderData: (previous) => previous,
  });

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

  return (
    <div className="space-y-6">
      {/* Header Bar optimized for Tablet / TV */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-zinc-800 bg-zinc-900/70 px-6 py-5">
        <div>
          <div className="flex items-center gap-2.5">
            <span className="relative flex size-2.5">
              <span
                className={`absolute inline-flex h-full w-full rounded-full opacity-75 ${
                  usingOfflineCache ? 'bg-amber-400' : 'animate-ping bg-emerald-400'
                }`}
              />
              <span
                className={`relative inline-flex size-2.5 rounded-full ${
                  usingOfflineCache ? 'bg-amber-400' : 'bg-emerald-400'
                }`}
              />
            </span>
            <p className="font-mono text-xs font-bold uppercase tracking-[0.2em] text-amber-400">
              {usingOfflineCache ? 'OFFLINE CACHE · RECONNECTING' : 'LIVE DISPLAY · AUTO 3S'}
            </p>
          </div>
          <h1 className="mt-1 text-2xl sm:text-3xl font-black tracking-tight text-zinc-50">
            BOMB TYPE Leaderboard
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div
            role="tablist"
            aria-label="Filter leaderboard by language"
            className="flex rounded-xl border border-zinc-800 bg-zinc-950 p-1"
          >
            {LANG_FILTERS.map((filter) => (
              <button
                key={filter.value}
                type="button"
                role="tab"
                aria-selected={lang === filter.value}
                onClick={() => setLang(filter.value)}
                className={`rounded-lg px-4 py-2 text-sm font-bold transition ${
                  lang === filter.value
                    ? 'bg-amber-400 text-zinc-950 shadow'
                    : 'text-zinc-400 hover:text-zinc-100'
                }`}
              >
                {filter.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={handleRefresh}
            aria-label="Refresh leaderboard"
            className="flex items-center gap-1.5 rounded-xl border border-zinc-800 bg-zinc-950 px-3.5 py-2.5 text-xs font-semibold text-zinc-300 transition hover:border-zinc-700 hover:text-zinc-100"
          >
            <RefreshCw className={`size-4 ${isFetchingAny ? 'animate-spin text-amber-400' : ''}`} />
            <span className="hidden sm:inline">Refresh</span>
          </button>
        </div>
      </div>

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
          <section className="rounded-2xl border border-zinc-800 bg-zinc-900/70 p-5 sm:p-6">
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
          <section className="rounded-2xl border border-zinc-800 bg-zinc-900/70 p-5 sm:p-6">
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
