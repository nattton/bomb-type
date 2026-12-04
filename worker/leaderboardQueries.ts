import type {
  LeaderboardEntry,
  LeaderboardLangFilter,
  LeaderboardResponse,
  SquadStat,
} from '../src/shared/schemas';

export interface LeaderboardSnapshot {
  updated_at: string;
  best: Record<LeaderboardLangFilter, LeaderboardResponse>;
  allRuns: Record<LeaderboardLangFilter, LeaderboardResponse>;
}

function aggregateTopSquads(rows: LeaderboardEntry[]): SquadStat[] {
  const map = new Map<
    string,
    { bombs: number; wpmSum: number; accSum: number; count: number; best: number }
  >();

  for (const row of rows) {
    const prev = map.get(row.squad) ?? {
      bombs: 0,
      wpmSum: 0,
      accSum: 0,
      count: 0,
      best: 0,
    };
    prev.bombs += row.bombs_defused;
    prev.wpmSum += row.wpm;
    prev.accSum += row.accuracy;
    prev.count += 1;
    if (row.bombs_defused > prev.best) prev.best = row.bombs_defused;
    map.set(row.squad, prev);
  }

  return Array.from(map.entries())
    .map(([squad, s]) => ({
      squad,
      total_bombs_defused: s.bombs,
      avg_wpm: Math.round((s.wpmSum / s.count) * 10) / 10,
      avg_accuracy: Math.round((s.accSum / s.count) * 10) / 10,
      player_count: s.count,
      best_bombs_defused: s.best,
    }))
    .sort((a, b) => b.total_bombs_defused - a.total_bombs_defused || b.avg_wpm - a.avg_wpm)
    .slice(0, 10);
}

function deduplicateBest(rows: LeaderboardEntry[]): LeaderboardEntry[] {
  const seen = new Set<string>();
  const result: LeaderboardEntry[] = [];

  for (const row of rows) {
    const key = `${row.name.trim().toLowerCase()}|${row.squad}|${row.lang}`;
    if (!seen.has(key)) {
      seen.add(key);
      result.push(row);
      if (result.length >= 20) break;
    }
  }

  return result;
}

export async function queryLeaderboardView(
  db: D1Database,
  lang: LeaderboardLangFilter,
  bestOnly: boolean,
): Promise<LeaderboardResponse> {
  const snapshot = await buildLeaderboardSnapshot(db);
  return bestOnly ? snapshot.best[lang] : snapshot.allRuns[lang];
}

/**
 * Fetches all leaderboard rows in a SINGLE D1 query and builds all 6 views
 * (best/allRuns x all/th/en) in memory to minimize D1 query & row-read costs.
 */
export async function buildLeaderboardSnapshot(db: D1Database): Promise<LeaderboardSnapshot> {
  const result = await db
    .prepare(
      `SELECT id, name, UPPER(TRIM(squad)) AS squad, lang, bombs_defused, wpm, accuracy, created_at
       FROM leaderboard
       ORDER BY bombs_defused DESC, wpm DESC, accuracy DESC, id ASC`,
    )
    .all<LeaderboardEntry>();

  const allRows = result.results ?? [];
  const thRows = allRows.filter((row) => row.lang === 'th');
  const enRows = allRows.filter((row) => row.lang === 'en');

  const squadsAll = aggregateTopSquads(allRows);
  const squadsTh = aggregateTopSquads(thRows);
  const squadsEn = aggregateTopSquads(enRows);

  const bestAll: LeaderboardResponse = {
    lang: 'all',
    entries: deduplicateBest(allRows),
    top_squads: squadsAll,
  };
  const bestTh: LeaderboardResponse = {
    lang: 'th',
    entries: deduplicateBest(thRows),
    top_squads: squadsTh,
  };
  const bestEn: LeaderboardResponse = {
    lang: 'en',
    entries: deduplicateBest(enRows),
    top_squads: squadsEn,
  };

  const runsAll: LeaderboardResponse = {
    lang: 'all',
    entries: allRows.slice(0, 20),
    top_squads: squadsAll,
  };
  const runsTh: LeaderboardResponse = {
    lang: 'th',
    entries: thRows.slice(0, 20),
    top_squads: squadsTh,
  };
  const runsEn: LeaderboardResponse = {
    lang: 'en',
    entries: enRows.slice(0, 20),
    top_squads: squadsEn,
  };

  return {
    updated_at: new Date().toISOString(),
    best: { all: bestAll, th: bestTh, en: bestEn },
    allRuns: { all: runsAll, th: runsTh, en: runsEn },
  };
}
