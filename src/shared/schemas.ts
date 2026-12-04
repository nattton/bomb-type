import { z } from 'zod';

export const langSchema = z.enum(['th', 'en']);
export type Lang = z.infer<typeof langSchema>;

export const leaderboardLangFilterSchema = z.enum(['all', 'th', 'en']).default('all');
export type LeaderboardLangFilter = z.infer<typeof leaderboardLangFilterSchema>;

export const playerInfoSchema = z.object({
  name: z.string().trim().min(1, 'Name is required').max(40, 'Name must be at most 40 characters'),
  squad: z
    .string()
    .trim()
    .min(1, 'Squad is required')
    .max(40, 'Squad must be at most 40 characters')
    .transform((value) => value.toUpperCase()),
  lang: langSchema,
});
export type PlayerInfo = z.infer<typeof playerInfoSchema>;

export const startGameSessionSchema = playerInfoSchema;
export type StartGameSessionInput = z.infer<typeof startGameSessionSchema>;

export const scoreSubmissionSchema = playerInfoSchema.extend({
  session_id: z.string().uuid().optional(),
  bombs_defused: z.number().int().min(0).max(200),
  wpm: z.number().min(0).max(250),
  accuracy: z.number().min(0).max(100),
  correct_chars: z.number().int().min(0).max(50_000).optional(),
  total_keystrokes: z.number().int().min(0).max(100_000).optional(),
});
export type ScoreSubmission = z.infer<typeof scoreSubmissionSchema>;

export const leaderboardEntrySchema = playerInfoSchema.extend({
  id: z.number().int().positive(),
  bombs_defused: z.number().int().min(0),
  wpm: z.number().min(0),
  accuracy: z.number().min(0).max(100),
  created_at: z.string(),
});
export type LeaderboardEntry = z.infer<typeof leaderboardEntrySchema>;

export const squadStatSchema = z.object({
  squad: z.string(),
  total_bombs_defused: z.number().int().min(0),
  avg_wpm: z.number().min(0),
  avg_accuracy: z.number().min(0).max(100),
  player_count: z.number().int().min(1),
  best_bombs_defused: z.number().int().min(0),
});
export type SquadStat = z.infer<typeof squadStatSchema>;

export const leaderboardResponseSchema = z.object({
  lang: z.enum(['all', 'th', 'en']),
  entries: z.array(leaderboardEntrySchema),
  top_squads: z.array(squadStatSchema),
});
export type LeaderboardResponse = z.infer<typeof leaderboardResponseSchema>;

export const phraseTierSchema = z.number().int().min(1).max(5);

export const createPhraseSchema = z.object({
  lang: langSchema,
  tier: phraseTierSchema,
  text: z
    .string()
    .trim()
    .min(1, 'Phrase text is required')
    .max(280, 'Phrase must be at most 280 characters'),
});
export type CreatePhraseInput = z.infer<typeof createPhraseSchema>;

export const updatePhraseSchema = createPhraseSchema;
export type UpdatePhraseInput = z.infer<typeof updatePhraseSchema>;

export const createBulkPhrasesSchema = z.object({
  lang: langSchema,
  tier: phraseTierSchema,
  texts: z
    .array(
      z
        .string()
        .trim()
        .min(1, 'Phrase text is required')
        .max(280, 'Phrase must be at most 280 characters'),
    )
    .min(1, 'At least one phrase is required')
    .max(100, 'At most 100 phrases per import'),
});
export type CreateBulkPhrasesInput = z.infer<typeof createBulkPhrasesSchema>;

export const deleteBulkPhrasesSchema = z.object({
  ids: z.array(z.number().int().positive()).min(1).max(200),
});
export type DeleteBulkPhrasesInput = z.infer<typeof deleteBulkPhrasesSchema>;

export const phraseSchema = createPhraseSchema.extend({
  id: z.number().int().positive(),
});
export type Phrase = z.infer<typeof phraseSchema>;

export const phrasesQuerySchema = z.object({
  lang: z.enum(['all', 'th', 'en']).optional(),
  tier: z.coerce.number().int().min(1).max(5).optional(),
});
export type PhrasesQuery = z.infer<typeof phrasesQuerySchema>;

export const liveGameSettingsSchema = z.object({
  initial_seconds: z.number().min(5).max(120),
  danger_threshold_seconds: z.number().min(1).max(30),
  easy_max_bomb: z.number().int().min(1).max(50),
  easy_bonus_seconds: z.number().min(0).max(30),
  medium_max_bomb: z.number().int().min(2).max(100),
  medium_bonus_seconds: z.number().min(0).max(30),
  boss_bonus_seconds: z.number().min(0).max(30),
  streak_threshold: z.number().int().min(2).max(10),
  streak_min_accuracy: z.number().min(80).max(100),
  streak_bonus_seconds: z.number().min(0).max(10),
});
export type LiveGameSettings = z.infer<typeof liveGameSettingsSchema>;

export const DEFAULT_LIVE_GAME_SETTINGS: LiveGameSettings = {
  initial_seconds: 25,
  danger_threshold_seconds: 5,
  easy_max_bomb: 3,
  easy_bonus_seconds: 5,
  medium_max_bomb: 7,
  medium_bonus_seconds: 9,
  boss_bonus_seconds: 13,
  streak_threshold: 3,
  streak_min_accuracy: 98,
  streak_bonus_seconds: 1.5,
};
