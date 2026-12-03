import type {
  LeaderboardEntry,
  LeaderboardLangFilter,
  LeaderboardResponse,
  ScoreSubmission,
  SquadStat,
} from '../shared/schemas';

export const OFFLINE_SCORES_KEY = 'bomb-type-offline-scores';
const LEADERBOARD_CACHE_PREFIX = 'bomb-type-leaderboard-cache:';

export interface OfflineScoreRecord extends ScoreSubmission {
  saved_at: string;
}

export function getOfflineScores(): OfflineScoreRecord[] {
  try {
    const raw = window.localStorage.getItem(OFFLINE_SCORES_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as OfflineScoreRecord[]) : [];
  } catch {
    return [];
  }
}

export function saveOfflineScore(payload: ScoreSubmission): void {
  try {
    const existing = getOfflineScores();
    existing.push({ ...payload, saved_at: new Date().toISOString() });
    window.localStorage.setItem(OFFLINE_SCORES_KEY, JSON.stringify(existing));
  } catch {
    // Ignore storage quota errors
  }
}

export function clearOfflineScores(): void {
  try {
    window.localStorage.removeItem(OFFLINE_SCORES_KEY);
  } catch {
    // Ignore storage errors
  }
}

export function setOfflineScores(records: OfflineScoreRecord[]): void {
  try {
    if (records.length === 0) {
      window.localStorage.removeItem(OFFLINE_SCORES_KEY);
    } else {
      window.localStorage.setItem(OFFLINE_SCORES_KEY, JSON.stringify(records));
    }
  } catch {
    // Ignore storage errors
  }
}

export function saveLeaderboardCache(lang: LeaderboardLangFilter, data: LeaderboardResponse): void {
  try {
    window.localStorage.setItem(`${LEADERBOARD_CACHE_PREFIX}${lang}`, JSON.stringify(data));
  } catch {
    // Ignore storage errors
  }
}

export function loadLeaderboardCache(lang: LeaderboardLangFilter): LeaderboardResponse | null {
  try {
    const raw = window.localStorage.getItem(`${LEADERBOARD_CACHE_PREFIX}${lang}`);
    if (raw) {
      return JSON.parse(raw) as LeaderboardResponse;
    }
  } catch {
    // Ignore parse errors
  }

  // Fallback: synthesize leaderboard from locally cached offline scores if available
  const offline = getOfflineScores().filter((item) => lang === 'all' || item.lang === lang);
  if (offline.length === 0) return null;

  const entries: LeaderboardEntry[] = offline
    .map((item, idx) => ({
      id: -(idx + 1),
      name: item.name,
      squad: item.squad,
      lang: item.lang,
      bombs_defused: item.bombs_defused,
      wpm: item.wpm,
      accuracy: item.accuracy,
      created_at: item.saved_at,
    }))
    .sort((a, b) => b.bombs_defused - a.bombs_defused || b.wpm - a.wpm)
    .slice(0, 20);

  const squadMap = new Map<
    string,
    { bombs: number; wpmSum: number; accSum: number; count: number; best: number }
  >();
  for (const entry of entries) {
    const prev = squadMap.get(entry.squad) ?? {
      bombs: 0,
      wpmSum: 0,
      accSum: 0,
      count: 0,
      best: 0,
    };
    prev.bombs += entry.bombs_defused;
    prev.wpmSum += entry.wpm;
    prev.accSum += entry.accuracy;
    prev.count += 1;
    prev.best = Math.max(prev.best, entry.bombs_defused);
    squadMap.set(entry.squad, prev);
  }

  const top_squads: SquadStat[] = Array.from(squadMap.entries())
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

  return { lang, entries, top_squads };
}
