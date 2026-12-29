export interface Settings {
  music: boolean;
  effects: boolean;
  /** 0..1 */
  volume: number;
}

export interface SavedData {
  best: number;
  /** Set once the tutorial has been finished or skipped. */
  tutorialSeen: boolean;
  settings: Settings;
}

const KEY = 'loop-breaker:v1';

export const DEFAULT_DATA: SavedData = {
  best: 0,
  tutorialSeen: false,
  settings: { music: true, effects: true, volume: 0.7 },
};

/** Reads saved data, falling back per field if it is missing or damaged. */
export function loadData(): SavedData {
  const { best, settings } = DEFAULT_DATA;
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? '{}') as Partial<SavedData> | null;
    const s: Partial<Settings> = raw?.settings ?? {};
    const savedBest = raw?.best;
    return {
      best: typeof savedBest === 'number' && savedBest > 0 ? Math.floor(savedBest) : best,
      tutorialSeen: raw?.tutorialSeen === true,
      settings: {
        music: typeof s.music === 'boolean' ? s.music : settings.music,
        effects: typeof s.effects === 'boolean' ? s.effects : settings.effects,
        volume:
          typeof s.volume === 'number' ? Math.min(1, Math.max(0, s.volume)) : settings.volume,
      },
    };
  } catch {
    return { best, tutorialSeen: false, settings: { ...settings } };
  }
}

export function saveData(data: SavedData): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(data));
  } catch {
    // Private browsing or full storage: the game still works, unsaved.
  }
}
