import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { Lang, PlayerInfo } from '../shared/schemas';

interface PlayerState {
  player: PlayerInfo | null;
  login: (name: string, squad: string, lang: Lang) => void;
  setLang: (lang: Lang) => void;
  logout: () => void;
}

export const usePlayerStore = create<PlayerState>()(
  persist(
    (set) => ({
      player: null,
      login: (name, squad, lang) =>
        set({
          player: {
            name: name.trim(),
            squad: squad.trim().toUpperCase(),
            lang,
          },
        }),
      setLang: (lang) =>
        set((state) => ({
          player: state.player ? { ...state.player, lang } : null,
        })),
      logout: () => set({ player: null }),
    }),
    {
      name: 'bomb-type-player',
    },
  ),
);
