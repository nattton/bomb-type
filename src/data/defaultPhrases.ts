import type { Lang } from '../shared/schemas';

export type PhraseTier = 'EASY' | 'MEDIUM' | 'BOSS';

export interface DefaultPhrase {
  lang: Lang;
  tier: PhraseTier;
  text: string;
}

export const TIER_ORDER: readonly PhraseTier[] = ['EASY', 'MEDIUM', 'BOSS'] as const;

export function numericTierToPhraseTier(tier: number): PhraseTier {
  if (tier <= 1) return 'EASY';
  if (tier === 2) return 'MEDIUM';
  return 'BOSS';
}

export const DEFAULT_PHRASES: Record<Lang, Record<PhraseTier, readonly string[]>> = {
  en: {
    EASY: [],
    MEDIUM: [],
    BOSS: [],
  },
  th: {
    EASY: [],
    MEDIUM: [],
    BOSS: [],
  },
};

export function getPhrasesByLangAndTier(lang: Lang, tier: PhraseTier): readonly string[] {
  return DEFAULT_PHRASES[lang][tier];
}

export function getRandomPhrase(
  lang: Lang,
  tier: PhraseTier,
  exclude?: string,
  extraPhrases: readonly string[] = [],
): string {
  const pool = [...DEFAULT_PHRASES[lang][tier], ...extraPhrases];
  if (pool.length === 0) return '';
  if (pool.length === 1) return pool[0];

  const filtered = exclude ? pool.filter((p) => p !== exclude) : pool;
  const source = filtered.length > 0 ? filtered : pool;
  const index = Math.floor(Math.random() * source.length);
  return source[index];
}
