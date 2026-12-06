import { REPUTATION_TIERS } from './catalog';
import { GameState, SaveSlotMeta } from './types';

const AUTOSAVE_KEY = 'eternal_arcade_autosave_v1';
const SLOT_PREFIX = 'eternal_arcade_slot_v1_';
export const SAVE_SLOTS = ['slot_1', 'slot_2', 'slot_3'] as const;

export function saveAutosave(state: GameState): boolean {
  try {
    const payload = JSON.stringify(state);
    localStorage.setItem(AUTOSAVE_KEY, payload);
    return true;
  } catch {
    return false;
  }
}

export function loadAutosave(): GameState | null {
  try {
    const raw = localStorage.getItem(AUTOSAVE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!isValidSaveState(parsed)) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function hasAutosave(): boolean {
  try {
    return localStorage.getItem(AUTOSAVE_KEY) !== null;
  } catch {
    return false;
  }
}

export function saveToSlot(slotId: string, state: GameState): boolean {
  try {
    const wrapper = {
      savedAt: Date.now(),
      state,
    };
    localStorage.setItem(SLOT_PREFIX + slotId, JSON.stringify(wrapper));
    return true;
  } catch {
    return false;
  }
}

export function loadFromSlot(slotId: string): GameState | null {
  try {
    const raw = localStorage.getItem(SLOT_PREFIX + slotId);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || !isValidSaveState(parsed.state)) return null;
    return parsed.state;
  } catch {
    return null;
  }
}

export function getSaveSlotMetas(): Array<SaveSlotMeta | null> {
  return SAVE_SLOTS.map((slotId) => {
    try {
      const raw = localStorage.getItem(SLOT_PREFIX + slotId);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      if (!parsed || !isValidSaveState(parsed.state)) return null;
      const st: GameState = parsed.state;
      const tierDef = REPUTATION_TIERS[Math.min(st.tier, REPUTATION_TIERS.length - 1)];
      return {
        slotId,
        arcadeName: st.arcadeName || 'The Eternal Arcade',
        day: st.day,
        cash: Math.round(st.cash),
        tierName: tierDef?.name || 'Failing Arcade',
        savedAt: parsed.savedAt || Date.now(),
      };
    } catch {
      return null;
    }
  });
}

export function clearAllSaves(): void {
  try {
    localStorage.removeItem(AUTOSAVE_KEY);
    for (const slot of SAVE_SLOTS) {
      localStorage.removeItem(SLOT_PREFIX + slot);
    }
  } catch {
    // ignore
  }
}

export function exportStateJson(state: GameState): string {
  return JSON.stringify(
    {
      format: 'THE_ETERNAL_ARCADE_SAVE',
      version: 1,
      exportedAt: new Date().toISOString(),
      state,
    },
    null,
    2
  );
}

export function parseImportedState(jsonText: string): { state: GameState | null; error?: string } {
  try {
    const parsed = JSON.parse(jsonText);
    const candidate = parsed && parsed.format === 'THE_ETERNAL_ARCADE_SAVE' ? parsed.state : parsed;
    if (!isValidSaveState(candidate)) {
      return { state: null, error: 'Save data is missing required arcade fields or has an unsupported format.' };
    }
    return { state: candidate };
  } catch {
    return { state: null, error: 'Invalid JSON syntax. Please paste a valid Eternal Arcade export.' };
  }
}

export function isValidSaveState(obj: unknown): obj is GameState {
  if (!obj || typeof obj !== 'object') return false;
  const g = obj as Partial<GameState>;
  return (
    typeof g.version === 'number' &&
    typeof g.day === 'number' &&
    typeof g.cash === 'number' &&
    typeof g.reputation === 'number' &&
    Array.isArray(g.facilities) &&
    typeof g.customerProfiles === 'object' &&
    g.customerProfiles !== null &&
    typeof g.highScores === 'object' &&
    g.highScores !== null
  );
}
