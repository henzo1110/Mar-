import { BoatModelId, SaveData, StageProgress } from './types';
import { BOAT_SPECS } from './boats';

const STORAGE_KEY = 'mare_bravia_save_v1';

const VALID_BOAT_IDS = new Set<BoatModelId>(BOAT_SPECS.map((b) => b.id));

export function createDefaultSave(stageCount = 5): SaveData {
  const stages: Record<number, StageProgress> = {};
  for (let i = 1; i <= stageCount; i++) {
    stages[i] = {
      unlocked: i === 1,
      stars: 0,
      bestTime: null,
      bestScore: 0,
    };
  }
  return {
    stages,
    selectedLivery: 'amber',
    selectedBoatId: 'marlin',
    ownedBoatIds: ['marlin'],
    coins: 0,
    muted: false,
  };
}

export function loadSaveData(stageCount = 5): SaveData {
  const fallback = createDefaultSave(stageCount);
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<SaveData>;
    const merged = createDefaultSave(stageCount);
    if (parsed.selectedLivery && typeof parsed.selectedLivery === 'string') {
      merged.selectedLivery = parsed.selectedLivery;
    }
    if (Array.isArray(parsed.ownedBoatIds)) {
      const validOwned = new Set<BoatModelId>(['marlin']);
      for (const id of parsed.ownedBoatIds) {
        if (VALID_BOAT_IDS.has(id as BoatModelId)) {
          validOwned.add(id as BoatModelId);
        }
      }
      merged.ownedBoatIds = Array.from(validOwned);
    }
    if (
      parsed.selectedBoatId &&
      VALID_BOAT_IDS.has(parsed.selectedBoatId) &&
      merged.ownedBoatIds.includes(parsed.selectedBoatId)
    ) {
      merged.selectedBoatId = parsed.selectedBoatId;
    } else {
      merged.selectedBoatId = 'marlin';
    }
    if (typeof parsed.coins === 'number' && Number.isFinite(parsed.coins)) {
      merged.coins = Math.max(0, Math.floor(parsed.coins));
    }
    if (typeof parsed.muted === 'boolean') {
      merged.muted = parsed.muted;
    }
    if (parsed.stages && typeof parsed.stages === 'object') {
      for (let i = 1; i <= stageCount; i++) {
        const entry = parsed.stages[i];
        if (entry && typeof entry === 'object') {
          merged.stages[i] = {
            unlocked: i === 1 ? true : Boolean(entry.unlocked),
            stars: Math.max(0, Math.min(3, Number(entry.stars) || 0)),
            bestTime:
              typeof entry.bestTime === 'number' && Number.isFinite(entry.bestTime)
                ? entry.bestTime
                : null,
            bestScore: Math.max(0, Number(entry.bestScore) || 0),
          };
        }
      }
    }
    return merged;
  } catch {
    return fallback;
  }
}

export function persistSaveData(data: SaveData): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  } catch {
    // Ignore quota or private mode errors gracefully.
  }
}
