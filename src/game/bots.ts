import * as THREE from 'three';
import { BoatLivery, BoatModelId, StageDefinition } from './types';
import { BoatRig, createBoatRig } from './boatModel';
import { ProceduralTextures } from './textures';
import { sampleCourseCenterX } from './levels';
import { sampleWaveHeight, sampleWaveNormal } from './ocean';
import { StageWorld } from './worldObjects';

const _botNormal = new THREE.Vector3();

export interface BotProfile {
  id: string;
  name: string;
  preferredModel: BoatModelId;
  livery: BoatLivery;
  skill: number; // 0.90..1.05 speed factor
  aggressiveness: number; // turbo burst frequency
  laneBias: number; // -1..1 preferred line inside channel
  startOffsetX: number;
  startOffsetZ: number;
}

export interface BotStageTier {
  level: number;
  label: string;
  baseMaxSpeed: number;
  steerGain: number;
  maxLateralSpeed: number;
  avoidLookAhead: number;
  avoidStrength: number;
  turboBonus: number;
  turboDuration: number;
  turboCooldownMult: number;
  rubberMin: number;
  rubberMax: number;
}

export const STAGE_BOT_TIERS: Record<number, BotStageTier> = {
  1: {
    level: 1,
    label: 'Iniciante',
    baseMaxSpeed: 35.5,
    steerGain: 0.12,
    maxLateralSpeed: 19,
    avoidLookAhead: 24,
    avoidStrength: 0.65,
    turboBonus: 8,
    turboDuration: 1.2,
    turboCooldownMult: 1.65,
    rubberMin: 0.78,
    rubberMax: 1.01,
  },
  2: {
    level: 2,
    label: 'Intermediário',
    baseMaxSpeed: 39.2,
    steerGain: 0.15,
    maxLateralSpeed: 22,
    avoidLookAhead: 30,
    avoidStrength: 0.8,
    turboBonus: 10.5,
    turboDuration: 1.5,
    turboCooldownMult: 1.28,
    rubberMin: 0.84,
    rubberMax: 1.06,
  },
  3: {
    level: 3,
    label: 'Avançado',
    baseMaxSpeed: 42.8,
    steerGain: 0.18,
    maxLateralSpeed: 25,
    avoidLookAhead: 34,
    avoidStrength: 0.9,
    turboBonus: 12.5,
    turboDuration: 1.75,
    turboCooldownMult: 1.0,
    rubberMin: 0.9,
    rubberMax: 1.11,
  },
  4: {
    level: 4,
    label: 'Profissional',
    baseMaxSpeed: 46.2,
    steerGain: 0.21,
    maxLateralSpeed: 28,
    avoidLookAhead: 38,
    avoidStrength: 0.96,
    turboBonus: 14.5,
    turboDuration: 2.0,
    turboCooldownMult: 0.82,
    rubberMin: 0.94,
    rubberMax: 1.15,
  },
  5: {
    level: 5,
    label: 'Mestre',
    baseMaxSpeed: 49.5,
    steerGain: 0.24,
    maxLateralSpeed: 31,
    avoidLookAhead: 42,
    avoidStrength: 1.0,
    turboBonus: 16.5,
    turboDuration: 2.25,
    turboCooldownMult: 0.68,
    rubberMin: 0.98,
    rubberMax: 1.2,
  },
  6: {
    level: 6,
    label: 'Explorador',
    baseMaxSpeed: 44.5,
    steerGain: 0.19,
    maxLateralSpeed: 26,
    avoidLookAhead: 36,
    avoidStrength: 0.9,
    turboBonus: 13,
    turboDuration: 1.85,
    turboCooldownMult: 0.95,
    rubberMin: 0.9,
    rubberMax: 1.12,
  },
  7: {
    level: 7,
    label: 'Ribeirinho',
    baseMaxSpeed: 47.2,
    steerGain: 0.21,
    maxLateralSpeed: 28,
    avoidLookAhead: 39,
    avoidStrength: 0.95,
    turboBonus: 14.5,
    turboDuration: 2.0,
    turboCooldownMult: 0.84,
    rubberMin: 0.94,
    rubberMax: 1.15,
  },
  8: {
    level: 8,
    label: 'Caçador',
    baseMaxSpeed: 49.8,
    steerGain: 0.23,
    maxLateralSpeed: 30,
    avoidLookAhead: 41,
    avoidStrength: 0.98,
    turboBonus: 16,
    turboDuration: 2.15,
    turboCooldownMult: 0.74,
    rubberMin: 0.96,
    rubberMax: 1.18,
  },
  9: {
    level: 9,
    label: 'Guardião',
    baseMaxSpeed: 52.0,
    steerGain: 0.25,
    maxLateralSpeed: 32,
    avoidLookAhead: 43,
    avoidStrength: 1.0,
    turboBonus: 17.5,
    turboDuration: 2.3,
    turboCooldownMult: 0.65,
    rubberMin: 0.99,
    rubberMax: 1.21,
  },
  10: {
    level: 10,
    label: 'Lenda',
    baseMaxSpeed: 54.0,
    steerGain: 0.27,
    maxLateralSpeed: 34,
    avoidLookAhead: 45,
    avoidStrength: 1.0,
    turboBonus: 19,
    turboDuration: 2.45,
    turboCooldownMult: 0.58,
    rubberMin: 1.01,
    rubberMax: 1.24,
  },
};

export function getBotTierForStage(stageId: number): BotStageTier {
  return STAGE_BOT_TIERS[stageId] ?? STAGE_BOT_TIERS[1];
}

export const BOT_PROFILES: BotProfile[] = [
  {
    id: 'bot-vega',
    name: 'Vega',
    preferredModel: 'vespera',
    livery: {
      id: 'bot-cobalt',
      name: 'Vega Azul',
      hull: 0x0369a1,
      deck: 0x082f49,
      stripe: 0x38bdf8,
      swatch: '#38bdf8',
      accentSwatch: '#0369a1',
    },
    skill: 1.01,
    aggressiveness: 0.9,
    laneBias: -0.45,
    startOffsetX: -7.5,
    startOffsetZ: -1.8,
  },
  {
    id: 'bot-brava',
    name: 'Brava',
    preferredModel: 'tubarao',
    livery: {
      id: 'bot-crimson',
      name: 'Brava Rubro',
      hull: 0x1e293b,
      deck: 0x0f172a,
      stripe: 0xef4444,
      swatch: '#ef4444',
      accentSwatch: '#1e293b',
    },
    skill: 0.96,
    aggressiveness: 0.72,
    laneBias: 0.42,
    startOffsetX: 7.5,
    startOffsetZ: -1.2,
  },
  {
    id: 'bot-iris',
    name: 'Íris',
    preferredModel: 'ciclone',
    livery: {
      id: 'bot-emerald',
      name: 'Íris Verde',
      hull: 0xecfdf5,
      deck: 0x064e3b,
      stripe: 0x10b981,
      swatch: '#10b981',
      accentSwatch: '#064e3b',
    },
    skill: 0.92,
    aggressiveness: 0.65,
    laneBias: 0.08,
    startOffsetX: 3.4,
    startOffsetZ: -4.2,
  },
];

export interface ActiveBot {
  profile: BotProfile;
  rig: BoatRig;
  label: THREE.Sprite;
  labelTex: THREE.CanvasTexture;
  x: number;
  y: number;
  z: number;
  vx: number;
  speed: number;
  yaw: number;
  pitch: number;
  roll: number;
  turboTimer: number;
  turboCooldown: number;
  isBoosting: boolean;
  finished: boolean;
  finishTime: number | null;
  laneTimer: number;
  laneTarget: number;
}

function createBotLabelSprite(name: string, accentHex: string): {
  sprite: THREE.Sprite;
  texture: THREE.CanvasTexture;
} {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 64;
  const ctx = c.getContext('2d')!;

  ctx.clearRect(0, 0, 256, 64);

  // Clean rounded dark label pill
  const w = 188;
  const h = 44;
  const x = (256 - w) / 2;
  const y = (64 - h) / 2;
  const r = 12;
  ctx.fillStyle = 'rgba(7, 17, 30, 0.78)';
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
  ctx.fill();

  ctx.strokeStyle = 'rgba(255, 255, 255, 0.2)';
  ctx.lineWidth = 2;
  ctx.stroke();

  // Accent dot matching boat livery
  ctx.fillStyle = accentHex;
  ctx.beginPath();
  ctx.arc(x + 26, 32, 8, 0, Math.PI * 2);
  ctx.fill();

  // Crisp rider name
  ctx.fillStyle = '#f8fafc';
  ctx.font = '700 24px "Oxanium", system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(name, x + 46, 33);

  const texture = new THREE.CanvasTexture(c);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.needsUpdate = true;

  const mat = new THREE.SpriteMaterial({
    map: texture,
    transparent: true,
    depthTest: true,
    depthWrite: false,
  });
  const sprite = new THREE.Sprite(mat);
  sprite.scale.set(4.6, 1.15, 1);
  sprite.position.set(0, 3.6, 0);
  return { sprite, texture };
}

function pickDistinctModel(preferred: BoatModelId, used: Set<BoatModelId>): BoatModelId {
  if (!used.has(preferred)) return preferred;
  const fallbackOrder: BoatModelId[] = ['bastiao', 'marlin', 'ciclone', 'tubarao', 'vespera'];
  for (const id of fallbackOrder) {
    if (!used.has(id)) return id;
  }
  return preferred;
}

export function spawnBots(
  scene: THREE.Scene,
  textures: ProceduralTextures,
  isSoftwareGl: boolean,
  playerBoatId: BoatModelId,
): ActiveBot[] {
  const used = new Set<BoatModelId>([playerBoatId]);
  const bots: ActiveBot[] = [];

  for (const profile of BOT_PROFILES) {
    const modelId = pickDistinctModel(profile.preferredModel, used);
    used.add(modelId);
    const rig = createBoatRig(textures, profile.livery, isSoftwareGl, modelId);
    const { sprite, texture } = createBotLabelSprite(profile.name, profile.livery.swatch);
    rig.root.add(sprite);
    rig.root.visible = false;
    scene.add(rig.root);

    bots.push({
      profile,
      rig,
      label: sprite,
      labelTex: texture,
      x: 0,
      y: 0,
      z: 0,
      vx: 0,
      speed: 0,
      yaw: 0,
      pitch: 0,
      roll: 0,
      turboTimer: 0,
      turboCooldown: 4 + Math.random() * 5,
      isBoosting: false,
      finished: false,
      finishTime: null,
      laneTimer: 1.5 + Math.random() * 2,
      laneTarget: profile.laneBias,
    });
  }

  return bots;
}

export function resetBotsAtStart(
  bots: ActiveBot[],
  stage: StageDefinition,
  worldTime: number,
  visible: boolean,
): void {
  const w = stage.weather;
  const tier = getBotTierForStage(stage.id);
  const maxLane = Math.max(4, stage.channelHalfWidth * 0.56);
  for (const bot of bots) {
    const baseZ = bot.profile.startOffsetZ;
    const centerX = sampleCourseCenterX(baseZ, stage.curve);
    const xOffset = THREE.MathUtils.clamp(bot.profile.startOffsetX, -maxLane, maxLane);
    bot.x = centerX + xOffset;
    bot.z = baseZ;
    bot.y = sampleWaveHeight(bot.x, bot.z, worldTime, w.waveAmp, w.waveFreq, w.waveSpeed, w.waveChop) - 0.1;
    bot.vx = 0;
    bot.speed = 0;
    bot.yaw = 0;
    bot.pitch = 0;
    bot.roll = 0;
    bot.turboTimer = 0;
    bot.turboCooldown = (3.8 + Math.random() * 4.5) * tier.turboCooldownMult;
    bot.isBoosting = false;
    bot.finished = false;
    bot.finishTime = null;
    bot.laneTimer = 1.6 + Math.random() * 2.2;
    bot.laneTarget = bot.profile.laneBias;

    bot.rig.setSpotlightIntensity(w.boatLightIntensity * 0.7);
    bot.rig.setTurboVisual(false, worldTime);
    bot.rig.root.position.set(bot.x, bot.y, bot.z);
    bot.rig.hullGroup.rotation.set(0, 0, 0);
    bot.rig.root.visible = visible;
  }
}

export function updateBotsIdle(
  bots: ActiveBot[],
  stage: StageDefinition,
  worldTime: number,
  dt: number,
): void {
  const w = stage.weather;
  for (const bot of bots) {
    if (!bot.rig.root.visible) continue;
    const waveY = sampleWaveHeight(bot.x, bot.z, worldTime, w.waveAmp, w.waveFreq, w.waveSpeed, w.waveChop);
    bot.y = THREE.MathUtils.damp(bot.y, waveY - 0.12, 8, dt);
    sampleWaveNormal(bot.x, bot.z, worldTime, w.waveAmp, w.waveFreq, w.waveSpeed, w.waveChop, _botNormal);
    bot.rig.root.position.set(bot.x, bot.y, bot.z);
    bot.rig.hullGroup.rotation.set(_botNormal.z * 0.22, 0, -_botNormal.x * 0.28);
    bot.rig.setPropSpin(dt, 0.25, 0);
  }
}

export function updateBotsRace(
  bots: ActiveBot[],
  stage: StageDefinition,
  stageWorld: StageWorld | null,
  playerX: number,
  playerZ: number,
  elapsedTime: number,
  worldTime: number,
  dt: number,
): void {
  const w = stage.weather;
  const tier = getBotTierForStage(stage.id);

  for (let i = 0; i < bots.length; i++) {
    const bot = bots[i];
    bot.rig.root.visible = true;

    // Periodic lane shifts along the spline for lively racing
    bot.laneTimer -= dt;
    if (bot.laneTimer <= 0) {
      bot.laneTimer = Math.max(1.2, 2.4 - tier.level * 0.18) + Math.random() * 2.2;
      bot.laneTarget = THREE.MathUtils.clamp(
        bot.profile.laneBias + (Math.random() - 0.5) * 0.95,
        -0.7,
        0.7,
      );
    }

    // Rubber-banding scales with stage tier so higher stages stay relentlessly competitive
    const distDiff = bot.z - playerZ; // positive = bot is behind player
    const rubberBand = bot.finished
      ? 0.55
      : THREE.MathUtils.clamp(1 + distDiff * 0.0024, tier.rubberMin, tier.rubberMax);

    // Stage-scaled turbo bursts
    if (!bot.finished) {
      if (bot.turboTimer > 0) {
        bot.turboTimer -= dt;
        bot.isBoosting = bot.turboTimer > 0;
      } else {
        bot.isBoosting = false;
        bot.turboCooldown -= dt;
        if (bot.turboCooldown <= 0) {
          bot.turboTimer = tier.turboDuration * (0.85 + Math.random() * 0.35);
          bot.turboCooldown =
            ((6.2 + Math.random() * 4.5) * tier.turboCooldownMult) / bot.profile.aggressiveness;
        }
      }
    } else {
      bot.isBoosting = false;
    }

    const targetSpeed =
      tier.baseMaxSpeed * bot.profile.skill * rubberBand + (bot.isBoosting ? tier.turboBonus : 0);
    bot.speed = THREE.MathUtils.damp(
      bot.speed,
      targetSpeed,
      bot.isBoosting ? 2.6 + tier.level * 0.25 : 1.9 + tier.level * 0.18,
      dt,
    );

    // Desired X along the course curve + stage-scaled obstacle avoidance
    const lookAheadZ = bot.z - (18 + tier.level * 1.8);
    let desiredX =
      sampleCourseCenterX(lookAheadZ, stage.curve) +
      bot.laneTarget * stage.channelHalfWidth * 0.65;

    if (stageWorld && !bot.finished) {
      // Avoid sea mines ahead
      for (const m of stageWorld.mines) {
        if (!m.active) continue;
        const dz = bot.z - m.z;
        if (dz > 2 && dz < tier.avoidLookAhead) {
          const dx = desiredX - m.x;
          if (Math.abs(dx) < m.radius + 4.8) {
            desiredX += (dx >= 0 ? 1 : -1) * 7.8 * tier.avoidStrength;
          }
        }
      }
      // Avoid moving cargo barges ahead
      for (const bg of stageWorld.barges) {
        const dz = bot.z - bg.z;
        if (dz > 2 && dz < tier.avoidLookAhead + 6) {
          const dx = desiredX - bg.x;
          if (Math.abs(dx) < bg.length * 0.5 + 4.4) {
            desiredX += (dx >= 0 ? 1 : -1) * (bg.length * 0.48 + 3.6) * tier.avoidStrength;
          }
        }
      }
    }

    // Clamp inside channel buoys
    const centerNow = sampleCourseCenterX(bot.z, stage.curve);
    const hardLimit = stage.channelHalfWidth - 2.6;
    desiredX = THREE.MathUtils.clamp(desiredX, centerNow - hardLimit, centerNow + hardLimit);

    const steerErr = desiredX - bot.x;
    const steer = THREE.MathUtils.clamp(steerErr * tier.steerGain, -1, 1);
    const targetVx = steer * tier.maxLateralSpeed;
    bot.vx = THREE.MathUtils.damp(bot.vx, targetVx, 4.4 + tier.level * 0.45, dt);

    bot.x += bot.vx * dt;
    bot.z -= bot.speed * dt;

    // Bot-to-bot gentle separation so rivals never clip inside each other
    for (let j = 0; j < bots.length; j++) {
      if (i === j) continue;
      const other = bots[j];
      const dx = bot.x - other.x;
      const dz = bot.z - other.z;
      const dSq = dx * dx + dz * dz;
      if (dSq > 0.01 && dSq < 4.2 * 4.2) {
        const d = Math.sqrt(dSq);
        const push = (4.2 - d) * 4.0 * dt;
        bot.x += (dx / d) * push;
      }
    }

    // Wave buoyancy & banking
    const waveY = sampleWaveHeight(bot.x, bot.z, worldTime, w.waveAmp, w.waveFreq, w.waveSpeed, w.waveChop);
    bot.y = THREE.MathUtils.damp(bot.y, waveY - 0.13, 9, dt);
    sampleWaveNormal(bot.x, bot.z, worldTime, w.waveAmp, w.waveFreq, w.waveSpeed, w.waveChop, _botNormal);

    bot.yaw = THREE.MathUtils.damp(bot.yaw, -steer * 0.24 - bot.vx * 0.008, 7, dt);
    bot.pitch = THREE.MathUtils.damp(bot.pitch, 0.05 + (bot.speed / 58) * 0.1 + _botNormal.z * 0.25, 7, dt);
    bot.roll = THREE.MathUtils.damp(bot.roll, -steer * 0.3 - _botNormal.x * 0.24, 8, dt);

    bot.rig.root.position.set(bot.x, bot.y, bot.z);
    bot.rig.hullGroup.rotation.order = 'YXZ';
    bot.rig.hullGroup.rotation.set(bot.pitch, bot.yaw, bot.roll);
    bot.rig.contactShadow.position.y = Math.max(0.06, waveY - bot.y + 0.08);
    bot.rig.setPropSpin(dt, bot.speed / 42, steer);
    bot.rig.setTurboVisual(bot.isBoosting, worldTime + i * 1.7);

    // Fade label smoothly with distance so the horizon stays clean
    const distToPlayer = Math.hypot(bot.x - playerX, bot.z - playerZ);
    const labelOpacity = THREE.MathUtils.clamp(1.2 - distToPlayer / 135, 0.15, 0.95);
    (bot.label.material as THREE.SpriteMaterial).opacity = labelOpacity;
    bot.label.visible = distToPlayer < 150;

    // Record bot finish crossing
    if (!bot.finished && bot.z <= -stage.courseLength) {
      bot.finished = true;
      bot.finishTime = elapsedTime;
    }
  }
}

export function disposeBots(scene: THREE.Scene, bots: ActiveBot[]): void {
  for (const bot of bots) {
    scene.remove(bot.rig.root);
    bot.labelTex.dispose();
    (bot.label.material as THREE.SpriteMaterial).dispose();
    bot.rig.dispose();
  }
}
