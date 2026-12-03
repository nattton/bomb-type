import { create } from 'zustand';
import type { Lang, PlayerInfo } from '../shared/schemas';

interface GameState {
  player: PlayerInfo;
  setPlayer: (player: PlayerInfo) => void;
  setLang: (lang: Lang) => void;
  resetPlayer: () => void;
}

const DEFAULT_PLAYER: PlayerInfo = {
  name: '',
  squad: '',
  lang: 'en',
};

export const useGameStore = create<GameState>((set) => ({
  player: DEFAULT_PLAYER,
  setPlayer: (player) => set({ player }),
  setLang: (lang) =>
    set((state) => ({
      player: { ...state.player, lang },
    })),
  resetPlayer: () => set({ player: DEFAULT_PLAYER }),
}));
