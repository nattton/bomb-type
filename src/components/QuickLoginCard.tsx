import { Bomb, Play } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { SQUAD_PRESETS } from '../config/gameSettings';
import { playerInfoSchema, type Lang } from '../shared/schemas';

interface QuickLoginCardProps {
  onLogin: (name: string, squad: string, lang: Lang) => void;
}

export function QuickLoginCard({ onLogin }: QuickLoginCardProps) {
  const [name, setName] = useState('');
  const [squad, setSquad] = useState('');
  const [lang, setLang] = useState<Lang>('en');
  const [error, setError] = useState<string | null>(null);

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const parsed = playerInfoSchema.safeParse({ name, squad, lang });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? 'Please enter your name and squad');
      return;
    }

    setError(null);
    onLogin(parsed.data.name, parsed.data.squad, parsed.data.lang);
  }

  return (
    <div className="mx-auto flex min-h-[70vh] max-w-md items-center justify-center">
      <section className="w-full rounded-2xl border border-zinc-800 bg-zinc-900/80 p-6 sm:p-8 shadow-2xl">
        <div className="mb-6 flex items-center gap-3">
          <div className="flex size-12 items-center justify-center rounded-xl border border-red-500/30 bg-red-500/10 text-red-400">
            <Bomb className="size-6" />
          </div>
          <div>
            <p className="font-mono text-[11px] uppercase tracking-widest text-amber-400">
              Quick Sign In
            </p>
            <h1 className="text-xl font-bold tracking-tight text-zinc-50">
              BOMB TYPE: Office Edition
            </h1>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <label className="block space-y-1.5">
            <span className="text-xs font-medium uppercase tracking-wider text-zinc-400">Name</span>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Your nickname"
              autoFocus
              className="w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3.5 py-2.5 text-sm text-zinc-100 placeholder:text-zinc-600 focus:border-amber-400 focus:outline-none"
            />
          </label>

          <div className="space-y-2">
            <label className="block space-y-1.5">
              <span className="text-xs font-medium uppercase tracking-wider text-zinc-400">
                Squad / Role
              </span>
              <input
                type="text"
                value={squad}
                onChange={(e) => setSquad(e.target.value)}
                placeholder="Select below or type your squad"
                className="w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3.5 py-2.5 text-sm text-zinc-100 placeholder:text-zinc-600 focus:border-amber-400 focus:outline-none"
              />
            </label>

            <div className="flex flex-wrap gap-1.5" role="group" aria-label="Squad presets">
              {SQUAD_PRESETS.map((preset) => {
                const selected = squad.trim().toLowerCase() === preset.toLowerCase();
                return (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setSquad(preset)}
                    className={`rounded-lg border px-2.5 py-1 text-xs font-semibold transition ${
                      selected
                        ? 'border-amber-400 bg-amber-400/20 text-amber-300'
                        : 'border-zinc-800 bg-zinc-950 text-zinc-400 hover:border-zinc-700 hover:text-zinc-200'
                    }`}
                  >
                    {preset}
                  </button>
                );
              })}
            </div>
          </div>

          <fieldset className="space-y-1.5">
            <legend className="text-xs font-medium uppercase tracking-wider text-zinc-400">
              Typing Language
            </legend>
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => setLang('th')}
                className={`rounded-xl border px-3 py-2.5 text-sm font-semibold transition ${
                  lang === 'th'
                    ? 'border-amber-400 bg-amber-400/15 text-amber-300'
                    : 'border-zinc-800 bg-zinc-950 text-zinc-400 hover:border-zinc-700 hover:text-zinc-200'
                }`}
              >
                🇹🇭 ภาษาไทย (TH)
              </button>
              <button
                type="button"
                onClick={() => setLang('en')}
                className={`rounded-xl border px-3 py-2.5 text-sm font-semibold transition ${
                  lang === 'en'
                    ? 'border-amber-400 bg-amber-400/15 text-amber-300'
                    : 'border-zinc-800 bg-zinc-950 text-zinc-400 hover:border-zinc-700 hover:text-zinc-200'
                }`}
              >
                🇺🇸 English (EN)
              </button>
            </div>
          </fieldset>

          {error && (
            <p className="rounded-xl border border-red-500/40 bg-red-500/10 px-3.5 py-2 text-sm text-red-300">
              {error}
            </p>
          )}

          <button
            type="submit"
            className="mt-2 flex w-full items-center justify-center gap-2 rounded-xl bg-amber-400 px-4 py-3 text-sm font-bold text-zinc-950 transition hover:bg-amber-300"
          >
            <Play className="size-4 fill-current" />
            Start Defusing
          </button>
        </form>
      </section>
    </div>
  );
}
