export type GamePhase = 'menu' | 'shop' | 'countdown' | 'playing' | 'paused' | 'victory' | 'gameover';

export type WeatherKind = 'clear' | 'sunset' | 'fog' | 'rain' | 'storm';

export type CameraMode = 'chase' | 'close' | 'cockpit';

export type BoatModelId = 'marlin' | 'vespera' | 'bastiao' | 'ciclone' | 'tubarao';

export interface BoatPhysicsStats {
  maxSpeed: number;
  boostBonus: number;
  boostDrain: number;
  boostRegen: number;
  steerPower: number;
  steerDamp: number;
  accelRate: number;
  hullDamageMult: number; // lower = tougher armor
  windDriftMult: number; // lower = more stable in cross-winds
  jumpMult: number;
}

export interface BoatSpec {
  id: BoatModelId;
  name: string;
  category: string;
  specialty: string;
  price: number;
  priceLabel: string;
  ratings: {
    speed: number; // 0..100
    handling: number;
    turbo: number;
    armor: number;
  };
  physics: BoatPhysicsStats;
}

export interface BoatLivery {
  id: string;
  name: string;
  hull: number;
  deck: number;
  stripe: number;
  swatch: string;
  accentSwatch: string;
}

export const BOAT_LIVERIES: BoatLivery[] = [
  {
    id: 'amber',
    name: 'Âmbar Atlântico',
    hull: 0xf1f5f9,
    deck: 0x0f172a,
    stripe: 0xf59e0b,
    swatch: '#f59e0b',
    accentSwatch: '#f1f5f9',
  },
  {
    id: 'crimson',
    name: 'Corsário Rubro',
    hull: 0x1e293b,
    deck: 0x0b1220,
    stripe: 0xef4444,
    swatch: '#ef4444',
    accentSwatch: '#1e293b',
  },
  {
    id: 'emerald',
    name: 'Verde Oceano',
    hull: 0xe2e8f0,
    deck: 0x064e3b,
    stripe: 0x10b981,
    swatch: '#10b981',
    accentSwatch: '#064e3b',
  },
  {
    id: 'cobalt',
    name: 'Azul Tempestade',
    hull: 0x0c4a6e,
    deck: 0x082f49,
    stripe: 0x38bdf8,
    swatch: '#38bdf8',
    accentSwatch: '#0c4a6e',
  },
];

export interface WeatherConfig {
  kind: WeatherKind;
  label: string;
  skyTop: number;
  skyMid: number;
  skyHorizon: number;
  fogColor: number;
  fogDensity: number;
  sunColor: number;
  sunIntensity: number;
  sunDirection: [number, number, number];
  hemiSky: number;
  hemiGround: number;
  hemiIntensity: number;
  rimColor: number;
  rimIntensity: number;
  waterDeep: number;
  waterShallow: number;
  waterReflect: number;
  waterFoam: number;
  waveAmp: number;
  waveSpeed: number;
  waveFreq: number;
  waveChop: number;
  windBase: number;
  windGust: number;
  rainIntensity: number;
  lightningInterval: number; // 0 = no lightning
  boatLightIntensity: number;
  exposure: number;
}

export interface StageWaveCurve {
  amp1: number;
  freq1: number;
  phase1: number;
  amp2: number;
  freq2: number;
  phase2: number;
  amp3: number;
  freq3: number;
  phase3: number;
}

export interface StageObstacleRamp {
  z: number;
  lateralOffset: number;
  width: number;
  length: number;
}

export interface StageMine {
  z: number;
  lateralOffset: number;
  radius: number;
}

export interface StageRing {
  z: number;
  lateralOffset: number;
  yOffset: number;
}

export interface StageBarge {
  z: number;
  baseOffset: number;
  patrolAmp: number;
  patrolSpeed: number;
  phase: number;
  length: number;
  width: number;
}

export type BiomeKind = 'ocean' | 'amazon';

export interface StageDefinition {
  id: number;
  season: 1 | 2;
  biome: BiomeKind;
  slug: string;
  name: string;
  subtitle: string;
  difficulty: 'Fácil' | 'Médio' | 'Difícil' | 'Extremo' | 'Lendário';
  courseLength: number;
  channelHalfWidth: number;
  timeLimit: number; // starting seconds
  checkpointBonusTime: number;
  targetTimes: [number, number, number]; // [1-star, 2-star, 3-star] max completion seconds
  curve: StageWaveCurve;
  weather: WeatherConfig;
  checkpointCount: number;
  ramps: StageObstacleRamp[];
  mines: StageMine[];
  rings: StageRing[];
  barges: StageBarge[];
}

export interface ControlPosition {
  x: number; // percentage 0..100 from left
  y: number; // percentage 0..100 from top
}

export interface ControlsConfig {
  buttonScale: number; // 0.7..1.45
  left: ControlPosition;
  right: ControlPosition;
  turbo: ControlPosition;
}

export interface StageProgress {
  unlocked: boolean;
  stars: number; // 0..3
  bestTime: number | null;
  bestScore: number;
}

export interface SaveData {
  stages: Record<number, StageProgress>;
  selectedLivery: string;
  selectedBoatId: BoatModelId;
  ownedBoatIds: BoatModelId[];
  coins: number;
  muted: boolean;
  sfxVolume: number; // 0..1
  musicVolume: number; // 0..1
  controls: ControlsConfig;
  seenUpdateVersion: string;
}

export interface RacerStanding {
  id: string;
  name: string;
  isPlayer: boolean;
  position: number;
  finished: boolean;
  finishTime: number | null;
  color: string;
}

export interface HudEventFlash {
  id: number;
  text: string;
  tone: 'amber' | 'emerald' | 'sky' | 'red';
}

export interface HudSnapshot {
  phase: GamePhase;
  stageId: number;
  stageName: string;
  weatherLabel: string;
  weatherKind: WeatherKind;
  countdownValue: number;
  speedKmh: number;
  boost: number; // 0..100
  isBoosting: boolean;
  hull: number; // 0..100
  timeRemaining: number;
  elapsedTime: number;
  progress: number; // 0..1
  checkpointsPassed: number;
  checkpointsTotal: number;
  score: number;
  combo: number;
  airTime: number;
  windStrength: number; // -1..1
  warningOffCourse: boolean;
  damageFlash: number; // 0..1
  eventFlash: HudEventFlash | null;
  cameraMode: CameraMode;
  muted: boolean;
  resultStars: number;
  resultReason: 'finish' | 'timeout' | 'hull';
  isNewBestTime: boolean;
  isNewBestScore: boolean;
  racePosition: number;
  totalRacers: number;
  coinsCollected: number;
  bonusCoins: number;
  standings: RacerStanding[];
}

export interface InputState {
  left: boolean;
  right: boolean;
  up: boolean;
  down: boolean;
  boost: boolean;
  steerAnalog: number; // -1..1 for touch/analog
}
