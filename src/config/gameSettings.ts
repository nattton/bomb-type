import type { PhraseTier } from '../data/defaultPhrases';
import { DEFAULT_LIVE_GAME_SETTINGS, type LiveGameSettings } from '../shared/schemas';

export const SQUAD_PRESETS = [
  'Business Analyst',
  'Tester',
  'Software Engineer',
  'ttb spark',
  'Product',
  'Design',
] as const;

export const GAME_SETTINGS = {
  timer: {
    /** Starting countdown time in seconds */
    initialSeconds: DEFAULT_LIVE_GAME_SETTINGS.initial_seconds,
    /** Maximum accumulated time allowed in seconds */
    maxSeconds: 99.99,
    /** Remaining seconds threshold that triggers red danger vignette & urgent tick */
    dangerThresholdSeconds: DEFAULT_LIVE_GAME_SETTINGS.danger_threshold_seconds,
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
      maxBomb: DEFAULT_LIVE_GAME_SETTINGS.easy_max_bomb,
      bonusSeconds: DEFAULT_LIVE_GAME_SETTINGS.easy_bonus_seconds,
    },
    medium: {
      /** Bombs (easy.maxBomb + 1)..maxBomb use MEDIUM tier */
      maxBomb: DEFAULT_LIVE_GAME_SETTINGS.medium_max_bomb,
      bonusSeconds: DEFAULT_LIVE_GAME_SETTINGS.medium_bonus_seconds,
    },
    boss: {
      /** Bombs above medium.maxBomb use BOSS tier */
      bonusSeconds: DEFAULT_LIVE_GAME_SETTINGS.boss_bonus_seconds,
    },
  },
  streak: {
    threshold: DEFAULT_LIVE_GAME_SETTINGS.streak_threshold,
    minAccuracy: DEFAULT_LIVE_GAME_SETTINGS.streak_min_accuracy,
    bonusSeconds: DEFAULT_LIVE_GAME_SETTINGS.streak_bonus_seconds,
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

export function getDifficultyForBomb(
  bombNumber: number,
  liveSettings: LiveGameSettings = DEFAULT_LIVE_GAME_SETTINGS,
): { tier: PhraseTier; bonus: number } {
  if (bombNumber <= liveSettings.easy_max_bomb) {
    return { tier: 'EASY', bonus: liveSettings.easy_bonus_seconds };
  }
  if (bombNumber <= liveSettings.medium_max_bomb) {
    return { tier: 'MEDIUM', bonus: liveSettings.medium_bonus_seconds };
  }
  return { tier: 'BOSS', bonus: liveSettings.boss_bonus_seconds };
}
