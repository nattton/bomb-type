import { useQuery } from '@tanstack/react-query';
import { RefreshCw, Trophy, Users } from 'lucide-react';
import { useState } from 'react';
import { GAME_SETTINGS } from '../config/gameSettings';
import { fetchLeaderboard } from '../lib/api';
import type { LeaderboardLangFilter } from '../shared/schemas';

const LANG_FILTERS: Array<{ value: LeaderboardLangFilter; label: string }> = [
  { value: 'all', label: 'All' },
  { value: 'en', label: 'EN' },
  { value: 'th', label: 'TH' },
];

export function LeaderboardPage() {
  const [lang, setLang] = useState<LeaderboardLangFilter>('all');

  const leaderboardQuery = useQuery({
    queryKey: ['leaderboard', lang],
    queryFn: () => fetchLeaderboard(lang),
    refetchInterval: GAME_SETTINGS.leaderboard.pollIntervalMs,
  });

  const entries = leaderboardQuery.data?.entries ?? [];
  const topSquads = leaderboardQuery.data?.top_squads ?? [];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="font-mono text-xs uppercase tracking-widest text-amber-400">
            Live Tablet Display
          </p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-zinc-50">
            Leaderboard &amp; Top Squads
          </h1>
        </div>

        <div className="flex items-center gap-3">
          <div className="flex rounded-lg border border-zinc-800 bg-zinc-900 p-1">
            {LANG_FILTERS.map((filter) => (
              <button
                key={filter.value}
                type="button"
                onClick={() => setLang(filter.value)}
                className={`rounded-md px-3 py-1 font-mono text-xs font-semibold transition ${
                  lang === filter.value
                    ? 'bg-amber-400 text-zinc-950'
                    : 'text-zinc-400 hover:text-zinc-100'
                }`}
              >
                {filter.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => leaderboardQuery.refetch()}
            className="flex items-center gap-1.5 rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-1.5 text-xs font-medium text-zinc-300 transition hover:border-zinc-700 hover:text-zinc-100"
          >
            <RefreshCw
              className={`size-3.5 ${leaderboardQuery.isFetching ? 'animate-spin' : ''}`}
            />
            Refresh
          </button>
        </div>
      </div>

      {leaderboardQuery.isError && (
        <div className="rounded-xl border border-red-500/40 bg-red-500/10 p-4 text-sm text-red-300">
          Failed to load leaderboard: {leaderboardQuery.error.message}
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-3">
        <section className="rounded-xl border border-zinc-800 bg-zinc-900/60 p-5 lg:col-span-2">
          <div className="mb-4 flex items-center gap-2">
            <Trophy className="size-5 text-amber-400" />
            <h2 className="text-base font-semibold text-zinc-100">Top 20 Operators</h2>
          </div>

          {leaderboardQuery.isLoading ? (
            <p className="py-8 text-center font-mono text-sm text-zinc-500">
              Loading leaderboard...
            </p>
          ) : entries.length === 0 ? (
            <p className="py-8 text-center font-mono text-sm text-zinc-500">
              No scores submitted yet.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-zinc-800 font-mono text-xs uppercase text-zinc-500">
                    <th className="py-2 pr-3">#</th>
                    <th className="py-2 pr-3">Operator</th>
                    <th className="py-2 pr-3">Squad</th>
                    <th className="py-2 pr-3">Lang</th>
                    <th className="py-2 pr-3 text-right">Bombs</th>
                    <th className="py-2 pr-3 text-right">WPM</th>
                    <th className="py-2 text-right">Acc</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-800/70">
                  {entries.map((entry, idx) => (
                    <tr key={entry.id} className="hover:bg-zinc-800/30">
                      <td className="py-2.5 pr-3 font-mono text-zinc-400">{idx + 1}</td>
                      <td className="py-2.5 pr-3 font-medium text-zinc-100">{entry.name}</td>
                      <td className="py-2.5 pr-3 text-zinc-400">{entry.squad}</td>
                      <td className="py-2.5 pr-3 font-mono text-xs uppercase text-zinc-400">
                        {entry.lang}
                      </td>
                      <td className="py-2.5 pr-3 text-right font-mono font-bold text-amber-400">
                        {entry.bombs_defused}
                      </td>
                      <td className="py-2.5 pr-3 text-right font-mono text-zinc-200">
                        {entry.wpm.toFixed(1)}
                      </td>
                      <td className="py-2.5 text-right font-mono text-zinc-300">
                        {entry.accuracy.toFixed(1)}%
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        <section className="rounded-xl border border-zinc-800 bg-zinc-900/60 p-5">
          <div className="mb-4 flex items-center gap-2">
            <Users className="size-5 text-emerald-400" />
            <h2 className="text-base font-semibold text-zinc-100">Top Squads</h2>
          </div>

          {leaderboardQuery.isLoading ? (
            <p className="py-8 text-center font-mono text-sm text-zinc-500">Loading squads...</p>
          ) : topSquads.length === 0 ? (
            <p className="py-8 text-center font-mono text-sm text-zinc-500">No squad stats yet.</p>
          ) : (
            <ul className="space-y-3">
              {topSquads.map((squad, idx) => (
                <li
                  key={squad.squad}
                  className="rounded-lg border border-zinc-800 bg-zinc-950/70 p-3"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-medium text-zinc-100">
                      <span className="mr-2 font-mono text-xs text-zinc-500">#{idx + 1}</span>
                      {squad.squad}
                    </span>
                    <span className="font-mono text-sm font-bold text-amber-400">
                      {squad.total_bombs_defused} bombs
                    </span>
                  </div>
                  <div className="mt-1.5 flex items-center justify-between font-mono text-xs text-zinc-400">
                    <span>{squad.player_count} runs</span>
                    <span>{squad.avg_wpm.toFixed(1)} avg WPM</span>
                    <span>{squad.avg_accuracy.toFixed(1)}% acc</span>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}
