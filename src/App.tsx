import { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  Camera,
  Check,
  ChevronLeft,
  ChevronRight,
  Coins,
  Lock,
  Map,
  Maximize2,
  Minimize2,
  Pause,
  Play,
  RotateCcw,
  Shield,
  ShoppingBag,
  Star,
  Trophy,
  Volume2,
  VolumeX,
  Wind,
  Zap,
} from 'lucide-react';
import { BoatGameEngine } from './game/engine';
import { BOAT_SPECS, getBoatSpec } from './game/boats';
import { getBotTierForStage } from './game/bots';
import { STAGES } from './game/levels';
import { loadSaveData, persistSaveData } from './game/storage';
import { BOAT_LIVERIES, HudSnapshot, SaveData } from './game/types';
import { WeatherIcon } from './components/WeatherIcon';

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
  const [showStages, setShowStages] = useState(false);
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
          if (stageId < STAGES.length && nextStages[stageId + 1]) {
            nextStages[stageId + 1] = {
              ...nextStages[stageId + 1],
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

  const handleOpenShop = () => {
    const currentIdx = BOAT_SPECS.findIndex((b) => b.id === saveRef.current.selectedBoatId);
    setShopBoatIndex(currentIdx >= 0 ? currentIdx : 0);
    setShowStages(false);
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
  const selectedProgress = save.stages[selectedStageId];
  const equippedBoat = getBoatSpec(save.selectedBoatId);
  const previewBoat = BOAT_SPECS[shopBoatIndex] ?? BOAT_SPECS[0];
  const isPreviewOwned = save.ownedBoatIds.includes(previewBoat.id);
  const isPreviewEquipped = previewBoat.id === save.selectedBoatId;
  const canAffordPreview = save.coins >= previewBoat.price;
  const missingCoins = Math.max(0, previewBoat.price - save.coins);
  const ownedCount = save.ownedBoatIds.length;
  const allStagesCompleted = STAGES.every((s) => {
    const prog = save.stages[s.id];
    return Boolean(prog && (prog.stars > 0 || typeof prog.bestTime === 'number'));
  });
  const nextStageId = selectedStageId < STAGES.length ? selectedStageId + 1 : null;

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
      {hud.phase === 'menu' && (
        <>
          {/* Compact Top Row */}
          <div className="pointer-events-none absolute top-3 left-4 right-4 z-20 flex items-start justify-between gap-3">
            <div className="min-w-0">
              <h1 className="font-display text-2xl sm:text-4xl font-extrabold leading-none tracking-tight text-white drop-shadow-[0_4px_18px_rgba(0,0,0,0.65)]">
                Maré Bravia
              </h1>
              <div className="mt-1 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[11px] sm:text-xs font-medium text-slate-100/90 drop-shadow-[0_2px_8px_rgba(0,0,0,0.85)]">
                <span>{selectedStage.name}</span>
                <span aria-hidden="true">·</span>
                <span className="inline-flex items-center gap-1">
                  <WeatherIcon kind={selectedStage.weather.kind} className="w-3 h-3" />
                  {selectedStage.weather.label}
                </span>
                <span aria-hidden="true">·</span>
                <span>{equippedBoat.name}</span>
                <span aria-hidden="true">·</span>
                <span>Bots Nv. {selectedBotTier.level} ({selectedBotTier.label})</span>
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

          {/* Bottom Landscape Menu Dock */}
          <div className="absolute bottom-3 left-1/2 z-20 flex w-[min(860px,96%)] -translate-x-1/2 flex-col items-center gap-2">
            {showStages && (
              <div className="hud-panel-strong w-full rounded-xl p-2.5 sm:p-3">
                <div className="mb-1.5 flex items-center justify-between gap-2 text-[11px] text-slate-300">
                  <span className="font-semibold text-white">Selecionar Fase</span>
                  <span className="truncate text-slate-400">
                    {selectedStage.subtitle} · Bots Nv. {selectedBotTier.level} ({selectedBotTier.label})
                  </span>
                </div>
                <div className="grid grid-cols-5 gap-1.5 sm:gap-2">
                  {STAGES.map((stage) => {
                    const prog = save.stages[stage.id];
                    const stageBotTier = getBotTierForStage(stage.id);
                    const unlocked = Boolean(prog?.unlocked);
                    const active = stage.id === selectedStageId;
                    return (
                      <button
                        key={stage.id}
                        type="button"
                        disabled={!unlocked}
                        onClick={() => handleSelectStage(stage.id)}
                        className={`flex flex-col justify-between rounded-lg border px-2 py-1.5 text-left transition-colors ${
                          active
                            ? 'border-amber-400/90 bg-amber-500/16 text-white'
                            : unlocked
                              ? 'border-white/10 bg-slate-900/65 text-slate-200 hover:border-white/25 hover:bg-slate-800/75'
                              : 'cursor-not-allowed border-white/5 bg-slate-950/55 text-slate-500'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-1">
                          <span className="font-display text-[10px] font-bold tabular-nums opacity-80">
                            0{stage.id}
                          </span>
                          {unlocked ? (
                            <WeatherIcon
                              kind={stage.weather.kind}
                              className={`h-3 w-3 ${active ? 'text-amber-300' : 'text-slate-300'}`}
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
                {allStagesCompleted && (
                  <div className="mt-1.5 flex items-center justify-center gap-1.5 border-t border-white/10 pt-1.5 text-[11px] font-medium text-amber-300">
                    <Trophy className="h-3 w-3 shrink-0 text-amber-400" />
                    <span>Todas as fases concluídas · Novas fases chegarão em breve!</span>
                  </div>
                )}
              </div>
            )}

            <div className="hud-panel-strong flex items-center justify-center gap-2 rounded-xl px-3 py-2">
              <button
                type="button"
                onClick={() => handleStartRace(selectedStageId)}
                className="inline-flex items-center justify-center gap-2 rounded-lg bg-amber-500 px-6 py-2 font-display text-sm font-bold tracking-wide text-slate-950 transition-colors hover:bg-amber-400 active:scale-[0.98] whitespace-nowrap shrink-0"
              >
                <Play className="h-4 w-4 fill-slate-950" />
                Play
              </button>

              <button
                type="button"
                onClick={handleOpenShop}
                className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-white/15 bg-slate-800/85 px-4 py-2 font-display text-sm font-semibold text-white transition-colors hover:border-amber-400/60 hover:bg-slate-700/85 whitespace-nowrap shrink-0"
              >
                <ShoppingBag className="h-4 w-4 text-amber-300 shrink-0" />
                Loja de Barcos
              </button>

              <button
                type="button"
                onClick={() => setShowStages((prev) => !prev)}
                className={`inline-flex items-center justify-center gap-1.5 rounded-lg border px-3.5 py-2 font-display text-sm font-semibold transition-colors whitespace-nowrap shrink-0 ${
                  showStages
                    ? 'border-amber-400/80 bg-amber-500/18 text-amber-200'
                    : 'border-white/12 bg-slate-900/75 text-slate-200 hover:border-white/25 hover:bg-slate-800/80'
                }`}
              >
                <Map className="h-4 w-4 shrink-0" />
                Fase 0{selectedStage.id}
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
                        className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-amber-500 px-4 py-1.5 font-display text-xs font-bold text-slate-950 transition-colors hover:bg-amber-400 active:scale-[0.98] whitespace-nowrap shrink-0"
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

          {/* Bottom Landscape Baseline: Steer Left | Telemetry Center | Turbo Right */}
          <div
            onContextMenu={(e) => e.preventDefault()}
            className="touch-control pointer-events-none absolute bottom-3 left-3 right-3 z-20 flex items-end justify-between gap-2"
          >
            {/* Left / Right Steering Controls */}
            <div className="pointer-events-auto flex items-center gap-2 shrink-0">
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
                className="touch-control hud-panel-strong flex h-14 w-14 sm:h-16 sm:w-16 items-center justify-center rounded-xl text-white data-[pressed=true]:bg-amber-500/40 data-[pressed=true]:border-amber-400"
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
                className="touch-control hud-panel-strong flex h-14 w-14 sm:h-16 sm:w-16 items-center justify-center rounded-xl text-white data-[pressed=true]:bg-amber-500/40 data-[pressed=true]:border-amber-400"
              >
                <ChevronRight className="pointer-events-none h-7 w-7 sm:h-8 sm:w-8" />
              </button>
            </div>

            {/* Center Compact Telemetry Cluster */}
            <div className="pointer-events-none hud-panel flex flex-1 max-w-[330px] items-center gap-2.5 sm:gap-3.5 rounded-xl px-3 py-1.5 sm:py-2">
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

            {/* Right Turbo Button */}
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
              className="touch-control pointer-events-auto hud-panel-strong flex h-14 w-20 sm:h-16 sm:w-24 flex-col items-center justify-center rounded-xl border-amber-400/50 text-amber-300 data-[pressed=true]:bg-amber-500/40 data-[pressed=true]:border-amber-300 shrink-0"
            >
              <Zap className="pointer-events-none h-5 w-5" />
              <span className="pointer-events-none font-display text-[10px] sm:text-[11px] font-bold tabular-nums">
                TURBO
              </span>
            </button>
          </div>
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
                className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-amber-500 px-4 py-2 text-sm font-bold text-slate-950 transition-colors hover:bg-amber-400 whitespace-nowrap"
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

            {hud.phase === 'victory' && allStagesCompleted && (
              <div className="mt-4 flex items-center justify-center gap-2 rounded-lg border border-amber-400/35 bg-amber-500/12 px-3.5 py-2.5 text-xs sm:text-sm font-medium text-amber-200">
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
                  className="inline-flex flex-1 items-center justify-center gap-2 rounded-lg bg-amber-500 px-4 py-2.5 text-sm font-bold text-slate-950 transition-colors hover:bg-amber-400 whitespace-nowrap"
                >
                  <Play className="h-4 w-4 fill-slate-950" />
                  Próxima Fase
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => engineRef.current?.returnToMenu()}
                  className="inline-flex flex-1 items-center justify-center rounded-lg bg-amber-500 px-4 py-2.5 text-sm font-bold text-slate-950 transition-colors hover:bg-amber-400 whitespace-nowrap"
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
      </div>
      <div className="hidden [@media(max-aspect-ratio:1/1)]:flex items-center gap-2 pt-3 text-xs font-medium text-slate-400">
        <Maximize2 className="h-3.5 w-3.5 text-amber-400" />
        <span>Gire o celular deitado para jogar em tela cheia</span>
      </div>
    </div>
  );
}
