import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  Bell,
  Camera,
  Check,
  ChevronLeft,
  ChevronRight,
  Coins,
  Lock,
  Map,
  Maximize2,
  Minimize2,
  Move,
  Music,
  Pause,
  Play,
  RotateCcw,
  Shield,
  ShoppingBag,
  SlidersHorizontal,
  Sparkles,
  Star,
  Trees,
  Trophy,
  Volume2,
  VolumeX,
  Waves,
  Wind,
  X,
  Zap,
} from 'lucide-react';
import { BoatGameEngine } from './game/engine';
import { BOAT_SPECS, getBoatSpec } from './game/boats';
import { getBotTierForStage } from './game/bots';
import { SEASON_1_STAGES, SEASON_2_STAGES, STAGES } from './game/levels';
import {
  CURRENT_UPDATE_VERSION,
  DEFAULT_CONTROLS_CONFIG,
  isSeason1Done,
  loadSaveData,
  persistSaveData,
} from './game/storage';
import { BOAT_LIVERIES, ControlsConfig, HudSnapshot, SaveData } from './game/types';
import { WeatherIcon } from './components/WeatherIcon';
import bannerOcean from './assets/images/banner_season_ocean_1798655534997.jpg';
import bannerAmazon from './assets/images/banner_season_amazon_1798655535643.jpg';
import newsCoverV2 from './assets/images/news_cover_v2_1798655536269.jpg';

type ControlKey = 'left' | 'right' | 'turbo';

function formatStageNumber(id: number): string {
  return String(id).padStart(2, '0');
}

function cloneDefaultControls(): ControlsConfig {
  return {
    buttonScale: DEFAULT_CONTROLS_CONFIG.buttonScale,
    left: { ...DEFAULT_CONTROLS_CONFIG.left },
    right: { ...DEFAULT_CONTROLS_CONFIG.right },
    turbo: { ...DEFAULT_CONTROLS_CONFIG.turbo },
  };
}

function formatTime(seconds: number): string {
  const clamped = Math.max(0, seconds);
  const mins = Math.floor(clamped / 60);
  const secs = Math.floor(clamped % 60);
  const tenths = Math.floor((clamped % 1) * 10);
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}.${tenths}`;
}

const CAMERA_LABELS = {
  chase: 'Perseguição',
  close: 'Baixa',
  cockpit: 'Cabine',
} as const;

const INITIAL_HUD: HudSnapshot = {
  phase: 'menu',
  stageId: 1,
  stageName: STAGES[0].name,
  weatherLabel: STAGES[0].weather.label,
  weatherKind: STAGES[0].weather.kind,
  countdownValue: 3,
  speedKmh: 0,
  boost: 80,
  isBoosting: false,
  hull: 100,
  timeRemaining: STAGES[0].timeLimit,
  elapsedTime: 0,
  progress: 0,
  checkpointsPassed: 0,
  checkpointsTotal: STAGES[0].checkpointCount,
  score: 0,
  combo: 1,
  airTime: 0,
  windStrength: 0,
  warningOffCourse: false,
  damageFlash: 0,
  eventFlash: null,
  cameraMode: 'chase',
  muted: false,
  resultStars: 0,
  resultReason: 'finish',
  isNewBestTime: false,
  isNewBestScore: false,
  racePosition: 1,
  totalRacers: 4,
  coinsCollected: 0,
  bonusCoins: 0,
  standings: [],
};

export default function App() {
  const rootRef = useRef<HTMLDivElement | null>(null);
  const canvasMountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<BoatGameEngine | null>(null);
  const saveRef = useRef<SaveData>(loadSaveData(STAGES.length));

  const [save, setSave] = useState<SaveData>(saveRef.current);
  const [selectedStageId, setSelectedStageId] = useState<number>(1);
  const [activeSeason, setActiveSeason] = useState<1 | 2>(1);
  const [showStages, setShowStages] = useState(false);
  const [showOptions, setShowOptions] = useState(false);
  const [editingControls, setEditingControls] = useState(false);
  const [draggingKey, setDraggingKey] = useState<ControlKey | null>(null);
  const [showNews, setShowNews] = useState<boolean>(
    () => saveRef.current.seenUpdateVersion !== CURRENT_UPDATE_VERSION,
  );
  const [shopBoatIndex, setShopBoatIndex] = useState<number>(() => {
    const idx = BOAT_SPECS.findIndex((b) => b.id === saveRef.current.selectedBoatId);
    return idx >= 0 ? idx : 0;
  });
  const [hud, setHud] = useState<HudSnapshot>({
    ...INITIAL_HUD,
    muted: saveRef.current.muted,
  });
  const [contextLost, setContextLost] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);

  const toggleFullscreen = () => {
    const doc = document as Document & {
      webkitFullscreenElement?: Element | null;
      webkitExitFullscreen?: () => Promise<void> | void;
    };
    const active = doc.fullscreenElement ?? doc.webkitFullscreenElement ?? null;
    if (active) {
      if (doc.exitFullscreen) {
        void doc.exitFullscreen().catch(() => {});
      } else if (doc.webkitExitFullscreen) {
        void doc.webkitExitFullscreen();
      }
      return;
    }
    const target = (rootRef.current?.parentElement ?? document.documentElement) as HTMLElement & {
      webkitRequestFullscreen?: () => Promise<void> | void;
    };
    const lockLandscape = () => {
      const ori = screen.orientation as ScreenOrientation & {
        lock?: (orientation: 'landscape' | 'landscape-primary') => Promise<void>;
      };
      if (ori?.lock) {
        void ori.lock('landscape').catch(() => {});
      }
    };
    if (target.requestFullscreen) {
      void target.requestFullscreen().then(lockLandscape).catch(() => {});
    } else if (target.webkitRequestFullscreen) {
      void Promise.resolve(target.webkitRequestFullscreen()).then(lockLandscape).catch(() => {});
    }
  };

  useEffect(() => {
    const syncFs = () => {
      const doc = document as Document & { webkitFullscreenElement?: Element | null };
      setIsFullscreen(Boolean(doc.fullscreenElement ?? doc.webkitFullscreenElement));
    };
    document.addEventListener('fullscreenchange', syncFs);
    document.addEventListener('webkitfullscreenchange', syncFs);
    syncFs();
    return () => {
      document.removeEventListener('fullscreenchange', syncFs);
      document.removeEventListener('webkitfullscreenchange', syncFs);
    };
  }, []);

  useEffect(() => {
    const mount = canvasMountRef.current;
    if (!mount) return;

    const engine = new BoatGameEngine(
      mount,
      1,
      saveRef.current.selectedLivery,
      saveRef.current.selectedBoatId,
      saveRef.current.muted,
      {
        onHudUpdate: (snapshot) => setHud(snapshot),
        onStageFinished: (stageId, stars, time, score, coinsEarned) => {
          const current = saveRef.current;
          const prev = current.stages[stageId] ?? {
            unlocked: true,
            stars: 0,
            bestTime: null,
            bestScore: 0,
          };
          const isNewBestTime = prev.bestTime === null || time < prev.bestTime;
          const isNewBestScore = score > prev.bestScore;
          const nextStages = {
            ...current.stages,
            [stageId]: {
              unlocked: true,
              stars: Math.max(prev.stars, stars),
              bestTime: isNewBestTime ? time : prev.bestTime,
              bestScore: isNewBestScore ? score : prev.bestScore,
            },
          };
          if (stageId < STAGES.length && nextStages[stageId + 1] && stageId !== 5) {
            nextStages[stageId + 1] = {
              ...nextStages[stageId + 1],
              unlocked: true,
            };
          }
          if (isSeason1Done(nextStages) && nextStages[6]) {
            nextStages[6] = {
              ...nextStages[6],
              unlocked: true,
            };
          }
          const updated: SaveData = {
            ...current,
            stages: nextStages,
            coins: current.coins + Math.max(0, coinsEarned),
          };
          saveRef.current = updated;
          setSave(updated);
          persistSaveData(updated);
          return { isNewBestTime, isNewBestScore };
        },
        onCoinsEarned: (amount) => {
          if (amount <= 0) return;
          const current = saveRef.current;
          const updated: SaveData = { ...current, coins: current.coins + amount };
          saveRef.current = updated;
          setSave(updated);
          persistSaveData(updated);
        },
        onContextLost: () => setContextLost(true),
        onToggleFullscreen: () => toggleFullscreen(),
      },
    );

    engine.setSfxVolume(saveRef.current.sfxVolume);
    engine.setMusicVolume(saveRef.current.musicVolume);
    engineRef.current = engine;
    return () => {
      engine.dispose();
      engineRef.current = null;
    };
  }, []);

  const handleSelectStage = (id: number) => {
    const prog = save.stages[id];
    if (!prog?.unlocked) return;
    setSelectedStageId(id);
    setActiveSeason(id >= 6 ? 2 : 1);
    engineRef.current?.selectPreviewStage(id);
  };

  const handleSelectLivery = (liveryId: string) => {
    const updated: SaveData = { ...saveRef.current, selectedLivery: liveryId };
    saveRef.current = updated;
    setSave(updated);
    persistSaveData(updated);
    engineRef.current?.setLivery(liveryId);
  };

  const handleToggleMute = () => {
    const nextMuted = engineRef.current?.toggleMute() ?? !save.muted;
    const updated: SaveData = { ...saveRef.current, muted: nextMuted };
    saveRef.current = updated;
    setSave(updated);
    persistSaveData(updated);
  };

  const handleSfxVolumeChange = (volume: number) => {
    const clamped = Math.max(0, Math.min(1, volume));
    engineRef.current?.unlockAudio();
    engineRef.current?.setSfxVolume(clamped);
    const updated: SaveData = { ...saveRef.current, sfxVolume: clamped };
    saveRef.current = updated;
    setSave(updated);
    persistSaveData(updated);
  };

  const handleMusicVolumeChange = (volume: number) => {
    const clamped = Math.max(0, Math.min(1, volume));
    engineRef.current?.unlockAudio();
    engineRef.current?.setMusicVolume(clamped);
    const updated: SaveData = { ...saveRef.current, musicVolume: clamped };
    saveRef.current = updated;
    setSave(updated);
    persistSaveData(updated);
  };

  const handleButtonScaleChange = (scale: number) => {
    const clamped = Math.max(0.7, Math.min(1.45, scale));
    const current = saveRef.current;
    const updated: SaveData = {
      ...current,
      controls: { ...current.controls, buttonScale: clamped },
    };
    saveRef.current = updated;
    setSave(updated);
    persistSaveData(updated);
  };

  const handleResetControls = () => {
    const updated: SaveData = {
      ...saveRef.current,
      controls: cloneDefaultControls(),
    };
    saveRef.current = updated;
    setSave(updated);
    persistSaveData(updated);
  };

  const handleCloseNews = () => {
    setShowNews(false);
    if (saveRef.current.seenUpdateVersion !== CURRENT_UPDATE_VERSION) {
      const updated: SaveData = {
        ...saveRef.current,
        seenUpdateVersion: CURRENT_UPDATE_VERSION,
      };
      saveRef.current = updated;
      setSave(updated);
      persistSaveData(updated);
    }
  };

  const handleControlDragMove = (
    key: ControlKey,
    e: React.PointerEvent<HTMLButtonElement>,
  ) => {
    if (draggingKey !== key) return;
    const stageEl = rootRef.current;
    if (!stageEl) return;
    const rect = stageEl.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    const xPct = Math.max(6, Math.min(94, ((e.clientX - rect.left) / rect.width) * 100));
    const yPct = Math.max(18, Math.min(92, ((e.clientY - rect.top) / rect.height) * 100));
    const current = saveRef.current;
    const updated: SaveData = {
      ...current,
      controls: {
        ...current.controls,
        [key]: { x: Math.round(xPct * 10) / 10, y: Math.round(yPct * 10) / 10 },
      },
    };
    saveRef.current = updated;
    setSave(updated);
  };

  const handleControlDragEnd = () => {
    setDraggingKey(null);
    persistSaveData(saveRef.current);
  };

  const handleOpenShop = () => {
    const currentIdx = BOAT_SPECS.findIndex((b) => b.id === saveRef.current.selectedBoatId);
    setShopBoatIndex(currentIdx >= 0 ? currentIdx : 0);
    setShowStages(false);
    setShowOptions(false);
    setShowNews(false);
    engineRef.current?.setShopMode(true, saveRef.current.selectedBoatId);
  };

  const handleCloseShop = () => {
    engineRef.current?.setShopMode(false, saveRef.current.selectedBoatId);
  };

  const handleCycleShopBoat = (direction: -1 | 1) => {
    setShopBoatIndex((prev) => {
      const next = (prev + direction + BOAT_SPECS.length) % BOAT_SPECS.length;
      const boat = BOAT_SPECS[next];
      engineRef.current?.setBoatModel(boat.id);
      return next;
    });
  };

  const handleEquipShopBoat = (boatId = BOAT_SPECS[shopBoatIndex].id) => {
    if (!saveRef.current.ownedBoatIds.includes(boatId)) return;
    const updated: SaveData = { ...saveRef.current, selectedBoatId: boatId };
    saveRef.current = updated;
    setSave(updated);
    persistSaveData(updated);
    engineRef.current?.setBoatModel(boatId);
  };

  const handleBuyShopBoat = () => {
    const boat = BOAT_SPECS[shopBoatIndex];
    if (!boat) return;
    const current = saveRef.current;
    if (current.ownedBoatIds.includes(boat.id)) {
      handleEquipShopBoat(boat.id);
      return;
    }
    if (current.coins < boat.price) return;
    const updated: SaveData = {
      ...current,
      coins: current.coins - boat.price,
      ownedBoatIds: [...current.ownedBoatIds, boat.id],
      selectedBoatId: boat.id,
    };
    saveRef.current = updated;
    setSave(updated);
    persistSaveData(updated);
    engineRef.current?.setBoatModel(boat.id);
    engineRef.current?.playPurchaseSound();
  };

  const handleStartFromShop = () => {
    const previewBoat = BOAT_SPECS[shopBoatIndex];
    if (!previewBoat || !saveRef.current.ownedBoatIds.includes(previewBoat.id)) return;
    handleEquipShopBoat(previewBoat.id);
    engineRef.current?.startRace(selectedStageId);
  };

  const handleStartRace = (stageId?: number) => {
    const targetId = stageId ?? selectedStageId;
    setSelectedStageId(targetId);
    setShowStages(false);
    engineRef.current?.startRace(targetId);
  };

  useEffect(() => {
    if (hud.phase !== 'shop') return;
    const onShopKey = (e: KeyboardEvent) => {
      if (e.code === 'ArrowLeft') {
        e.preventDefault();
        handleCycleShopBoat(-1);
      } else if (e.code === 'ArrowRight') {
        e.preventDefault();
        handleCycleShopBoat(1);
      } else if (e.code === 'Escape') {
        e.preventDefault();
        handleCloseShop();
      }
    };
    window.addEventListener('keydown', onShopKey);
    return () => window.removeEventListener('keydown', onShopKey);
  }, [hud.phase]);

  const selectedStage = STAGES.find((s) => s.id === selectedStageId) ?? STAGES[0];
  const selectedBotTier = getBotTierForStage(selectedStageId);
  const equippedBoat = getBoatSpec(save.selectedBoatId);
  const previewBoat = BOAT_SPECS[shopBoatIndex] ?? BOAT_SPECS[0];
  const isPreviewOwned = save.ownedBoatIds.includes(previewBoat.id);
  const isPreviewEquipped = previewBoat.id === save.selectedBoatId;
  const canAffordPreview = save.coins >= previewBoat.price;
  const missingCoins = Math.max(0, previewBoat.price - save.coins);
  const ownedCount = save.ownedBoatIds.length;
  const season1CompletedCount = SEASON_1_STAGES.filter((s) => {
    const prog = save.stages[s.id];
    return Boolean(prog && (prog.stars > 0 || typeof prog.bestTime === 'number'));
  }).length;
  const season1Completed = isSeason1Done(save.stages);
  const visibleStages = activeSeason === 1 ? SEASON_1_STAGES : SEASON_2_STAGES;
  const allStagesCompleted = STAGES.every((s) => {
    const prog = save.stages[s.id];
    return Boolean(prog && (prog.stars > 0 || typeof prog.bestTime === 'number'));
  });
  const hasUnreadNews = save.seenUpdateVersion !== CURRENT_UPDATE_VERSION;
  const nextStageId =
    hud.stageId < STAGES.length && save.stages[hud.stageId + 1]?.unlocked
      ? hud.stageId + 1
      : null;
  const season2JustUnlocked =
    hud.phase === 'victory' && hud.stageId <= 5 && season1Completed && !allStagesCompleted;
  const controlScale = save.controls.buttonScale;

  const isLowTime = hud.timeRemaining <= 10 && hud.phase === 'playing';
  const isLowHull = hud.hull <= 30 && hud.phase === 'playing';

  return (
    <div
      onContextMenu={(e) => e.preventDefault()}
      className="fixed inset-0 flex flex-col items-center justify-center overflow-hidden bg-[#030812] select-none"
    >
      <div
        ref={rootRef}
        onContextMenu={(e) => e.preventDefault()}
        className="landscape-stage"
      >
      {/* Dedicated WebGL Mount Container (never unmounted on React HUD updates) */}
      <div ref={canvasMountRef} className="absolute inset-0 w-full h-full" />

      {/* WebGL Context Lost Fallback */}
      {contextLost && (
        <div className="absolute inset-0 z-50 flex items-center justify-center bg-[#07111e] p-6">
          <div className="hud-panel-strong max-w-md rounded-xl p-6 text-center">
            <h2 className="font-display text-2xl font-bold text-slate-100">
              Renderização 3D interrompida
            </h2>
            <p className="mt-2 text-sm text-slate-300">
              O contexto gráfico WebGL foi reiniciado pelo navegador. Recarregue a página para voltar à corrida.
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="mt-5 inline-flex items-center gap-2 rounded-lg bg-amber-500 px-5 py-2.5 text-sm font-semibold text-slate-950 transition-colors hover:bg-amber-400 whitespace-nowrap shrink-0"
            >
              Recarregar Jogo
            </button>
          </div>
        </div>
      )}

      {/* Subtle Red Vignette on Hull Damage */}
      {hud.damageFlash > 0.02 && (
        <div
          className="pointer-events-none absolute inset-0 z-10"
          style={{
            boxShadow: `inset 0 0 110px rgba(239, 68, 68, ${Math.min(0.75, hud.damageFlash * 0.7)})`,
          }}
        />
      )}

      {/* Main Menu (Landscape Layout) */}
      {hud.phase === 'menu' && !editingControls && (
        <>
          {/* Compact Top Row */}
          <div className="pointer-events-none absolute top-3 left-4 right-4 z-20 flex items-start justify-between gap-3">
            <div className="min-w-0">
              <div className="flex items-baseline gap-2">
                <h1 className="title-ink text-2xl sm:text-4xl font-extrabold leading-none tracking-tight italic">
                  Maré Bravia
                </h1>
              </div>
              <div className="mt-1.5 inline-flex flex-wrap items-center gap-x-1.5 gap-y-0.5 rounded-md border border-[#040912] bg-[#091628]/82 px-2 py-0.5 text-[11px] sm:text-xs font-semibold text-amber-50/95 shadow-[0_2px_0_rgba(4,9,18,0.85)]">
                <span>T{selectedStage.season} · {selectedStage.name}</span>
                <span aria-hidden="true" className="text-amber-400">·</span>
                <span className="inline-flex items-center gap-1">
                  <WeatherIcon kind={selectedStage.weather.kind} className="w-3 h-3" />
                  {selectedStage.weather.label}
                </span>
                <span aria-hidden="true" className="text-amber-400">·</span>
                <span>{equippedBoat.name}</span>
                <span aria-hidden="true" className="text-amber-400">·</span>
                <span>Bots Nv. {selectedBotTier.level} ({selectedBotTier.label})</span>
              </div>
            </div>

            <div className="pointer-events-auto flex items-center gap-1.5 shrink-0">
              <div
                className="hud-panel flex h-9 items-center gap-1.5 rounded-lg px-2.5 font-display text-xs font-extrabold text-amber-300 tabular-nums"
                title="Moedas acumuladas"
              >
                <Coins className="h-3.5 w-3.5 text-amber-400" />
                <span>{save.coins.toLocaleString('pt-BR')}</span>
              </div>
              <button
                type="button"
                onClick={() => {
                  setShowOptions(false);
                  setShowStages(false);
                  setShowNews(true);
                }}
                title="Novidades"
                aria-label="Novidades"
                className={`hud-panel flex h-9 w-9 items-center justify-center rounded-lg transition-colors hover:brightness-110 ${
                  hasUnreadNews ? 'text-amber-300' : 'text-slate-100'
                }`}
              >
                <Bell className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => {
                  setShowNews(false);
                  setShowStages(false);
                  setShowOptions(true);
                }}
                title="Opções"
                aria-label="Opções"
                className="hud-panel flex h-9 w-9 items-center justify-center rounded-lg text-slate-100 transition-colors hover:brightness-110"
              >
                <SlidersHorizontal className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={toggleFullscreen}
                title={isFullscreen ? 'Sair da tela cheia (F)' : 'Tela cheia (F)'}
                aria-label={isFullscreen ? 'Sair da tela cheia' : 'Tela cheia'}
                className="hud-panel flex h-9 w-9 items-center justify-center rounded-lg text-slate-100 transition-colors hover:brightness-110"
              >
                {isFullscreen ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
              </button>
              <button
                type="button"
                onClick={handleToggleMute}
                aria-label={hud.muted ? 'Ativar som' : 'Silenciar som'}
                className="hud-panel flex h-9 w-9 items-center justify-center rounded-lg text-slate-100 transition-colors hover:brightness-110"
              >
                {hud.muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
              </button>
            </div>
          </div>

          {/* Bottom Landscape Menu Dock */}
          <div className="absolute bottom-3 left-1/2 z-20 flex w-[min(860px,96%)] -translate-x-1/2 flex-col items-center gap-2">
            {showStages && (
              <div className="hud-panel-strong w-full rounded-xl p-2.5 sm:p-3">
                {/* Illustrated Season Banner Cards */}
                <div className="mb-2 grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setActiveSeason(1)}
                    className={`relative h-14 sm:h-16 overflow-hidden rounded-lg border-2 text-left transition-transform active:translate-y-[1px] ${
                      activeSeason === 1
                        ? 'border-amber-400 shadow-[0_3px_0_#040912]'
                        : 'border-[#040912] opacity-80 hover:opacity-100'
                    }`}
                    style={{ background: 'linear-gradient(135deg, #0c4a6e 0%, #0284c7 100%)' }}
                  >
                    <img
                      src={bannerOcean}
                      alt="Temporada 1: Oceano"
                      referrerPolicy="no-referrer"
                      className="absolute inset-0 h-full w-full object-cover"
                    />
                    <div className="absolute inset-0 bg-gradient-to-r from-[#061224]/92 via-[#061224]/60 to-transparent" />
                    <div className="relative z-10 flex h-full flex-col justify-center px-3">
                      <div className="flex items-center gap-1.5 font-display text-xs sm:text-sm font-extrabold text-amber-50 drop-shadow-[0_2px_0_#040912]">
                        <Waves className="h-3.5 w-3.5 text-sky-300 shrink-0" />
                        <span className="truncate">Temporada 1 · Oceano</span>
                      </div>
                      <div className="text-[10px] font-semibold text-sky-200 tabular-nums">
                        {season1CompletedCount}/5 fases concluídas
                      </div>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => setActiveSeason(2)}
                    className={`relative h-14 sm:h-16 overflow-hidden rounded-lg border-2 text-left transition-transform active:translate-y-[1px] ${
                      activeSeason === 2
                        ? 'border-emerald-400 shadow-[0_3px_0_#040912]'
                        : 'border-[#040912] opacity-80 hover:opacity-100'
                    }`}
                    style={{ background: 'linear-gradient(135deg, #064e3b 0%, #15803d 100%)' }}
                  >
                    <img
                      src={bannerAmazon}
                      alt="Temporada 2: Rio da Amazônia"
                      referrerPolicy="no-referrer"
                      className={`absolute inset-0 h-full w-full object-cover ${
                        season1Completed ? '' : 'grayscale-[0.55] brightness-75'
                      }`}
                    />
                    <div className="absolute inset-0 bg-gradient-to-r from-[#061a14]/94 via-[#061a14]/62 to-transparent" />
                    <div className="relative z-10 flex h-full flex-col justify-center px-3">
                      <div className="flex items-center gap-1.5 font-display text-xs sm:text-sm font-extrabold text-amber-50 drop-shadow-[0_2px_0_#040912]">
                        {season1Completed ? (
                          <Trees className="h-3.5 w-3.5 text-emerald-300 shrink-0" />
                        ) : (
                          <Lock className="h-3.5 w-3.5 text-amber-300 shrink-0" />
                        )}
                        <span className="truncate">Temporada 2 · Amazônia</span>
                      </div>
                      <div className="text-[10px] font-semibold text-emerald-200">
                        {season1Completed ? '5 fases fluviais desbloqueadas' : `Conclua a T1 para liberar (${season1CompletedCount}/5)`}
                      </div>
                    </div>
                  </button>
                </div>

                <div className="grid grid-cols-5 gap-1.5 sm:gap-2">
                  {visibleStages.map((stage) => {
                    const prog = save.stages[stage.id];
                    const stageBotTier = getBotTierForStage(stage.id);
                    const unlocked =
                      stage.season === 1
                        ? Boolean(prog?.unlocked)
                        : season1Completed && Boolean(prog?.unlocked);
                    const active = stage.id === selectedStageId;
                    const isAmazonStage = stage.biome === 'amazon';
                    return (
                      <button
                        key={stage.id}
                        type="button"
                        disabled={!unlocked}
                        onClick={() => handleSelectStage(stage.id)}
                        className={`flex flex-col justify-between rounded-lg border px-2 py-1.5 text-left transition-colors ${
                          active
                            ? isAmazonStage
                              ? 'border-emerald-400/90 bg-emerald-500/18 text-white'
                              : 'border-amber-400/90 bg-amber-500/16 text-white'
                            : unlocked
                              ? 'border-white/10 bg-slate-900/65 text-slate-200 hover:border-white/25 hover:bg-slate-800/75'
                              : 'cursor-not-allowed border-white/5 bg-slate-950/55 text-slate-500'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-1">
                          <span className="font-display text-[10px] font-bold tabular-nums opacity-80">
                            {formatStageNumber(stage.id)}
                          </span>
                          {unlocked ? (
                            <WeatherIcon
                              kind={stage.weather.kind}
                              className={`h-3 w-3 ${
                                active
                                  ? isAmazonStage
                                    ? 'text-emerald-300'
                                    : 'text-amber-300'
                                  : 'text-slate-300'
                              }`}
                            />
                          ) : (
                            <Lock className="h-3 w-3 text-slate-500" />
                          )}
                        </div>
                        <div className="mt-0.5 truncate text-[11px] font-semibold leading-tight">
                          {stage.name}
                        </div>
                        <div className="mt-0.5 flex items-center justify-between gap-1">
                          <div className="flex items-center gap-0.5 shrink-0">
                            {[1, 2, 3].map((s) => (
                              <Star
                                key={s}
                                className={`h-2.5 w-2.5 ${
                                  prog && prog.stars >= s
                                    ? 'fill-amber-400 text-amber-400'
                                    : 'text-slate-600'
                                }`}
                              />
                            ))}
                          </div>
                          <span className="font-display text-[9px] tabular-nums text-slate-400 truncate">
                            Nv.{stageBotTier.level}
                          </span>
                        </div>
                      </button>
                    );
                  })}
                </div>

                {activeSeason === 2 && !season1Completed && (
                  <div className="mt-1.5 flex items-center justify-center gap-1.5 border-t border-white/10 pt-1.5 text-[11px] font-medium text-emerald-300/90">
                    <Lock className="h-3 w-3 shrink-0" />
                    <span>Conclua as 5 fases da Temporada 1 (Oceano) para desbloquear o Rio da Amazônia ({season1CompletedCount}/5)</span>
                  </div>
                )}

                {allStagesCompleted && (
                  <div className="mt-1.5 flex items-center justify-center gap-1.5 border-t border-white/10 pt-1.5 text-[11px] font-medium text-amber-300">
                    <Trophy className="h-3 w-3 shrink-0 text-amber-400" />
                    <span>Todas as temporadas concluídas · Novas fases chegarão em breve!</span>
                  </div>
                )}
              </div>
            )}

            <div className="hud-panel-strong flex items-center justify-center gap-2 rounded-xl px-3 py-2">
              <button
                type="button"
                onClick={() => handleStartRace(selectedStageId)}
                className="btn-ink-primary inline-flex items-center justify-center gap-2 rounded-lg px-6 py-2 font-display text-sm font-extrabold tracking-wide whitespace-nowrap shrink-0"
              >
                <Play className="h-4 w-4 fill-slate-950" />
                Play
              </button>

              <button
                type="button"
                onClick={handleOpenShop}
                className="btn-ink-secondary inline-flex items-center justify-center gap-1.5 rounded-lg px-4 py-2 font-display text-sm font-bold whitespace-nowrap shrink-0"
              >
                <ShoppingBag className="h-4 w-4 text-amber-300 shrink-0" />
                Loja
              </button>

              <button
                type="button"
                onClick={() => {
                  setActiveSeason(selectedStage.season);
                  setShowStages((prev) => !prev);
                }}
                className={`inline-flex items-center justify-center gap-1.5 rounded-lg border-2 px-3.5 py-2 font-display text-sm font-bold transition-transform active:translate-y-[1px] whitespace-nowrap shrink-0 ${
                  showStages
                    ? 'border-amber-400 bg-amber-500/25 text-amber-200 shadow-[0_3px_0_#040912]'
                    : 'btn-ink-secondary'
                }`}
              >
                <Map className="h-4 w-4 shrink-0" />
                Fase {formatStageNumber(selectedStage.id)}
              </button>

              <button
                type="button"
                onClick={() => {
                  setShowStages(false);
                  setShowNews(false);
                  setShowOptions(true);
                }}
                className="btn-ink-secondary inline-flex items-center justify-center gap-1.5 rounded-lg px-3.5 py-2 font-display text-sm font-bold whitespace-nowrap shrink-0"
              >
                <SlidersHorizontal className="h-4 w-4 shrink-0" />
                Opções
              </button>
            </div>
          </div>
        </>
      )}

      {/* Boat Shop Screen (Horizontal Live 3D Turntable Showcase) */}
      {hud.phase === 'shop' && (
        <>
          {/* Single-Row Top Header */}
          <div className="pointer-events-none absolute top-3 left-4 right-4 z-20 flex items-center justify-between gap-2">
            <div className="pointer-events-auto flex items-center gap-2.5 min-w-0">
              <button
                type="button"
                onClick={handleCloseShop}
                className="hud-panel-strong inline-flex h-9 items-center gap-1.5 rounded-lg px-3 text-xs font-semibold text-slate-100 transition-colors hover:bg-slate-800/90 whitespace-nowrap shrink-0"
              >
                <ArrowLeft className="h-4 w-4" />
                Voltar
              </button>
              <div className="min-w-0 drop-shadow-[0_2px_10px_rgba(0,0,0,0.85)]">
                <h2 className="font-display text-base sm:text-xl font-extrabold leading-none text-white truncate">
                  Loja de Barcos
                </h2>
                <div className="mt-0.5 text-[10px] sm:text-[11px] font-medium text-slate-200/90 tabular-nums truncate">
                  {shopBoatIndex + 1}/{BOAT_SPECS.length} · {ownedCount}/{BOAT_SPECS.length} desbloqueados
                </div>
              </div>
            </div>

            <div className="pointer-events-auto flex items-center gap-1.5 shrink-0">
              <div
                className="hud-panel flex h-9 items-center gap-1 rounded-lg px-2.5 font-display text-xs font-bold text-amber-300 tabular-nums"
                title="Moedas acumuladas"
              >
                <Coins className="h-3.5 w-3.5 text-amber-400" />
                <span>{save.coins.toLocaleString('pt-BR')}</span>
              </div>
              <button
                type="button"
                onClick={toggleFullscreen}
                title={isFullscreen ? 'Sair da tela cheia (F)' : 'Tela cheia (F)'}
                aria-label={isFullscreen ? 'Sair da tela cheia' : 'Tela cheia'}
                className="hud-panel flex h-9 w-9 items-center justify-center rounded-lg text-slate-100 transition-colors hover:bg-slate-800/90"
              >
                {isFullscreen ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
              </button>
              <button
                type="button"
                onClick={handleToggleMute}
                aria-label={hud.muted ? 'Ativar som' : 'Silenciar som'}
                className="hud-panel flex h-9 w-9 items-center justify-center rounded-lg text-slate-100 transition-colors hover:bg-slate-800/90"
              >
                {hud.muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
              </button>
            </div>
          </div>

          {/* Left / Right Showcase Arrows */}
          <button
            type="button"
            onClick={() => handleCycleShopBoat(-1)}
            aria-label="Barco anterior"
            className="touch-control hud-panel-strong absolute left-3 sm:left-5 top-[41%] z-20 flex h-11 w-11 sm:h-12 sm:w-12 -translate-y-1/2 items-center justify-center rounded-full text-white transition-colors hover:border-amber-400/80 hover:bg-slate-800/90 active:scale-95"
          >
            <ChevronLeft className="h-6 w-6 sm:h-7 sm:w-7" />
          </button>

          <button
            type="button"
            onClick={() => handleCycleShopBoat(1)}
            aria-label="Próximo barco"
            className="touch-control hud-panel-strong absolute right-3 sm:right-5 top-[41%] z-20 flex h-11 w-11 sm:h-12 sm:w-12 -translate-y-1/2 items-center justify-center rounded-full text-white transition-colors hover:border-amber-400/80 hover:bg-slate-800/90 active:scale-95"
          >
            <ChevronRight className="h-6 w-6 sm:h-7 sm:w-7" />
          </button>

          {/* Compact Horizontal Boat Specs Card */}
          <div className="absolute bottom-2.5 left-1/2 z-20 w-[min(860px,96%)] -translate-x-1/2">
            <div className="hud-panel-strong rounded-xl px-3.5 py-2.5">
              {/* Boat Title & Price */}
              <div className="flex items-baseline justify-between gap-3">
                <div className="min-w-0 flex items-baseline gap-2 truncate">
                  <h3 className="font-display text-base sm:text-xl font-extrabold leading-tight text-white shrink-0">
                    {previewBoat.name}
                  </h3>
                  <span className="text-[11px] font-medium text-amber-300 shrink-0">
                    {previewBoat.category}
                  </span>
                  <span className="hidden sm:inline text-[11px] text-slate-400 truncate">
                    · {previewBoat.specialty}
                  </span>
                </div>

                <div className="flex items-center gap-1 shrink-0">
                  {isPreviewOwned ? (
                    <span
                      className={`font-display text-xs font-bold ${
                        previewBoat.id === 'marlin' ? 'text-slate-300' : 'text-emerald-400'
                      }`}
                    >
                      {previewBoat.id === 'marlin' ? 'Inicial' : 'Desbloqueado'}
                    </span>
                  ) : (
                    <span
                      className={`inline-flex items-center gap-1 font-display text-sm font-extrabold tabular-nums ${
                        canAffordPreview ? 'text-amber-300' : 'text-slate-400'
                      }`}
                    >
                      <Coins
                        className={`h-3.5 w-3.5 ${canAffordPreview ? 'text-amber-400' : 'text-slate-500'}`}
                      />
                      {previewBoat.price.toLocaleString('pt-BR')}
                    </span>
                  )}
                </div>
              </div>

              {/* 4 Stat Bars in One Row */}
              <div className="mt-1.5 grid grid-cols-4 gap-2.5 sm:gap-4">
                {(
                  [
                    { label: 'Velocidade', value: previewBoat.ratings.speed, bar: 'bg-amber-400' },
                    { label: 'Manobra', value: previewBoat.ratings.handling, bar: 'bg-sky-400' },
                    { label: 'Turbo', value: previewBoat.ratings.turbo, bar: 'bg-orange-400' },
                    { label: 'Casco', value: previewBoat.ratings.armor, bar: 'bg-emerald-400' },
                  ] as const
                ).map((stat) => (
                  <div key={stat.label}>
                    <div className="flex items-center justify-between text-[10px]">
                      <span className="font-medium text-slate-300 truncate">{stat.label}</span>
                      <span
                        className={`font-display font-bold tabular-nums ${
                          stat.value >= 94 ? 'text-white' : 'text-slate-200'
                        }`}
                      >
                        {stat.value}
                      </span>
                    </div>
                    <div className="mt-0.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
                      <div
                        className={`h-full transition-[width] duration-200 ${stat.bar}`}
                        style={{ width: `${stat.value}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>

              {/* Single Bottom Row: Paint Swatches + Equip / Buy / Play */}
              <div className="mt-2 flex items-center justify-between gap-2 border-t border-white/10 pt-2">
                <div className="flex items-center gap-2 min-w-0">
                  <span className="text-[11px] font-medium text-slate-400 whitespace-nowrap">
                    Pintura
                  </span>
                  <div className="flex items-center gap-1.5">
                    {BOAT_LIVERIES.map((liv) => {
                      const active = save.selectedLivery === liv.id;
                      return (
                        <button
                          key={liv.id}
                          type="button"
                          title={liv.name}
                          aria-label={liv.name}
                          onClick={() => handleSelectLivery(liv.id)}
                          className={`h-5 w-5 sm:h-6 sm:w-6 rounded-full border-2 transition-transform shrink-0 ${
                            active
                              ? 'scale-110 border-white'
                              : 'border-white/25 hover:scale-105'
                          }`}
                          style={{
                            background: `linear-gradient(135deg, ${liv.swatch} 52%, ${liv.accentSwatch} 52%)`,
                          }}
                        />
                      );
                    })}
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  {isPreviewOwned ? (
                    <>
                      <button
                        type="button"
                        onClick={() => handleEquipShopBoat()}
                        disabled={isPreviewEquipped}
                        className={`inline-flex items-center justify-center gap-1.5 rounded-lg px-3.5 py-1.5 font-display text-xs font-bold transition-colors whitespace-nowrap shrink-0 ${
                          isPreviewEquipped
                            ? 'cursor-default border border-emerald-400/50 bg-emerald-500/15 text-emerald-300'
                            : 'border border-white/15 bg-slate-800/85 text-white hover:border-amber-400/70 hover:bg-slate-700/85'
                        }`}
                      >
                        {isPreviewEquipped && <Check className="h-3.5 w-3.5" />}
                        {isPreviewEquipped ? 'Equipado' : 'Selecionar'}
                      </button>

                      <button
                        type="button"
                        onClick={handleStartFromShop}
                        className="btn-ink-primary inline-flex items-center justify-center gap-1.5 rounded-lg px-4 py-1.5 font-display text-xs font-extrabold whitespace-nowrap shrink-0"
                      >
                        <Play className="h-3.5 w-3.5 fill-slate-950" />
                        Jogar
                      </button>
                    </>
                  ) : (
                    <button
                      type="button"
                      onClick={handleBuyShopBoat}
                      disabled={!canAffordPreview}
                      className={`inline-flex items-center justify-center gap-1.5 rounded-lg px-4 py-1.5 font-display text-xs font-bold transition-colors whitespace-nowrap shrink-0 ${
                        canAffordPreview
                          ? 'bg-amber-500 text-slate-950 hover:bg-amber-400 active:scale-[0.98]'
                          : 'cursor-not-allowed border border-white/10 bg-slate-800/80 text-slate-400'
                      }`}
                    >
                      {canAffordPreview ? (
                        <>
                          <Coins className="h-3.5 w-3.5" />
                          Comprar · {previewBoat.price.toLocaleString('pt-BR')}
                        </>
                      ) : (
                        <>
                          <Lock className="h-3.5 w-3.5" />
                          Faltam {missingCoins.toLocaleString('pt-BR')} moedas
                        </>
                      )}
                    </button>
                  )}
                </div>
              </div>
            </div>
          </div>
        </>
      )}

      {/* Active Gameplay & Countdown HUD (Landscape Layout) */}
      {(hud.phase === 'countdown' || hud.phase === 'playing' || hud.phase === 'paused') && (
        <>
          {/* Top-Left: Position, Stage, Timer & Progress */}
          <div className="pointer-events-none absolute top-3 left-3 z-20 flex items-start gap-2">
            <div className="hud-panel rounded-lg px-3 py-1.5 min-w-[178px]">
              <div className="flex items-center justify-between gap-2 text-[10px] font-medium text-slate-300">
                <div className="flex items-center gap-1 truncate">
                  <span className="truncate">{hud.stageName}</span>
                  <span aria-hidden="true">·</span>
                  <WeatherIcon kind={hud.weatherKind} className="h-3 w-3 shrink-0" />
                </div>
                <span className="font-display text-xs font-extrabold tabular-nums text-amber-300 shrink-0">
                  {hud.racePosition}º/{hud.totalRacers}
                </span>
              </div>
              <div className="mt-0.5 flex items-baseline justify-between gap-3">
                <span
                  className={`font-display text-xl font-bold tabular-nums leading-none ${
                    isLowTime ? 'text-red-400' : 'text-white'
                  }`}
                >
                  {formatTime(hud.timeRemaining)}
                </span>
                <span className="font-display text-[11px] font-semibold tabular-nums text-emerald-400">
                  {hud.checkpointsPassed}/{hud.checkpointsTotal} CP
                </span>
              </div>
              <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
                <div
                  className="h-full bg-amber-400 transition-[width] duration-75"
                  style={{ width: `${Math.round(hud.progress * 100)}%` }}
                />
              </div>
            </div>

            {Math.abs(hud.windStrength) > 0.12 && (
              <div className="hud-panel inline-flex w-fit items-center gap-1 rounded-lg px-2 py-1 text-[10px] font-medium text-sky-200 whitespace-nowrap">
                <Wind className="h-3 w-3" />
                <span>
                  {hud.windStrength > 0 ? '→' : '←'}{' '}
                  {Math.round(Math.abs(hud.windStrength) * 48)} km/h
                </span>
              </div>
            )}
          </div>

          {/* Top-Right: Single Row Coins + Score + Utility Controls */}
          <div className="absolute top-3 right-3 z-20 flex items-center gap-1.5">
            <div className="pointer-events-none hud-panel flex h-8 items-center gap-1 rounded-lg px-2 font-display text-xs font-bold text-amber-300 tabular-nums">
              <Coins className="h-3.5 w-3.5 text-amber-400" />
              <span>{hud.coinsCollected}</span>
            </div>

            <div className="pointer-events-none hud-panel hidden sm:flex h-8 items-center rounded-lg px-2.5 font-display text-xs font-bold text-white tabular-nums">
              {hud.score.toLocaleString('pt-BR')}
            </div>

            <button
              type="button"
              onClick={() => engineRef.current?.cycleCameraMode()}
              title={`Câmera: ${CAMERA_LABELS[hud.cameraMode]} (C)`}
              aria-label="Alternar câmera"
              className="hud-panel flex h-8 w-8 items-center justify-center rounded-lg text-slate-100 transition-colors hover:bg-slate-800/90"
            >
              <Camera className="h-3.5 w-3.5" />
            </button>

            <button
              type="button"
              onClick={toggleFullscreen}
              title={isFullscreen ? 'Sair da tela cheia (F)' : 'Tela cheia (F)'}
              aria-label={isFullscreen ? 'Sair da tela cheia' : 'Tela cheia'}
              className="hud-panel flex h-8 w-8 items-center justify-center rounded-lg text-slate-100 transition-colors hover:bg-slate-800/90"
            >
              {isFullscreen ? <Minimize2 className="h-3.5 w-3.5" /> : <Maximize2 className="h-3.5 w-3.5" />}
            </button>

            <button
              type="button"
              onClick={handleToggleMute}
              title={hud.muted ? 'Ativar som (M)' : 'Silenciar (M)'}
              aria-label="Alternar som"
              className="hud-panel flex h-8 w-8 items-center justify-center rounded-lg text-slate-100 transition-colors hover:bg-slate-800/90"
            >
              {hud.muted ? <VolumeX className="h-3.5 w-3.5" /> : <Volume2 className="h-3.5 w-3.5" />}
            </button>

            <button
              type="button"
              onClick={() =>
                hud.phase === 'paused'
                  ? engineRef.current?.resume()
                  : engineRef.current?.pause()
              }
              title="Pausar (P)"
              aria-label="Pausar"
              className="hud-panel flex h-8 w-8 items-center justify-center rounded-lg text-slate-100 transition-colors hover:bg-slate-800/90"
            >
              <Pause className="h-3.5 w-3.5" />
            </button>
          </div>

          {/* Countdown Overlay */}
          {hud.phase === 'countdown' && hud.countdownValue > 0 && (
            <div className="pointer-events-none absolute inset-0 z-20 flex items-center justify-center">
              <div className="font-display text-7xl sm:text-8xl font-extrabold text-amber-400 drop-shadow-[0_6px_28px_rgba(0,0,0,0.85)]">
                {hud.countdownValue}
              </div>
            </div>
          )}

          {/* Transient Center-Top Event Flash */}
          {hud.eventFlash && hud.phase === 'playing' && (
            <div
              key={hud.eventFlash.id}
              className="pointer-events-none absolute top-14 left-1/2 z-20 -translate-x-1/2"
            >
              <div
                className={`hud-panel-strong rounded-lg px-3.5 py-1 font-display text-xs sm:text-sm font-bold tracking-wide whitespace-nowrap ${
                  hud.eventFlash.tone === 'amber'
                    ? 'text-amber-300'
                    : hud.eventFlash.tone === 'emerald'
                      ? 'text-emerald-300'
                      : hud.eventFlash.tone === 'sky'
                        ? 'text-sky-300'
                        : 'text-red-400'
                }`}
              >
                {hud.eventFlash.text}
              </div>
            </div>
          )}

          {/* Channel Boundary Warning */}
          {hud.warningOffCourse && hud.phase === 'playing' && (
            <div className="pointer-events-none absolute top-24 left-1/2 z-20 -translate-x-1/2">
              <div className="hud-panel rounded-lg border-amber-400/50 px-3 py-1 text-xs font-semibold text-amber-300 whitespace-nowrap">
                Retorne ao canal
              </div>
            </div>
          )}

          {/* Bottom Center Compact Telemetry Cluster */}
          <div className="pointer-events-none absolute bottom-3 left-1/2 z-20 w-[min(330px,52%)] -translate-x-1/2">
            <div className="hud-panel flex items-center gap-2.5 sm:gap-3.5 rounded-xl px-3 py-1.5 sm:py-2">
              <div className="min-w-[46px] text-center shrink-0">
                <div className="font-display text-xl sm:text-2xl font-extrabold tabular-nums leading-none text-white">
                  {hud.speedKmh}
                </div>
                <div className="text-[9px] font-medium text-slate-400">
                  km/h
                </div>
              </div>

              <div className="h-6 w-px bg-white/10 shrink-0" />

              <div className="flex-1 min-w-0">
                <div className="flex items-center justify-between text-[10px] font-medium">
                  <span className="inline-flex items-center gap-0.5 text-amber-300">
                    <Zap className="h-3 w-3" />
                    Turbo
                  </span>
                  <span className="font-display tabular-nums text-slate-200">
                    {hud.boost}%
                  </span>
                </div>
                <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
                  <div
                    className={`h-full transition-[width] duration-75 ${
                      hud.isBoosting ? 'bg-sky-400' : 'bg-amber-400'
                    }`}
                    style={{ width: `${hud.boost}%` }}
                  />
                </div>
              </div>

              <div className="flex-1 min-w-0">
                <div className="flex items-center justify-between text-[10px] font-medium">
                  <span
                    className={`inline-flex items-center gap-0.5 ${
                      isLowHull ? 'text-red-400' : 'text-emerald-300'
                    }`}
                  >
                    <Shield className="h-3 w-3" />
                    Casco
                  </span>
                  <span className="font-display tabular-nums text-slate-200">
                    {hud.hull}%
                  </span>
                </div>
                <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
                  <div
                    className={`h-full transition-[width] duration-75 ${
                      isLowHull ? 'bg-red-500' : hud.hull < 60 ? 'bg-amber-400' : 'bg-emerald-400'
                    }`}
                    style={{ width: `${hud.hull}%` }}
                  />
                </div>
              </div>
            </div>
          </div>

          {/* Customizable Positioned Touch Controls */}
          <button
            type="button"
            aria-label="Virar à esquerda"
            onContextMenu={(e) => e.preventDefault()}
            onPointerDown={(e) => {
              e.preventDefault();
              e.currentTarget.dataset.pressed = 'true';
              e.currentTarget.setPointerCapture?.(e.pointerId);
              engineRef.current?.setTouchInput({ left: true });
            }}
            onPointerUp={(e) => {
              e.preventDefault();
              e.currentTarget.dataset.pressed = 'false';
              engineRef.current?.setTouchInput({ left: false });
            }}
            onPointerCancel={(e) => {
              e.currentTarget.dataset.pressed = 'false';
              engineRef.current?.setTouchInput({ left: false });
            }}
            onLostPointerCapture={(e) => {
              e.currentTarget.dataset.pressed = 'false';
              engineRef.current?.setTouchInput({ left: false });
            }}
            style={{
              left: `${save.controls.left.x}%`,
              top: `${save.controls.left.y}%`,
              transform: `translate(-50%, -50%) scale(${controlScale})`,
            }}
            className="touch-control hud-panel-strong absolute z-20 flex h-14 w-14 sm:h-16 sm:w-16 items-center justify-center rounded-xl text-white data-[pressed=true]:bg-amber-500/40 data-[pressed=true]:border-amber-400"
          >
            <ChevronLeft className="pointer-events-none h-7 w-7 sm:h-8 sm:w-8" />
          </button>

          <button
            type="button"
            aria-label="Virar à direita"
            onContextMenu={(e) => e.preventDefault()}
            onPointerDown={(e) => {
              e.preventDefault();
              e.currentTarget.dataset.pressed = 'true';
              e.currentTarget.setPointerCapture?.(e.pointerId);
              engineRef.current?.setTouchInput({ right: true });
            }}
            onPointerUp={(e) => {
              e.preventDefault();
              e.currentTarget.dataset.pressed = 'false';
              engineRef.current?.setTouchInput({ right: false });
            }}
            onPointerCancel={(e) => {
              e.currentTarget.dataset.pressed = 'false';
              engineRef.current?.setTouchInput({ right: false });
            }}
            onLostPointerCapture={(e) => {
              e.currentTarget.dataset.pressed = 'false';
              engineRef.current?.setTouchInput({ right: false });
            }}
            style={{
              left: `${save.controls.right.x}%`,
              top: `${save.controls.right.y}%`,
              transform: `translate(-50%, -50%) scale(${controlScale})`,
            }}
            className="touch-control hud-panel-strong absolute z-20 flex h-14 w-14 sm:h-16 sm:w-16 items-center justify-center rounded-xl text-white data-[pressed=true]:bg-amber-500/40 data-[pressed=true]:border-amber-400"
          >
            <ChevronRight className="pointer-events-none h-7 w-7 sm:h-8 sm:w-8" />
          </button>

          <button
            type="button"
            aria-label="Ativar Turbo"
            onContextMenu={(e) => e.preventDefault()}
            onPointerDown={(e) => {
              e.preventDefault();
              e.currentTarget.dataset.pressed = 'true';
              e.currentTarget.setPointerCapture?.(e.pointerId);
              engineRef.current?.setTouchInput({ boost: true });
            }}
            onPointerUp={(e) => {
              e.preventDefault();
              e.currentTarget.dataset.pressed = 'false';
              engineRef.current?.setTouchInput({ boost: false });
            }}
            onPointerCancel={(e) => {
              e.currentTarget.dataset.pressed = 'false';
              engineRef.current?.setTouchInput({ boost: false });
            }}
            onLostPointerCapture={(e) => {
              e.currentTarget.dataset.pressed = 'false';
              engineRef.current?.setTouchInput({ boost: false });
            }}
            style={{
              left: `${save.controls.turbo.x}%`,
              top: `${save.controls.turbo.y}%`,
              transform: `translate(-50%, -50%) scale(${controlScale})`,
            }}
            className="touch-control hud-panel-strong absolute z-20 flex h-14 w-20 sm:h-16 sm:w-24 flex-col items-center justify-center rounded-xl border-amber-400/50 text-amber-300 data-[pressed=true]:bg-amber-500/40 data-[pressed=true]:border-amber-300"
          >
            <Zap className="pointer-events-none h-5 w-5" />
            <span className="pointer-events-none font-display text-[10px] sm:text-[11px] font-bold tabular-nums">
              TURBO
            </span>
          </button>
        </>
      )}

      {/* Pause Modal */}
      {hud.phase === 'paused' && (
        <div className="absolute inset-0 z-30 flex items-center justify-center bg-slate-950/55 p-3">
          <div className="hud-panel-strong w-full max-w-xs max-h-[92%] overflow-y-auto rounded-xl p-5 text-center">
            <h2 className="font-display text-2xl font-bold text-white">Pausado</h2>
            <p className="mt-1 text-xs text-slate-400">
              {hud.stageName} · {hud.weatherLabel}
            </p>
            <div className="mt-4 flex flex-col gap-2">
              <button
                type="button"
                onClick={() => engineRef.current?.resume()}
                className="btn-ink-primary inline-flex w-full items-center justify-center gap-2 rounded-lg px-4 py-2 text-sm font-extrabold whitespace-nowrap"
              >
                <Play className="h-4 w-4 fill-slate-950" />
                Continuar
              </button>
              <button
                type="button"
                onClick={() => handleStartRace(hud.stageId)}
                className="inline-flex w-full items-center justify-center gap-2 rounded-lg border border-white/15 bg-slate-800/80 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-slate-700/80 whitespace-nowrap"
              >
                <RotateCcw className="h-4 w-4" />
                Reiniciar Fase
              </button>
              <button
                type="button"
                onClick={() => engineRef.current?.returnToMenu()}
                className="inline-flex w-full items-center justify-center rounded-lg border border-white/10 px-4 py-2 text-sm font-medium text-slate-300 transition-colors hover:bg-slate-800/60 hover:text-white whitespace-nowrap"
              >
                Trocar Fase
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Victory / Game Over Modal */}
      {(hud.phase === 'victory' || hud.phase === 'gameover') && (
        <div className="absolute inset-0 z-30 flex items-center justify-center bg-slate-950/60 p-3">
          <div className="hud-panel-strong w-full max-w-md max-h-[94%] overflow-y-auto rounded-xl p-4 sm:p-5 text-center">
            <h2
              className={`font-display text-3xl font-extrabold ${
                hud.phase === 'victory' ? 'text-amber-400' : 'text-red-400'
              }`}
            >
              {hud.phase === 'victory'
                ? `${hud.racePosition}º Lugar!`
                : hud.resultReason === 'hull'
                  ? 'Casco Destruído'
                  : 'Tempo Esgotado'}
            </h2>
            <p className="mt-1 text-xs text-slate-300">
              {hud.stageName} · {hud.weatherLabel}
            </p>

            {hud.phase === 'victory' && (
              <div className="mt-3 flex items-center justify-center gap-2">
                {[1, 2, 3].map((s) => (
                  <Star
                    key={s}
                    className={`h-7 w-7 ${
                      hud.resultStars >= s
                        ? 'fill-amber-400 text-amber-400'
                        : 'text-slate-700'
                    }`}
                  />
                ))}
              </div>
            )}

            <div className="mt-4 grid grid-cols-3 gap-2 border-y border-white/10 py-3">
              <div>
                <div className="text-[11px] font-medium text-slate-400">Tempo</div>
                <div className="mt-0.5 font-display text-lg font-bold tabular-nums text-white">
                  {formatTime(hud.elapsedTime)}
                </div>
                {hud.isNewBestTime && (
                  <div className="text-[10px] font-semibold text-emerald-400">
                    Recorde
                  </div>
                )}
              </div>
              <div>
                <div className="text-[11px] font-medium text-slate-400">Pontos</div>
                <div className="mt-0.5 font-display text-lg font-bold tabular-nums text-white">
                  {hud.score.toLocaleString('pt-BR')}
                </div>
                {hud.isNewBestScore && (
                  <div className="text-[10px] font-semibold text-emerald-400">
                    Recorde
                  </div>
                )}
              </div>
              <div>
                <div className="text-[11px] font-medium text-slate-400">Moedas</div>
                <div className="mt-0.5 inline-flex items-center justify-center gap-1 font-display text-lg font-bold tabular-nums text-amber-300">
                  <Coins className="h-4 w-4 text-amber-400" />
                  +{hud.coinsCollected + hud.bonusCoins}
                </div>
                {hud.bonusCoins > 0 && (
                  <div className="text-[10px] font-medium text-amber-200/80">
                    Bônus +{hud.bonusCoins}
                  </div>
                )}
              </div>
            </div>

            {hud.standings.length > 0 && (
              <div className="mt-3 space-y-1 text-left">
                <div className="mb-1 flex items-center gap-1.5 text-[11px] font-semibold text-slate-400">
                  <Trophy className="h-3.5 w-3.5 text-amber-400" />
                  Classificação
                </div>
                {hud.standings.map((r) => (
                  <div
                    key={r.id}
                    className={`flex items-center justify-between rounded-md px-2.5 py-1 text-xs ${
                      r.isPlayer
                        ? 'bg-amber-500/18 font-bold text-white border border-amber-400/40'
                        : 'bg-slate-900/55 text-slate-300'
                    }`}
                  >
                    <div className="flex items-center gap-2">
                      <span className="font-display w-5 tabular-nums text-amber-300">
                        {r.position}º
                      </span>
                      <span
                        className="h-2.5 w-2.5 rounded-full shrink-0"
                        style={{ backgroundColor: r.color }}
                      />
                      <span>{r.name}</span>
                    </div>
                    <span className="font-display text-[11px] tabular-nums text-slate-400">
                      {r.finished && r.finishTime !== null ? formatTime(r.finishTime) : 'Correndo'}
                    </span>
                  </div>
                ))}
              </div>
            )}

            {season2JustUnlocked && (
              <div className="mt-3 flex items-center justify-center gap-2 rounded-lg border border-emerald-400/40 bg-emerald-500/14 px-3.5 py-2 text-xs sm:text-sm font-semibold text-emerald-200">
                <Trees className="h-4 w-4 shrink-0 text-emerald-300" />
                <span>Temporada 2 desbloqueada: Rio da Amazônia!</span>
              </div>
            )}

            {hud.phase === 'victory' && allStagesCompleted && (
              <div className="mt-3 flex items-center justify-center gap-2 rounded-lg border border-amber-400/35 bg-amber-500/12 px-3.5 py-2 text-xs sm:text-sm font-medium text-amber-200">
                <Trophy className="h-4 w-4 shrink-0 text-amber-400" />
                <span>Todas as fases concluídas! Novas fases chegarão em breve.</span>
              </div>
            )}

            <div className="mt-5 flex flex-col gap-2.5 sm:flex-row">
              <button
                type="button"
                onClick={() => handleStartRace(hud.stageId)}
                className="inline-flex flex-1 items-center justify-center gap-2 rounded-lg border border-white/15 bg-slate-800/80 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-slate-700/80 whitespace-nowrap"
              >
                <RotateCcw className="h-4 w-4" />
                Repetir
              </button>
              {hud.phase === 'victory' && nextStageId ? (
                <button
                  type="button"
                  onClick={() => handleStartRace(nextStageId)}
                  className="btn-ink-primary inline-flex flex-1 items-center justify-center gap-2 rounded-lg px-4 py-2.5 text-sm font-extrabold whitespace-nowrap"
                >
                  <Play className="h-4 w-4 fill-slate-950" />
                  Próxima Fase
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => engineRef.current?.returnToMenu()}
                  className="btn-ink-primary inline-flex flex-1 items-center justify-center rounded-lg px-4 py-2.5 text-sm font-extrabold whitespace-nowrap"
                >
                  Ver Fases
                </button>
              )}
            </div>

            <button
              type="button"
              onClick={() => engineRef.current?.returnToMenu()}
              className="mt-3 text-xs font-medium text-slate-400 transition-colors hover:text-white"
            >
              Voltar ao menu principal
            </button>
          </div>
        </div>
      )}

      {/* Options Modal (Volume + Button Size + Drag Controls Entry) */}
      {showOptions && hud.phase === 'menu' && !editingControls && (
        <div className="absolute inset-0 z-40 flex items-center justify-center bg-slate-950/60 p-3">
          <div className="hud-panel-strong w-full max-w-[540px] max-h-[92%] overflow-y-auto rounded-xl p-4 sm:p-5">
            <div className="flex items-center justify-between gap-2 border-b border-white/10 pb-2.5">
              <div className="flex items-center gap-2">
                <SlidersHorizontal className="h-4 w-4 text-amber-400" />
                <h2 className="font-display text-lg font-extrabold text-white">Opções</h2>
              </div>
              <button
                type="button"
                aria-label="Fechar opções"
                onClick={() => setShowOptions(false)}
                className="flex h-8 w-8 items-center justify-center rounded-lg border border-white/10 bg-slate-900/70 text-slate-300 transition-colors hover:bg-slate-800 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Audio Volume Controls */}
            <div className="mt-3.5 grid grid-cols-1 gap-3 sm:grid-cols-2">
              <label className="rounded-lg border border-white/10 bg-slate-900/55 p-3">
                <div className="flex items-center justify-between text-xs font-semibold text-slate-200">
                  <span className="inline-flex items-center gap-1.5">
                    <Music className="h-3.5 w-3.5 text-amber-300" />
                    Música
                  </span>
                  <span className="font-display tabular-nums text-amber-300">
                    {Math.round(save.musicVolume * 100)}%
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={100}
                  step={1}
                  value={Math.round(save.musicVolume * 100)}
                  onChange={(e) => handleMusicVolumeChange(Number(e.target.value) / 100)}
                  className="mt-2.5 h-2 w-full cursor-pointer accent-amber-400"
                />
              </label>

              <label className="rounded-lg border border-white/10 bg-slate-900/55 p-3">
                <div className="flex items-center justify-between text-xs font-semibold text-slate-200">
                  <span className="inline-flex items-center gap-1.5">
                    <Volume2 className="h-3.5 w-3.5 text-sky-300" />
                    Efeitos e Motor
                  </span>
                  <span className="font-display tabular-nums text-sky-300">
                    {Math.round(save.sfxVolume * 100)}%
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={100}
                  step={1}
                  value={Math.round(save.sfxVolume * 100)}
                  onChange={(e) => handleSfxVolumeChange(Number(e.target.value) / 100)}
                  className="mt-2.5 h-2 w-full cursor-pointer accent-sky-400"
                />
              </label>
            </div>

            {/* Button Size Control + Live Preview */}
            <div className="mt-3 rounded-lg border border-white/10 bg-slate-900/55 p-3">
              <div className="flex items-center justify-between text-xs font-semibold text-slate-200">
                <span>Tamanho dos Botões da Corrida</span>
                <span className="font-display tabular-nums text-amber-300">
                  {Math.round(controlScale * 100)}%
                </span>
              </div>
              <input
                type="range"
                min={70}
                max={145}
                step={5}
                value={Math.round(controlScale * 100)}
                onChange={(e) => handleButtonScaleChange(Number(e.target.value) / 100)}
                className="mt-2 h-2 w-full cursor-pointer accent-amber-400"
              />
              <div className="mt-2.5 flex items-center justify-center gap-4 py-1">
                <div
                  style={{ transform: `scale(${Math.min(1.25, controlScale)})` }}
                  className="flex h-10 w-10 items-center justify-center rounded-lg border border-white/20 bg-slate-800/85 text-white transition-transform"
                >
                  <ChevronLeft className="h-5 w-5" />
                </div>
                <div
                  style={{ transform: `scale(${Math.min(1.25, controlScale)})` }}
                  className="flex h-10 w-10 items-center justify-center rounded-lg border border-white/20 bg-slate-800/85 text-white transition-transform"
                >
                  <ChevronRight className="h-5 w-5" />
                </div>
                <div
                  style={{ transform: `scale(${Math.min(1.25, controlScale)})` }}
                  className="flex h-10 w-16 flex-col items-center justify-center rounded-lg border border-amber-400/55 bg-slate-800/85 text-amber-300 transition-transform"
                >
                  <Zap className="h-3.5 w-3.5" />
                  <span className="font-display text-[8px] font-bold">TURBO</span>
                </div>
              </div>
            </div>

            {/* Actions */}
            <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setShowOptions(false);
                    setEditingControls(true);
                  }}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-sky-400/50 bg-sky-500/18 px-3.5 py-2 font-display text-xs font-bold text-sky-200 transition-colors hover:bg-sky-500/30 whitespace-nowrap"
                >
                  <Move className="h-3.5 w-3.5" />
                  Mover Botões
                </button>
                <button
                  type="button"
                  onClick={handleResetControls}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-white/12 bg-slate-900/75 px-3 py-2 text-xs font-medium text-slate-300 transition-colors hover:bg-slate-800 hover:text-white whitespace-nowrap"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  Restaurar Padrão
                </button>
              </div>
              <button
                type="button"
                onClick={() => setShowOptions(false)}
                className="btn-ink-primary inline-flex items-center justify-center rounded-lg px-5 py-2 font-display text-xs font-extrabold whitespace-nowrap"
              >
                Concluir
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Interactive Drag-and-Drop Button Position Editor */}
      {editingControls && (
        <div
          onContextMenu={(e) => e.preventDefault()}
          className="touch-control absolute inset-0 z-40 bg-slate-950/35"
        >
          <div className="absolute top-3 left-1/2 z-50 flex w-[min(600px,94%)] -translate-x-1/2 items-center justify-between gap-2 rounded-xl border border-white/15 bg-slate-950/88 px-3.5 py-2">
            <div className="flex items-center gap-2 min-w-0">
              <Move className="h-4 w-4 text-amber-400 shrink-0" />
              <span className="truncate text-xs font-semibold text-white">
                Arraste os botões para posicionar
              </span>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={handleResetControls}
                className="inline-flex items-center gap-1 rounded-lg border border-white/15 bg-slate-800/85 px-2.5 py-1.5 text-[11px] font-semibold text-slate-200 hover:bg-slate-700 whitespace-nowrap"
              >
                <RotateCcw className="h-3 w-3" />
                Restaurar
              </button>
              <button
                type="button"
                onClick={() => {
                  persistSaveData(saveRef.current);
                  setEditingControls(false);
                  setShowOptions(true);
                }}
                className="btn-ink-primary inline-flex items-center gap-1 rounded-lg px-3 py-1.5 font-display text-[11px] font-extrabold whitespace-nowrap"
              >
                <Check className="h-3 w-3" />
                Salvar
              </button>
            </div>
          </div>

          {/* Reference guide for the telemetry cluster */}
          <div className="pointer-events-none absolute bottom-3 left-1/2 w-[min(330px,52%)] -translate-x-1/2 rounded-xl border border-dashed border-white/30 bg-slate-900/35 px-3 py-3 text-center text-[10px] font-medium text-slate-300">
            Painel (Velocidade · Turbo · Casco)
          </div>

          <button
            type="button"
            aria-label="Mover botão esquerdo"
            onPointerDown={(e) => {
              e.preventDefault();
              setDraggingKey('left');
              e.currentTarget.setPointerCapture?.(e.pointerId);
            }}
            onPointerMove={(e) => handleControlDragMove('left', e)}
            onPointerUp={handleControlDragEnd}
            onPointerCancel={handleControlDragEnd}
            style={{
              left: `${save.controls.left.x}%`,
              top: `${save.controls.left.y}%`,
              transform: `translate(-50%, -50%) scale(${controlScale})`,
            }}
            className={`touch-control hud-panel-strong absolute flex h-14 w-14 sm:h-16 sm:w-16 cursor-grab items-center justify-center rounded-xl text-white active:cursor-grabbing ${
              draggingKey === 'left' ? 'border-amber-400 bg-amber-500/35' : 'border-sky-400/70'
            }`}
          >
            <ChevronLeft className="pointer-events-none h-7 w-7 sm:h-8 sm:w-8" />
          </button>

          <button
            type="button"
            aria-label="Mover botão direito"
            onPointerDown={(e) => {
              e.preventDefault();
              setDraggingKey('right');
              e.currentTarget.setPointerCapture?.(e.pointerId);
            }}
            onPointerMove={(e) => handleControlDragMove('right', e)}
            onPointerUp={handleControlDragEnd}
            onPointerCancel={handleControlDragEnd}
            style={{
              left: `${save.controls.right.x}%`,
              top: `${save.controls.right.y}%`,
              transform: `translate(-50%, -50%) scale(${controlScale})`,
            }}
            className={`touch-control hud-panel-strong absolute flex h-14 w-14 sm:h-16 sm:w-16 cursor-grab items-center justify-center rounded-xl text-white active:cursor-grabbing ${
              draggingKey === 'right' ? 'border-amber-400 bg-amber-500/35' : 'border-sky-400/70'
            }`}
          >
            <ChevronRight className="pointer-events-none h-7 w-7 sm:h-8 sm:w-8" />
          </button>

          <button
            type="button"
            aria-label="Mover botão Turbo"
            onPointerDown={(e) => {
              e.preventDefault();
              setDraggingKey('turbo');
              e.currentTarget.setPointerCapture?.(e.pointerId);
            }}
            onPointerMove={(e) => handleControlDragMove('turbo', e)}
            onPointerUp={handleControlDragEnd}
            onPointerCancel={handleControlDragEnd}
            style={{
              left: `${save.controls.turbo.x}%`,
              top: `${save.controls.turbo.y}%`,
              transform: `translate(-50%, -50%) scale(${controlScale})`,
            }}
            className={`touch-control hud-panel-strong absolute flex h-14 w-20 sm:h-16 sm:w-24 cursor-grab flex-col items-center justify-center rounded-xl text-amber-300 active:cursor-grabbing ${
              draggingKey === 'turbo' ? 'border-amber-300 bg-amber-500/35' : 'border-amber-400/70'
            }`}
          >
            <Zap className="pointer-events-none h-5 w-5" />
            <span className="pointer-events-none font-display text-[10px] sm:text-[11px] font-bold">
              TURBO
            </span>
          </button>
        </div>
      )}

      {/* Launch News / Update Notes Tab with Illustrated Cover Artwork */}
      {showNews && hud.phase === 'menu' && !editingControls && !showOptions && (
        <div className="absolute inset-0 z-40 flex items-center justify-center bg-[#040912]/72 p-3">
          <div className="hud-panel-strong w-full max-w-[660px] max-h-[94%] overflow-y-auto rounded-xl">
            {/* Dramatic Illustrated Cover Header */}
            <div
              className="relative h-28 sm:h-36 w-full overflow-hidden border-b-2 border-[#040912]"
              style={{ background: 'linear-gradient(135deg, #0c4a6e 0%, #064e3b 100%)' }}
            >
              <img
                src={newsCoverV2}
                alt="Atualização Maré Bravia 2.0"
                referrerPolicy="no-referrer"
                className="absolute inset-0 h-full w-full object-cover object-center"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-[#081220] via-[#081220]/40 to-transparent" />
              <button
                type="button"
                aria-label="Fechar novidades"
                onClick={handleCloseNews}
                className="hud-panel absolute top-2.5 right-2.5 flex h-8 w-8 items-center justify-center rounded-lg text-slate-100 hover:brightness-110"
              >
                <X className="h-4 w-4" />
              </button>
              <div className="absolute bottom-2.5 left-4 right-12">
                <div className="flex items-center gap-1.5 text-[11px] font-bold text-amber-300 drop-shadow-[0_1px_0_#040912]">
                  <Sparkles className="h-3.5 w-3.5" />
                  <span>Atualização 2.0 · Novo Visual Ilustrado</span>
                </div>
                <h2 className="title-ink text-xl sm:text-2xl font-extrabold leading-tight italic">
                  Novidades da Maré Bravia
                </h2>
              </div>
            </div>

            {/* Compact Landscape 3-Column Feature Summary */}
            <div className="p-3.5 sm:p-4">
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3 text-left">
                <div className="rounded-lg border-2 border-[#040912] bg-[#0d221c]/90 p-2.5 shadow-[0_2px_0_#040912]">
                  <Trees className="h-4 w-4 text-emerald-300" />
                  <h3 className="mt-1.5 font-display text-xs font-extrabold text-amber-50">
                    Temporada 2 · Amazônia
                  </h3>
                  <p className="mt-0.5 text-[11px] leading-snug text-slate-300">
                    5 novas fases com selva, palafitas, troncos, vitórias-régias e balsas. Libera após a Temporada 1.
                  </p>
                </div>

                <div className="rounded-lg border-2 border-[#040912] bg-[#1e1b10]/90 p-2.5 shadow-[0_2px_0_#040912]">
                  <Sparkles className="h-4 w-4 text-amber-300" />
                  <h3 className="mt-1.5 font-display text-xs font-extrabold text-amber-50">
                    Novo Gráfico Desenhado
                  </h3>
                  <p className="mt-0.5 text-[11px] leading-snug text-slate-300">
                    Barcos com contorno nítido, pinturas detalhadas, água estilizada e nuvens ilustradas.
                  </p>
                </div>

                <div className="rounded-lg border-2 border-[#040912] bg-[#0f1f34]/90 p-2.5 shadow-[0_2px_0_#040912]">
                  <Move className="h-4 w-4 text-sky-300" />
                  <h3 className="mt-1.5 font-display text-xs font-extrabold text-amber-50">
                    Opções e Controles
                  </h3>
                  <p className="mt-0.5 text-[11px] leading-snug text-slate-300">
                    Controle volume da música, efeitos do motor, tamanho dos botões e arraste onde preferir.
                  </p>
                </div>
              </div>

              <div className="mt-3 flex items-center justify-between gap-2">
                <span className="text-[11px] font-medium text-slate-400">
                  Você pode reabrir esta aba pelo ícone de sino no menu.
                </span>
                <button
                  type="button"
                  onClick={handleCloseNews}
                  className="btn-ink-primary inline-flex items-center justify-center rounded-lg px-6 py-2 font-display text-xs font-extrabold whitespace-nowrap shrink-0"
                >
                  Jogar Agora
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
      </div>
      <div className="hidden [@media(max-aspect-ratio:1/1)]:flex items-center gap-2 pt-3 text-xs font-medium text-slate-400">
        <Maximize2 className="h-3.5 w-3.5 text-amber-400" />
        <span>Gire o celular deitado para jogar em tela cheia</span>
      </div>
    </div>
  );
}
