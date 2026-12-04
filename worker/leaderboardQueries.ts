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

export async function queryLeaderboardView(
  db: D1Database,
  lang: LeaderboardLangFilter,
  bestOnly: boolean,
): Promise<LeaderboardResponse> {
  const entriesResult = bestOnly
    ? lang === 'all'
      ? await db
          .prepare(
            `WITH ranked AS (
               SELECT
                 id, name, UPPER(TRIM(squad)) AS squad, lang, bombs_defused, wpm, accuracy, created_at,
                 ROW_NUMBER() OVER (
                   PARTITION BY LOWER(TRIM(name)), UPPER(TRIM(squad)), lang
                   ORDER BY bombs_defused DESC, wpm DESC, accuracy DESC, id ASC
                 ) AS rn
               FROM leaderboard
             )
             SELECT id, name, squad, lang, bombs_defused, wpm, accuracy, created_at
             FROM ranked
             WHERE rn = 1
             ORDER BY bombs_defused DESC, wpm DESC, accuracy DESC, id ASC
             LIMIT 20`,
          )
          .all<LeaderboardEntry>()
      : await db
          .prepare(
            `WITH ranked AS (
               SELECT
                 id, name, UPPER(TRIM(squad)) AS squad, lang, bombs_defused, wpm, accuracy, created_at,
                 ROW_NUMBER() OVER (
                   PARTITION BY LOWER(TRIM(name)), UPPER(TRIM(squad)), lang
                   ORDER BY bombs_defused DESC, wpm DESC, accuracy DESC, id ASC
                 ) AS rn
               FROM leaderboard
               WHERE lang = ?
             )
             SELECT id, name, squad, lang, bombs_defused, wpm, accuracy, created_at
             FROM ranked
             WHERE rn = 1
             ORDER BY bombs_defused DESC, wpm DESC, accuracy DESC, id ASC
             LIMIT 20`,
          )
          .bind(lang)
          .all<LeaderboardEntry>()
    : lang === 'all'
      ? await db
          .prepare(
            `SELECT id, name, UPPER(TRIM(squad)) AS squad, lang, bombs_defused, wpm, accuracy, created_at
             FROM leaderboard
             ORDER BY bombs_defused DESC, wpm DESC, accuracy DESC, id ASC
             LIMIT 20`,
          )
          .all<LeaderboardEntry>()
      : await db
          .prepare(
            `SELECT id, name, UPPER(TRIM(squad)) AS squad, lang, bombs_defused, wpm, accuracy, created_at
             FROM leaderboard
             WHERE lang = ?
             ORDER BY bombs_defused DESC, wpm DESC, accuracy DESC, id ASC
             LIMIT 20`,
          )
          .bind(lang)
          .all<LeaderboardEntry>();

  const squadsResult =
    lang === 'all'
      ? await db
          .prepare(
            `SELECT
               UPPER(TRIM(squad)) AS squad,
               SUM(bombs_defused) AS total_bombs_defused,
               ROUND(AVG(wpm), 1) AS avg_wpm,
               ROUND(AVG(accuracy), 1) AS avg_accuracy,
               COUNT(*) AS player_count,
               MAX(bombs_defused) AS best_bombs_defused
             FROM leaderboard
             GROUP BY UPPER(TRIM(squad))
             ORDER BY total_bombs_defused DESC, avg_wpm DESC
             LIMIT 10`,
          )
          .all<SquadStat>()
      : await db
          .prepare(
            `SELECT
               UPPER(TRIM(squad)) AS squad,
               SUM(bombs_defused) AS total_bombs_defused,
               ROUND(AVG(wpm), 1) AS avg_wpm,
               ROUND(AVG(accuracy), 1) AS avg_accuracy,
               COUNT(*) AS player_count,
               MAX(bombs_defused) AS best_bombs_defused
             FROM leaderboard
             WHERE lang = ?
             GROUP BY UPPER(TRIM(squad))
             ORDER BY total_bombs_defused DESC, avg_wpm DESC
             LIMIT 10`,
          )
          .bind(lang)
          .all<SquadStat>();

  return {
    lang,
    entries: entriesResult.results ?? [],
    top_squads: squadsResult.results ?? [],
  };
}

export async function buildLeaderboardSnapshot(db: D1Database): Promise<LeaderboardSnapshot> {
  const [bestAll, bestTh, bestEn, runsAll, runsTh, runsEn] = await Promise.all([
    queryLeaderboardView(db, 'all', true),
    queryLeaderboardView(db, 'th', true),
    queryLeaderboardView(db, 'en', true),
    queryLeaderboardView(db, 'all', false),
    queryLeaderboardView(db, 'th', false),
    queryLeaderboardView(db, 'en', false),
  ]);

  return {
    updated_at: new Date().toISOString(),
    best: { all: bestAll, th: bestTh, en: bestEn },
    allRuns: { all: runsAll, th: runsTh, en: runsEn },
  };
}
