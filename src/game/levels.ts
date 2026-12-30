import { StageDefinition, StageMine, StageObstacleRamp, StageRing, StageBarge, StageWaveCurve } from './types';

export function sampleCourseCenterX(z: number, curve: StageWaveCurve): number {
  return (
    Math.sin(z * curve.freq1 + curve.phase1) * curve.amp1 +
    Math.sin(z * curve.freq2 + curve.phase2) * curve.amp2 +
    Math.sin(z * curve.freq3 + curve.phase3) * curve.amp3
  );
}

export function sampleCourseSlope(z: number, curve: StageWaveCurve): number {
  return (
    Math.cos(z * curve.freq1 + curve.phase1) * curve.amp1 * curve.freq1 +
    Math.cos(z * curve.freq2 + curve.phase2) * curve.amp2 * curve.freq2 +
    Math.cos(z * curve.freq3 + curve.phase3) * curve.amp3 * curve.freq3
  );
}

function seededRand(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function buildStageObstacles(params: {
  seed: number;
  courseLength: number;
  halfWidth: number;
  rampCount: number;
  ringCount: number;
  mineCount: number;
  bargeCount: number;
}): {
  ramps: StageObstacleRamp[];
  rings: StageRing[];
  mines: StageMine[];
  barges: StageBarge[];
} {
  const rand = seededRand(params.seed);
  const ramps: StageObstacleRamp[] = [];
  const rings: StageRing[] = [];
  const mines: StageMine[] = [];
  const barges: StageBarge[] = [];

  const playableHalf = params.halfWidth * 0.72;

  // Launch ramps evenly spaced with subtle lateral offsets
  const rampSpan = (params.courseLength - 320) / Math.max(1, params.rampCount);
  for (let i = 0; i < params.rampCount; i++) {
    const z = -(190 + i * rampSpan + (rand() - 0.5) * 45);
    const lateralOffset = (i % 2 === 0 ? -1 : 1) * (rand() * playableHalf * 0.45);
    ramps.push({
      z,
      lateralOffset,
      width: 9.5,
      length: 14,
    });
    // Place an exciting airborne boost ring right after each ramp
    rings.push({
      z: z - 24,
      lateralOffset,
      yOffset: 4.1,
    });
  }

  // Water-level speed rings
  const ringSpan = (params.courseLength - 220) / Math.max(1, params.ringCount);
  for (let i = 0; i < params.ringCount; i++) {
    const z = -(115 + i * ringSpan + (rand() - 0.5) * 28);
    // Avoid overlapping a ramp
    if (ramps.some((r) => Math.abs(r.z - z) < 34)) continue;
    const lateralOffset = (rand() * 2 - 1) * (playableHalf * 0.72);
    rings.push({
      z,
      lateralOffset,
      yOffset: 2.3,
    });
  }

  // Moving cargo barges patrolling across wider stretches
  const bargeSpan = (params.courseLength - 420) / Math.max(1, params.bargeCount);
  for (let i = 0; i < params.bargeCount; i++) {
    const z = -(280 + i * bargeSpan + (rand() - 0.5) * 40);
    if (ramps.some((r) => Math.abs(r.z - z) < 50)) continue;
    barges.push({
      z,
      baseOffset: (rand() * 2 - 1) * (params.halfWidth * 0.14),
      patrolAmp: params.halfWidth * 0.54,
      patrolSpeed: 0.42 + rand() * 0.32,
      phase: rand() * Math.PI * 2,
      length: 15,
      width: 4.8,
    });
  }

  // Sea mines with guaranteed safe lanes around ramps & rings
  let attempts = 0;
  while (mines.length < params.mineCount && attempts < params.mineCount * 10) {
    attempts++;
    const z = -(135 + rand() * (params.courseLength - 220));
    const lateralOffset = (rand() * 2 - 1) * (params.halfWidth * 0.78);
    // Keep launch approaches clean
    if (ramps.some((r) => Math.abs(r.z - z) < 28 && Math.abs(r.lateralOffset - lateralOffset) < 9)) {
      continue;
    }
    // Keep water rings fair
    if (rings.some((r) => r.yOffset < 3 && Math.abs(r.z - z) < 18 && Math.abs(r.lateralOffset - lateralOffset) < 8)) {
      continue;
    }
    // Keep barges clear
    if (barges.some((b) => Math.abs(b.z - z) < 24)) continue;
    // Prevent tight impassable mine clusters
    if (mines.some((m) => Math.abs(m.z - z) < 16 && Math.abs(m.lateralOffset - lateralOffset) < 11)) {
      continue;
    }
    mines.push({
      z,
      lateralOffset,
      radius: 1.85,
    });
  }

  return { ramps, rings, mines, barges };
}

const s1 = buildStageObstacles({
  seed: 101,
  courseLength: 1450,
  halfWidth: 34,
  rampCount: 3,
  ringCount: 12,
  mineCount: 16,
  bargeCount: 0,
});

const s2 = buildStageObstacles({
  seed: 202,
  courseLength: 1680,
  halfWidth: 31,
  rampCount: 4,
  ringCount: 14,
  mineCount: 24,
  bargeCount: 2,
});

const s3 = buildStageObstacles({
  seed: 303,
  courseLength: 1850,
  halfWidth: 28,
  rampCount: 4,
  ringCount: 14,
  mineCount: 30,
  bargeCount: 3,
});

const s4 = buildStageObstacles({
  seed: 404,
  courseLength: 2050,
  halfWidth: 29,
  rampCount: 5,
  ringCount: 16,
  mineCount: 34,
  bargeCount: 4,
});

const s5 = buildStageObstacles({
  seed: 505,
  courseLength: 2300,
  halfWidth: 27,
  rampCount: 6,
  ringCount: 18,
  mineCount: 42,
  bargeCount: 5,
});

export const STAGES: StageDefinition[] = [
  {
    id: 1,
    slug: 'baia-esmeralda',
    name: 'Baía Esmeralda',
    subtitle: 'Águas abertas e sol forte',
    difficulty: 'Fácil',
    courseLength: 1450,
    channelHalfWidth: 34,
    timeLimit: 58,
    checkpointBonusTime: 4,
    targetTimes: [55, 42, 33],
    checkpointCount: 6,
    curve: {
      amp1: 28,
      freq1: 0.0042,
      phase1: 0.2,
      amp2: 12,
      freq2: 0.0095,
      phase2: 1.1,
      amp3: 4,
      freq3: 0.017,
      phase3: 0.4,
    },
    weather: {
      kind: 'clear',
      label: 'Céu Limpo',
      skyTop: 0x0f4c81,
      skyMid: 0x2e8bc0,
      skyHorizon: 0xb7e4f9,
      fogColor: 0x9bd3ec,
      fogDensity: 0.0022,
      sunColor: 0xfff3d1,
      sunIntensity: 2.5,
      sunDirection: [0.35, 0.62, -0.7],
      hemiSky: 0x87cefa,
      hemiGround: 0x0e4d64,
      hemiIntensity: 1.05,
      rimColor: 0x7dd3fc,
      rimIntensity: 0.65,
      waterDeep: 0x043d5d,
      waterShallow: 0x0ea5a4,
      waterReflect: 0x8ad8f5,
      waterFoam: 0xeef9ff,
      waveAmp: 0.48,
      waveSpeed: 1.15,
      waveFreq: 0.075,
      waveChop: 0.35,
      windBase: 0.0,
      windGust: 0.0,
      rainIntensity: 0,
      lightningInterval: 0,
      boatLightIntensity: 0,
      exposure: 1.08,
    },
    ...s1,
  },
  {
    id: 2,
    slug: 'recife-dourado',
    name: 'Recife Dourado',
    subtitle: 'Ventos cruzados ao entardecer',
    difficulty: 'Médio',
    courseLength: 1680,
    channelHalfWidth: 31,
    timeLimit: 60,
    checkpointBonusTime: 4,
    targetTimes: [62, 48, 38],
    checkpointCount: 7,
    curve: {
      amp1: 38,
      freq1: 0.0046,
      phase1: 0.9,
      amp2: 16,
      freq2: 0.0102,
      phase2: 2.3,
      amp3: 6,
      freq3: 0.019,
      phase3: 1.0,
    },
    weather: {
      kind: 'sunset',
      label: 'Pôr do Sol',
      skyTop: 0x202a5c,
      skyMid: 0xb4533e,
      skyHorizon: 0xfdba74,
      fogColor: 0xd98a64,
      fogDensity: 0.0029,
      sunColor: 0xffb36b,
      sunIntensity: 2.8,
      sunDirection: [-0.28, 0.24, -0.93],
      hemiSky: 0xfb923c,
      hemiGround: 0x1e293b,
      hemiIntensity: 0.85,
      rimColor: 0xfde68a,
      rimIntensity: 0.9,
      waterDeep: 0x0f2a47,
      waterShallow: 0x1b5d7a,
      waterReflect: 0xf59e5b,
      waterFoam: 0xffe8cf,
      waveAmp: 0.82,
      waveSpeed: 1.38,
      waveFreq: 0.082,
      waveChop: 0.52,
      windBase: 1.1,
      windGust: 2.2,
      rainIntensity: 0,
      lightningInterval: 0,
      boatLightIntensity: 0.6,
      exposure: 1.1,
    },
    ...s2,
  },
  {
    id: 3,
    slug: 'fiorde-da-neblina',
    name: 'Fiorde da Neblina',
    subtitle: 'Curvas fechadas e baixa visibilidade',
    difficulty: 'Difícil',
    courseLength: 1850,
    channelHalfWidth: 28,
    timeLimit: 64,
    checkpointBonusTime: 4,
    targetTimes: [68, 53, 42],
    checkpointCount: 8,
    curve: {
      amp1: 44,
      freq1: 0.0052,
      phase1: 1.7,
      amp2: 20,
      freq2: 0.0114,
      phase2: 0.6,
      amp3: 8,
      freq3: 0.021,
      phase3: 2.1,
    },
    weather: {
      kind: 'fog',
      label: 'Neblina Densa',
      skyTop: 0x334155,
      skyMid: 0x64748b,
      skyHorizon: 0x94a3b8,
      fogColor: 0x7c8ea0,
      fogDensity: 0.0086,
      sunColor: 0xdbeafe,
      sunIntensity: 1.35,
      sunDirection: [0.22, 0.55, -0.8],
      hemiSky: 0xcbd5e1,
      hemiGround: 0x1e293b,
      hemiIntensity: 0.95,
      rimColor: 0xe2e8f0,
      rimIntensity: 0.5,
      waterDeep: 0x0f2530,
      waterShallow: 0x244855,
      waterReflect: 0x9fb2c2,
      waterFoam: 0xe2e8f0,
      waveAmp: 0.98,
      waveSpeed: 1.45,
      waveFreq: 0.088,
      waveChop: 0.6,
      windBase: -0.9,
      windGust: 2.5,
      rainIntensity: 0.15,
      lightningInterval: 0,
      boatLightIntensity: 3.4,
      exposure: 1.06,
    },
    ...s3,
  },
  {
    id: 4,
    slug: 'canal-dos-ventos',
    name: 'Canal dos Ventos',
    subtitle: 'Chuva forte e balsas em trânsito',
    difficulty: 'Extremo',
    courseLength: 2050,
    channelHalfWidth: 29,
    timeLimit: 68,
    checkpointBonusTime: 4,
    targetTimes: [74, 58, 46],
    checkpointCount: 8,
    curve: {
      amp1: 48,
      freq1: 0.0054,
      phase1: 2.4,
      amp2: 22,
      freq2: 0.0118,
      phase2: 1.8,
      amp3: 9,
      freq3: 0.022,
      phase3: 0.2,
    },
    weather: {
      kind: 'rain',
      label: 'Chuva Intensa',
      skyTop: 0x0f172a,
      skyMid: 0x253549,
      skyHorizon: 0x475569,
      fogColor: 0x3b4a5e,
      fogDensity: 0.0058,
      sunColor: 0xb8d4f0,
      sunIntensity: 1.15,
      sunDirection: [-0.4, 0.58, -0.7],
      hemiSky: 0x64748b,
      hemiGround: 0x0b1523,
      hemiIntensity: 0.85,
      rimColor: 0x93c5fd,
      rimIntensity: 0.7,
      waterDeep: 0x081b2a,
      waterShallow: 0x163e52,
      waterReflect: 0x6e8da6,
      waterFoam: 0xdbeafe,
      waveAmp: 1.38,
      waveSpeed: 1.75,
      waveFreq: 0.095,
      waveChop: 0.78,
      windBase: 2.1,
      windGust: 4.0,
      rainIntensity: 0.85,
      lightningInterval: 11,
      boatLightIntensity: 4.8,
      exposure: 1.12,
    },
    ...s4,
  },
  {
    id: 5,
    slug: 'olho-da-tempestade',
    name: 'Olho da Tempestade',
    subtitle: 'Ondas gigantes e raios noturnos',
    difficulty: 'Lendário',
    courseLength: 2300,
    channelHalfWidth: 27,
    timeLimit: 72,
    checkpointBonusTime: 4,
    targetTimes: [82, 64, 51],
    checkpointCount: 9,
    curve: {
      amp1: 52,
      freq1: 0.0057,
      phase1: 0.5,
      amp2: 24,
      freq2: 0.0124,
      phase2: 3.0,
      amp3: 10,
      freq3: 0.023,
      phase3: 1.6,
    },
    weather: {
      kind: 'storm',
      label: 'Tempestade Elétrica',
      skyTop: 0x030712,
      skyMid: 0x0c1930,
      skyHorizon: 0x1e293b,
      fogColor: 0x121f33,
      fogDensity: 0.0064,
      sunColor: 0x94b8e6,
      sunIntensity: 0.85,
      sunDirection: [0.3, 0.65, -0.68],
      hemiSky: 0x334155,
      hemiGround: 0x040914,
      hemiIntensity: 0.7,
      rimColor: 0x60a5fa,
      rimIntensity: 0.85,
      waterDeep: 0x030e1c,
      waterShallow: 0x0d2b45,
      waterReflect: 0x385778,
      waterFoam: 0xcfe4ff,
      waveAmp: 1.85,
      waveSpeed: 2.05,
      waveFreq: 0.098,
      waveChop: 0.92,
      windBase: -2.4,
      windGust: 5.2,
      rainIntensity: 1.0,
      lightningInterval: 5.2,
      boatLightIntensity: 7.2,
      exposure: 1.22,
    },
    ...s5,
  },
];
