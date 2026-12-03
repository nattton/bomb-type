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
    .max(40, 'Squad must be at most 40 characters'),
  lang: langSchema,
});
export type PlayerInfo = z.infer<typeof playerInfoSchema>;

export const scoreSubmissionSchema = playerInfoSchema.extend({
  bombs_defused: z.number().int().min(0).max(10_000),
  wpm: z.number().min(0).max(500),
  accuracy: z.number().min(0).max(100),
});
export type ScoreSubmission = z.infer<typeof scoreSubmissionSchema>;

export const leaderboardEntrySchema = scoreSubmissionSchema.extend({
  id: z.number().int().positive(),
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

export const phraseSchema = createPhraseSchema.extend({
  id: z.number().int().positive(),
});
export type Phrase = z.infer<typeof phraseSchema>;

export const phrasesQuerySchema = z.object({
  lang: z.enum(['all', 'th', 'en']).optional(),
  tier: z.coerce.number().int().min(1).max(5).optional(),
});
export type PhrasesQuery = z.infer<typeof phrasesQuerySchema>;
