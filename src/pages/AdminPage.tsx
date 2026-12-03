import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  CheckCircle2,
  CloudUpload,
  Download,
  Lock,
  LogOut,
  Plus,
  Save,
  ShieldAlert,
  SlidersHorizontal,
  Trash2,
} from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import { DEFAULT_PHRASES, numericTierToPhraseTier } from '../data/defaultPhrases';
import {
  adminLogin,
  adminLogout,
  ApiError,
  clearLeaderboard,
  createPhrase,
  deleteLeaderboardEntry,
  deletePhrase,
  fetchAdminSession,
  fetchGameSettings,
  fetchLeaderboard,
  fetchPhrases,
  submitScore,
  updateGameSettings,
} from '../lib/api';
import { getOfflineScores, setOfflineScores } from '../lib/offlineCache';
import {
  createPhraseSchema,
  DEFAULT_LIVE_GAME_SETTINGS,
  liveGameSettingsSchema,
  type Lang,
  type LeaderboardEntry,
  type LeaderboardLangFilter,
  type LiveGameSettings,
} from '../shared/schemas';

function escapeCsvCell(value: string | number): string {
  const str = String(value);
  if (/[",\n\r]/.test(str)) {
    return `"${str.replaceAll('"', '""')}"`;
  }
  return str;
}

function exportLeaderboardCsv(entries: LeaderboardEntry[]): void {
  const headers = [
    'Rank',
    'Name',
    'Squad',
    'Language',
    'Bombs Defused',
    'WPM',
    'Accuracy (%)',
    'Created At',
  ];

  const rows = entries.map((entry, idx) => [
    idx + 1,
    entry.name,
    entry.squad,
    entry.lang.toUpperCase(),
    entry.bombs_defused,
    entry.wpm.toFixed(1),
    entry.accuracy.toFixed(1),
    entry.created_at,
  ]);

  const csvBody = [headers, ...rows].map((row) => row.map(escapeCsvCell).join(',')).join('\r\n');

  // Prepend UTF-8 BOM (\uFEFF) so Thai characters render properly in Excel
  const blob = new Blob([`\uFEFF${csvBody}`], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  const timestamp = new Date().toISOString().slice(0, 10);
  link.href = url;
  link.download = `bomb-type-leaderboard-${timestamp}.csv`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

const BUILTIN_TH_COUNT =
  DEFAULT_PHRASES.th.EASY.length +
  DEFAULT_PHRASES.th.MEDIUM.length +
  DEFAULT_PHRASES.th.BOSS.length;

const BUILTIN_EN_COUNT =
  DEFAULT_PHRASES.en.EASY.length +
  DEFAULT_PHRASES.en.MEDIUM.length +
  DEFAULT_PHRASES.en.BOSS.length;

const SETTINGS_PRESETS: Array<{ label: string; values: LiveGameSettings }> = [
  {
    label: 'Office Booth (25s · Recommended)',
    values: DEFAULT_LIVE_GAME_SETTINGS,
  },
  {
    label: 'Fast Queue (20s)',
    values: {
      ...DEFAULT_LIVE_GAME_SETTINGS,
      initial_seconds: 20,
      easy_bonus_seconds: 4,
      medium_bonus_seconds: 7,
      boss_bonus_seconds: 10,
      streak_bonus_seconds: 1,
    },
  },
  {
    label: 'Sudden Death Finals (15s)',
    values: {
      ...DEFAULT_LIVE_GAME_SETTINGS,
      initial_seconds: 15,
      danger_threshold_seconds: 5,
      easy_max_bomb: 2,
      easy_bonus_seconds: 3,
      medium_max_bomb: 5,
      medium_bonus_seconds: 5,
      boss_bonus_seconds: 7,
      streak_bonus_seconds: 1,
    },
  },
];

export function AdminPage() {
  const queryClient = useQueryClient();
  const [password, setPassword] = useState('');
  const [loginError, setLoginError] = useState<string | null>(null);
  const [phraseFilter, setPhraseFilter] = useState<LeaderboardLangFilter>('all');
  const [lang, setLang] = useState<Lang>('th');
  const [tier, setTier] = useState<number>(1);
  const [text, setText] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [offlineCount, setOfflineCount] = useState(() => getOfflineScores().length);
  const [syncMessage, setSyncMessage] = useState<string | null>(null);
  const [settingsDraft, setSettingsDraft] = useState<LiveGameSettings>(DEFAULT_LIVE_GAME_SETTINGS);
  const [settingsStatus, setSettingsStatus] = useState<string | null>(null);
  const [settingsError, setSettingsError] = useState<string | null>(null);

  const sessionQuery = useQuery({
    queryKey: ['admin', 'me'],
    queryFn: fetchAdminSession,
    retry: false,
  });

  const isAuthenticated = sessionQuery.data?.authenticated === true;

  const loginMutation = useMutation({
    mutationFn: adminLogin,
    onSuccess: () => {
      setPassword('');
      setLoginError(null);
      queryClient.invalidateQueries({ queryKey: ['admin', 'me'] });
    },
    onError: (err: Error) => {
      setLoginError(err.message);
    },
  });

  const logoutMutation = useMutation({
    mutationFn: adminLogout,
    onSuccess: () => {
      queryClient.setQueryData(['admin', 'me'], { authenticated: false, configured: true });
    },
  });

  const handleAuthError = (err: Error) => {
    if (err instanceof ApiError && err.status === 401) {
      queryClient.invalidateQueries({ queryKey: ['admin', 'me'] });
    }
  };

  const phrasesQuery = useQuery({
    queryKey: ['phrases', phraseFilter],
    queryFn: () => fetchPhrases(phraseFilter === 'all' ? undefined : { lang: phraseFilter }),
    enabled: isAuthenticated,
  });

  const leaderboardQuery = useQuery({
    queryKey: ['leaderboard', 'all'],
    queryFn: () => fetchLeaderboard('all'),
    enabled: isAuthenticated,
  });

  const settingsQuery = useQuery({
    queryKey: ['settings'],
    queryFn: fetchGameSettings,
    enabled: isAuthenticated,
  });

  useEffect(() => {
    if (settingsQuery.data?.settings) {
      setSettingsDraft(settingsQuery.data.settings);
    }
  }, [settingsQuery.data]);

  const saveSettingsMutation = useMutation({
    mutationFn: updateGameSettings,
    onSuccess: (data) => {
      setSettingsDraft(data.settings);
      setSettingsError(null);
      setSettingsStatus('Live settings saved to D1.');
      queryClient.setQueryData(['settings'], data);
    },
    onError: (err: Error) => {
      handleAuthError(err);
      setSettingsStatus(null);
      setSettingsError(err.message);
    },
  });

  const addPhraseMutation = useMutation({
    mutationFn: createPhrase,
    onSuccess: () => {
      setText('');
      setFormError(null);
      queryClient.invalidateQueries({ queryKey: ['phrases'] });
    },
    onError: (err: Error) => {
      handleAuthError(err);
      setFormError(err.message);
    },
  });

  const removePhraseMutation = useMutation({
    mutationFn: deletePhrase,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['phrases'] });
    },
    onError: handleAuthError,
  });

  const removeEntryMutation = useMutation({
    mutationFn: deleteLeaderboardEntry,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['leaderboard'] });
    },
    onError: handleAuthError,
  });

  const clearLeaderboardMutation = useMutation({
    mutationFn: clearLeaderboard,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['leaderboard'] });
    },
    onError: handleAuthError,
  });

  const syncOfflineMutation = useMutation({
    mutationFn: async () => {
      const queued = getOfflineScores();
      const remaining = [];
      let synced = 0;

      for (const item of queued) {
        try {
          await submitScore({
            name: item.name,
            squad: item.squad,
            lang: item.lang,
            bombs_defused: item.bombs_defused,
            wpm: item.wpm,
            accuracy: item.accuracy,
          });
          synced += 1;
        } catch {
          remaining.push(item);
        }
      }

      setOfflineScores(remaining);
      return { synced, remaining: remaining.length };
    },
    onSuccess: ({ synced, remaining }) => {
      setOfflineCount(remaining);
      setSyncMessage(
        remaining === 0
          ? `Synced ${synced} offline score(s) to D1.`
          : `Synced ${synced} score(s); ${remaining} still pending.`,
      );
      queryClient.invalidateQueries({ queryKey: ['leaderboard'] });
    },
  });

  function handleAdminLogin(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!password.trim()) {
      setLoginError('Please enter the admin password');
      return;
    }
    setLoginError(null);
    loginMutation.mutate(password);
  }

  function handleSaveSettings(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const parsed = liveGameSettingsSchema.safeParse(settingsDraft);
    if (!parsed.success) {
      setSettingsStatus(null);
      setSettingsError(parsed.error.issues[0]?.message ?? 'Invalid settings');
      return;
    }
    if (parsed.data.medium_max_bomb <= parsed.data.easy_max_bomb) {
      setSettingsStatus(null);
      setSettingsError('Medium max bomb must be greater than Easy max bomb');
      return;
    }
    setSettingsError(null);
    saveSettingsMutation.mutate(parsed.data);
  }

  function updateDraftField<K extends keyof LiveGameSettings>(key: K, raw: string) {
    const num = Number(raw);
    if (Number.isNaN(num)) return;
    setSettingsDraft((prev) => ({ ...prev, [key]: num }));
    setSettingsStatus(null);
  }

  function handleAddPhrase(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const parsed = createPhraseSchema.safeParse({ lang, tier, text });
    if (!parsed.success) {
      setFormError(parsed.error.issues[0]?.message ?? 'Invalid phrase');
      return;
    }
    addPhraseMutation.mutate(parsed.data);
  }

  function handleClearLeaderboard() {
    if (window.confirm('Delete ALL leaderboard entries? This cannot be undone.')) {
      clearLeaderboardMutation.mutate();
    }
  }

  const entries = leaderboardQuery.data?.entries ?? [];
  const phrases = phrasesQuery.data?.phrases ?? [];

  if (sessionQuery.isLoading) {
    return (
      <div className="mx-auto flex min-h-[60vh] max-w-md items-center justify-center">
        <p className="font-mono text-sm text-zinc-500">Checking staff session...</p>
      </div>
    );
  }

  if (!isAuthenticated) {
    const isConfigured = sessionQuery.data?.configured !== false;
    return (
      <div className="mx-auto flex min-h-[65vh] max-w-md items-center justify-center">
        <section className="w-full rounded-2xl border border-zinc-800 bg-zinc-900/80 p-6 sm:p-8 shadow-2xl space-y-5">
          <div className="flex items-center gap-3">
            <div className="flex size-11 items-center justify-center rounded-xl border border-red-500/30 bg-red-500/10 text-red-400">
              <Lock className="size-5" />
            </div>
            <div>
              <p className="font-mono text-[11px] uppercase tracking-widest text-red-400">
                Staff Access Only
              </p>
              <h1 className="text-xl font-bold tracking-tight text-zinc-50">Admin Login</h1>
            </div>
          </div>

          {!isConfigured && (
            <div className="rounded-xl border border-amber-500/40 bg-amber-500/10 p-3.5 text-xs text-amber-200 space-y-1">
              <p className="font-semibold">Admin password not configured yet.</p>
              <p className="font-mono text-[11px] text-amber-300/90">
                Set ADMIN_PASSWORD in .dev.vars (local) or run wrangler secret put ADMIN_PASSWORD.
              </p>
            </div>
          )}

          <form onSubmit={handleAdminLogin} className="space-y-4">
            <label className="block space-y-1.5">
              <span className="text-xs font-medium uppercase tracking-wider text-zinc-400">
                Admin Password
              </span>
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter staff password"
                autoFocus
                autoComplete="current-password"
                className="w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3.5 py-2.5 text-sm text-zinc-100 placeholder:text-zinc-600 focus:border-amber-400 focus:outline-none"
              />
            </label>

            {loginError && (
              <p className="rounded-xl border border-red-500/40 bg-red-500/10 px-3.5 py-2 text-sm text-red-300">
                {loginError}
              </p>
            )}

            <button
              type="submit"
              disabled={loginMutation.isPending || !isConfigured}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-amber-400 px-4 py-3 text-sm font-bold text-zinc-950 transition hover:bg-amber-300 disabled:opacity-50"
            >
              <Lock className="size-4" />
              {loginMutation.isPending ? 'Verifying...' : 'Unlock Admin Panel'}
            </button>
          </form>
        </section>
      </div>
    );
  }

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="font-mono text-xs uppercase tracking-widest text-red-400">Staff Panel</p>
          <h1 className="mt-1 flex items-center gap-2 text-2xl font-bold tracking-tight text-zinc-50">
            <ShieldAlert className="size-6 text-red-400" />
            Admin Control
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <span className="font-mono text-xs text-zinc-500">
            Built-in bank: {BUILTIN_TH_COUNT} TH · {BUILTIN_EN_COUNT} EN
          </span>
          <button
            type="button"
            onClick={() => logoutMutation.mutate()}
            disabled={logoutMutation.isPending}
            className="flex items-center gap-1.5 rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-1.5 text-xs font-semibold text-zinc-200 transition hover:border-red-500/50 hover:bg-red-500/10 hover:text-red-300"
          >
            <LogOut className="size-3.5" />
            Lock / Logout
          </button>
        </div>
      </div>

      {/* Offline Score Sync Banner */}
      {(offlineCount > 0 || syncMessage) && (
        <section className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-500/40 bg-amber-500/10 px-4 py-3 text-sm">
          <div className="text-amber-200">
            {offlineCount > 0
              ? `${offlineCount} offline score(s) cached on this device waiting to sync to D1.`
              : syncMessage}
          </div>
          {offlineCount > 0 && (
            <button
              type="button"
              onClick={() => syncOfflineMutation.mutate()}
              disabled={syncOfflineMutation.isPending}
              className="inline-flex items-center gap-1.5 rounded-lg bg-amber-400 px-3 py-1.5 text-xs font-bold text-zinc-950 transition hover:bg-amber-300 disabled:opacity-50"
            >
              <CloudUpload className="size-3.5" />
              {syncOfflineMutation.isPending ? 'Syncing...' : 'Sync Offline Scores'}
            </button>
          )}
        </section>
      )}

      {/* Live Timer & Difficulty Controls (D1) */}
      <section className="rounded-2xl border border-zinc-800 bg-zinc-900/70 p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <SlidersHorizontal className="size-5 text-amber-400" />
            <div>
              <h2 className="text-base font-bold text-zinc-100">
                Live Timer &amp; Difficulty Controls (D1)
              </h2>
              <p className="text-xs text-zinc-400">
                Changes apply immediately for all players without redeploying.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {SETTINGS_PRESETS.map((preset) => (
              <button
                key={preset.label}
                type="button"
                onClick={() => {
                  setSettingsDraft(preset.values);
                  setSettingsStatus(null);
                  setSettingsError(null);
                }}
                className="rounded-lg border border-zinc-700 bg-zinc-950 px-2.5 py-1 font-mono text-xs text-zinc-300 transition hover:border-amber-400/60 hover:text-amber-300"
              >
                {preset.label}
              </button>
            ))}
          </div>
        </div>

        <form onSubmit={handleSaveSettings} className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
            <label className="space-y-1">
              <span className="font-mono text-[11px] uppercase text-zinc-400">Start Time (s)</span>
              <input
                type="number"
                min={5}
                max={120}
                step={1}
                value={settingsDraft.initial_seconds}
                onChange={(e) => updateDraftField('initial_seconds', e.target.value)}
                className="w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 font-mono text-sm text-zinc-100 focus:border-amber-400 focus:outline-none"
              />
            </label>

            <label className="space-y-1">
              <span className="font-mono text-[11px] uppercase text-zinc-400">
                Danger Under (s)
              </span>
              <input
                type="number"
                min={1}
                max={30}
                step={1}
                value={settingsDraft.danger_threshold_seconds}
                onChange={(e) => updateDraftField('danger_threshold_seconds', e.target.value)}
                className="w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 font-mono text-sm text-zinc-100 focus:border-amber-400 focus:outline-none"
              />
            </label>

            <label className="space-y-1">
              <span className="font-mono text-[11px] uppercase text-emerald-400">
                EASY Bonus (s)
              </span>
              <input
                type="number"
                min={0}
                max={30}
                step={0.5}
                value={settingsDraft.easy_bonus_seconds}
                onChange={(e) => updateDraftField('easy_bonus_seconds', e.target.value)}
                className="w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 font-mono text-sm text-zinc-100 focus:border-amber-400 focus:outline-none"
              />
            </label>

            <label className="space-y-1">
              <span className="font-mono text-[11px] uppercase text-amber-400">
                MEDIUM Bonus (s)
              </span>
              <input
                type="number"
                min={0}
                max={30}
                step={0.5}
                value={settingsDraft.medium_bonus_seconds}
                onChange={(e) => updateDraftField('medium_bonus_seconds', e.target.value)}
                className="w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 font-mono text-sm text-zinc-100 focus:border-amber-400 focus:outline-none"
              />
            </label>

            <label className="space-y-1">
              <span className="font-mono text-[11px] uppercase text-red-400">BOSS Bonus (s)</span>
              <input
                type="number"
                min={0}
                max={30}
                step={0.5}
                value={settingsDraft.boss_bonus_seconds}
                onChange={(e) => updateDraftField('boss_bonus_seconds', e.target.value)}
                className="w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 font-mono text-sm text-zinc-100 focus:border-amber-400 focus:outline-none"
              />
            </label>

            <label className="space-y-1">
              <span className="font-mono text-[11px] uppercase text-zinc-400">EASY Max Bomb #</span>
              <input
                type="number"
                min={1}
                max={50}
                step={1}
                value={settingsDraft.easy_max_bomb}
                onChange={(e) => updateDraftField('easy_max_bomb', e.target.value)}
                className="w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 font-mono text-sm text-zinc-100 focus:border-amber-400 focus:outline-none"
              />
            </label>

            <label className="space-y-1">
              <span className="font-mono text-[11px] uppercase text-zinc-400">
                MEDIUM Max Bomb #
              </span>
              <input
                type="number"
                min={2}
                max={100}
                step={1}
                value={settingsDraft.medium_max_bomb}
                onChange={(e) => updateDraftField('medium_max_bomb', e.target.value)}
                className="w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 font-mono text-sm text-zinc-100 focus:border-amber-400 focus:outline-none"
              />
            </label>

            <label className="space-y-1">
              <span className="font-mono text-[11px] uppercase text-cyan-400">
                Streak Bombs (x)
              </span>
              <input
                type="number"
                min={2}
                max={10}
                step={1}
                value={settingsDraft.streak_threshold}
                onChange={(e) => updateDraftField('streak_threshold', e.target.value)}
                className="w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 font-mono text-sm text-zinc-100 focus:border-amber-400 focus:outline-none"
              />
            </label>

            <label className="space-y-1">
              <span className="font-mono text-[11px] uppercase text-cyan-400">
                Streak Min Acc (%)
              </span>
              <input
                type="number"
                min={80}
                max={100}
                step={1}
                value={settingsDraft.streak_min_accuracy}
                onChange={(e) => updateDraftField('streak_min_accuracy', e.target.value)}
                className="w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 font-mono text-sm text-zinc-100 focus:border-amber-400 focus:outline-none"
              />
            </label>

            <label className="space-y-1">
              <span className="font-mono text-[11px] uppercase text-cyan-400">
                Streak Bonus (s)
              </span>
              <input
                type="number"
                min={0}
                max={10}
                step={0.5}
                value={settingsDraft.streak_bonus_seconds}
                onChange={(e) => updateDraftField('streak_bonus_seconds', e.target.value)}
                className="w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 font-mono text-sm text-zinc-100 focus:border-amber-400 focus:outline-none"
              />
            </label>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="text-xs">
              {settingsError && <span className="text-red-400">{settingsError}</span>}
              {settingsStatus && (
                <span className="inline-flex items-center gap-1.5 text-emerald-400">
                  <CheckCircle2 className="size-3.5" />
                  {settingsStatus}
                </span>
              )}
            </div>

            <button
              type="submit"
              disabled={saveSettingsMutation.isPending}
              className="inline-flex items-center gap-1.5 rounded-lg bg-amber-400 px-4 py-2 text-xs font-bold text-zinc-950 transition hover:bg-amber-300 disabled:opacity-50"
            >
              <Save className="size-3.5" />
              {saveSettingsMutation.isPending ? 'Saving...' : 'Save Live Settings'}
            </button>
          </div>
        </form>
      </section>

      {/* Phrase Manager */}
      <section className="rounded-2xl border border-zinc-800 bg-zinc-900/70 p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-zinc-100">Custom Phrase Manager (D1)</h2>
            <p className="text-xs text-zinc-400">
              Custom phrases are merged with the built-in phrase bank during gameplay.
            </p>
          </div>

          <div className="flex rounded-lg border border-zinc-800 bg-zinc-950 p-1">
            {(['all', 'th', 'en'] as const).map((option) => (
              <button
                key={option}
                type="button"
                onClick={() => setPhraseFilter(option)}
                className={`rounded-md px-2.5 py-1 font-mono text-xs font-semibold transition ${
                  phraseFilter === option
                    ? 'bg-amber-400 text-zinc-950'
                    : 'text-zinc-400 hover:text-zinc-100'
                }`}
              >
                {option === 'all' ? 'All' : option === 'th' ? '🇹🇭 TH' : '🇺🇸 EN'}
              </button>
            ))}
          </div>
        </div>

        <form onSubmit={handleAddPhrase} className="grid gap-3 sm:grid-cols-12">
          <select
            aria-label="Phrase language"
            value={lang}
            onChange={(e) => setLang(e.target.value as Lang)}
            className="rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 font-mono text-sm text-zinc-100 sm:col-span-2"
          >
            <option value="th">🇹🇭 TH</option>
            <option value="en">🇺🇸 EN</option>
          </select>

          <select
            aria-label="Phrase tier"
            value={tier}
            onChange={(e) => setTier(Number(e.target.value))}
            className="rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 font-mono text-sm text-zinc-100 sm:col-span-3"
          >
            <option value={1}>Tier 1 — EASY</option>
            <option value={2}>Tier 2 — MEDIUM</option>
            <option value={3}>Tier 3 — BOSS</option>
          </select>

          <input
            type="text"
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder="Add a custom Thai or English phrase..."
            className="rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-zinc-100 placeholder:text-zinc-600 focus:border-amber-400 focus:outline-none sm:col-span-5"
          />

          <button
            type="submit"
            disabled={addPhraseMutation.isPending}
            className="flex items-center justify-center gap-1.5 rounded-lg bg-amber-400 px-3 py-2 text-sm font-bold text-zinc-950 transition hover:bg-amber-300 disabled:opacity-50 sm:col-span-2"
          >
            <Plus className="size-4" />
            Add
          </button>
        </form>

        {formError && <p className="text-sm text-red-400">{formError}</p>}

        <div className="divide-y divide-zinc-800/70 rounded-xl border border-zinc-800 bg-zinc-950/60">
          {phrasesQuery.isLoading ? (
            <p className="p-4 text-center font-mono text-sm text-zinc-500">Loading phrases...</p>
          ) : phrasesQuery.isError ? (
            <p className="p-4 text-center font-mono text-sm text-amber-400">
              D1 offline — gameplay will automatically fall back to built-in phrases.
            </p>
          ) : phrases.length === 0 ? (
            <p className="p-4 text-center font-mono text-sm text-zinc-500">
              No custom phrases in D1 yet. Built-in phrases remain active.
            </p>
          ) : (
            phrases.map((phrase) => (
              <div
                key={phrase.id}
                className="flex items-center justify-between gap-4 px-4 py-2.5 text-sm"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <span className="rounded bg-zinc-800 px-2 py-0.5 font-mono text-xs font-semibold text-zinc-200">
                    {phrase.lang === 'th' ? '🇹🇭 TH' : '🇺🇸 EN'}
                  </span>
                  <span className="rounded bg-zinc-800 px-2 py-0.5 font-mono text-xs font-semibold text-amber-300">
                    {numericTierToPhraseTier(phrase.tier)}
                  </span>
                  <span className="truncate text-zinc-200">{phrase.text}</span>
                </div>

                <button
                  type="button"
                  onClick={() => removePhraseMutation.mutate(phrase.id)}
                  disabled={removePhraseMutation.isPending}
                  className="rounded p-1.5 text-zinc-500 transition hover:bg-red-500/10 hover:text-red-400"
                  aria-label={`Delete phrase ${phrase.id}`}
                >
                  <Trash2 className="size-4" />
                </button>
              </div>
            ))
          )}
        </div>
      </section>

      {/* Leaderboard Manager */}
      <section className="rounded-2xl border border-zinc-800 bg-zinc-900/70 p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-zinc-100">Leaderboard Manager</h2>
            <p className="text-xs text-zinc-400">
              {entries.length} score{entries.length === 1 ? '' : 's'} currently displayed
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => exportLeaderboardCsv(entries)}
              disabled={entries.length === 0}
              className="flex items-center gap-1.5 rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-3 py-1.5 text-xs font-semibold text-emerald-300 transition hover:bg-emerald-500/20 disabled:opacity-40"
            >
              <Download className="size-3.5" />
              Export CSV (Excel UTF-8)
            </button>

            <button
              type="button"
              onClick={handleClearLeaderboard}
              disabled={clearLeaderboardMutation.isPending || entries.length === 0}
              className="flex items-center gap-1.5 rounded-lg border border-red-500/40 bg-red-500/10 px-3 py-1.5 text-xs font-semibold text-red-300 transition hover:bg-red-500/20 disabled:opacity-40"
            >
              <Trash2 className="size-3.5" />
              Clear All Scores
            </button>
          </div>
        </div>

        <div className="divide-y divide-zinc-800/70 rounded-xl border border-zinc-800 bg-zinc-950/60">
          {leaderboardQuery.isLoading ? (
            <p className="p-4 text-center font-mono text-sm text-zinc-500">
              Loading leaderboard...
            </p>
          ) : leaderboardQuery.isError ? (
            <p className="p-4 text-center font-mono text-sm text-red-400">
              Failed to load leaderboard from API.
            </p>
          ) : entries.length === 0 ? (
            <p className="p-4 text-center font-mono text-sm text-zinc-500">Leaderboard is empty.</p>
          ) : (
            entries.map((entry, idx) => (
              <div
                key={entry.id}
                className="flex items-center justify-between gap-4 px-4 py-2.5 text-sm"
              >
                <div className="flex flex-wrap items-center gap-2.5">
                  <span className="w-6 font-mono text-xs text-zinc-500">#{idx + 1}</span>
                  <span className="font-semibold text-zinc-100">{entry.name}</span>
                  <span className="rounded bg-zinc-800 px-1.5 py-0.5 text-xs text-zinc-300">
                    {entry.squad}
                  </span>
                  <span className="font-mono text-xs text-zinc-400">
                    {entry.lang === 'th' ? '🇹🇭 TH' : '🇺🇸 EN'}
                  </span>
                  <span className="font-mono text-xs font-bold text-amber-400">
                    {entry.bombs_defused} bombs
                  </span>
                  <span className="font-mono text-xs text-zinc-400">
                    {entry.wpm.toFixed(1)} WPM · {entry.accuracy.toFixed(1)}%
                  </span>
                </div>

                <button
                  type="button"
                  onClick={() => removeEntryMutation.mutate(entry.id)}
                  disabled={removeEntryMutation.isPending}
                  className="rounded p-1.5 text-zinc-500 transition hover:bg-red-500/10 hover:text-red-400"
                  aria-label={`Delete leaderboard entry ${entry.id}`}
                >
                  <Trash2 className="size-4" />
                </button>
              </div>
            ))
          )}
        </div>
      </section>
    </div>
  );
}
