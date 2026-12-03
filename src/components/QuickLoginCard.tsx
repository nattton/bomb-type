import { Bomb, Play, Sparkles } from 'lucide-react';
import { useState, type FormEvent } from 'react';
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
    <div className="mx-auto flex min-h-[72vh] max-w-md items-center justify-center">
      <section className="spark-card w-full rounded-3xl p-7 sm:p-8">
        <div className="mb-6 space-y-3 text-center">
          <div className="inline-flex items-center gap-1.5 rounded-full border border-[#f68b1f]/50 bg-[#f68b1f]/15 px-3.5 py-1 font-mono text-[11px] font-bold uppercase tracking-widest text-[#f9ae62]">
            <Sparkles className="size-3.5" />
            Sparktopia EDM Party 2026
          </div>

          <div className="mx-auto flex size-14 items-center justify-center rounded-2xl bg-gradient-to-br from-[#0050f0] via-[#4d84f5] to-[#f68b1f] text-white shadow-[0_0_28px_rgba(0,80,240,0.55)]">
            <Bomb className="size-7" />
          </div>

          <div>
            <h1 className="text-2xl font-extrabold tracking-tight text-white">BOMB TYPE</h1>
            <p className="mt-0.5 text-xs font-medium tracking-wide text-[#4d84f5]">
              ttb spark · Quick Player Sign In
            </p>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <label className="block space-y-1.5">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-300">
              Name
            </span>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Your nickname"
              autoFocus
              className="w-full rounded-2xl border border-[#4d84f5]/30 bg-[#00122e]/80 px-4 py-2.5 text-sm text-white placeholder:text-slate-500 focus:border-[#4d84f5] focus:ring-2 focus:ring-[#0050f0]/40 focus:outline-none"
            />
          </label>

          <label className="block space-y-1.5">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-300">
              Squad
            </span>
            <input
              type="text"
              value={squad}
              onChange={(e) => setSquad(e.target.value.toUpperCase())}
              placeholder="YOUR SQUAD NAME"
              className="w-full rounded-2xl border border-[#4d84f5]/30 bg-[#00122e]/80 px-4 py-2.5 text-sm uppercase text-white placeholder:text-slate-500 focus:border-[#4d84f5] focus:ring-2 focus:ring-[#0050f0]/40 focus:outline-none"
            />
          </label>

          <fieldset className="space-y-1.5">
            <legend className="text-xs font-semibold uppercase tracking-wider text-slate-300">
              Typing Language
            </legend>
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => setLang('th')}
                className={`rounded-full border px-3 py-2.5 text-sm font-bold transition ${
                  lang === 'th'
                    ? 'border-[#4d84f5] bg-[#0050f0] text-white shadow-[0_0_20px_rgba(0,80,240,0.45)]'
                    : 'border-[#4d84f5]/25 bg-[#00122e]/70 text-slate-300 hover:border-[#4d84f5]/60 hover:text-white'
                }`}
              >
                🇹🇭 ภาษาไทย (TH)
              </button>
              <button
                type="button"
                onClick={() => setLang('en')}
                className={`rounded-full border px-3 py-2.5 text-sm font-bold transition ${
                  lang === 'en'
                    ? 'border-[#4d84f5] bg-[#0050f0] text-white shadow-[0_0_20px_rgba(0,80,240,0.45)]'
                    : 'border-[#4d84f5]/25 bg-[#00122e]/70 text-slate-300 hover:border-[#4d84f5]/60 hover:text-white'
                }`}
              >
                🇺🇸 English (EN)
              </button>
            </div>
          </fieldset>

          {error && (
            <p className="rounded-2xl border border-red-400/50 bg-red-500/15 px-3.5 py-2 text-sm text-red-200">
              {error}
            </p>
          )}

          <button
            type="submit"
            className="spark-pill-btn mt-2 flex w-full items-center justify-center gap-2 rounded-full px-5 py-3.5 text-sm font-extrabold text-white transition"
          >
            <Play className="size-4 fill-current" />
            Start Defusing
          </button>
        </form>
      </section>
    </div>
  );
}
