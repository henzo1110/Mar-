import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  BOAT_LIVERIES,
  BoatModelId,
  BoatPhysicsStats,
  CameraMode,
  GamePhase,
  HudEventFlash,
  HudSnapshot,
  InputState,
  RacerStanding,
  StageDefinition,
} from './types';
import { getBoatSpec } from './boats';
import { STAGES, sampleCourseCenterX } from './levels';
import { createProceduralTextures, ProceduralTextures } from './textures';
import { createOceanSystem, OceanSystem, sampleWaveHeight, sampleWaveNormal } from './ocean';
import { BoatRig, createBoatRig } from './boatModel';
import { createSkyAndWeather, SkyAndWeatherSystem } from './skyAndWeather';
import { buildStageWorld, StageWorld } from './worldObjects';
import { BoatAudioEngine } from './audio';
import {
  ActiveBot,
  disposeBots,
  resetBotsAtStart,
  spawnBots,
  updateBotsIdle,
  updateBotsRace,
} from './bots';

// Reusable scratch objects to keep the render loop GC-free
const _waveNormal = new THREE.Vector3();
const _targetCamPos = new THREE.Vector3();
const _targetLook = new THREE.Vector3();
const _currentLook = new THREE.Vector3();

function detectSoftwareGl(): boolean {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

export interface BoatEngineCallbacks {
  onHudUpdate: (snapshot: HudSnapshot) => void;
  onStageFinished: (
    stageId: number,
    stars: number,
    time: number,
    score: number,
    coinsEarned: number,
  ) => { isNewBestTime: boolean; isNewBestScore: boolean };
  onCoinsEarned?: (amount: number) => void;
  onContextLost?: () => void;
  onToggleFullscreen?: () => void;
}

export class BoatGameEngine {
  private container: HTMLElement;
  private callbacks: BoatEngineCallbacks;
  private isSoftwareGl: boolean;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private sunLight: THREE.DirectionalLight;
  private hemiLight: THREE.HemisphereLight;
  private rimLight: THREE.DirectionalLight;
  private lightningLight: THREE.DirectionalLight;
  private textures: ProceduralTextures;
  private ocean: OceanSystem;
  private sky: SkyAndWeatherSystem;
  private boat: BoatRig;
  private audio = new BoatAudioEngine();
  private stageWorld: StageWorld | null = null;
  private stage: StageDefinition = STAGES[0];
  private phase: GamePhase = 'menu';
  private cameraMode: CameraMode = 'chase';
  private liveryId = 'amber';
  private boatModelId: BoatModelId = 'marlin';
  private boatStats: BoatPhysicsStats = getBoatSpec('marlin').physics;
  private shopAngleOffset = 0;
  private bots: ActiveBot[] = [];

  // Simulation state
  private frameId = 0;
  private disposed = false;
  private clock = new THREE.Clock();
  private worldTime = 0;
  private hudEmitAccum = 0;

  // Boat physics
  private boatX = 0;
  private boatY = 0;
  private boatZ = 0;
  private boatVx = 0;
  private boatVy = 0;
  private boatSpeed = 0; // forward speed along -Z
  private boatYaw = 0;
  private boatPitch = 0;
  private boatRoll = 0;
  private isAirborne = false;
  private airTime = 0;
  private lastRampId = -1;
  private boost = 75;
  private isBoosting = false;
  private hull = 100;
  private invulnTimer = 0;
  private hitShake = 0;
  private damageFlash = 0;
  private warningOffCourse = false;

  // Race stats
  private countdownTimer = 0;
  private lastCountdownInt = 4;
  private elapsedTime = 0;
  private timeRemaining = 60;
  private score = 0;
  private combo = 1;
  private comboTimer = 0;
  private checkpointsPassed = 0;
  private coinsCollected = 0;
  private bonusCoins = 0;
  private coinStreak = 0;
  private coinStreakTimer = 0;
  private playerFinished = false;
  private playerFinishTime: number | null = null;
  private racePosition = 1;
  private standings: RacerStanding[] = [];
  private resultStars = 0;
  private resultReason: 'finish' | 'timeout' | 'hull' = 'finish';
  private isNewBestTime = false;
  private isNewBestScore = false;

  // Weather dynamics
  private lightningTimer = 6;
  private lightningFlash = 0;
  private windCurrent = 0;

  // Event flash
  private eventFlash: HudEventFlash | null = null;
  private eventFlashTimer = 0;
  private eventFlashSeq = 1;

  // Near-miss tracking
  private nearMissIds = new Set<number>();

  // Input
  private input: InputState = {
    left: false,
    right: false,
    up: false,
    down: false,
    boost: false,
    steerAnalog: 0,
  };

  private keyDownHandler: (e: KeyboardEvent) => void;
  private keyUpHandler: (e: KeyboardEvent) => void;
  private resizeHandler: () => void;
  private resizeObserver: ResizeObserver | null = null;
  private contextLostHandler: (e: Event) => void;
  private sprayAccum = 0;

  constructor(
    container: HTMLElement,
    initialStageId: number,
    initialLiveryId: string,
    initialBoatId: BoatModelId,
    initialMuted: boolean,
    callbacks: BoatEngineCallbacks,
  ) {
    this.container = container;
    this.callbacks = callbacks;
    this.liveryId = initialLiveryId;
    this.boatModelId = initialBoatId;
    this.boatStats = getBoatSpec(initialBoatId).physics;
    this.audio.setMuted(initialMuted);

    this.isSoftwareGl = detectSoftwareGl();
    const isMobile =
      /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent) ||
      (window.matchMedia && window.matchMedia('(pointer: coarse)').matches);

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.1;
    const targetDpr = this.isSoftwareGl
      ? 1
      : isMobile
        ? Math.min(window.devicePixelRatio || 1, 1.85)
        : Math.min(window.devicePixelRatio || 1, 2.0);
    this.renderer.setPixelRatio(targetDpr);
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.setSize(container.clientWidth || window.innerWidth, container.clientHeight || window.innerHeight);

    container.innerHTML = '';
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.fog = new THREE.FogExp2(0x9bd3ec, 0.0022);

    // Zero-dependency studio environment reflections for chrome/clearcoat/brass
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    const initW = container.clientWidth || window.innerWidth;
    const initH = Math.max(1, container.clientHeight || window.innerHeight);
    const initAspect = initW / initH;
    const initFov = initAspect < 1 ? 62 + THREE.MathUtils.clamp((1 - initAspect) * 34, 0, 16) : 62;
    this.camera = new THREE.PerspectiveCamera(initFov, initAspect, 0.5, 560);

    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();
    this.textures = createProceduralTextures(maxAniso);

    // Balanced outdoor 3-point + hemisphere lighting rig
    this.hemiLight = new THREE.HemisphereLight(0x87cefa, 0x0e4d64, 1.05);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(0xfff3d1, 2.45);
    this.sunLight.castShadow = !this.isSoftwareGl;
    const shadowRes = isMobile ? 1024 : 2048;
    this.sunLight.shadow.mapSize.set(shadowRes, shadowRes);
    this.sunLight.shadow.camera.near = 5;
    this.sunLight.shadow.camera.far = 110;
    const d = 22;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.bias = -0.00035;
    this.sunLight.shadow.normalBias = 0.018;
    this.scene.add(this.sunLight, this.sunLight.target);

    this.rimLight = new THREE.DirectionalLight(0x7dd3fc, 0.65);
    this.rimLight.position.set(0, 18, 40);
    this.scene.add(this.rimLight);

    this.lightningLight = new THREE.DirectionalLight(0xdbeafe, 0);
    this.lightningLight.position.set(25, 65, -40);
    this.scene.add(this.lightningLight);

    const startStage = STAGES.find((s) => s.id === initialStageId) ?? STAGES[0];
    this.stage = startStage;

    this.ocean = createOceanSystem(startStage.weather, this.isSoftwareGl, isMobile);
    this.scene.add(this.ocean.mesh);

    this.sky = createSkyAndWeather(startStage.weather, this.textures, this.isSoftwareGl, isMobile);
    this.scene.add(this.sky.skyMesh, this.sky.rainMesh, this.sky.sprayPoints);

    const livery = BOAT_LIVERIES.find((l) => l.id === this.liveryId) ?? BOAT_LIVERIES[0];
    this.boat = createBoatRig(this.textures, livery, this.isSoftwareGl, this.boatModelId);
    this.scene.add(this.boat.root);

    this.bots = spawnBots(this.scene, this.textures, this.isSoftwareGl, this.boatModelId);

    this.loadStage(startStage.id);
    this.resetBoatAtStart();
    _currentLook.set(this.boatX, this.boatY + 1.4, this.boatZ - 8);

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    // Event bindings
    this.keyDownHandler = (e: KeyboardEvent) => this.handleKey(e, true);
    this.keyUpHandler = (e: KeyboardEvent) => this.handleKey(e, false);
    this.resizeHandler = () => this.handleResize();
    this.contextLostHandler = (e: Event) => {
      e.preventDefault();
      this.callbacks.onContextLost?.();
    };

    window.addEventListener('keydown', this.keyDownHandler);
    window.addEventListener('keyup', this.keyUpHandler);
    window.addEventListener('resize', this.resizeHandler);
    if (typeof ResizeObserver !== 'undefined') {
      this.resizeObserver = new ResizeObserver(() => this.handleResize());
      this.resizeObserver.observe(container);
    }
    this.renderer.domElement.addEventListener('webglcontextlost', this.contextLostHandler);

    this.emitHud();
    this.clock.start();
    this.tick();
  }

  private handleKey(e: KeyboardEvent, down: boolean): void {
    const code = e.code;
    if (
      code === 'ArrowUp' ||
      code === 'ArrowDown' ||
      code === 'ArrowLeft' ||
      code === 'ArrowRight' ||
      code === 'Space'
    ) {
      e.preventDefault();
    }

    if (down) {
      this.audio.unlock();
      if (code === 'KeyP' || code === 'Escape') {
        if (this.phase === 'playing') this.pause();
        else if (this.phase === 'paused') this.resume();
        return;
      }
      if (code === 'KeyC' && (this.phase === 'playing' || this.phase === 'countdown')) {
        this.cycleCameraMode();
        return;
      }
      if (code === 'KeyR' && (this.phase === 'playing' || this.phase === 'paused' || this.phase === 'gameover' || this.phase === 'victory')) {
        this.startRace(this.stage.id);
        return;
      }
      if (code === 'KeyM') {
        this.toggleMute();
        return;
      }
      if (code === 'KeyF') {
        this.callbacks.onToggleFullscreen?.();
        return;
      }
    }

    if (code === 'ArrowLeft' || code === 'KeyA') this.input.left = down;
    if (code === 'ArrowRight' || code === 'KeyD') this.input.right = down;
    if (code === 'ArrowUp' || code === 'KeyW') this.input.up = down;
    if (code === 'ArrowDown' || code === 'KeyS') this.input.down = down;
    if (code === 'Space' || code === 'ShiftLeft' || code === 'ShiftRight') this.input.boost = down;
  }

  private handleResize(): void {
    if (this.disposed) return;
    const w = this.container.clientWidth || window.innerWidth;
    const h = Math.max(1, this.container.clientHeight || window.innerHeight);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  }

  public setTouchInput(partial: Partial<InputState>): void {
    this.audio.unlock();
    Object.assign(this.input, partial);
  }

  public setLivery(liveryId: string): void {
    this.liveryId = liveryId;
    const found = BOAT_LIVERIES.find((l) => l.id === liveryId) ?? BOAT_LIVERIES[0];
    this.boat.applyLivery(found);
  }

  public setBoatModel(modelId: BoatModelId): void {
    if (this.boatModelId === modelId && this.boat.modelId === modelId) return;
    this.boatModelId = modelId;
    this.boatStats = getBoatSpec(modelId).physics;
    const prevPos = this.boat.root.position.clone();
    const prevRot = this.boat.hullGroup.rotation.clone();
    this.scene.remove(this.boat.root);
    this.boat.dispose();

    const livery = BOAT_LIVERIES.find((l) => l.id === this.liveryId) ?? BOAT_LIVERIES[0];
    this.boat = createBoatRig(this.textures, livery, this.isSoftwareGl, modelId);
    this.boat.root.position.copy(prevPos);
    this.boat.hullGroup.rotation.copy(prevRot);
    this.boat.setSpotlightIntensity(this.stage.weather.boatLightIntensity);
    this.scene.add(this.boat.root);
    this.shopAngleOffset += 0.35;

    // Refresh rival boats so they always use distinct hulls from the player
    disposeBots(this.scene, this.bots);
    this.bots = spawnBots(this.scene, this.textures, this.isSoftwareGl, modelId);
  }

  public setShopMode(active: boolean, boatId?: BoatModelId): void {
    if (boatId) this.setBoatModel(boatId);
    this.phase = active ? 'shop' : 'menu';
    if (active) {
      this.boatSpeed = 0;
      this.boatVx = 0;
    }
    this.emitHud();
  }

  public playPurchaseSound(): void {
    this.audio.unlock();
    this.audio.playPurchase();
  }

  public toggleMute(): boolean {
    const next = !this.audio.isMuted();
    this.audio.unlock();
    this.audio.setMuted(next);
    this.emitHud();
    return next;
  }

  public setSfxVolume(vol: number): void {
    this.audio.setSfxVolume(vol);
  }

  public setMusicVolume(vol: number): void {
    this.audio.setMusicVolume(vol);
  }

  public unlockAudio(): void {
    this.audio.unlock();
  }

  public cycleCameraMode(): void {
    const order: CameraMode[] = ['chase', 'close', 'cockpit'];
    const idx = (order.indexOf(this.cameraMode) + 1) % order.length;
    this.cameraMode = order[idx];
    this.emitHud();
  }

  public selectPreviewStage(stageId: number): void {
    this.loadStage(stageId);
    this.phase = 'menu';
    this.resetBoatAtStart();
    this.emitHud();
  }

  public startRace(stageId?: number): void {
    this.audio.unlock();
    const targetId = stageId ?? this.stage.id;
    this.phase = 'countdown';
    this.loadStage(targetId);
    this.resetBoatAtStart();
    resetBotsAtStart(this.bots, this.stage, this.worldTime, true);
    this.countdownTimer = 2.6;
    this.lastCountdownInt = 4;
    this.elapsedTime = 0;
    this.timeRemaining = this.stage.timeLimit;
    this.score = 0;
    this.combo = 1;
    this.comboTimer = 0;
    this.checkpointsPassed = 0;
    this.coinsCollected = 0;
    this.bonusCoins = 0;
    this.coinStreak = 0;
    this.coinStreakTimer = 0;
    this.playerFinished = false;
    this.playerFinishTime = null;
    this.updateStandings();
    this.isNewBestTime = false;
    this.isNewBestScore = false;
    this.eventFlash = null;
    this.eventFlashTimer = 0;
    this.nearMissIds.clear();
    this.emitHud();
  }

  public pause(): void {
    if (this.phase === 'playing') {
      this.phase = 'paused';
      this.emitHud();
    }
  }

  public resume(): void {
    if (this.phase === 'paused') {
      this.phase = 'playing';
      this.clock.getDelta();
      this.emitHud();
    }
  }

  public returnToMenu(): void {
    this.phase = 'menu';
    this.resetBoatAtStart();
    this.emitHud();
  }

  private loadStage(stageId: number): void {
    const found = STAGES.find((s) => s.id === stageId) ?? STAGES[0];
    this.stage = found;

    if (this.stageWorld) {
      this.scene.remove(this.stageWorld.group);
      this.stageWorld.dispose();
      this.stageWorld = null;
    }

    this.stageWorld = buildStageWorld(found, this.textures);
    this.scene.add(this.stageWorld.group);

    // Apply weather lighting, fog, ocean, sky & boat lights
    const w = found.weather;
    this.scene.fog = new THREE.FogExp2(w.fogColor, w.fogDensity);
    this.renderer.toneMappingExposure = w.exposure;
    this.sunLight.color.setHex(w.sunColor);
    this.sunLight.intensity = w.sunIntensity;
    this.hemiLight.color.setHex(w.hemiSky);
    this.hemiLight.groundColor.setHex(w.hemiGround);
    this.hemiLight.intensity = w.hemiIntensity;
    this.rimLight.color.setHex(w.rimColor);
    this.rimLight.intensity = w.rimIntensity;

    this.ocean.applyWeather(w);
    this.sky.applyWeather(w);
    this.boat.setSpotlightIntensity(w.boatLightIntensity);
    this.audio.setBiomeTheme(found.biome === 'amazon');
    this.lightningTimer = w.lightningInterval > 0 ? w.lightningInterval * 0.6 : 999;
    this.lightningFlash = 0;
  }

  private resetBoatAtStart(): void {
    this.boatZ = 0;
    this.boatX = sampleCourseCenterX(0, this.stage.curve);
    const w = this.stage.weather;
    this.boatY = sampleWaveHeight(this.boatX, this.boatZ, this.worldTime, w.waveAmp, w.waveFreq, w.waveSpeed, w.waveChop);
    this.boatVx = 0;
    this.boatVy = 0;
    this.boatSpeed = 0;
    this.boatYaw = 0;
    this.boatPitch = 0;
    this.boatRoll = 0;
    this.isAirborne = false;
    this.airTime = 0;
    this.lastRampId = -1;
    this.boost = 80;
    this.isBoosting = false;
    this.hull = 100;
    this.invulnTimer = 0;
    this.hitShake = 0;
    this.damageFlash = 0;
    this.warningOffCourse = false;
    this.boat.setDamageBlink(true);
    this.boat.setTurboVisual(false, this.worldTime);
    this.boat.root.position.set(this.boatX, this.boatY, this.boatZ);
    this.boat.hullGroup.rotation.set(0, 0, 0);
    const showBots = this.phase === 'countdown' || this.phase === 'playing';
    resetBotsAtStart(this.bots, this.stage, this.worldTime, showBots);
    this.updateStandings();
  }

  private triggerFlash(text: string, tone: HudEventFlash['tone']): void {
    this.eventFlash = {
      id: this.eventFlashSeq++,
      text,
      tone,
    };
    this.eventFlashTimer = 1.6;
  }

  private updateStandings(): void {
    const playerLivery = BOAT_LIVERIES.find((l) => l.id === this.liveryId) ?? BOAT_LIVERIES[0];
    const entries: Array<{
      id: string;
      name: string;
      isPlayer: boolean;
      finished: boolean;
      finishTime: number | null;
      z: number;
      color: string;
    }> = [
      {
        id: 'player',
        name: 'Você',
        isPlayer: true,
        finished: this.playerFinished,
        finishTime: this.playerFinishTime,
        z: this.boatZ,
        color: playerLivery.swatch,
      },
      ...this.bots.map((b) => ({
        id: b.profile.id,
        name: b.profile.name,
        isPlayer: false,
        finished: b.finished,
        finishTime: b.finishTime,
        z: b.z,
        color: b.profile.livery.swatch,
      })),
    ];

    entries.sort((a, b) => {
      if (a.finished && b.finished) {
        return (a.finishTime ?? 9999) - (b.finishTime ?? 9999);
      }
      if (a.finished !== b.finished) return a.finished ? -1 : 1;
      return a.z - b.z; // more negative z = further ahead
    });

    this.standings = entries.map((e, idx) => ({
      id: e.id,
      name: e.name,
      isPlayer: e.isPlayer,
      position: idx + 1,
      finished: e.finished,
      finishTime: e.finishTime,
      color: e.color,
    }));

    const playerEntry = this.standings.find((s) => s.isPlayer);
    this.racePosition = playerEntry ? playerEntry.position : 1;
  }

  private finishStage(reason: 'finish' | 'timeout' | 'hull'): void {
    this.resultReason = reason;
    if (reason === 'finish') {
      this.playerFinished = true;
      this.playerFinishTime = this.elapsedTime;
      this.updateStandings();
      this.phase = 'victory';
      const [, t2, t3] = this.stage.targetTimes;
      this.resultStars = this.elapsedTime <= t3 ? 3 : this.elapsedTime <= t2 ? 2 : 1;
      const timeBonus = Math.round(Math.max(0, this.timeRemaining) * 45);
      const hullBonus = Math.round(this.hull * 12);
      this.score += timeBonus + hullBonus;
      const podiumBonuses = [50, 30, 15, 5];
      this.bonusCoins = podiumBonuses[Math.min(3, Math.max(0, this.racePosition - 1))];
      const totalEarned = this.coinsCollected + this.bonusCoins;
      const res = this.callbacks.onStageFinished(
        this.stage.id,
        this.resultStars,
        this.elapsedTime,
        this.score,
        totalEarned,
      );
      this.isNewBestTime = res.isNewBestTime;
      this.isNewBestScore = res.isNewBestScore;
      this.audio.playVictory();
    } else {
      this.updateStandings();
      this.bonusCoins = 0;
      if (this.coinsCollected > 0) {
        this.callbacks.onCoinsEarned?.(this.coinsCollected);
      }
      this.phase = 'gameover';
      this.resultStars = 0;
      this.audio.playImpact();
    }
    this.emitHud();
  }

  private afterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) {
        gl.deleteSync(sync);
        return;
      }
      const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private tick = (): void => {
    if (this.disposed) return;

    const rawDt = this.clock.getDelta();
    const dt = Math.min(rawDt, 0.035);

    if (this.phase !== 'paused') {
      this.worldTime += dt;
      this.updateSimulation(dt);
    }

    this.renderer.render(this.scene, this.camera);

    if (this.isSoftwareGl) {
      this.afterDraw(this.tick);
    } else {
      this.frameId = requestAnimationFrame(this.tick);
    }
  };

  private updateSimulation(dt: number): void {
    const w = this.stage.weather;

    // Cross-wind oscillation
    this.windCurrent =
      w.windBase +
      Math.sin(this.worldTime * 0.42) * w.windGust * 0.65 +
      Math.sin(this.worldTime * 1.15) * w.windGust * 0.35;

    // Dynamic lightning in rain / storm stages
    if (w.lightningInterval > 0) {
      this.lightningTimer -= dt;
      if (this.lightningTimer <= 0) {
        this.lightningFlash = 1.0;
        this.lightningTimer = w.lightningInterval * (0.6 + Math.random() * 0.8);
        this.hitShake = Math.max(this.hitShake, 0.35);
        this.audio.playThunder();
      }
      if (this.lightningFlash > 0) {
        this.lightningFlash = Math.max(0, this.lightningFlash - dt * 2.6);
      }
    } else {
      this.lightningFlash = 0;
    }

    this.lightningLight.intensity = this.lightningFlash * 5.2;
    this.sky.setLightning(this.lightningFlash);

    if (this.eventFlashTimer > 0) {
      this.eventFlashTimer -= dt;
      if (this.eventFlashTimer <= 0) this.eventFlash = null;
    }

    if (this.damageFlash > 0) {
      this.damageFlash = Math.max(0, this.damageFlash - dt * 2.2);
    }
    if (this.hitShake > 0) {
      this.hitShake = Math.max(0, this.hitShake - dt * 3.2);
    }
    if (this.invulnTimer > 0) {
      this.invulnTimer -= dt;
      this.boat.setDamageBlink(Math.floor(this.invulnTimer * 18) % 2 === 0);
      if (this.invulnTimer <= 0) this.boat.setDamageBlink(true);
    }

    if (this.phase === 'menu' || this.phase === 'victory' || this.phase === 'gameover') {
      this.updateAttractMode(dt);
    } else if (this.phase === 'shop') {
      this.updateWaveBuoyancyIdle(dt);
      this.shopAngleOffset += dt * 0.42;
      this.boat.hullGroup.rotation.y = this.shopAngleOffset * 0.25;
    } else if (this.phase === 'countdown') {
      this.countdownTimer -= dt;
      const cInt = Math.ceil(this.countdownTimer);
      if (cInt < this.lastCountdownInt && cInt >= 1) {
        this.lastCountdownInt = cInt;
        this.audio.playCountdownBeep(false);
      }
      this.updateWaveBuoyancyIdle(dt);
      updateBotsIdle(this.bots, this.stage, this.worldTime, dt);
      if (this.countdownTimer <= 0) {
        this.phase = 'playing';
        this.audio.playCountdownBeep(true);
        this.triggerFlash('LARGADA!', 'amber');
        this.emitHud();
      }
    } else if (this.phase === 'playing') {
      this.updateGameplay(dt);
      updateBotsRace(
        this.bots,
        this.stage,
        this.stageWorld,
        this.boatX,
        this.boatZ,
        this.elapsedTime,
        this.worldTime,
        dt,
      );
      this.resolvePlayerBotContacts();
      this.updateStandings();
    }

    // Update animated world props (buoys, mines, rings, barges, lighthouses)
    this.updateWorldProps(dt);

    // Update ocean centered around player boat (denser vertex focus slightly ahead)
    this.ocean.update(
      this.worldTime,
      this.boatX,
      this.boatZ - 26,
      this.boatX,
      this.boatZ,
      this.boatSpeed,
      this.boatYaw,
      this.lightningFlash,
    );

    // Update sky, rain & spray particles
    this.sky.update(dt, this.worldTime, this.boatX, this.boatY, this.boatZ, this.windCurrent);

    // Track directional sun shadow frustum to stay razor-sharp on boat
    const sunDir = w.sunDirection;
    this.sunLight.position.set(
      this.boatX + sunDir[0] * 55,
      this.boatY + sunDir[1] * 55,
      this.boatZ + sunDir[2] * 55,
    );
    this.sunLight.target.position.set(this.boatX, this.boatY, this.boatZ - 8);

    // Update camera with smooth exponential damping
    this.updateCamera(dt);

    // Update continuous audio engine
    this.audio.updateContinuous(
      this.phase === 'playing',
      this.boatSpeed / 42,
      this.isBoosting,
      this.isAirborne,
      w.rainIntensity,
    );

    // Throttled HUD updates (~12Hz) to eliminate React re-render jank on mobile
    this.hudEmitAccum += dt;
    if (this.hudEmitAccum >= 0.082) {
      this.hudEmitAccum = 0;
      this.emitHud();
    }
  }

  private updateAttractMode(dt: number): void {
    const w = this.stage.weather;
    // Smooth cruise along the stage curve in background showcase
    this.boatZ -= 11 * dt;
    if (this.boatZ < -this.stage.courseLength + 120) {
      this.boatZ = 0;
    }
    const targetX = sampleCourseCenterX(this.boatZ, this.stage.curve);
    const nextX = sampleCourseCenterX(this.boatZ - 6, this.stage.curve);
    this.boatX = THREE.MathUtils.damp(this.boatX, targetX, 3.2, dt);
    this.boatSpeed = 16;
    const waveY = sampleWaveHeight(this.boatX, this.boatZ, this.worldTime, w.waveAmp, w.waveFreq, w.waveSpeed, w.waveChop);
    this.boatY = THREE.MathUtils.damp(this.boatY, waveY - 0.1, 8, dt);

    sampleWaveNormal(this.boatX, this.boatZ, this.worldTime, w.waveAmp, w.waveFreq, w.waveSpeed, w.waveChop, _waveNormal);
    const slopeYaw = Math.atan2(targetX - nextX, 6);
    this.boatYaw = THREE.MathUtils.damp(this.boatYaw, -slopeYaw * 0.7, 3, dt);
    this.boatPitch = THREE.MathUtils.damp(this.boatPitch, 0.06 + _waveNormal.z * 0.28, 6, dt);
    this.boatRoll = THREE.MathUtils.damp(this.boatRoll, -_waveNormal.x * 0.35 + slopeYaw * 0.25, 6, dt);

    this.boat.root.position.set(this.boatX, this.boatY, this.boatZ);
    this.boat.hullGroup.rotation.order = 'YXZ';
    this.boat.hullGroup.rotation.set(this.boatPitch, this.boatYaw, this.boatRoll);
    this.boat.contactShadow.position.y = Math.max(0.06, waveY - this.boatY + 0.08);
    this.boat.setPropSpin(dt, 0.65, slopeYaw * 0.4);
    this.boat.setTurboVisual(false, this.worldTime);

    this.spawnBoatSpray(dt, 14);
  }

  private updateWaveBuoyancyIdle(dt: number): void {
    const w = this.stage.weather;
    const waveY = sampleWaveHeight(this.boatX, this.boatZ, this.worldTime, w.waveAmp, w.waveFreq, w.waveSpeed, w.waveChop);
    this.boatY = THREE.MathUtils.damp(this.boatY, waveY - 0.12, 8, dt);
    sampleWaveNormal(this.boatX, this.boatZ, this.worldTime, w.waveAmp, w.waveFreq, w.waveSpeed, w.waveChop, _waveNormal);
    this.boat.root.position.set(this.boatX, this.boatY, this.boatZ);
    this.boat.hullGroup.rotation.set(_waveNormal.z * 0.22, 0, -_waveNormal.x * 0.28);
    this.boat.setPropSpin(dt, 0.25, 0);
  }

  private updateGameplay(dt: number): void {
    const w = this.stage.weather;

    // Timers
    this.elapsedTime += dt;
    this.timeRemaining -= dt;
    if (this.comboTimer > 0) {
      this.comboTimer -= dt;
      if (this.comboTimer <= 0) this.combo = 1;
    }
    if (this.coinStreakTimer > 0) {
      this.coinStreakTimer -= dt;
      if (this.coinStreakTimer <= 0) this.coinStreak = 0;
    }

    if (this.timeRemaining <= 0) {
      this.timeRemaining = 0;
      this.finishStage('timeout');
      return;
    }

    // Input aggregation (auto-accelerate assist slightly when no down pressed feels punchy & arcade!)
    const keySteer = (this.input.right ? 1 : 0) - (this.input.left ? 1 : 0);
    const steer = Math.abs(this.input.steerAnalog) > 0.05 ? this.input.steerAnalog : keySteer;
    const throttle = this.input.down ? -0.55 : this.input.up ? 1.0 : 0.72; // arcade forward bias

    // Turbo boost logic (uses boat spec stats)
    const bs = this.boatStats;
    const wantsBoost = this.input.boost && this.boost > 2 && !this.input.down;
    this.isBoosting = wantsBoost;
    if (this.isBoosting) {
      this.boost = Math.max(0, this.boost - dt * bs.boostDrain);
    } else {
      this.boost = Math.min(100, this.boost + dt * bs.boostRegen);
    }

    const baseMaxSpeed = bs.maxSpeed;
    const boostAdd = this.isBoosting ? bs.boostBonus : 0;
    const targetSpeed = Math.max(6, throttle * (baseMaxSpeed + boostAdd));
    const accelRate = this.isBoosting ? bs.accelRate * 1.9 : throttle < 0 ? 5.4 : bs.accelRate;
    this.boatSpeed = THREE.MathUtils.damp(this.boatSpeed, targetSpeed, accelRate, dt);

    // Responsive arcade lateral carving + wind resistance
    const steerPower = this.isAirborne ? bs.steerPower * 0.36 : bs.steerPower;
    const windPush = this.windCurrent * (this.isAirborne ? 0.8 : 1.15) * bs.windDriftMult;
    const targetVx = steer * steerPower + windPush;
    this.boatVx = THREE.MathUtils.damp(this.boatVx, targetVx, this.isAirborne ? 2.2 : bs.steerDamp, dt);

    this.boatX += this.boatVx * dt;
    this.boatZ -= this.boatSpeed * dt;

    // Gentle channel boundary buoy containment (never get stuck on invisible walls!)
    const centerX = sampleCourseCenterX(this.boatZ, this.stage.curve);
    const relX = this.boatX - centerX;
    const hardLimit = this.stage.channelHalfWidth - 1.5;
    this.warningOffCourse = Math.abs(relX) > this.stage.channelHalfWidth * 0.84;
    if (Math.abs(relX) > hardLimit) {
      const sign = Math.sign(relX);
      this.boatX = centerX + sign * hardLimit;
      this.boatVx *= -0.3;
      this.boatSpeed *= 0.88;
      this.hitShake = Math.max(this.hitShake, 0.25);
    }

    // Score increments softly with speed
    this.score += Math.round(this.boatSpeed * dt * 1.8 * this.combo);

    // Wave elevation & launch ramp physics
    const waveY = sampleWaveHeight(this.boatX, this.boatZ, this.worldTime, w.waveAmp, w.waveFreq, w.waveSpeed, w.waveChop);

    if (this.stageWorld) {
      for (let i = 0; i < this.stageWorld.ramps.length; i++) {
        const ramp = this.stageWorld.ramps[i];
        const dx = this.boatX - ramp.x;
        const dz = this.boatZ - ramp.z;
        if (Math.abs(dz) < ramp.length * 0.52 && Math.abs(dx) < ramp.width * 0.52) {
          const rampFrac = THREE.MathUtils.clamp((ramp.length * 0.5 - dz) / ramp.length, 0, 1);
          const rampH = waveY + rampFrac * 3.1;
          if (this.boatY <= rampH + 0.8 && !this.isAirborne) {
            this.boatY = rampH;
            if (rampFrac > 0.7 && this.lastRampId !== i) {
              this.lastRampId = i;
              this.isAirborne = true;
              this.airTime = 0;
              this.boatVy = Math.max(11.5, this.boatSpeed * 0.34) * bs.jumpMult;
              this.boost = Math.min(100, this.boost + 18);
              this.audio.playJumpLaunch();
              this.triggerFlash('SALTO!', 'sky');
            }
          }
        }
      }
    }

    if (this.isAirborne) {
      this.airTime += dt;
      this.boatVy -= 26.5 * dt; // punchy arcade gravity
      this.boatY += this.boatVy * dt;
      if (this.boatY <= waveY - 0.1) {
        this.boatY = waveY - 0.1;
        this.isAirborne = false;
        const airScore = Math.round(this.airTime * 320 * this.combo);
        if (this.airTime > 0.45) {
          this.score += airScore;
          this.triggerFlash(`POUSO +${airScore}`, 'sky');
        }
        this.boatVy = 0;
        this.hitShake = Math.max(this.hitShake, 0.38);
        this.audio.playSplash();
        this.sky.spawnExplosion(this.boatX, waveY, this.boatZ);
      }
    } else {
      this.boatY = THREE.MathUtils.damp(this.boatY, waveY - 0.14, 10, dt);
    }

    // Dynamic attitude (pitch rises with speed & jump, roll carves into turns)
    sampleWaveNormal(this.boatX, this.boatZ, this.worldTime, w.waveAmp, w.waveFreq, w.waveSpeed, w.waveChop, _waveNormal);
    const targetYaw = -steer * 0.24 - this.boatVx * 0.008;
    const targetPitch = this.isAirborne
      ? THREE.MathUtils.clamp(this.boatVy * 0.032, -0.35, 0.48)
      : 0.04 + (this.boatSpeed / 58) * 0.11 + _waveNormal.z * 0.28 + (this.isBoosting ? 0.08 : 0);
    const targetRoll = -steer * 0.34 - (this.isAirborne ? 0 : _waveNormal.x * 0.26);

    this.boatYaw = THREE.MathUtils.damp(this.boatYaw, targetYaw, 8, dt);
    this.boatPitch = THREE.MathUtils.damp(this.boatPitch, targetPitch, 8, dt);
    this.boatRoll = THREE.MathUtils.damp(this.boatRoll, targetRoll, 9, dt);

    this.boat.root.position.set(this.boatX, this.boatY, this.boatZ);
    this.boat.hullGroup.rotation.order = 'YXZ';
    this.boat.hullGroup.rotation.set(this.boatPitch, this.boatYaw, this.boatRoll);

    // Ground contact shadow flush on water surface
    const heightAboveWater = Math.max(0, this.boatY - waveY);
    this.boat.contactShadow.position.y = waveY - this.boatY + 0.09;
    const shadowScale = THREE.MathUtils.clamp(1 + heightAboveWater * 0.14, 1, 1.9);
    this.boat.contactShadow.scale.setScalar(shadowScale);
    (this.boat.contactShadow.material as THREE.MeshBasicMaterial).opacity =
      THREE.MathUtils.clamp(0.45 - heightAboveWater * 0.05, 0.12, 0.45);

    this.boat.setPropSpin(dt, this.boatSpeed / 42, steer);
    this.boat.setTurboVisual(this.isBoosting, this.worldTime);

    if (!this.isAirborne) {
      this.spawnBoatSpray(dt, this.boatSpeed);
    }

    // Collisions & pickups
    this.checkCollisions();
  }

  private spawnBoatSpray(dt: number, speed: number): void {
    const carving = Math.min(1.6, Math.abs(this.boatVx) / 14);
    this.sprayAccum += dt * (speed > 8 ? (this.isBoosting ? 46 : 28 + carving * 16) : 5);
    let spawned = 0;
    while (this.sprayAccum >= 1 && spawned < 3) {
      this.sprayAccum -= 1;
      spawned++;
      const side = Math.random() > 0.5 ? 1 : -1;
      const isBowSlice = Math.random() > 0.48 && speed > 14;
      const spread = (1.1 + Math.random() * 1.45) * (this.isBoosting ? 1.4 : 1.0) * (1 + carving * 0.35);
      if (isBowSlice) {
        // Sharp side sheets sprayed outward by the V-hull slicing waves
        this.sky.spawnSpray(
          this.boatX + side * (0.95 + Math.random() * 0.25),
          this.boatY + 0.25,
          this.boatZ - 1.5 + Math.random() * 1.1,
          side * spread * (3.6 + Math.random() * 2.2) + this.boatVx * 0.15,
          2.2 + Math.random() * (speed * 0.12),
          speed * 0.15 + Math.random() * 2.5,
          1.45,
          0.42 + Math.random() * 0.22,
          'spray',
        );
      } else {
        // Twin outboard roostertail & transom spray
        this.sky.spawnSpray(
          this.boatX + side * (1.15 + Math.random() * 0.3),
          this.boatY + 0.35,
          this.boatZ + 1.4 + Math.random() * 0.8,
          side * spread * (2.1 + Math.random() * 1.6) + this.boatVx * 0.25,
          1.7 + Math.random() * (speed * 0.1),
          speed * 0.24 + Math.random() * 2.5,
          1.65,
          0.5 + Math.random() * 0.28,
          'spray',
        );
      }
    }
  }

  private applyHullDamage(amount: number, label: string): void {
    if (this.invulnTimer > 0) return;
    const realDmg = Math.max(4, Math.round(amount * this.boatStats.hullDamageMult));
    this.hull = Math.max(0, this.hull - realDmg);
    this.invulnTimer = 1.25;
    this.damageFlash = 0.85;
    this.hitShake = 0.9;
    this.combo = 1;
    this.comboTimer = 0;
    this.boatSpeed *= 0.45;
    this.audio.playImpact();
    this.sky.spawnExplosion(this.boatX, this.boatY, this.boatZ);
    this.triggerFlash(label, 'red');
    if (this.hull <= 0) {
      this.finishStage('hull');
    }
  }

  private checkCollisions(): void {
    if (!this.stageWorld) return;
    const w = this.stage.weather;

    // 1. Boost rings
    for (const rg of this.stageWorld.rings) {
      if (rg.collected) continue;
      const waveY = sampleWaveHeight(rg.x, rg.z, this.worldTime, w.waveAmp, w.waveFreq, w.waveSpeed, w.waveChop);
      const dx = this.boatX - rg.x;
      const dy = this.boatY + 0.8 - (waveY + rg.yOffset);
      const dz = this.boatZ - rg.z;
      if (Math.abs(dz) < 3.4 && dx * dx + dy * dy < 4.5 * 4.5) {
        rg.collected = true;
        rg.mesh.visible = false;
        this.boost = Math.min(100, this.boost + 34);
        this.combo = Math.min(8, this.combo + 1);
        this.comboTimer = 5.5;
        const pts = 250 * this.combo;
        this.score += pts;
        this.boatSpeed = Math.max(this.boatSpeed, 52);
        this.audio.playRingCollect(this.combo);
        this.triggerFlash(`TURBO +${pts}`, 'amber');
      }
    }

    // 1b. Collectible 3D Gold Coins
    for (const coin of this.stageWorld.coins) {
      if (coin.collected) continue;
      const dz = this.boatZ - coin.z;
      if (Math.abs(dz) > 3.6) continue;
      const dx = this.boatX - coin.x;
      if (Math.abs(dx) > 3.5) continue;
      const waveY = sampleWaveHeight(coin.x, coin.z, this.worldTime, w.waveAmp, w.waveFreq, w.waveSpeed, w.waveChop);
      const dy = this.boatY + 0.85 - (waveY + coin.yOffset);
      if (dx * dx + dz * dz < 3.4 * 3.4 && Math.abs(dy) < 3.8) {
        coin.collected = true;
        coin.mesh.visible = false;
        this.coinsCollected += coin.value;
        this.coinStreak++;
        this.coinStreakTimer = 2.6;
        this.score += 50 * coin.value * this.combo;
        this.boost = Math.min(100, this.boost + 3.5 * coin.value);
        this.audio.playCoin(this.coinStreak);
      }
    }

    // 2. Sea mines + Near-miss bonus!
    for (let i = 0; i < this.stageWorld.mines.length; i++) {
      const m = this.stageWorld.mines[i];
      if (!m.active) continue;
      const dx = this.boatX - m.x;
      const dz = this.boatZ - m.z;
      const distSq = dx * dx + dz * dz;
      const waveY = sampleWaveHeight(m.x, m.z, this.worldTime, w.waveAmp, w.waveFreq, w.waveSpeed, w.waveChop);
      const clearHeight = this.boatY - waveY > 2.2;
      if (!clearHeight && distSq < (m.radius + 1.35) * (m.radius + 1.35)) {
        m.active = false;
        m.mesh.visible = false;
        this.applyHullDamage(28, 'MINA! -28% CASCO');
        return;
      }
      if (!this.nearMissIds.has(i) && dz < 0 && dz > -4.5 && distSq < 6.5 * 6.5 && distSq > 9.0) {
        this.nearMissIds.add(i);
        this.boost = Math.min(100, this.boost + 10);
        this.score += 120 * this.combo;
        this.triggerFlash(`QUASE! +${120 * this.combo}`, 'sky');
      }
    }

    // 3. Moving Cargo Barges
    for (const b of this.stageWorld.barges) {
      const dx = this.boatX - b.x;
      const dz = this.boatZ - b.z;
      const waveY = sampleWaveHeight(b.x, b.z, this.worldTime, w.waveAmp, w.waveFreq, w.waveSpeed, w.waveChop);
      if (this.boatY - waveY > 3.6) continue;
      if (Math.abs(dx) < b.length * 0.5 + 1.15 && Math.abs(dz) < b.width * 0.5 + 2.3) {
        // Push boat clear of barge
        this.boatZ = b.z + b.width * 0.5 + 3.2;
        this.applyHullDamage(24, 'COLISÃO! -24%');
        return;
      }
    }

    // 4. Checkpoints & Finish Arch
    for (const cp of this.stageWorld.checkpoints) {
      if (cp.passed) continue;
      if (this.boatZ <= cp.z) {
        cp.passed = true;
        if (cp.isFinish) {
          this.checkpointsPassed = this.stage.checkpointCount;
          this.finishStage('finish');
          return;
        } else {
          this.checkpointsPassed++;
          this.timeRemaining += this.stage.checkpointBonusTime;
          this.hull = Math.min(100, this.hull + 8);
          this.boost = Math.min(100, this.boost + 16);
          const pts = 300 * this.combo;
          this.score += pts;
          this.audio.playCheckpoint();
          this.triggerFlash(`CHECKPOINT +${this.stage.checkpointBonusTime}s`, 'emerald');
        }
      }
    }
  }

  private updateWorldProps(dt: number): void {
    if (!this.stageWorld) return;
    const w = this.stage.weather;

    for (const b of this.stageWorld.buoys) {
      const wy = sampleWaveHeight(b.x, b.z, this.worldTime, w.waveAmp, w.waveFreq, w.waveSpeed, w.waveChop);
      b.mesh.position.y = wy - 0.1;
      b.mesh.rotation.z = Math.sin(this.worldTime * 1.9 + b.phase) * 0.14;
      b.mesh.rotation.x = Math.cos(this.worldTime * 1.5 + b.phase) * 0.1;
    }

    const isAmazon = this.stage.biome === 'amazon';
    for (const m of this.stageWorld.mines) {
      if (!m.active) continue;
      const wy = sampleWaveHeight(m.x, m.z, this.worldTime, w.waveAmp, w.waveFreq, w.waveSpeed, w.waveChop);
      m.mesh.position.y = wy - (isAmazon ? 0.1 : 0.15);
      if (isAmazon) {
        m.mesh.rotation.z = Math.sin(this.worldTime * 1.15 + m.phase) * 0.065;
        m.mesh.rotation.x = Math.cos(this.worldTime * 0.85 + m.phase) * 0.04;
      } else {
        m.mesh.rotation.y += dt * 0.45;
      }
    }

    for (const r of this.stageWorld.ramps) {
      const wy = sampleWaveHeight(r.x, r.z, this.worldTime, w.waveAmp, w.waveFreq, w.waveSpeed, w.waveChop);
      r.mesh.position.y = wy - 0.25;
    }

    for (const rg of this.stageWorld.rings) {
      if (rg.collected) continue;
      const wy = sampleWaveHeight(rg.x, rg.z, this.worldTime, w.waveAmp, w.waveFreq, w.waveSpeed, w.waveChop);
      rg.mesh.position.y = wy + rg.yOffset + Math.sin(this.worldTime * 2.5 + rg.phase) * 0.28;
      rg.innerRing.rotation.z += dt * 2.2;
    }

    for (const coin of this.stageWorld.coins) {
      if (coin.collected) continue;
      const wy = sampleWaveHeight(coin.x, coin.z, this.worldTime, w.waveAmp, w.waveFreq, w.waveSpeed, w.waveChop);
      coin.mesh.position.y = wy + coin.yOffset + Math.sin(this.worldTime * 3.2 + coin.phase) * 0.24;
      coin.mesh.rotation.y += dt * 3.4;
    }

    for (const bg of this.stageWorld.barges) {
      bg.x = bg.baseX + Math.sin(this.worldTime * bg.patrolSpeed + bg.phase) * bg.patrolAmp;
      const wy = sampleWaveHeight(bg.x, bg.z, this.worldTime, w.waveAmp, w.waveFreq, w.waveSpeed, w.waveChop);
      bg.mesh.position.set(bg.x, wy - 0.22, bg.z);
      bg.mesh.rotation.x = Math.sin(this.worldTime * 1.1 + bg.phase) * 0.04;
      bg.mesh.rotation.z = Math.cos(this.worldTime * 0.9 + bg.phase) * 0.03;
    }

    for (const lh of this.stageWorld.lighthouses) {
      lh.beamGroup.rotation.y += dt * lh.speed;
    }
  }

  private resolvePlayerBotContacts(): void {
    if (this.isAirborne) return;
    for (const bot of this.bots) {
      const dx = this.boatX - bot.x;
      const dz = this.boatZ - bot.z;
      const dSq = dx * dx + dz * dz;
      const minDist = 3.25;
      if (dSq > 0.01 && dSq < minDist * minDist) {
        const d = Math.sqrt(dSq);
        const nx = dx / d;
        const nz = dz / d;
        const overlap = (minDist - d) * 0.52;
        this.boatX += nx * overlap;
        this.boatZ += nz * overlap;
        bot.x -= nx * overlap;
        bot.z -= nz * overlap;
        this.boatVx += nx * 6.5;
        bot.vx -= nx * 6.5;
        this.hitShake = Math.max(this.hitShake, 0.18);
      }
    }
  }

  private updateCamera(dt: number): void {
    const isPortrait = this.camera.aspect < 1;
    const portraitFovBoost = isPortrait
      ? THREE.MathUtils.clamp((1 - this.camera.aspect) * 34, 0, 16)
      : 0;
    let targetFov = 62;

    if (this.phase === 'shop') {
      // Hero turntable showcase framed cleanly for portrait or landscape
      const orbitAng = this.shopAngleOffset * 0.52 + 0.55;
      const dist = isPortrait ? 13.8 : 10.6;
      const height = isPortrait ? 4.35 : 3.85;
      _targetCamPos.set(
        this.boatX + Math.sin(orbitAng) * dist,
        this.boatY + height + Math.sin(this.worldTime * 0.5) * 0.25,
        this.boatZ + Math.cos(orbitAng) * dist,
      );
      // Offset look slightly down so boat sits cleanly above the shop card
      _targetLook.set(this.boatX, this.boatY + (isPortrait ? -0.35 : 0.25), this.boatZ - 0.1);
      targetFov = (isPortrait ? 52 : 48) + portraitFovBoost * 0.45;
    } else if (this.phase === 'menu' || this.phase === 'victory' || this.phase === 'gameover') {
      // Dramatic sweeping showcase angle framing the boat & horizon
      const orbitAng = Math.sin(this.worldTime * 0.22) * 0.62 + 0.36;
      const dist = isPortrait ? 15.6 : 12.5;
      const height = isPortrait ? 5.6 : 4.8;
      _targetCamPos.set(
        this.boatX + Math.sin(orbitAng) * dist,
        this.boatY + height + Math.sin(this.worldTime * 0.35) * 0.55,
        this.boatZ + Math.cos(orbitAng) * dist,
      );
      _targetLook.set(this.boatX, this.boatY + (isPortrait ? 0.4 : 1.1), this.boatZ - 4.0);
      targetFov = 54 + portraitFovBoost * 0.55;
    } else if (this.cameraMode === 'cockpit') {
      _targetCamPos.set(this.boatX + 0.36, this.boatY + 1.98, this.boatZ + 0.15);
      _targetLook.set(
        this.boatX + this.boatVx * 0.12 - Math.sin(this.boatYaw) * 18,
        this.boatY + 1.55 + this.boatPitch * 8,
        this.boatZ - 26,
      );
      targetFov = (this.isBoosting ? 76 : 68) + portraitFovBoost * 0.75;
    } else if (this.cameraMode === 'close') {
      _targetCamPos.set(
        this.boatX - Math.sin(this.boatYaw) * 3.0,
        this.boatY + (isPortrait ? 4.8 : 4.1) + (this.isAirborne ? 1.2 : 0),
        this.boatZ + (isPortrait ? 11.6 : 9.4) + (this.isBoosting ? 1.2 : 0),
      );
      _targetLook.set(this.boatX, this.boatY + 1.1, this.boatZ - 15);
      targetFov = (this.isBoosting ? 76 : 64) + portraitFovBoost;
    } else {
      // Arcade chase camera pulled slightly higher & wider in vertical mode
      _targetCamPos.set(
        this.boatX * 0.9 + sampleCourseCenterX(this.boatZ, this.stage.curve) * 0.1,
        this.boatY + (isPortrait ? 7.6 : 6.4) + (this.isAirborne ? 2.1 : 0),
        this.boatZ + (isPortrait ? 17.6 : 14.5) + (this.isBoosting ? 2.0 : 0),
      );
      _targetLook.set(this.boatX, this.boatY + 1.15, this.boatZ - (isPortrait ? 18 : 16));
      targetFov = (this.isBoosting ? 74 : 60 + Math.min(6, this.boatSpeed * 0.12)) + portraitFovBoost;
    }

    // Subtle camera shake from impacts / landings / thunder
    if (this.hitShake > 0.01) {
      const s = this.hitShake * 0.45;
      _targetCamPos.x += (Math.random() - 0.5) * s;
      _targetCamPos.y += (Math.random() - 0.5) * s;
    }

    const posLambda = this.cameraMode === 'cockpit' ? 18 : 6.2;
    this.camera.position.x = THREE.MathUtils.damp(this.camera.position.x, _targetCamPos.x, posLambda, dt);
    this.camera.position.y = THREE.MathUtils.damp(this.camera.position.y, _targetCamPos.y, posLambda, dt);
    this.camera.position.z = THREE.MathUtils.damp(this.camera.position.z, _targetCamPos.z, posLambda + 2, dt);

    _currentLook.x = THREE.MathUtils.damp(_currentLook.x, _targetLook.x, 9, dt);
    _currentLook.y = THREE.MathUtils.damp(_currentLook.y, _targetLook.y, 9, dt);
    _currentLook.z = THREE.MathUtils.damp(_currentLook.z, _targetLook.z, 12, dt);
    this.camera.lookAt(_currentLook);

    // Subtle dynamic roll tilt during hard turns
    if (this.phase === 'playing' && this.cameraMode !== 'cockpit') {
      this.camera.rotation.z += this.boatRoll * 0.08;
    }

    if (Math.abs(this.camera.fov - targetFov) > 0.05) {
      this.camera.fov = THREE.MathUtils.damp(this.camera.fov, targetFov, 5, dt);
      this.camera.updateProjectionMatrix();
    }
  }

  private emitHud(): void {
    const progress = THREE.MathUtils.clamp(-this.boatZ / this.stage.courseLength, 0, 1);
    const windNorm = THREE.MathUtils.clamp(this.windCurrent / 6.5, -1, 1);
    this.callbacks.onHudUpdate({
      phase: this.phase,
      stageId: this.stage.id,
      stageName: this.stage.name,
      weatherLabel: this.stage.weather.label,
      weatherKind: this.stage.weather.kind,
      countdownValue: Math.max(0, Math.ceil(this.countdownTimer)),
      speedKmh: Math.round(this.boatSpeed * 2.55),
      boost: Math.round(this.boost),
      isBoosting: this.isBoosting,
      hull: Math.round(this.hull),
      timeRemaining: Math.max(0, this.timeRemaining),
      elapsedTime: this.elapsedTime,
      progress,
      checkpointsPassed: this.checkpointsPassed,
      checkpointsTotal: this.stage.checkpointCount,
      score: Math.round(this.score),
      combo: this.combo,
      airTime: this.airTime,
      windStrength: windNorm,
      warningOffCourse: this.warningOffCourse,
      damageFlash: this.damageFlash,
      eventFlash: this.eventFlash,
      cameraMode: this.cameraMode,
      muted: this.audio.isMuted(),
      resultStars: this.resultStars,
      resultReason: this.resultReason,
      isNewBestTime: this.isNewBestTime,
      isNewBestScore: this.isNewBestScore,
      racePosition: this.racePosition,
      totalRacers: 1 + this.bots.length,
      coinsCollected: this.coinsCollected,
      bonusCoins: this.bonusCoins,
      standings: this.standings,
    });
  }

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    window.clearTimeout(this.frameId);
    window.removeEventListener('keydown', this.keyDownHandler);
    window.removeEventListener('keyup', this.keyUpHandler);
    window.removeEventListener('resize', this.resizeHandler);
    this.resizeObserver?.disconnect();
    this.resizeObserver = null;
    this.renderer.domElement.removeEventListener('webglcontextlost', this.contextLostHandler);
    if (this.stageWorld) this.stageWorld.dispose();
    disposeBots(this.scene, this.bots);
    this.boat.dispose();
    this.ocean.dispose();
    this.sky.dispose();
    this.textures.dispose();
    this.audio.dispose();
    this.renderer.dispose();
  }
}
