import React, { useEffect, useRef, useState } from 'react';
import {
  Camera,
  ChevronLeft,
  ChevronRight,
  Flame,
  Pause,
  RotateCcw,
  Smartphone,
  Volume2,
  VolumeX,
} from 'lucide-react';
import {
  ControlInputState,
  ControlScheme,
  MinimapPoint,
  RaceHudSnapshot,
} from '../game/types';
import { formatTime } from '../game/data';

interface RaceHudProps {
  hud: RaceHudSnapshot;
  minimapPoints: MinimapPoint[];
  minimapBounds: { minX: number; maxX: number; minZ: number; maxZ: number };
  muted: boolean;
  controlScheme: ControlScheme;
  onCycleCamera: () => void;
  onPause: () => void;
  onToggleMute: () => void;
  onResetTrack: () => void;
  onTouchControl: (key: keyof ControlInputState, pressed: boolean) => void;
}

const CAMERA_LABEL: Record<string, string> = {
  chase: 'Chase',
  hood: 'Hood',
  cockpit: 'Cockpit',
};

export const RaceHud: React.FC<RaceHudProps> = ({
  hud,
  minimapPoints,
  minimapBounds,
  muted,
  controlScheme,
  onCycleCamera,
  onPause,
  onToggleMute,
  onResetTrack,
  onTouchControl,
}) => {
  const isTouchDevice =
    typeof window !== 'undefined' &&
    ('ontouchstart' in window || navigator.maxTouchPoints > 0 || window.innerWidth < 900);
  const showTouch = controlScheme === 'touch' || (controlScheme === 'auto' && isTouchDevice);

  const [isPortraitPhone, setIsPortraitPhone] = useState(false);
  const [dismissRotateHint, setDismissRotateHint] = useState(false);
  const activePointersRef = useRef<Partial<Record<keyof ControlInputState, Set<number>>>>({});

  useEffect(() => {
    const checkOrient = () => {
      setIsPortraitPhone(window.innerHeight > window.innerWidth && window.innerWidth < 680);
    };
    checkOrient();
    window.addEventListener('resize', checkOrient);
    window.addEventListener('orientationchange', checkOrient);
    return () => {
      window.removeEventListener('resize', checkOrient);
      window.removeEventListener('orientationchange', checkOrient);
    };
  }, []);

  // Build SVG minimap path
  const mapSize = 112;
  const pad = 12;
  const spanX = Math.max(1, minimapBounds.maxX - minimapBounds.minX);
  const spanZ = Math.max(1, minimapBounds.maxZ - minimapBounds.minZ);
  const scale = (mapSize - pad * 2) / Math.max(spanX, spanZ);
  const offsetX = (mapSize - spanX * scale) / 2;
  const offsetZ = (mapSize - spanZ * scale) / 2;

  const projectX = (x: number) => offsetX + (x - minimapBounds.minX) * scale;
  const projectY = (z: number) => offsetZ + (z - minimapBounds.minZ) * scale;

  const pathD = minimapPoints.length
    ? minimapPoints
        .map((pt, i) => `${i === 0 ? 'M' : 'L'}${projectX(pt.x).toFixed(1)},${projectY(pt.z).toFixed(1)}`)
        .join(' ') + ' Z'
    : '';

  // Radial Speedometer Arc math
  const speedFrac = Math.min(1, hud.speedKmh / Math.max(220, hud.maxSpeedKmh * 1.15));
  const arcLen = 198;
  const speedDashOffset = arcLen * (1 - speedFrac);

  // True multi-touch safe binder (independent pointer ID tracking per control!)
  const bindTouch = (key: keyof ControlInputState) => ({
    onContextMenu: (e: React.MouseEvent) => e.preventDefault(),
    onPointerDown: (e: React.PointerEvent) => {
      e.preventDefault();
      try {
        (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
      } catch {
        // ignore if unsupported
      }
      const map = activePointersRef.current;
      let set = map[key];
      if (!set) {
        set = new Set<number>();
        map[key] = set;
      }
      set.add(e.pointerId);
      if (set.size === 1) onTouchControl(key, true);
    },
    onPointerUp: (e: React.PointerEvent) => {
      e.preventDefault();
      const set = activePointersRef.current[key];
      if (set) {
        set.delete(e.pointerId);
        if (set.size === 0) onTouchControl(key, false);
      } else {
        onTouchControl(key, false);
      }
    },
    onPointerCancel: (e: React.PointerEvent) => {
      const set = activePointersRef.current[key];
      if (set) {
        set.delete(e.pointerId);
        if (set.size === 0) onTouchControl(key, false);
      } else {
        onTouchControl(key, false);
      }
    },
    onLostPointerCapture: (e: React.PointerEvent) => {
      const set = activePointersRef.current[key];
      if (set && set.has(e.pointerId)) {
        set.delete(e.pointerId);
        if (set.size === 0) onTouchControl(key, false);
      }
    },
  });

  return (
    <div
      className="pointer-events-none fixed inset-0 z-10 flex flex-col justify-between pt-[max(0.75rem,env(safe-area-inset-top))] pb-[max(0.75rem,env(safe-area-inset-bottom))] pl-[max(0.75rem,env(safe-area-inset-left))] pr-[max(0.75rem,env(safe-area-inset-right))]"
      onContextMenu={(e) => e.preventDefault()}
    >
      {/* Non-blocking portrait phone landscape suggestion */}
      {isPortraitPhone && !dismissRotateHint && (
        <div className="pointer-events-auto fixed top-16 left-1/2 -translate-x-1/2 z-20 flex items-center gap-2 bg-[#0b0e14]/92 border border-sky-400/40 rounded-lg px-3 py-1.5 text-[11px] text-sky-200 whitespace-nowrap">
          <Smartphone className="w-3.5 h-3.5 rotate-90 shrink-0" />
          <span>Rotate for best landscape view</span>
          <button
            onClick={() => setDismissRotateHint(true)}
            className="ml-1 text-slate-400 hover:text-white cursor-pointer"
            aria-label="Dismiss"
          >
            ✕
          </button>
        </div>
      )}
      {/* Cockpit subtle frame vignette when in Cockpit Cam */}
      {hud.cameraMode === 'cockpit' && (
        <div className="pointer-events-none fixed inset-0 border-x-[12px] sm:border-x-[22px] border-t-[10px] border-black/65" />
      )}

      {/* Top Row: Race Standings / Timer (Left) + Minimap & Utility Actions (Right) */}
      <div className="flex items-start justify-between gap-3">
        <div className="bg-[#0b0e14]/86 border border-white/12 rounded-xl px-3.5 py-2.5 flex items-center gap-4">
          {hud.totalRacers > 1 && (
            <>
              <div>
                <div className="text-[10px] text-slate-400">POS</div>
                <div className="font-display text-2xl font-bold leading-none text-white tabular-nums">
                  {hud.position}
                  <span className="text-sm font-medium text-slate-400">
                    /{hud.totalRacers}
                  </span>
                </div>
              </div>
              <div className="h-7 w-px bg-white/12" />
            </>
          )}

          <div>
            <div className="text-[10px] text-slate-400">
              {hud.mode === 'drift' ? 'SCORE' : 'LAP'}
            </div>
            {hud.mode === 'drift' ? (
              <div className="font-display text-xl font-bold leading-none text-amber-400 tabular-nums">
                {(hud.totalDriftScore + hud.driftPoints * hud.driftMultiplier).toLocaleString()}
              </div>
            ) : (
              <div className="font-display text-2xl font-bold leading-none text-white tabular-nums">
                {hud.lap}
                <span className="text-sm font-medium text-slate-400">
                  /{hud.totalLaps}
                </span>
              </div>
            )}
          </div>

          <div className="h-7 w-px bg-white/12" />

          <div>
            <div className="text-[10px] text-slate-400">
              {hud.timeRemaining !== null ? 'LEFT' : 'TIME'}
            </div>
            <div className="font-mono-num text-sm sm:text-base font-bold leading-tight text-white">
              {formatTime(hud.timeRemaining !== null ? hud.timeRemaining : hud.raceTime)}
            </div>
          </div>

          {hud.eliminationTimer !== null && (
            <>
              <div className="h-7 w-px bg-white/12" />
              <div>
                <div className="text-[10px] text-slate-400">ELIM</div>
                <div
                  className={`font-mono-num text-sm sm:text-base font-bold leading-tight ${
                    hud.eliminationTimer <= 6 ? 'text-red-400 animate-pulse' : 'text-amber-300'
                  }`}
                >
                  {Math.ceil(hud.eliminationTimer)}s
                  <span className="text-[10px] text-slate-400 ml-1">
                    {hud.remainingRacers}L
                  </span>
                </div>
              </div>
            </>
          )}

          {hud.weatherCondition !== 'clear' && (
            <>
              <div className="h-7 w-px bg-white/12" />
              <div className="flex flex-col items-center">
                <div className="text-[10px] text-slate-400">GRIP</div>
                <div
                  className={`text-xs font-display font-bold uppercase tracking-wider leading-tight ${
                    hud.weatherCondition === 'storm'
                      ? 'text-sky-300'
                      : hud.weatherCondition === 'rain'
                      ? 'text-sky-400'
                      : 'text-slate-200'
                  }`}
                >
                  {hud.weatherCondition === 'storm'
                    ? 'STORM'
                    : hud.weatherCondition === 'rain'
                    ? 'WET'
                    : 'FOG'}
                </div>
              </div>
            </>
          )}
        </div>

        {/* Right Cluster: Utility Buttons + Compact Minimap */}
        <div className="flex flex-col items-end gap-2">
          <div className="pointer-events-auto flex items-center gap-1.5">
            <button
              onClick={onCycleCamera}
              title="Switch camera (C)"
              className="flex items-center gap-1.5 bg-[#0b0e14]/86 hover:bg-[#171c28] border border-white/14 px-2.5 py-2 rounded-lg text-xs font-medium text-white cursor-pointer"
            >
              <Camera className="w-3.5 h-3.5 text-sky-400" />
              <span className="hidden sm:inline">{CAMERA_LABEL[hud.cameraMode]}</span>
            </button>
            <button
              onClick={onResetTrack}
              title="Reset to track (R)"
              aria-label="Reset to track"
              className="w-9 h-9 flex items-center justify-center bg-[#0b0e14]/86 hover:bg-[#171c28] border border-white/14 rounded-lg text-slate-200 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </button>
            <button
              onClick={onToggleMute}
              title="Mute audio"
              aria-label={muted ? 'Unmute audio' : 'Mute audio'}
              className="w-9 h-9 flex items-center justify-center bg-[#0b0e14]/86 hover:bg-[#171c28] border border-white/14 rounded-lg text-slate-200 cursor-pointer"
            >
              {muted ? <VolumeX className="w-3.5 h-3.5 text-slate-400" /> : <Volume2 className="w-3.5 h-3.5" />}
            </button>
            <button
              onClick={onPause}
              title="Pause (Esc)"
              aria-label="Pause game"
              className="w-9 h-9 flex items-center justify-center bg-[#0b0e14]/86 hover:bg-[#171c28] border border-white/14 rounded-lg text-white cursor-pointer"
            >
              <Pause className="w-4 h-4" />
            </button>
          </div>

          <div className="bg-[#0b0e14]/82 border border-white/12 rounded-xl p-1 hidden sm:block">
            <svg width={mapSize} height={mapSize} className="block">
              <path
                d={pathD}
                fill="none"
                stroke="rgba(255,255,255,0.28)"
                strokeWidth="5"
                strokeLinejoin="round"
              />
              {hud.racers
                .filter((r) => !r.isPlayer)
                .map((r) => (
                  <circle
                    key={r.id}
                    cx={projectX(r.x)}
                    cy={projectY(r.z)}
                    r="3.2"
                    fill={r.color}
                    stroke="#0b0e14"
                    strokeWidth="1"
                  />
                ))}
              <circle
                cx={projectX(hud.playerMinimap.x)}
                cy={projectY(hud.playerMinimap.z)}
                r="4.6"
                fill="#ef4444"
                stroke="#ffffff"
                strokeWidth="1.5"
              />
            </svg>
          </div>
        </div>
      </div>

      {/* Center Transient Callouts (Countdown, Drift Combo, Wrong Way) */}
      <div className="flex flex-col items-center justify-center gap-2 -mt-6">
        {hud.phase === 'countdown' && hud.countdownValue > 0 && (
          <div className="font-display text-7xl sm:text-8xl font-bold italic text-white drop-shadow-[0_4px_18px_rgba(0,0,0,0.85)] tabular-nums">
            {hud.countdownValue}
          </div>
        )}

        {hud.bannerText && (
          <div
            className={`font-display text-2xl sm:text-3xl font-bold italic tracking-wider px-5 py-1.5 rounded-lg border ${
              hud.bannerTone === 'accent'
                ? 'bg-red-600/92 border-red-300/50 text-white'
                : hud.bannerTone === 'warn'
                ? 'bg-amber-500/92 border-amber-200/50 text-slate-950'
                : 'bg-[#0b0e14]/88 border-white/15 text-white'
            }`}
          >
            {hud.bannerText}
          </div>
        )}

        {hud.wrongWay && (
          <div className="bg-red-600/94 border border-white/30 px-4 py-1 rounded-lg font-display font-bold text-lg text-white tracking-wider">
            WRONG WAY
          </div>
        )}

        {hud.shortcutWarning && !hud.wrongWay && (
          <div className="bg-amber-500/92 border border-amber-200/60 px-4 py-1 rounded-lg font-display font-bold text-sm text-slate-950 tracking-wider">
            SHORTCUT · SPEED LIMITED
          </div>
        )}

        {hud.drafting && (
          <div className="bg-sky-500/88 border border-sky-200/50 px-3.5 py-1 rounded-lg flex items-center gap-2 text-slate-950 font-display font-bold text-xs tracking-wider">
            <span>SLIPSTREAM</span>
            <span className="font-mono-num">+{Math.round(hud.draftIntensity * 100)}%</span>
          </div>
        )}

        {hud.perfectNitroWindow && !hud.perfectNitroActive && (
          <div className="bg-amber-400/94 border border-white/70 px-3.5 py-1 rounded-lg font-display font-bold text-xs text-slate-950 tracking-wider animate-pulse">
            TAP NITRO · PERFECT BOOST
          </div>
        )}

        {hud.drifting && (
          <div className="bg-[#0b0e14]/88 border border-amber-400/50 px-4 py-1.5 rounded-lg flex items-baseline gap-2">
            <span className="text-xs font-semibold text-amber-400">
              DRIFT {hud.driftAngleDeg}°
            </span>
            <span className="font-display text-xl font-bold text-white tabular-nums">
              +{hud.driftPoints}
            </span>
            <span className="text-xs font-bold text-amber-300">
              x{hud.driftMultiplier}
            </span>
          </div>
        )}
      </div>

      {/* Bottom Row: Touch Controls (mobile/touch) + Speedometer Cluster */}
      <div className="flex items-end justify-between gap-2">
        {/* Left Touch Steering Pad */}
        {showTouch ? (
          <div className="pointer-events-auto flex items-center gap-2.5 pb-1">
            <button
              {...bindTouch('left')}
              aria-label="Steer left"
              className="w-[72px] h-[72px] sm:w-20 sm:h-20 rounded-2xl bg-[#0b0e14]/82 active:bg-red-600/88 active:scale-95 border border-white/24 flex items-center justify-center text-white touch-none transition-transform"
            >
              <ChevronLeft className="w-9 h-9" />
            </button>
            <button
              {...bindTouch('right')}
              aria-label="Steer right"
              className="w-[72px] h-[72px] sm:w-20 sm:h-20 rounded-2xl bg-[#0b0e14]/82 active:bg-red-600/88 active:scale-95 border border-white/24 flex items-center justify-center text-white touch-none transition-transform"
            >
              <ChevronRight className="w-9 h-9" />
            </button>
          </div>
        ) : (
          <div className="hidden sm:flex items-center gap-2 text-[11px] text-slate-300 bg-[#0b0e14]/72 border border-white/10 px-3 py-1.5 rounded-lg">
            <span>WASD Drive</span>
            <span aria-hidden="true">·</span>
            <span>Space Drift</span>
            <span aria-hidden="true">·</span>
            <span>Shift Nitro</span>
          </div>
        )}

        {/* Speedometer / RPM / Gear / Nitro Cluster */}
        <div
          className={`bg-[#0b0e14]/88 border border-white/14 rounded-2xl px-3.5 py-2.5 flex items-center gap-3 ${
            showTouch ? 'mb-1 scale-90 origin-bottom' : ''
          }`}
        >
          {/* Radial Speed Gauge */}
          <div className="relative w-[88px] h-[74px] flex items-center justify-center">
            <svg viewBox="0 0 100 84" className="w-full h-full overflow-visible">
              <path
                d="M 12 72 A 42 42 0 1 1 88 72"
                fill="none"
                stroke="rgba(255,255,255,0.14)"
                strokeWidth="7"
                strokeLinecap="round"
              />
              <path
                d="M 12 72 A 42 42 0 1 1 88 72"
                fill="none"
                stroke={hud.nitroActive ? '#38bdf8' : '#ef4444'}
                strokeWidth="7"
                strokeLinecap="round"
                strokeDasharray={arcLen}
                strokeDashoffset={speedDashOffset}
              />
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center pt-2">
              <span className="font-display text-2xl font-bold leading-none text-white tabular-nums">
                {hud.speedKmh}
              </span>
              <span className="text-[9px] text-slate-400 tracking-wider">KM/H</span>
            </div>
          </div>

          {/* Gear, RPM & Nitro Bars */}
          <div className="flex flex-col gap-2 min-w-[108px]">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-baseline gap-1.5">
                <span className="text-[10px] text-slate-400">GEAR</span>
                <span className="font-display text-lg font-bold text-amber-400 leading-none tabular-nums">
                  {hud.gear < 0 ? 'R' : hud.gear}
                </span>
                <span className="text-[9px] font-mono-num text-slate-400">
                  {hud.drivetrain}
                </span>
              </div>
              <div
                className={`flex items-center gap-1 text-[10px] font-mono-num ${
                  hud.perfectNitroActive ? 'text-amber-300' : 'text-sky-400'
                }`}
              >
                <Flame className="w-3 h-3" />
                <span>{hud.nitro}%</span>
              </div>
            </div>

            {/* RPM Segmented Strip */}
            <div className="flex gap-0.5 h-2">
              {[0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map((i) => {
                const lit = hud.rpmRatio * 10 > i;
                const color = i >= 8 ? 'bg-red-500' : i >= 6 ? 'bg-amber-400' : 'bg-emerald-400';
                return (
                  <div
                    key={i}
                    className={`flex-1 rounded-[1px] ${lit ? color : 'bg-white/12'}`}
                  />
                );
              })}
            </div>

            {/* Nitro Bar with Perfect Nitro Sweet-Spot Window */}
            <div className="relative h-2.5 w-full bg-white/12 rounded-sm overflow-hidden">
              <div
                className="absolute inset-y-0 left-[34%] w-[32%] bg-amber-300/20 border-x border-amber-300/45 pointer-events-none"
                title="Perfect Nitro window"
              />
              <div
                className={`h-full transition-all duration-75 ${
                  hud.perfectNitroActive
                    ? 'bg-amber-300'
                    : hud.nitroActive
                    ? 'bg-sky-300'
                    : 'bg-sky-500'
                }`}
                style={{ width: `${hud.nitro}%` }}
              />
            </div>

            {/* TCS / ABS active telemetry micro-indicators */}
            <div className="flex items-center gap-1.5 text-[9px] font-mono-num tracking-wider">
              <span
                className={
                  !hud.tractionControl
                    ? 'text-slate-600 line-through'
                    : hud.tcsActive
                    ? 'text-amber-400 font-bold'
                    : 'text-slate-400'
                }
              >
                TCS
              </span>
              <span
                className={
                  !hud.absEnabled
                    ? 'text-slate-600 line-through'
                    : hud.absActive
                    ? 'text-amber-400 font-bold'
                    : 'text-slate-400'
                }
              >
                ABS
              </span>
              {hud.collisionPenaltyActive && (
                <span className="ml-auto text-red-400 font-bold">IMPACT</span>
              )}
            </div>
          </div>
        </div>

        {/* Right Touch Pedals & Action Buttons */}
        {showTouch ? (
          <div className="pointer-events-auto flex flex-col items-end gap-2 pb-1">
            <div className="flex items-center gap-2">
              <button
                {...bindTouch('handbrake')}
                className="px-4 h-12 rounded-xl bg-amber-500/90 active:bg-amber-400 active:scale-95 border border-amber-200/45 font-display font-bold text-xs tracking-wide text-slate-950 touch-none transition-transform"
              >
                DRIFT
              </button>
              <button
                {...bindTouch('nitro')}
                className="px-4 h-12 rounded-xl bg-sky-500/90 active:bg-sky-400 active:scale-95 border border-sky-200/45 font-display font-bold text-xs tracking-wide text-slate-950 touch-none flex items-center gap-1 transition-transform"
              >
                <Flame className="w-3.5 h-3.5" />
                NITRO
              </button>
            </div>
            <div className="flex items-center gap-2">
              <button
                {...bindTouch('brake')}
                className="w-[74px] h-16 rounded-2xl bg-[#0b0e14]/84 active:bg-red-700/88 active:scale-95 border border-white/24 font-display font-bold text-xs tracking-wide text-white touch-none transition-transform"
              >
                BRAKE
              </button>
              <button
                {...bindTouch('throttle')}
                className="w-[88px] h-[72px] rounded-2xl bg-emerald-600/92 active:bg-emerald-500 active:scale-95 border border-emerald-300/45 font-display font-bold text-sm tracking-wide text-white touch-none transition-transform"
              >
                GAS
              </button>
            </div>
          </div>
        ) : (
          <div className="w-28 hidden sm:block" />
        )}
      </div>
    </div>
  );
};
