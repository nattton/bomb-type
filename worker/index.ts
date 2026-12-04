import { Hono, type MiddlewareHandler } from 'hono';
import { deleteCookie, getCookie, setCookie } from 'hono/cookie';
import {
  createBulkPhrasesSchema,
  createPhraseSchema,
  DEFAULT_LIVE_GAME_SETTINGS,
  deleteBulkPhrasesSchema,
  leaderboardLangFilterSchema,
  liveGameSettingsSchema,
  phrasesQuerySchema,
  scoreSubmissionSchema,
  startGameSessionSchema,
  updatePhraseSchema,
  type LeaderboardEntry,
  type LiveGameSettings,
  type Phrase,
} from '../src/shared/schemas';
import {
  ADMIN_COOKIE_NAME,
  ADMIN_SESSION_TTL_SECONDS,
  getSessionSecret,
  signAdminSession,
  timingSafeEqualStrings,
  verifyAdminSession,
} from './auth';
import { LeaderboardHub } from './leaderboardHub';
import { buildLeaderboardSnapshot, queryLeaderboardView } from './leaderboardQueries';

export { LeaderboardHub };

type WorkerBindings = {
  DB: D1Database;
  LEADERBOARD_HUB: DurableObjectNamespace<LeaderboardHub>;
  ADMIN_PASSWORD?: string;
  ADMIN_SESSION_SECRET?: string;
};

async function notifyLeaderboardUpdate(env: WorkerBindings): Promise<void> {
  try {
    const snapshot = await buildLeaderboardSnapshot(env.DB);
    const stub = env.LEADERBOARD_HUB.getByName('global');
    await stub.broadcastSnapshot(snapshot);
  } catch (err) {
    console.error('Failed to broadcast leaderboard update:', err);
  }
}

const app = new Hono<{ Bindings: WorkerBindings }>();

const requireAdmin: MiddlewareHandler<{ Bindings: WorkerBindings }> = async (c, next) => {
  const configuredPassword = c.env.ADMIN_PASSWORD?.trim();
  const secret = getSessionSecret(c.env);
  if (!configuredPassword || !secret) {
    return c.json({ error: 'Admin password is not configured on the server' }, 503);
  }

  const token = getCookie(c, ADMIN_COOKIE_NAME);
  const authenticated = await verifyAdminSession(token, secret);
  if (!authenticated) {
    return c.json({ error: 'Admin authentication required' }, 401);
  }

  await next();
};

function parsePositiveInt(raw: string): number | null {
  if (!/^\d+$/.test(raw)) return null;
  const parsed = Number.parseInt(raw, 10);
  return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : null;
}

const api = new Hono<{ Bindings: WorkerBindings }>();

api.get('/health', (c) => {
  return c.json({ ok: true, service: 'bomb-type-api' });
});

api.get('/admin/me', async (c) => {
  const configured = Boolean(c.env.ADMIN_PASSWORD?.trim());
  const secret = getSessionSecret(c.env);
  if (!configured || !secret) {
    return c.json({ authenticated: false, configured: false });
  }

  const token = getCookie(c, ADMIN_COOKIE_NAME);
  const authenticated = await verifyAdminSession(token, secret);
  return c.json({ authenticated, configured: true });
});

api.post('/admin/login', async (c) => {
  const configuredPassword = c.env.ADMIN_PASSWORD?.trim();
  const secret = getSessionSecret(c.env);
  if (!configuredPassword || !secret) {
    return c.json({ error: 'Admin password is not configured on the server' }, 503);
  }

  let body: unknown;
  try {
    body = await c.req.json();
  } catch {
    return c.json({ error: 'Invalid JSON body' }, 400);
  }

  const password =
    typeof body === 'object' && body !== null && 'password' in body
      ? (body as { password?: unknown }).password
      : undefined;

  if (typeof password !== 'string' || password.length === 0) {
    return c.json({ error: 'Password is required' }, 400);
  }

  const matches = await timingSafeEqualStrings(password, configuredPassword);
  if (!matches) {
    return c.json({ error: 'Invalid admin password' }, 401);
  }

  const token = await signAdminSession(secret, ADMIN_SESSION_TTL_SECONDS);
  const isHttps = new URL(c.req.url).protocol === 'https:';

  setCookie(c, ADMIN_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: 'Lax',
    secure: isHttps,
    path: '/',
    maxAge: ADMIN_SESSION_TTL_SECONDS,
  });

  return c.json({ authenticated: true });
});

api.post('/admin/logout', (c) => {
  const isHttps = new URL(c.req.url).protocol === 'https:';
  deleteCookie(c, ADMIN_COOKIE_NAME, {
    path: '/',
    secure: isHttps,
    sameSite: 'Lax',
  });
  return c.json({ authenticated: false });
});

interface GameSessionRow {
  id: string;
  name: string;
  squad: string;
  lang: 'th' | 'en';
  started_at: number;
  initial_seconds: number;
  used: number;
}

const MAX_HUMAN_WPM = 220;
const MIN_CHARS_PER_BOMB = 10;
const COUNTDOWN_BUFFER_SECONDS = 2.5;
const SESSION_RETENTION_MS = 2 * 60 * 60 * 1000; // 2 hours
const PHRASES_CACHE_TTL_SECONDS = 300; // 5 minutes
const SETTINGS_CACHE_TTL_SECONDS = 60; // 1 minute

function makeCacheKey(origin: string, pathAndQuery: string): Request {
  return new Request(`${origin}${pathAndQuery}`, { method: 'GET' });
}

async function readEdgeCache(cacheKey: Request): Promise<Response | undefined> {
  try {
    return await caches.default.match(cacheKey);
  } catch {
    return undefined;
  }
}

type WaitUntilContext = {
  waitUntil(promise: Promise<unknown>): void;
};

function writeEdgeCache(
  ctx: WaitUntilContext,
  cacheKey: Request,
  payload: unknown,
  ttlSeconds: number,
): Response {
  const response = new Response(JSON.stringify(payload), {
    status: 200,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': `public, max-age=${ttlSeconds}, s-maxage=${ttlSeconds}`,
    },
  });

  try {
    ctx.waitUntil(caches.default.put(cacheKey, response.clone()).catch(() => undefined));
  } catch {
    // Ignore cache put errors in environments without Cache API
  }

  return response;
}

function purgePhrasesCache(ctx: WaitUntilContext, requestUrl: string): void {
  try {
    const origin = new URL(requestUrl).origin;
    const keys = [
      '/api/phrases',
      '/api/phrases?lang=all',
      '/api/phrases?lang=th',
      '/api/phrases?lang=en',
    ];
    ctx.waitUntil(
      Promise.all(keys.map((k) => caches.default.delete(makeCacheKey(origin, k)))).catch(
        () => undefined,
      ),
    );
  } catch {
    // Ignore
  }
}

function purgeSettingsCache(ctx: WaitUntilContext, requestUrl: string): void {
  try {
    const origin = new URL(requestUrl).origin;
    ctx.waitUntil(
      caches.default.delete(makeCacheKey(origin, '/api/settings')).catch(() => undefined),
    );
  } catch {
    // Ignore
  }
}

async function loadLiveSettings(db: D1Database): Promise<LiveGameSettings> {
  try {
    const row = await db
      .prepare('SELECT value FROM settings WHERE key = ?')
      .bind('game')
      .first<{ value: string }>();

    if (!row?.value) return DEFAULT_LIVE_GAME_SETTINGS;

    const parsed = liveGameSettingsSchema.safeParse({
      ...DEFAULT_LIVE_GAME_SETTINGS,
      ...(JSON.parse(row.value) as Partial<LiveGameSettings>),
    });
    return parsed.success ? parsed.data : DEFAULT_LIVE_GAME_SETTINGS;
  } catch {
    return DEFAULT_LIVE_GAME_SETTINGS;
  }
}

function computeMaxPossibleBonuses(bombsDefused: number, settings: LiveGameSettings): number {
  let bonus = 0;
  for (let bomb = 1; bomb <= bombsDefused; bomb += 1) {
    if (bomb <= settings.easy_max_bomb) {
      bonus += settings.easy_bonus_seconds;
    } else if (bomb <= settings.medium_max_bomb) {
      bonus += settings.medium_bonus_seconds;
    } else {
      bonus += settings.boss_bonus_seconds;
    }
    if (bomb >= settings.streak_threshold) {
      bonus += settings.streak_bonus_seconds;
    }
  }
  return bonus;
}

async function isAdminRequest(env: WorkerBindings, token: string | undefined): Promise<boolean> {
  const configuredPassword = env.ADMIN_PASSWORD?.trim();
  const secret = getSessionSecret(env);
  if (!configuredPassword || !secret) return false;
  return verifyAdminSession(token, secret);
}

api.get('/settings', async (c) => {
  const bypassCache = c.req.query('nocache') === '1';
  const origin = new URL(c.req.url).origin;
  const cacheKey = makeCacheKey(origin, '/api/settings');

  if (!bypassCache) {
    const cached = await readEdgeCache(cacheKey);
    if (cached) return cached;
  }

  const settings = await loadLiveSettings(c.env.DB);
  const payload = { settings };

  if (bypassCache) {
    return c.json(payload, 200, { 'Cache-Control': 'no-store' });
  }

  return writeEdgeCache(c.executionCtx, cacheKey, payload, SETTINGS_CACHE_TTL_SECONDS);
});

api.post('/game/start', async (c) => {
  let body: unknown;
  try {
    body = await c.req.json();
  } catch {
    return c.json({ error: 'Invalid JSON body' }, 400);
  }

  const parsed = startGameSessionSchema.safeParse(body);
  if (!parsed.success) {
    return c.json(
      {
        error: 'Invalid player info',
        issues: parsed.error.issues,
      },
      400,
    );
  }

  const settings = await loadLiveSettings(c.env.DB);
  const sessionId = crypto.randomUUID();
  const startedAt = Date.now();
  const { name, squad, lang } = parsed.data;

  await c.env.DB.prepare(
    `INSERT INTO game_sessions (id, name, squad, lang, started_at, initial_seconds, used)
     VALUES (?, ?, ?, ?, ?, ?, 0)`,
  )
    .bind(sessionId, name, squad, lang, startedAt, settings.initial_seconds)
    .run();

  // Best-effort sampled cleanup of old sessions (~5% of game starts to reduce D1 writes)
  if (Math.random() < 0.05) {
    c.executionCtx.waitUntil(
      c.env.DB.prepare('DELETE FROM game_sessions WHERE started_at < ?')
        .bind(startedAt - SESSION_RETENTION_MS)
        .run()
        .catch(() => undefined),
    );
  }

  return c.json({ session_id: sessionId, started_at: startedAt }, 201);
});

api.put('/settings', requireAdmin, async (c) => {
  let body: unknown;
  try {
    body = await c.req.json();
  } catch {
    return c.json({ error: 'Invalid JSON body' }, 400);
  }

  const parsed = liveGameSettingsSchema.safeParse(body);
  if (!parsed.success) {
    return c.json(
      {
        error: 'Invalid settings values',
        issues: parsed.error.issues,
      },
      400,
    );
  }

  if (parsed.data.medium_max_bomb <= parsed.data.easy_max_bomb) {
    return c.json({ error: 'Medium max bomb must be greater than Easy max bomb' }, 400);
  }

  await c.env.DB.prepare(
    `INSERT INTO settings (key, value, updated_at)
     VALUES ('game', ?, datetime('now'))
     ON CONFLICT(key) DO UPDATE SET
       value = excluded.value,
       updated_at = excluded.updated_at`,
  )
    .bind(JSON.stringify(parsed.data))
    .run();

  purgeSettingsCache(c.executionCtx, c.req.url);

  return c.json({ settings: parsed.data });
});

api.get('/leaderboard/ws', async (c) => {
  const upgradeHeader = c.req.header('Upgrade');
  if (!upgradeHeader || upgradeHeader.toLowerCase() !== 'websocket') {
    return c.json({ error: 'Expected WebSocket Upgrade header' }, 426);
  }

  const stub = c.env.LEADERBOARD_HUB.getByName('global');
  return stub.fetch(c.req.raw);
});

api.get('/leaderboard', async (c) => {
  const parsedLang = leaderboardLangFilterSchema.safeParse(c.req.query('lang') ?? 'all');
  if (!parsedLang.success) {
    return c.json({ error: 'Invalid lang filter. Expected all, th, or en.' }, 400);
  }

  const lang = parsedLang.data;
  const bestOnly = c.req.query('best') === 'true';
  const result = await queryLeaderboardView(c.env.DB, lang, bestOnly);
  return c.json(result);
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

  const {
    session_id,
    name,
    squad,
    lang,
    bombs_defused,
    wpm,
    accuracy,
    correct_chars,
    total_keystrokes,
  } = parsed.data;

  const isAdminSync = await isAdminRequest(c.env, getCookie(c, ADMIN_COOKIE_NAME));
  let verifiedWpm = wpm;
  let verifiedAccuracy = accuracy;

  if (!isAdminSync) {
    if (!session_id) {
      return c.json({ error: 'Missing game session token. Start a game normally to submit.' }, 403);
    }

    const session = await c.env.DB.prepare(
      'SELECT id, name, squad, lang, started_at, initial_seconds, used FROM game_sessions WHERE id = ?',
    )
      .bind(session_id)
      .first<GameSessionRow>();

    if (!session) {
      return c.json({ error: 'Invalid or expired game session.' }, 403);
    }

    if (session.used === 1) {
      return c.json({ error: 'This game session has already been submitted.' }, 409);
    }

    if (session.name !== name || session.squad !== squad || session.lang !== lang) {
      return c.json({ error: 'Player info does not match the active game session.' }, 403);
    }

    // Atomically mark session as consumed to prevent replay attacks
    const consumeResult = await c.env.DB.prepare(
      'UPDATE game_sessions SET used = 1 WHERE id = ? AND used = 0',
    )
      .bind(session_id)
      .run();

    if (!consumeResult.meta.changes) {
      return c.json({ error: 'This game session has already been submitted.' }, 409);
    }

    // Server-side physics & timing checks
    const settings = await loadLiveSettings(c.env.DB);
    const serverElapsedSec = (Date.now() - session.started_at) / 1000;
    const minPossibleSec = Math.max(4, session.initial_seconds - 1.5);
    const maxPossibleSec =
      session.initial_seconds +
      computeMaxPossibleBonuses(bombs_defused, settings) +
      COUNTDOWN_BUFFER_SECONDS +
      18;

    if (serverElapsedSec < minPossibleSec) {
      return c.json({ error: 'Run completed too quickly to be valid.' }, 422);
    }

    if (serverElapsedSec > maxPossibleSec) {
      return c.json({ error: 'Game session timed out or exceeded maximum duration.' }, 422);
    }

    if (bombs_defused > 0 && correct_chars !== undefined) {
      if (correct_chars < bombs_defused * MIN_CHARS_PER_BOMB) {
        return c.json({ error: 'Character count does not match bombs defused.' }, 422);
      }
    }

    if (correct_chars !== undefined) {
      if (total_keystrokes !== undefined && correct_chars > total_keystrokes) {
        return c.json({ error: 'Invalid keystroke telemetry.' }, 422);
      }

      const typingSec = Math.max(serverElapsedSec - COUNTDOWN_BUFFER_SECONDS, 1);
      const serverWpm =
        correct_chars > 0 ? Math.round((correct_chars / 5 / (typingSec / 60)) * 10) / 10 : 0;

      if (serverWpm > MAX_HUMAN_WPM || wpm > MAX_HUMAN_WPM) {
        return c.json({ error: 'Typing speed exceeded human verification limit.' }, 422);
      }

      verifiedWpm = serverWpm;
      if (total_keystrokes !== undefined) {
        verifiedAccuracy =
          total_keystrokes === 0
            ? 0
            : Math.min(100, Math.round((correct_chars / total_keystrokes) * 1000) / 10);
      }
    } else if (wpm > MAX_HUMAN_WPM) {
      return c.json({ error: 'Typing speed exceeded human verification limit.' }, 422);
    }
  }

  const inserted = await c.env.DB.prepare(
    `INSERT INTO leaderboard (name, squad, lang, bombs_defused, wpm, accuracy)
     VALUES (?, ?, ?, ?, ?, ?)
     RETURNING id, name, squad, lang, bombs_defused, wpm, accuracy, created_at`,
  )
    .bind(name, squad, lang, bombs_defused, verifiedWpm, verifiedAccuracy)
    .first<LeaderboardEntry>();

  if (!inserted) {
    return c.json({ error: 'Failed to save leaderboard entry' }, 500);
  }

  const [overallAhead, totalRow, langAhead, langTotalRow, snapshot] = await Promise.all([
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
    buildLeaderboardSnapshot(c.env.DB),
  ]);

  // Broadcast the already-computed snapshot to all connected /leaderboard WebSockets
  c.executionCtx.waitUntil(
    c.env.LEADERBOARD_HUB.getByName('global')
      .broadcastSnapshot(snapshot)
      .catch((err) => console.error('Failed to broadcast leaderboard update:', err)),
  );

  return c.json(
    {
      entry: inserted,
      rank: {
        overall: (overallAhead?.count ?? 0) + 1,
        total: totalRow?.count ?? 1,
        lang: (langAhead?.count ?? 0) + 1,
        lang_total: langTotalRow?.count ?? 1,
      },
      top5: snapshot.allRuns[inserted.lang].entries.slice(0, 5),
    },
    201,
  );
});

api.delete('/leaderboard/:id', requireAdmin, async (c) => {
  const id = parsePositiveInt(c.req.param('id'));
  if (id === null) {
    return c.json({ error: 'Invalid leaderboard entry id' }, 400);
  }

  const result = await c.env.DB.prepare('DELETE FROM leaderboard WHERE id = ?').bind(id).run();

  if (!result.meta.changes) {
    return c.json({ error: 'Leaderboard entry not found' }, 404);
  }

  c.executionCtx.waitUntil(notifyLeaderboardUpdate(c.env));

  return c.json({ deleted: true, id });
});

api.delete('/leaderboard', requireAdmin, async (c) => {
  const result = await c.env.DB.prepare('DELETE FROM leaderboard').run();
  c.executionCtx.waitUntil(notifyLeaderboardUpdate(c.env));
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

  const bypassCache = c.req.query('nocache') === '1';
  const isCacheable = !bypassCache && parsed.data.tier === undefined;
  const origin = new URL(c.req.url).origin;
  const cachePath =
    parsed.data.lang && parsed.data.lang !== 'all'
      ? `/api/phrases?lang=${parsed.data.lang}`
      : '/api/phrases';
  const cacheKey = makeCacheKey(origin, cachePath);

  if (isCacheable) {
    const cached = await readEdgeCache(cacheKey);
    if (cached) return cached;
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

  const payload = { phrases: result.results ?? [] };

  if (isCacheable) {
    return writeEdgeCache(c.executionCtx, cacheKey, payload, PHRASES_CACHE_TTL_SECONDS);
  }

  return c.json(payload, 200, { 'Cache-Control': 'no-store' });
});

api.post('/phrases', requireAdmin, async (c) => {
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

  const duplicate = await c.env.DB.prepare(
    'SELECT id FROM phrases WHERE lang = ? AND LOWER(TRIM(text)) = LOWER(TRIM(?)) LIMIT 1',
  )
    .bind(lang, text)
    .first<{ id: number }>();

  if (duplicate) {
    return c.json({ error: 'This phrase already exists for the selected language.' }, 409);
  }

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

  purgePhrasesCache(c.executionCtx, c.req.url);

  return c.json({ phrase: inserted }, 201);
});

api.post('/phrases/bulk', requireAdmin, async (c) => {
  let body: unknown;
  try {
    body = await c.req.json();
  } catch {
    return c.json({ error: 'Invalid JSON body' }, 400);
  }

  const parsed = createBulkPhrasesSchema.safeParse(body);
  if (!parsed.success) {
    return c.json(
      {
        error: 'Validation failed',
        issues: parsed.error.issues,
      },
      400,
    );
  }

  const { lang, tier, texts } = parsed.data;

  const existingRows = await c.env.DB.prepare('SELECT text FROM phrases WHERE lang = ?')
    .bind(lang)
    .all<{ text: string }>();

  const existingSet = new Set(
    (existingRows.results ?? []).map((row) => row.text.trim().toLowerCase()),
  );

  const uniqueNewTexts: string[] = [];
  let skipped = 0;

  for (const rawText of texts) {
    const normalized = rawText.trim().toLowerCase();
    if (existingSet.has(normalized)) {
      skipped += 1;
    } else {
      existingSet.add(normalized);
      uniqueNewTexts.push(rawText.trim());
    }
  }

  if (uniqueNewTexts.length > 0) {
    const statements = uniqueNewTexts.map((item) =>
      c.env.DB.prepare('INSERT INTO phrases (lang, tier, text) VALUES (?, ?, ?)').bind(
        lang,
        tier,
        item,
      ),
    );
    await c.env.DB.batch(statements);
    purgePhrasesCache(c.executionCtx, c.req.url);
  }

  return c.json({ inserted: uniqueNewTexts.length, skipped }, 201);
});

api.post('/phrases/bulk-delete', requireAdmin, async (c) => {
  let body: unknown;
  try {
    body = await c.req.json();
  } catch {
    return c.json({ error: 'Invalid JSON body' }, 400);
  }

  const parsed = deleteBulkPhrasesSchema.safeParse(body);
  if (!parsed.success) {
    return c.json(
      {
        error: 'Validation failed',
        issues: parsed.error.issues,
      },
      400,
    );
  }

  const statements = parsed.data.ids.map((id) =>
    c.env.DB.prepare('DELETE FROM phrases WHERE id = ?').bind(id),
  );
  const results = await c.env.DB.batch(statements);
  const deleted = results.reduce((sum, res) => sum + (res.meta.changes ?? 0), 0);

  if (deleted > 0) {
    purgePhrasesCache(c.executionCtx, c.req.url);
  }

  return c.json({ deleted });
});

api.put('/phrases/:id', requireAdmin, async (c) => {
  const id = parsePositiveInt(c.req.param('id'));
  if (id === null) {
    return c.json({ error: 'Invalid phrase id' }, 400);
  }

  let body: unknown;
  try {
    body = await c.req.json();
  } catch {
    return c.json({ error: 'Invalid JSON body' }, 400);
  }

  const parsed = updatePhraseSchema.safeParse(body);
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

  const duplicate = await c.env.DB.prepare(
    'SELECT id FROM phrases WHERE lang = ? AND LOWER(TRIM(text)) = LOWER(TRIM(?)) AND id != ? LIMIT 1',
  )
    .bind(lang, text, id)
    .first<{ id: number }>();

  if (duplicate) {
    return c.json({ error: 'Another phrase with the same text already exists.' }, 409);
  }

  const updated = await c.env.DB.prepare(
    `UPDATE phrases
     SET lang = ?, tier = ?, text = ?
     WHERE id = ?
     RETURNING id, lang, tier, text`,
  )
    .bind(lang, tier, text, id)
    .first<Phrase>();

  if (!updated) {
    return c.json({ error: 'Phrase not found' }, 404);
  }

  purgePhrasesCache(c.executionCtx, c.req.url);

  return c.json({ phrase: updated });
});

api.delete('/phrases/:id', requireAdmin, async (c) => {
  const id = parsePositiveInt(c.req.param('id'));
  if (id === null) {
    return c.json({ error: 'Invalid phrase id' }, 400);
  }

  const result = await c.env.DB.prepare('DELETE FROM phrases WHERE id = ?').bind(id).run();

  if (!result.meta.changes) {
    return c.json({ error: 'Phrase not found' }, 404);
  }

  purgePhrasesCache(c.executionCtx, c.req.url);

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
