import { BoatModelId, ControlsConfig, SaveData, StageProgress } from './types';
import { BOAT_SPECS } from './boats';

const STORAGE_KEY = 'mare_bravia_save_v1';
export const CURRENT_UPDATE_VERSION = '2.0.0';

const VALID_BOAT_IDS = new Set<BoatModelId>(BOAT_SPECS.map((b) => b.id));

export const DEFAULT_CONTROLS_CONFIG: ControlsConfig = {
  buttonScale: 1.0,
  left: { x: 8, y: 84 },
  right: { x: 19, y: 84 },
  turbo: { x: 91, y: 84 },
};

function clampCoord(value: unknown, fallback: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback;
  return Math.max(6, Math.min(94, value));
}

function clampUnit(value: unknown, fallback: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback;
  return Math.max(0, Math.min(1, value));
}

export function isSeason1Done(stages: Record<number, StageProgress>): boolean {
  for (let i = 1; i <= 5; i++) {
    const prog = stages[i];
    if (!prog || (prog.stars <= 0 && typeof prog.bestTime !== 'number')) {
      return false;
    }
  }
  return true;
}

export function createDefaultSave(stageCount = 10): SaveData {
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
    sfxVolume: 0.85,
    musicVolume: 0.55,
    controls: {
      buttonScale: DEFAULT_CONTROLS_CONFIG.buttonScale,
      left: { ...DEFAULT_CONTROLS_CONFIG.left },
      right: { ...DEFAULT_CONTROLS_CONFIG.right },
      turbo: { ...DEFAULT_CONTROLS_CONFIG.turbo },
    },
    seenUpdateVersion: '',
  };
}

export function loadSaveData(stageCount = 10): SaveData {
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
    merged.sfxVolume = clampUnit(parsed.sfxVolume, merged.sfxVolume);
    merged.musicVolume = clampUnit(parsed.musicVolume, merged.musicVolume);
    if (typeof parsed.seenUpdateVersion === 'string') {
      merged.seenUpdateVersion = parsed.seenUpdateVersion;
    }
    if (parsed.controls && typeof parsed.controls === 'object') {
      const c = parsed.controls;
      const scale =
        typeof c.buttonScale === 'number' && Number.isFinite(c.buttonScale)
          ? Math.max(0.7, Math.min(1.45, c.buttonScale))
          : DEFAULT_CONTROLS_CONFIG.buttonScale;
      merged.controls = {
        buttonScale: scale,
        left: {
          x: clampCoord(c.left?.x, DEFAULT_CONTROLS_CONFIG.left.x),
          y: clampCoord(c.left?.y, DEFAULT_CONTROLS_CONFIG.left.y),
        },
        right: {
          x: clampCoord(c.right?.x, DEFAULT_CONTROLS_CONFIG.right.x),
          y: clampCoord(c.right?.y, DEFAULT_CONTROLS_CONFIG.right.y),
        },
        turbo: {
          x: clampCoord(c.turbo?.x, DEFAULT_CONTROLS_CONFIG.turbo.x),
          y: clampCoord(c.turbo?.y, DEFAULT_CONTROLS_CONFIG.turbo.y),
        },
      };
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
    // Unlock Stage 6 automatically once all 5 Season 1 stages are completed
    if (merged.stages[6] && isSeason1Done(merged.stages)) {
      merged.stages[6].unlocked = true;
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
