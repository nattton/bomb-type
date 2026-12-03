import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus, ShieldAlert, Trash2 } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import {
  clearLeaderboard,
  createPhrase,
  deleteLeaderboardEntry,
  deletePhrase,
  fetchLeaderboard,
  fetchPhrases,
} from '../lib/api';
import { createPhraseSchema, type Lang } from '../shared/schemas';

export function AdminPage() {
  const queryClient = useQueryClient();
  const [lang, setLang] = useState<Lang>('en');
  const [tier, setTier] = useState<number>(1);
  const [text, setText] = useState('');
  const [formError, setFormError] = useState<string | null>(null);

  const phrasesQuery = useQuery({
    queryKey: ['phrases', 'all'],
    queryFn: () => fetchPhrases(),
  });

  const leaderboardQuery = useQuery({
    queryKey: ['leaderboard', 'all'],
    queryFn: () => fetchLeaderboard('all'),
  });

  const addPhraseMutation = useMutation({
    mutationFn: createPhrase,
    onSuccess: () => {
      setText('');
      setFormError(null);
      queryClient.invalidateQueries({ queryKey: ['phrases'] });
    },
    onError: (err: Error) => {
      setFormError(err.message);
    },
  });

  const removePhraseMutation = useMutation({
    mutationFn: deletePhrase,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['phrases'] });
    },
  });

  const removeEntryMutation = useMutation({
    mutationFn: deleteLeaderboardEntry,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['leaderboard'] });
    },
  });

  const clearLeaderboardMutation = useMutation({
    mutationFn: clearLeaderboard,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['leaderboard'] });
    },
  });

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

  return (
    <div className="space-y-8">
      <div>
        <p className="font-mono text-xs uppercase tracking-widest text-red-400">Staff Panel</p>
        <h1 className="mt-1 flex items-center gap-2 text-2xl font-bold tracking-tight text-zinc-50">
          <ShieldAlert className="size-6 text-red-400" />
          Admin Control
        </h1>
      </div>

      <section className="rounded-xl border border-zinc-800 bg-zinc-900/60 p-5 space-y-4">
        <h2 className="text-base font-semibold text-zinc-100">Phrase Bank</h2>

        <form onSubmit={handleAddPhrase} className="grid gap-3 sm:grid-cols-12">
          <select
            aria-label="Phrase language"
            value={lang}
            onChange={(e) => setLang(e.target.value as Lang)}
            className="rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 font-mono text-sm text-zinc-100 sm:col-span-2"
          >
            <option value="en">EN</option>
            <option value="th">TH</option>
          </select>

          <select
            aria-label="Phrase tier"
            value={tier}
            onChange={(e) => setTier(Number(e.target.value))}
            className="rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 font-mono text-sm text-zinc-100 sm:col-span-2"
          >
            <option value={1}>Tier 1</option>
            <option value={2}>Tier 2</option>
            <option value={3}>Tier 3</option>
          </select>

          <input
            type="text"
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder="Enter typing phrase or code snippet..."
            className="rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-zinc-100 placeholder:text-zinc-600 focus:border-amber-400 focus:outline-none sm:col-span-6"
          />

          <button
            type="submit"
            disabled={addPhraseMutation.isPending}
            className="flex items-center justify-center gap-1.5 rounded-lg bg-amber-400 px-3 py-2 text-sm font-semibold text-zinc-950 transition hover:bg-amber-300 disabled:opacity-50 sm:col-span-2"
          >
            <Plus className="size-4" />
            Add
          </button>
        </form>

        {formError && <p className="text-sm text-red-400">{formError}</p>}

        <div className="divide-y divide-zinc-800/70 rounded-lg border border-zinc-800 bg-zinc-950/60">
          {phrasesQuery.isLoading ? (
            <p className="p-4 text-center font-mono text-sm text-zinc-500">Loading phrases...</p>
          ) : (phrasesQuery.data?.phrases.length ?? 0) === 0 ? (
            <p className="p-4 text-center font-mono text-sm text-zinc-500">No phrases yet.</p>
          ) : (
            phrasesQuery.data?.phrases.map((phrase) => (
              <div
                key={phrase.id}
                className="flex items-center justify-between gap-4 px-4 py-2.5 text-sm"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <span className="rounded bg-zinc-800 px-1.5 py-0.5 font-mono text-xs uppercase text-zinc-300">
                    {phrase.lang}
                  </span>
                  <span className="rounded bg-zinc-800 px-1.5 py-0.5 font-mono text-xs text-amber-300">
                    T{phrase.tier}
                  </span>
                  <span className="truncate font-mono text-zinc-200">{phrase.text}</span>
                </div>

                <button
                  type="button"
                  onClick={() => removePhraseMutation.mutate(phrase.id)}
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

      <section className="rounded-xl border border-zinc-800 bg-zinc-900/60 p-5 space-y-4">
        <div className="flex items-center justify-between gap-4">
          <h2 className="text-base font-semibold text-zinc-100">Leaderboard Entries</h2>
          <button
            type="button"
            onClick={handleClearLeaderboard}
            disabled={clearLeaderboardMutation.isPending}
            className="flex items-center gap-1.5 rounded-lg border border-red-500/40 bg-red-500/10 px-3 py-1.5 text-xs font-semibold text-red-300 transition hover:bg-red-500/20 disabled:opacity-50"
          >
            <Trash2 className="size-3.5" />
            Reset All Scores
          </button>
        </div>

        <div className="divide-y divide-zinc-800/70 rounded-lg border border-zinc-800 bg-zinc-950/60">
          {leaderboardQuery.isLoading ? (
            <p className="p-4 text-center font-mono text-sm text-zinc-500">
              Loading leaderboard...
            </p>
          ) : (leaderboardQuery.data?.entries.length ?? 0) === 0 ? (
            <p className="p-4 text-center font-mono text-sm text-zinc-500">Leaderboard is empty.</p>
          ) : (
            leaderboardQuery.data?.entries.map((entry) => (
              <div
                key={entry.id}
                className="flex items-center justify-between gap-4 px-4 py-2.5 text-sm"
              >
                <div className="flex flex-wrap items-center gap-3">
                  <span className="font-medium text-zinc-100">{entry.name}</span>
                  <span className="text-zinc-400">({entry.squad})</span>
                  <span className="font-mono text-xs uppercase text-zinc-500">{entry.lang}</span>
                  <span className="font-mono text-xs text-amber-400">
                    {entry.bombs_defused} bombs
                  </span>
                  <span className="font-mono text-xs text-zinc-400">
                    {entry.wpm.toFixed(1)} WPM · {entry.accuracy.toFixed(1)}%
                  </span>
                </div>

                <button
                  type="button"
                  onClick={() => removeEntryMutation.mutate(entry.id)}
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
