import { useEffect, useRef, useState } from 'react';
import {
  Camera,
  ChevronLeft,
  ChevronRight,
  Lock,
  Maximize2,
  Minimize2,
  Pause,
  Play,
  RotateCcw,
  Shield,
  Star,
  Volume2,
  VolumeX,
  Wind,
  Zap,
} from 'lucide-react';
import { BoatGameEngine } from './game/engine';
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
};

export default function App() {
  const rootRef = useRef<HTMLDivElement | null>(null);
  const canvasMountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<BoatGameEngine | null>(null);
  const saveRef = useRef<SaveData>(loadSaveData(STAGES.length));

  const [save, setSave] = useState<SaveData>(saveRef.current);
  const [selectedStageId, setSelectedStageId] = useState<number>(1);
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
    const target = (rootRef.current ?? document.documentElement) as HTMLElement & {
      webkitRequestFullscreen?: () => Promise<void> | void;
    };
    if (target.requestFullscreen) {
      void target.requestFullscreen().catch(() => {});
    } else if (target.webkitRequestFullscreen) {
      void target.webkitRequestFullscreen();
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
      saveRef.current.muted,
      {
        onHudUpdate: (snapshot) => setHud(snapshot),
        onStageFinished: (stageId, stars, time, score) => {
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
          const updated: SaveData = { ...current, stages: nextStages };
          saveRef.current = updated;
          setSave(updated);
          persistSaveData(updated);
          return { isNewBestTime, isNewBestScore };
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

  const handleStartRace = (stageId?: number) => {
    const targetId = stageId ?? selectedStageId;
    setSelectedStageId(targetId);
    engineRef.current?.startRace(targetId);
  };

  const selectedStage = STAGES.find((s) => s.id === selectedStageId) ?? STAGES[0];
  const selectedProgress = save.stages[selectedStageId];
  const nextStageId = selectedStageId < STAGES.length ? selectedStageId + 1 : null;

  const isLowTime = hud.timeRemaining <= 10 && hud.phase === 'playing';
  const isLowHull = hud.hull <= 30 && hud.phase === 'playing';

  return (
    <div ref={rootRef} className="relative w-screen h-screen overflow-hidden bg-[#07111e]">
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

      {/* Top Audio/Utility Corner on Menu */}
      {hud.phase === 'menu' && (
        <>
          {/* Minimal Title Top-Left (center viewport completely unobstructed) */}
          <div className="pointer-events-none absolute top-6 left-6 right-6 z-20 flex items-start justify-between gap-4">
            <div>
              <h1 className="font-display text-4xl sm:text-5xl font-extrabold tracking-tight text-white drop-shadow-[0_4px_18px_rgba(0,0,0,0.55)]">
                Maré Bravia
              </h1>
              <div className="mt-1 flex items-center gap-2 text-xs sm:text-sm font-medium text-slate-100/90 drop-shadow-[0_2px_8px_rgba(0,0,0,0.75)]">
                <span>{selectedStage.name}</span>
                <span aria-hidden="true">·</span>
                <span className="inline-flex items-center gap-1">
                  <WeatherIcon kind={selectedStage.weather.kind} className="w-3.5 h-3.5" />
                  {selectedStage.weather.label}
                </span>
                <span aria-hidden="true">·</span>
                <span>{selectedStage.difficulty}</span>
              </div>
            </div>

            <div className="pointer-events-auto flex items-center gap-2">
              <button
                type="button"
                onClick={toggleFullscreen}
                title={isFullscreen ? 'Sair da tela cheia (F)' : 'Tela cheia (F)'}
                aria-label={isFullscreen ? 'Sair da tela cheia' : 'Tela cheia'}
                className="hud-panel flex h-10 w-10 items-center justify-center rounded-lg text-slate-100 transition-colors hover:bg-slate-800/90"
              >
                {isFullscreen ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
              </button>
              <button
                type="button"
                onClick={handleToggleMute}
                aria-label={hud.muted ? 'Ativar som' : 'Silenciar som'}
                className="hud-panel flex h-10 w-10 items-center justify-center rounded-lg text-slate-100 transition-colors hover:bg-slate-800/90"
              >
                {hud.muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
              </button>
            </div>
          </div>

          {/* Bottom Unified Dock: Stage Select + Livery + Primary Action */}
          <div className="absolute bottom-5 left-1/2 z-20 w-[min(960px,95vw)] -translate-x-1/2">
            <div className="hud-panel-strong rounded-xl p-3 sm:p-4">
              {/* Stage Selector Strip */}
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
                {STAGES.map((stage) => {
                  const prog = save.stages[stage.id];
                  const unlocked = Boolean(prog?.unlocked);
                  const active = stage.id === selectedStageId;
                  return (
                    <button
                      key={stage.id}
                      type="button"
                      disabled={!unlocked}
                      onClick={() => handleSelectStage(stage.id)}
                      className={`group flex flex-col justify-between rounded-lg border px-3 py-2 text-left transition-colors ${
                        active
                          ? 'border-amber-400/90 bg-amber-500/16 text-white'
                          : unlocked
                            ? 'border-white/10 bg-slate-900/65 text-slate-200 hover:border-white/25 hover:bg-slate-800/75'
                            : 'cursor-not-allowed border-white/5 bg-slate-950/55 text-slate-500'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-1">
                        <span className="font-display text-xs font-bold tabular-nums opacity-80">
                          0{stage.id}
                        </span>
                        {unlocked ? (
                          <WeatherIcon
                            kind={stage.weather.kind}
                            className={`h-3.5 w-3.5 ${active ? 'text-amber-300' : 'text-slate-300'}`}
                          />
                        ) : (
                          <Lock className="h-3.5 w-3.5 text-slate-500" />
                        )}
                      </div>
                      <div className="mt-1 truncate text-xs font-semibold leading-tight">
                        {stage.name}
                      </div>
                      <div className="mt-1 flex items-center justify-between gap-1">
                        <div className="flex items-center gap-0.5">
                          {[1, 2, 3].map((s) => (
                            <Star
                              key={s}
                              className={`h-3 w-3 ${
                                prog && prog.stars >= s
                                  ? 'fill-amber-400 text-amber-400'
                                  : 'text-slate-600'
                              }`}
                            />
                          ))}
                        </div>
                        <span className="font-display text-[10px] tabular-nums text-slate-400">
                          {prog?.bestTime ? formatTime(prog.bestTime) : stage.difficulty}
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>

              {/* Action Bar: Livery Swatches + Stage Summary + Start Button */}
              <div className="mt-3 flex flex-wrap items-center justify-between gap-3 border-t border-white/10 pt-3">
                <div className="flex items-center gap-3">
                  <span className="text-xs font-medium text-slate-400 whitespace-nowrap">
                    Pintura
                  </span>
                  <div className="flex items-center gap-2">
                    {BOAT_LIVERIES.map((liv) => {
                      const active = save.selectedLivery === liv.id;
                      return (
                        <button
                          key={liv.id}
                          type="button"
                          title={liv.name}
                          aria-label={liv.name}
                          onClick={() => handleSelectLivery(liv.id)}
                          className={`h-7 w-7 rounded-full border-2 transition-transform ${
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
                  <div className="hidden items-center gap-2 text-xs text-slate-400 md:flex">
                    <span aria-hidden="true">·</span>
                    <span>{selectedStage.subtitle}</span>
                    {selectedProgress?.bestScore ? (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="tabular-nums">
                          Recorde {selectedProgress.bestScore.toLocaleString('pt-BR')} pts
                        </span>
                      </>
                    ) : null}
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => handleStartRace(selectedStageId)}
                  className="inline-flex items-center gap-2 rounded-lg bg-amber-500 px-6 py-2.5 font-display text-sm font-bold tracking-wide text-slate-950 transition-colors hover:bg-amber-400 active:scale-[0.98] whitespace-nowrap shrink-0"
                >
                  <Play className="h-4 w-4 fill-slate-950" />
                  Jogar Fase {selectedStage.id}
                </button>
              </div>
            </div>
          </div>
        </>
      )}

      {/* Active Gameplay & Countdown HUD */}
      {(hud.phase === 'countdown' || hud.phase === 'playing' || hud.phase === 'paused') && (
        <>
          {/* Top-Left: Stage, Timer & Progress */}
          <div className="pointer-events-none absolute top-4 left-4 z-20 flex flex-col gap-1.5">
            <div className="hud-panel rounded-lg px-3.5 py-2.5 min-w-[196px]">
              <div className="flex items-center gap-2 text-[11px] font-medium text-slate-300">
                <span>{hud.stageName}</span>
                <span aria-hidden="true">·</span>
                <span className="inline-flex items-center gap-1">
                  <WeatherIcon kind={hud.weatherKind} className="h-3 w-3" />
                  {hud.weatherLabel}
                </span>
              </div>
              <div className="mt-1 flex items-baseline justify-between gap-4">
                <span
                  className={`font-display text-2xl font-bold tabular-nums leading-none ${
                    isLowTime ? 'text-red-400' : 'text-white'
                  }`}
                >
                  {formatTime(hud.timeRemaining)}
                </span>
                <span className="font-display text-xs font-semibold tabular-nums text-emerald-400">
                  {hud.checkpointsPassed}/{hud.checkpointsTotal} CP
                </span>
              </div>
              <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
                <div
                  className="h-full bg-amber-400 transition-[width] duration-75"
                  style={{ width: `${Math.round(hud.progress * 100)}%` }}
                />
              </div>
            </div>

            {Math.abs(hud.windStrength) > 0.12 && (
              <div className="hud-panel inline-flex w-fit items-center gap-1.5 rounded-lg px-2.5 py-1 text-[11px] font-medium text-sky-200">
                <Wind className="h-3.5 w-3.5" />
                <span>
                  Vento {hud.windStrength > 0 ? '→' : '←'}{' '}
                  {Math.round(Math.abs(hud.windStrength) * 48)} km/h
                </span>
              </div>
            )}
          </div>

          {/* Top-Right: Score + Utility Controls */}
          <div className="absolute top-4 right-4 z-20 flex items-start gap-2">
            <div className="pointer-events-none hud-panel rounded-lg px-3.5 py-2 text-right">
              <div className="font-display text-xl font-bold tabular-nums leading-none text-white">
                {hud.score.toLocaleString('pt-BR')}
              </div>
              <div className="mt-1 text-[11px] font-medium text-slate-300 tabular-nums">
                {hud.combo > 1 ? `Combo ${hud.combo}x` : 'Pontuação'}
              </div>
            </div>

            <button
              type="button"
              onClick={() => engineRef.current?.cycleCameraMode()}
              title={`Câmera: ${CAMERA_LABELS[hud.cameraMode]} (C)`}
              aria-label="Alternar câmera"
              className="hud-panel flex h-10 w-10 items-center justify-center rounded-lg text-slate-100 transition-colors hover:bg-slate-800/90"
            >
              <Camera className="h-4 w-4" />
            </button>

            <button
              type="button"
              onClick={toggleFullscreen}
              title={isFullscreen ? 'Sair da tela cheia (F)' : 'Tela cheia (F)'}
              aria-label={isFullscreen ? 'Sair da tela cheia' : 'Tela cheia'}
              className="hud-panel flex h-10 w-10 items-center justify-center rounded-lg text-slate-100 transition-colors hover:bg-slate-800/90"
            >
              {isFullscreen ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
            </button>

            <button
              type="button"
              onClick={handleToggleMute}
              title={hud.muted ? 'Ativar som (M)' : 'Silenciar (M)'}
              aria-label="Alternar som"
              className="hud-panel flex h-10 w-10 items-center justify-center rounded-lg text-slate-100 transition-colors hover:bg-slate-800/90"
            >
              {hud.muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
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
              className="hud-panel flex h-10 w-10 items-center justify-center rounded-lg text-slate-100 transition-colors hover:bg-slate-800/90"
            >
              <Pause className="h-4 w-4" />
            </button>
          </div>

          {/* Countdown Overlay */}
          {hud.phase === 'countdown' && hud.countdownValue > 0 && (
            <div className="pointer-events-none absolute inset-0 z-20 flex items-center justify-center">
              <div className="font-display text-8xl font-extrabold text-amber-400 drop-shadow-[0_6px_28px_rgba(0,0,0,0.85)]">
                {hud.countdownValue}
              </div>
            </div>
          )}

          {/* Transient Center-Top Event Flash */}
          {hud.eventFlash && hud.phase === 'playing' && (
            <div
              key={hud.eventFlash.id}
              className="pointer-events-none absolute top-24 left-1/2 z-20 -translate-x-1/2"
            >
              <div
                className={`hud-panel-strong rounded-lg px-4 py-1.5 font-display text-base font-bold tracking-wide whitespace-nowrap ${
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
            <div className="pointer-events-none absolute top-36 left-1/2 z-20 -translate-x-1/2">
              <div className="hud-panel rounded-lg border-amber-400/50 px-3 py-1 text-xs font-semibold text-amber-300 whitespace-nowrap">
                Retorne ao canal
              </div>
            </div>
          )}

          {/* Bottom-Center Compact Racing Instrument Cluster */}
          <div className="pointer-events-none absolute bottom-4 left-1/2 z-20 hidden -translate-x-1/2 sm:block">
            <div className="hud-panel flex items-center gap-5 rounded-xl px-5 py-2.5">
              {/* Speedometer */}
              <div className="min-w-[82px] text-center">
                <div className="font-display text-3xl font-extrabold tabular-nums leading-none text-white">
                  {hud.speedKmh}
                </div>
                <div className="mt-0.5 text-[10px] font-medium text-slate-400">
                  km/h
                </div>
              </div>

              <div className="h-9 w-px bg-white/10" />

              {/* Turbo Gauge */}
              <div className="w-36">
                <div className="flex items-center justify-between text-[11px] font-medium">
                  <span className="inline-flex items-center gap-1 text-amber-300">
                    <Zap className="h-3.5 w-3.5" />
                    Turbo
                  </span>
                  <span className="font-display tabular-nums text-slate-200">
                    {hud.boost}%
                  </span>
                </div>
                <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-slate-800">
                  <div
                    className={`h-full transition-[width] duration-75 ${
                      hud.isBoosting ? 'bg-sky-400' : 'bg-amber-400'
                    }`}
                    style={{ width: `${hud.boost}%` }}
                  />
                </div>
              </div>

              <div className="h-9 w-px bg-white/10" />

              {/* Hull Integrity */}
              <div className="w-32">
                <div className="flex items-center justify-between text-[11px] font-medium">
                  <span
                    className={`inline-flex items-center gap-1 ${
                      isLowHull ? 'text-red-400' : 'text-emerald-300'
                    }`}
                  >
                    <Shield className="h-3.5 w-3.5" />
                    Casco
                  </span>
                  <span className="font-display tabular-nums text-slate-200">
                    {hud.hull}%
                  </span>
                </div>
                <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-slate-800">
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

          {/* Discreet Desktop Controls Hint (Bottom-Left) */}
          <div className="pointer-events-none absolute bottom-4 left-4 z-20 hidden lg:flex items-center gap-2 text-[11px] font-medium text-slate-200/80 drop-shadow-[0_1px_4px_rgba(0,0,0,0.9)]">
            <span>A/D ou Setas: Virar</span>
            <span aria-hidden="true">·</span>
            <span>Espaço: Turbo</span>
            <span aria-hidden="true">·</span>
            <span>C: Câmera</span>
            <span aria-hidden="true">·</span>
            <span>F: Tela cheia</span>
          </div>

          {/* Mobile / Narrow Touch Controls */}
          <div className="absolute inset-x-4 bottom-4 z-20 flex items-end justify-between gap-3 sm:hidden">
            <div className="flex items-center gap-2">
              <button
                type="button"
                aria-label="Virar à esquerda"
                onPointerDown={() => engineRef.current?.setTouchInput({ left: true })}
                onPointerUp={() => engineRef.current?.setTouchInput({ left: false })}
                onPointerLeave={() => engineRef.current?.setTouchInput({ left: false })}
                onPointerCancel={() => engineRef.current?.setTouchInput({ left: false })}
                className="hud-panel-strong flex h-14 w-14 items-center justify-center rounded-xl text-white active:bg-amber-500/40"
              >
                <ChevronLeft className="h-7 w-7" />
              </button>
              <button
                type="button"
                aria-label="Virar à direita"
                onPointerDown={() => engineRef.current?.setTouchInput({ right: true })}
                onPointerUp={() => engineRef.current?.setTouchInput({ right: false })}
                onPointerLeave={() => engineRef.current?.setTouchInput({ right: false })}
                onPointerCancel={() => engineRef.current?.setTouchInput({ right: false })}
                className="hud-panel-strong flex h-14 w-14 items-center justify-center rounded-xl text-white active:bg-amber-500/40"
              >
                <ChevronRight className="h-7 w-7" />
              </button>
            </div>

            <div className="pointer-events-none hud-panel rounded-lg px-2.5 py-1.5 text-center">
              <div className="font-display text-lg font-bold tabular-nums leading-none text-white">
                {hud.speedKmh}
              </div>
              <div className="text-[10px] text-slate-300">
                Casco {hud.hull}%
              </div>
            </div>

            <button
              type="button"
              aria-label="Ativar Turbo"
              onPointerDown={() => engineRef.current?.setTouchInput({ boost: true })}
              onPointerUp={() => engineRef.current?.setTouchInput({ boost: false })}
              onPointerLeave={() => engineRef.current?.setTouchInput({ boost: false })}
              onPointerCancel={() => engineRef.current?.setTouchInput({ boost: false })}
              className="hud-panel-strong flex h-14 w-16 flex-col items-center justify-center rounded-xl border-amber-400/50 text-amber-300 active:bg-amber-500/35"
            >
              <Zap className="h-5 w-5" />
              <span className="font-display text-[10px] font-bold tabular-nums">
                {hud.boost}%
              </span>
            </button>
          </div>
        </>
      )}

      {/* Pause Modal */}
      {hud.phase === 'paused' && (
        <div className="absolute inset-0 z-30 flex items-center justify-center bg-slate-950/55 p-4">
          <div className="hud-panel-strong w-full max-w-sm rounded-xl p-6 text-center">
            <h2 className="font-display text-2xl font-bold text-white">Pausado</h2>
            <p className="mt-1 text-xs text-slate-400">
              {hud.stageName} · {hud.weatherLabel}
            </p>
            <div className="mt-5 flex flex-col gap-2.5">
              <button
                type="button"
                onClick={() => engineRef.current?.resume()}
                className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-amber-500 px-4 py-2.5 text-sm font-bold text-slate-950 transition-colors hover:bg-amber-400 whitespace-nowrap"
              >
                <Play className="h-4 w-4 fill-slate-950" />
                Continuar
              </button>
              <button
                type="button"
                onClick={() => handleStartRace(hud.stageId)}
                className="inline-flex w-full items-center justify-center gap-2 rounded-lg border border-white/15 bg-slate-800/80 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-slate-700/80 whitespace-nowrap"
              >
                <RotateCcw className="h-4 w-4" />
                Reiniciar Fase
              </button>
              <button
                type="button"
                onClick={() => engineRef.current?.returnToMenu()}
                className="inline-flex w-full items-center justify-center rounded-lg border border-white/10 px-4 py-2.5 text-sm font-medium text-slate-300 transition-colors hover:bg-slate-800/60 hover:text-white whitespace-nowrap"
              >
                Trocar Fase
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Victory / Game Over Modal */}
      {(hud.phase === 'victory' || hud.phase === 'gameover') && (
        <div className="absolute inset-0 z-30 flex items-center justify-center bg-slate-950/60 p-4">
          <div className="hud-panel-strong w-full max-w-md rounded-xl p-6 text-center">
            <h2
              className={`font-display text-3xl font-extrabold ${
                hud.phase === 'victory' ? 'text-amber-400' : 'text-red-400'
              }`}
            >
              {hud.phase === 'victory'
                ? 'Chegada Concluída'
                : hud.resultReason === 'hull'
                  ? 'Casco Destruído'
                  : 'Tempo Esgotado'}
            </h2>
            <p className="mt-1 text-xs text-slate-300">
              {hud.stageName} · {hud.weatherLabel}
            </p>

            {hud.phase === 'victory' && (
              <div className="mt-4 flex items-center justify-center gap-2">
                {[1, 2, 3].map((s) => (
                  <Star
                    key={s}
                    className={`h-8 w-8 ${
                      hud.resultStars >= s
                        ? 'fill-amber-400 text-amber-400'
                        : 'text-slate-700'
                    }`}
                  />
                ))}
              </div>
            )}

            <div className="mt-5 grid grid-cols-2 gap-3 border-y border-white/10 py-4">
              <div>
                <div className="text-[11px] font-medium text-slate-400">Tempo</div>
                <div className="mt-0.5 font-display text-2xl font-bold tabular-nums text-white">
                  {formatTime(hud.elapsedTime)}
                </div>
                {hud.isNewBestTime && (
                  <div className="text-[11px] font-semibold text-emerald-400">
                    Novo recorde
                  </div>
                )}
              </div>
              <div>
                <div className="text-[11px] font-medium text-slate-400">Pontuação</div>
                <div className="mt-0.5 font-display text-2xl font-bold tabular-nums text-white">
                  {hud.score.toLocaleString('pt-BR')}
                </div>
                {hud.isNewBestScore && (
                  <div className="text-[11px] font-semibold text-emerald-400">
                    Novo recorde
                  </div>
                )}
              </div>
            </div>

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
  );
}
