import { Bomb, Flame, ShieldCheck, Zap } from 'lucide-react';
import { GAME_SETTINGS } from '../config/gameSettings';
import type { PhraseTier } from '../data/defaultPhrases';

interface BombVisualProps {
  timeLeft: number;
  maxSeconds?: number;
  bombNumber: number;
  tier: PhraseTier;
  bonusSeconds: number;
  perfectStreak?: number;
  streakThreshold?: number;
  streakBonusSeconds?: number;
  isDanger: boolean;
  isExploded: boolean;
  defuseStamp: { key: number; bonus: number; streakBonus?: number; streakCount?: number } | null;
}

const TIER_BADGE: Record<PhraseTier, string> = {
  EASY: 'border-emerald-400/50 bg-emerald-400/15 text-emerald-200',
  MEDIUM: 'border-[#f68b1f]/60 bg-[#f68b1f]/20 text-[#f9ae62]',
  BOSS: 'border-rose-400/60 bg-rose-500/20 text-rose-200',
};

export function BombVisual({
  timeLeft,
  maxSeconds = GAME_SETTINGS.timer.initialSeconds,
  bombNumber,
  tier,
  bonusSeconds,
  perfectStreak = 0,
  streakThreshold = GAME_SETTINGS.streak.threshold,
  streakBonusSeconds = GAME_SETTINGS.streak.bonusSeconds,
  isDanger,
  isExploded,
  defuseStamp,
}: BombVisualProps) {
  const formattedTime = Math.max(0, timeLeft).toFixed(2).padStart(5, '0');
  const fusePercent = Math.max(0, Math.min(100, (timeLeft / maxSeconds) * 100));
  const isPerfectStreakActive = perfectStreak >= streakThreshold;

  return (
    <>
      {isDanger && !isExploded && (
        <div
          aria-hidden="true"
          className="pointer-events-none fixed inset-0 z-30 animate-danger-vignette"
        />
      )}

      {isExploded && (
        <div
          aria-hidden="true"
          className="pointer-events-none fixed inset-0 z-40 animate-explosion-flash bg-red-500/70"
        />
      )}

      <section
        className={`relative overflow-hidden rounded-3xl border-2 px-6 py-5 transition-colors duration-150 backdrop-blur-md ${
          isExploded
            ? 'border-red-500 bg-red-950/60 shadow-[0_0_50px_rgba(239,68,68,0.5)]'
            : isDanger
              ? 'border-[#f68b1f] bg-[#001638]/90 shadow-[0_0_40px_rgba(246,139,31,0.4)]'
              : 'border-[#4d84f5]/30 bg-[#001c46]/80 shadow-[0_20px_50px_-20px_rgba(0,10,30,0.8)]'
        }`}
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div
              className={`flex size-9 items-center justify-center rounded-full border ${
                isExploded || isDanger
                  ? 'border-[#f68b1f]/60 bg-[#f68b1f]/20 text-[#f9ae62] animate-pulse'
                  : 'border-[#4d84f5]/40 bg-[#0050f0]/20 text-[#4d84f5]'
              }`}
            >
              {isExploded ? <Flame className="size-5" /> : <Bomb className="size-5" />}
            </div>
            <div>
              <p className="font-mono text-xs font-bold uppercase tracking-widest text-slate-300">
                BOMB #{bombNumber}
              </p>
              <p className="font-mono text-[11px] text-slate-400">
                Defuse reward: +{bonusSeconds.toFixed(1)}s
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {perfectStreak > 0 && (
              <span
                className={`inline-flex items-center gap-1 rounded-full border px-3 py-1 font-mono text-xs font-bold tracking-wider ${
                  isPerfectStreakActive
                    ? 'border-cyan-300/70 bg-cyan-400/20 text-cyan-200 shadow-[0_0_18px_rgba(34,211,238,0.4)]'
                    : 'border-[#4d84f5]/40 bg-[#002d63]/80 text-slate-200'
                }`}
              >
                <Zap
                  className={`size-3.5 ${isPerfectStreakActive ? 'text-cyan-300' : 'text-[#f9ae62]'}`}
                />
                {isPerfectStreakActive
                  ? `PERFECT STREAK x${perfectStreak} (+${streakBonusSeconds.toFixed(1)}s)`
                  : `STREAK x${perfectStreak}`}
              </span>
            )}

            <span
              className={`rounded-full border px-3 py-1 font-mono text-xs font-bold tracking-wider ${TIER_BADGE[tier]}`}
            >
              {tier}
            </span>
          </div>
        </div>

        <div className="relative my-4 flex flex-col items-center justify-center rounded-2xl border border-[#4d84f5]/25 bg-[#000d24]/85 px-6 py-5">
          <div
            className={`font-mono text-6xl sm:text-7xl font-black tracking-tight tabular-nums select-none transition-transform ${
              isExploded
                ? 'text-red-500 drop-shadow-[0_0_24px_rgba(239,68,68,0.95)]'
                : isDanger
                  ? 'text-[#f68b1f] drop-shadow-[0_0_24px_rgba(246,139,31,0.9)] animate-pulse'
                  : 'text-[#f9ae62] drop-shadow-[0_0_18px_rgba(246,139,31,0.55)]'
            }`}
          >
            {isExploded ? '00.00' : formattedTime}
          </div>

          <p className="mt-1 font-mono text-[11px] uppercase tracking-[0.25em] text-[#4d84f5]">
            {isExploded ? 'DETONATED' : isDanger ? 'CRITICAL — DEFUSE NOW' : 'SECONDS REMAINING'}
          </p>

          {defuseStamp && (
            <div
              key={defuseStamp.key}
              className="pointer-events-none absolute inset-0 flex items-center justify-center"
            >
              <div className="animate-defused-stamp flex flex-col items-center gap-1 rounded-xl border-2 border-emerald-400 bg-emerald-950/95 px-5 py-2.5 font-mono shadow-[0_0_30px_rgba(16,185,129,0.55)]">
                <div className="flex items-center gap-2 text-xl sm:text-2xl font-black tracking-wider text-emerald-300">
                  <ShieldCheck className="size-6 text-emerald-400" />
                  <span>
                    DEFUSED! +{(defuseStamp.bonus + (defuseStamp.streakBonus ?? 0)).toFixed(1)}s
                  </span>
                </div>
                {defuseStamp.streakBonus && defuseStamp.streakBonus > 0 && (
                  <span className="inline-flex items-center gap-1 text-xs font-bold tracking-widest text-cyan-300">
                    <Zap className="size-3.5" />
                    PERFECT STREAK x{defuseStamp.streakCount} (+{defuseStamp.streakBonus.toFixed(1)}
                    s BONUS)
                  </span>
                )}
              </div>
            </div>
          )}
        </div>

        <div className="h-2.5 w-full overflow-hidden rounded-full bg-[#00122e]">
          <div
            className={`h-full rounded-full transition-[width] duration-75 ${
              isDanger
                ? 'bg-gradient-to-r from-[#f68b1f] to-red-500 shadow-[0_0_12px_rgba(246,139,31,0.9)]'
                : 'bg-gradient-to-r from-[#0050f0] via-[#4d84f5] to-[#f68b1f]'
            }`}
            style={{ width: `${fusePercent}%` }}
          />
        </div>
      </section>
    </>
  );
}
