import { Hono } from 'hono';
import {
  createPhraseSchema,
  leaderboardLangFilterSchema,
  phrasesQuerySchema,
  scoreSubmissionSchema,
  type LeaderboardEntry,
  type Phrase,
  type SquadStat,
} from '../src/shared/schemas';

type WorkerBindings = {
  DB: D1Database;
};

const app = new Hono<{ Bindings: WorkerBindings }>();

function parsePositiveInt(raw: string): number | null {
  if (!/^\d+$/.test(raw)) return null;
  const parsed = Number.parseInt(raw, 10);
  return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : null;
}

const api = new Hono<{ Bindings: WorkerBindings }>();

api.get('/health', (c) => {
  return c.json({ ok: true, service: 'bomb-type-api' });
});

api.get('/leaderboard', async (c) => {
  const parsedLang = leaderboardLangFilterSchema.safeParse(c.req.query('lang') ?? 'all');
  if (!parsedLang.success) {
    return c.json({ error: 'Invalid lang filter. Expected all, th, or en.' }, 400);
  }

  const lang = parsedLang.data;
  const db = c.env.DB;

  const entriesResult =
    lang === 'all'
      ? await db
          .prepare(
            `SELECT id, name, squad, lang, bombs_defused, wpm, accuracy, created_at
             FROM leaderboard
             ORDER BY bombs_defused DESC, wpm DESC, accuracy DESC, id ASC
             LIMIT 20`,
          )
          .all<LeaderboardEntry>()
      : await db
          .prepare(
            `SELECT id, name, squad, lang, bombs_defused, wpm, accuracy, created_at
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
               squad,
               SUM(bombs_defused) AS total_bombs_defused,
               ROUND(AVG(wpm), 1) AS avg_wpm,
               ROUND(AVG(accuracy), 1) AS avg_accuracy,
               COUNT(*) AS player_count,
               MAX(bombs_defused) AS best_bombs_defused
             FROM leaderboard
             GROUP BY squad
             ORDER BY total_bombs_defused DESC, avg_wpm DESC
             LIMIT 10`,
          )
          .all<SquadStat>()
      : await db
          .prepare(
            `SELECT
               squad,
               SUM(bombs_defused) AS total_bombs_defused,
               ROUND(AVG(wpm), 1) AS avg_wpm,
               ROUND(AVG(accuracy), 1) AS avg_accuracy,
               COUNT(*) AS player_count,
               MAX(bombs_defused) AS best_bombs_defused
             FROM leaderboard
             WHERE lang = ?
             GROUP BY squad
             ORDER BY total_bombs_defused DESC, avg_wpm DESC
             LIMIT 10`,
          )
          .bind(lang)
          .all<SquadStat>();

  return c.json({
    lang,
    entries: entriesResult.results ?? [],
    top_squads: squadsResult.results ?? [],
  });
});

api.post('/leaderboard', async (c) => {
  let body: unknown;
  try {
    body = await c.req.json();
  } catch {
    return c.json({ error: 'Invalid JSON body' }, 400);
  }

  const parsed = scoreSubmissionSchema.safeParse(body);
  if (!parsed.success) {
    return c.json(
      {
        error: 'Validation failed',
        issues: parsed.error.issues,
      },
      400,
    );
  }

  const { name, squad, lang, bombs_defused, wpm, accuracy } = parsed.data;

  const inserted = await c.env.DB.prepare(
    `INSERT INTO leaderboard (name, squad, lang, bombs_defused, wpm, accuracy)
     VALUES (?, ?, ?, ?, ?, ?)
     RETURNING id, name, squad, lang, bombs_defused, wpm, accuracy, created_at`,
  )
    .bind(name, squad, lang, bombs_defused, wpm, accuracy)
    .first<LeaderboardEntry>();

  if (!inserted) {
    return c.json({ error: 'Failed to save leaderboard entry' }, 500);
  }

  const [overallAhead, totalRow, langAhead, langTotalRow] = await Promise.all([
    c.env.DB.prepare(
      `SELECT COUNT(*) AS count
       FROM leaderboard
       WHERE bombs_defused > ?
          OR (bombs_defused = ? AND wpm > ?)
          OR (bombs_defused = ? AND wpm = ? AND accuracy > ?)
          OR (bombs_defused = ? AND wpm = ? AND accuracy = ? AND id < ?)`,
    )
      .bind(
        inserted.bombs_defused,
        inserted.bombs_defused,
        inserted.wpm,
        inserted.bombs_defused,
        inserted.wpm,
        inserted.accuracy,
        inserted.bombs_defused,
        inserted.wpm,
        inserted.accuracy,
        inserted.id,
      )
      .first<{ count: number }>(),
    c.env.DB.prepare('SELECT COUNT(*) AS count FROM leaderboard').first<{ count: number }>(),
    c.env.DB.prepare(
      `SELECT COUNT(*) AS count
       FROM leaderboard
       WHERE lang = ?
         AND (
           bombs_defused > ?
           OR (bombs_defused = ? AND wpm > ?)
           OR (bombs_defused = ? AND wpm = ? AND accuracy > ?)
           OR (bombs_defused = ? AND wpm = ? AND accuracy = ? AND id < ?)
         )`,
    )
      .bind(
        inserted.lang,
        inserted.bombs_defused,
        inserted.bombs_defused,
        inserted.wpm,
        inserted.bombs_defused,
        inserted.wpm,
        inserted.accuracy,
        inserted.bombs_defused,
        inserted.wpm,
        inserted.accuracy,
        inserted.id,
      )
      .first<{ count: number }>(),
    c.env.DB.prepare('SELECT COUNT(*) AS count FROM leaderboard WHERE lang = ?')
      .bind(inserted.lang)
      .first<{ count: number }>(),
  ]);

  return c.json(
    {
      entry: inserted,
      rank: {
        overall: (overallAhead?.count ?? 0) + 1,
        total: totalRow?.count ?? 1,
        lang: (langAhead?.count ?? 0) + 1,
        lang_total: langTotalRow?.count ?? 1,
      },
    },
    201,
  );
});

api.delete('/leaderboard/:id', async (c) => {
  const id = parsePositiveInt(c.req.param('id'));
  if (id === null) {
    return c.json({ error: 'Invalid leaderboard entry id' }, 400);
  }

  const result = await c.env.DB.prepare('DELETE FROM leaderboard WHERE id = ?').bind(id).run();

  if (!result.meta.changes) {
    return c.json({ error: 'Leaderboard entry not found' }, 404);
  }

  return c.json({ deleted: true, id });
});

api.delete('/leaderboard', async (c) => {
  const result = await c.env.DB.prepare('DELETE FROM leaderboard').run();
  return c.json({
    deleted: true,
    count: result.meta.changes ?? 0,
  });
});

api.get('/phrases', async (c) => {
  const parsed = phrasesQuerySchema.safeParse({
    lang: c.req.query('lang'),
    tier: c.req.query('tier'),
  });

  if (!parsed.success) {
    return c.json(
      {
        error: 'Invalid query parameters',
        issues: parsed.error.issues,
      },
      400,
    );
  }

  const conditions: string[] = [];
  const params: Array<string | number> = [];

  if (parsed.data.lang && parsed.data.lang !== 'all') {
    conditions.push('lang = ?');
    params.push(parsed.data.lang);
  }

  if (parsed.data.tier !== undefined) {
    conditions.push('tier = ?');
    params.push(parsed.data.tier);
  }

  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
  const stmt = c.env.DB.prepare(
    `SELECT id, lang, tier, text
     FROM phrases
     ${whereClause}
     ORDER BY lang ASC, tier ASC, id ASC`,
  );

  const result =
    params.length > 0 ? await stmt.bind(...params).all<Phrase>() : await stmt.all<Phrase>();

  return c.json({ phrases: result.results ?? [] });
});

api.post('/phrases', async (c) => {
  let body: unknown;
  try {
    body = await c.req.json();
  } catch {
    return c.json({ error: 'Invalid JSON body' }, 400);
  }

  const parsed = createPhraseSchema.safeParse(body);
  if (!parsed.success) {
    return c.json(
      {
        error: 'Validation failed',
        issues: parsed.error.issues,
      },
      400,
    );
  }

  const { lang, tier, text } = parsed.data;

  const inserted = await c.env.DB.prepare(
    `INSERT INTO phrases (lang, tier, text)
     VALUES (?, ?, ?)
     RETURNING id, lang, tier, text`,
  )
    .bind(lang, tier, text)
    .first<Phrase>();

  if (!inserted) {
    return c.json({ error: 'Failed to create phrase' }, 500);
  }

  return c.json({ phrase: inserted }, 201);
});

api.delete('/phrases/:id', async (c) => {
  const id = parsePositiveInt(c.req.param('id'));
  if (id === null) {
    return c.json({ error: 'Invalid phrase id' }, 400);
  }

  const result = await c.env.DB.prepare('DELETE FROM phrases WHERE id = ?').bind(id).run();

  if (!result.meta.changes) {
    return c.json({ error: 'Phrase not found' }, 404);
  }

  return c.json({ deleted: true, id });
});

api.all('*', (c) => {
  return c.json({ error: 'API endpoint not found' }, 404);
});

app.route('/api', api);

app.onError((err, c) => {
  console.error('Worker API error:', err);
  return c.json({ error: 'Internal server error' }, 500);
});

export default app;
