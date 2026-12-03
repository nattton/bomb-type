import type { PhraseTier } from '../data/defaultPhrases';

export const GAME_SETTINGS = {
  timer: {
    /** Starting countdown time in seconds */
    initialSeconds: 30,
    /** Maximum accumulated time allowed in seconds */
    maxSeconds: 99.99,
    /** Remaining seconds threshold that triggers red danger vignette & urgent tick */
    dangerThresholdSeconds: 5,
    /** Tick-tock sound interval in milliseconds during normal time */
    normalTickMs: 1000,
    /** Tick-tock sound interval in milliseconds during danger time */
    urgentTickMs: 350,
  },
  countdown: {
    /** Milliseconds per step during 3 -> 2 -> 1 -> GO! */
    stepDurationMs: 620,
  },
  difficulty: {
    easy: {
      /** Bombs 1..maxBomb use EASY tier */
      maxBomb: 3,
      bonusSeconds: 5,
    },
    medium: {
      /** Bombs (easy.maxBomb + 1)..maxBomb use MEDIUM tier */
      maxBomb: 7,
      bonusSeconds: 7,
    },
    boss: {
      /** Bombs above medium.maxBomb use BOSS tier */
      bonusSeconds: 10,
    },
  },
  effects: {
    /** Duration the green DEFUSED! stamp stays visible */
    defuseStampDurationMs: 950,
    /** Delay after explosion before showing the RESULT screen */
    explosionToResultDelayMs: 600,
  },
  leaderboard: {
    /** Auto-refresh interval in milliseconds on /leaderboard */
    pollIntervalMs: 3000,
  },
} as const;

export function getDifficultyForBomb(bombNumber: number): { tier: PhraseTier; bonus: number } {
  if (bombNumber <= GAME_SETTINGS.difficulty.easy.maxBomb) {
    return { tier: 'EASY', bonus: GAME_SETTINGS.difficulty.easy.bonusSeconds };
  }
  if (bombNumber <= GAME_SETTINGS.difficulty.medium.maxBomb) {
    return { tier: 'MEDIUM', bonus: GAME_SETTINGS.difficulty.medium.bonusSeconds };
  }
  return { tier: 'BOSS', bonus: GAME_SETTINGS.difficulty.boss.bonusSeconds };
}
