import { useQuery } from '@tanstack/react-query';
import { Bomb, CheckCircle2, Terminal } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { fetchPhrases } from '../lib/api';
import { playerInfoSchema, type Lang } from '../shared/schemas';
import { useGameStore } from '../store/gameStore';

export function GamePage() {
  const { player, setPlayer } = useGameStore();
  const [name, setName] = useState(player.name);
  const [squad, setSquad] = useState(player.squad);
  const [lang, setLang] = useState<Lang>(player.lang);
  const [error, setError] = useState<string | null>(null);
  const [ready, setReady] = useState(false);

  const phrasesQuery = useQuery({
    queryKey: ['phrases', lang],
    queryFn: () => fetchPhrases({ lang }),
  });

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const parsed = playerInfoSchema.safeParse({ name, squad, lang });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? 'Invalid player details');
      setReady(false);
      return;
    }

    setError(null);
    setPlayer(parsed.data);
    setReady(true);
  }

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <section className="rounded-xl border border-zinc-800 bg-zinc-900/60 p-6 shadow-lg">
        <div className="mb-6 flex items-start justify-between gap-4">
          <div>
            <p className="font-mono text-xs uppercase tracking-widest text-amber-400">
              Phase 1 // System Online
            </p>
            <h1 className="mt-1 text-2xl font-bold tracking-tight text-zinc-50">
              BOMB TYPE: Programmer Edition
            </h1>
            <p className="mt-1 text-sm text-zinc-400">
              Register operator details and select a phrase language before arming the timer.
            </p>
          </div>
          <div className="rounded-lg border border-red-500/30 bg-red-500/10 p-3 text-red-400">
            <Bomb className="size-6" />
          </div>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="block space-y-1.5">
              <span className="text-xs font-medium uppercase tracking-wider text-zinc-400">
                Operator Name
              </span>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Alice"
                className="w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-zinc-100 placeholder:text-zinc-600 focus:border-amber-400 focus:outline-none"
              />
            </label>

            <label className="block space-y-1.5">
              <span className="text-xs font-medium uppercase tracking-wider text-zinc-400">
                Squad
              </span>
              <input
                type="text"
                value={squad}
                onChange={(e) => setSquad(e.target.value)}
                placeholder="e.g. Platform"
                className="w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-zinc-100 placeholder:text-zinc-600 focus:border-amber-400 focus:outline-none"
              />
            </label>
          </div>

          <fieldset className="space-y-1.5">
            <legend className="text-xs font-medium uppercase tracking-wider text-zinc-400">
              Language Track
            </legend>
            <div className="grid grid-cols-2 gap-3">
              {(['en', 'th'] as const).map((option) => (
                <button
                  key={option}
                  type="button"
                  onClick={() => setLang(option)}
                  className={`rounded-lg border px-4 py-2.5 font-mono text-sm font-semibold transition ${
                    lang === option
                      ? 'border-amber-400 bg-amber-400/10 text-amber-300'
                      : 'border-zinc-800 bg-zinc-950 text-zinc-400 hover:border-zinc-700 hover:text-zinc-200'
                  }`}
                >
                  {option === 'en' ? 'EN — English / Code' : 'TH — ภาษาไทย'}
                </button>
              ))}
            </div>
          </fieldset>

          {error && (
            <p className="rounded-lg border border-red-500/40 bg-red-500/10 px-3 py-2 text-sm text-red-300">
              {error}
            </p>
          )}

          <div className="flex items-center justify-between pt-2">
            <div className="flex items-center gap-2 font-mono text-xs text-zinc-400">
              <Terminal className="size-4 text-zinc-500" />
              {phrasesQuery.isLoading ? (
                <span>Checking phrase bank...</span>
              ) : phrasesQuery.isError ? (
                <span className="text-red-400">API offline</span>
              ) : (
                <span>
                  {phrasesQuery.data?.phrases.length ?? 0} {lang.toUpperCase()} phrases loaded
                </span>
              )}
            </div>

            <button
              type="submit"
              className="rounded-lg bg-amber-400 px-4 py-2 text-sm font-semibold text-zinc-950 transition hover:bg-amber-300"
            >
              Lock In Operator
            </button>
          </div>
        </form>
      </section>

      {ready && (
        <section className="flex items-center gap-3 rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-4 text-sm text-emerald-200">
          <CheckCircle2 className="size-5 shrink-0 text-emerald-400" />
          <div>
            Operator <span className="font-mono font-semibold">{player.name}</span> (
            <span className="font-mono">{player.squad}</span>,{' '}
            <span className="font-mono uppercase">{player.lang}</span>) locked in. Ready for Phase 2
            typing &amp; bomb defusal engine.
          </div>
        </section>
      )}
    </div>
  );
}
