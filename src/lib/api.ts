import type {
  CreateBulkPhrasesInput,
  CreatePhraseInput,
  DeleteBulkPhrasesInput,
  LeaderboardEntry,
  LeaderboardLangFilter,
  LeaderboardResponse,
  LiveGameSettings,
  Phrase,
  ScoreSubmission,
  StartGameSessionInput,
  UpdatePhraseInput,
} from '../shared/schemas';

export class ApiError extends Error {
  public readonly status: number;

  constructor(message: string, status: number) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
  }
}

async function requestJson<T>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, {
    credentials: 'same-origin',
    headers: {
      'Content-Type': 'application/json',
      ...init?.headers,
    },
    ...init,
  });

  const data = (await response.json().catch(() => null)) as (T & { error?: string }) | null;

  if (!response.ok) {
    throw new ApiError(
      data?.error ?? `Request failed with status ${response.status}`,
      response.status,
    );
  }

  return data as T;
}

export interface AdminSession {
  authenticated: boolean;
  configured: boolean;
}

export function fetchAdminSession() {
  return requestJson<AdminSession>('/api/admin/me');
}

export function adminLogin(password: string) {
  return requestJson<{ authenticated: boolean }>('/api/admin/login', {
    method: 'POST',
    body: JSON.stringify({ password }),
  });
}

export function adminLogout() {
  return requestJson<{ authenticated: boolean }>('/api/admin/logout', {
    method: 'POST',
  });
}

export function fetchGameSettings(noCache = false) {
  const url = noCache ? '/api/settings?nocache=1' : '/api/settings';
  return requestJson<{ settings: LiveGameSettings }>(
    url,
    noCache ? { cache: 'no-store' } : undefined,
  );
}

export function updateGameSettings(payload: LiveGameSettings) {
  return requestJson<{ settings: LiveGameSettings }>('/api/settings', {
    method: 'PUT',
    body: JSON.stringify(payload),
  });
}

export function startGameSession(payload: StartGameSessionInput) {
  return requestJson<{ session_id: string; started_at: number }>('/api/game/start', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function fetchLeaderboard(lang: LeaderboardLangFilter = 'all', bestOnly = false) {
  const params = new URLSearchParams({ lang });
  if (bestOnly) {
    params.set('best', 'true');
  }
  return requestJson<LeaderboardResponse>(`/api/leaderboard?${params.toString()}`);
}

export interface ScoreRank {
  overall: number;
  total: number;
  lang: number;
  lang_total: number;
}

export function submitScore(payload: ScoreSubmission) {
  return requestJson<{ entry: LeaderboardEntry; rank?: ScoreRank; top5?: LeaderboardEntry[] }>(
    '/api/leaderboard',
    {
      method: 'POST',
      body: JSON.stringify(payload),
    },
  );
}

export function deleteLeaderboardEntry(id: number) {
  return requestJson<{ deleted: boolean; id: number }>(`/api/leaderboard/${id}`, {
    method: 'DELETE',
  });
}

export function clearLeaderboard() {
  return requestJson<{ deleted: boolean; count: number }>('/api/leaderboard', {
    method: 'DELETE',
  });
}

export function fetchPhrases(filters?: {
  lang?: LeaderboardLangFilter;
  tier?: number;
  noCache?: boolean;
}) {
  const params = new URLSearchParams();
  if (filters?.lang) params.set('lang', filters.lang);
  if (filters?.tier !== undefined) params.set('tier', String(filters.tier));
  if (filters?.noCache) params.set('nocache', '1');
  const query = params.toString();
  return requestJson<{ phrases: Phrase[] }>(
    query ? `/api/phrases?${query}` : '/api/phrases',
    filters?.noCache ? { cache: 'no-store' } : undefined,
  );
}

export function createPhrase(payload: CreatePhraseInput) {
  return requestJson<{ phrase: Phrase }>('/api/phrases', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function updatePhrase(id: number, payload: UpdatePhraseInput) {
  return requestJson<{ phrase: Phrase }>(`/api/phrases/${id}`, {
    method: 'PUT',
    body: JSON.stringify(payload),
  });
}

export function createBulkPhrases(payload: CreateBulkPhrasesInput) {
  return requestJson<{ inserted: number; skipped: number }>('/api/phrases/bulk', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function deleteBulkPhrases(payload: DeleteBulkPhrasesInput) {
  return requestJson<{ deleted: number }>('/api/phrases/bulk-delete', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function deletePhrase(id: number) {
  return requestJson<{ deleted: boolean; id: number }>(`/api/phrases/${id}`, {
    method: 'DELETE',
  });
}
