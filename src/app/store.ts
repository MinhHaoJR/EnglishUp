import { create } from 'zustand';
import { defaults, db, settingsSchema, type Settings } from '../services/storage';
import type { Level } from '../data/schema';
import { loadContent, useContent } from '../services/content';
type State = {
  settings: Settings;
  ready: boolean;
  error: string;
  level: Level | 'all';
  topic: string;
  refresh: number;
  load: () => Promise<void>;
  update: (patch: Partial<Settings>) => Promise<void>;
  filter: (level: Level | 'all', topic: string) => void;
  bump: () => void;
};
export const useApp = create<State>((set, get) => ({
  settings: defaults,
  ready: false,
  error: '',
  level: 'all',
  topic: 'all',
  refresh: 0,
  load: async () => {
    const settingsPromise = db.settings.get('main').then(
      (value) => ({ ok: true as const, value }),
      () => ({ ok: false as const }),
    );
    // The lessons come from the server (or the cached offline copy) before any page renders.
    await loadContent();
    const result = await settingsPromise;
    if (!result.ok) {
      set({
        ready: true,
        error: 'Không thể mở bộ nhớ / Storage unavailable. Enable browser storage and reload.',
      });
      return;
    }
    try {
      set({
        settings: settingsSchema.parse(result.value ?? defaults),
        ready: true,
        error: '',
      });
    } catch {
      set({
        ready: true,
        error: 'Không thể mở bộ nhớ / Storage unavailable. Enable browser storage and reload.',
      });
    }
  },
  update: async (patch) => {
    const previous = get().settings;
    const settings = settingsSchema.parse({ ...previous, ...patch, updated: Date.now() });
    set({ settings });
    try {
      await db.settings.put(settings);
    } catch (error) {
      if (get().settings === settings) set({ settings: previous });
      throw error;
    }
  },
  filter: (level, topic) => set({ level, topic }),
  bump: () => set((s) => ({ refresh: s.refresh + 1 })),
}));

useContent.subscribe((state, previous) => {
  if (state.revision !== previous.revision && useApp.getState().ready) {
    useApp.getState().bump();
  }
});
