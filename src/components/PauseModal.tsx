import React from 'react';
import { Play, RotateCcw, Home, X } from 'lucide-react';
import {
  BloomQuality,
  CameraMode,
  ControlScheme,
  GameSettings,
  GraphicsQuality,
  ReflectionQuality,
  TargetFpsMode,
  TimeOfDayMode,
  WeatherMode,
} from '../game/types';

interface PauseModalProps {
  mode: 'pause' | 'settings';
  settings: GameSettings;
  onUpdateSettings: (patch: Partial<GameSettings>) => void;
  onResume: () => void;
  onRestart: () => void;
  onQuitToMenu: () => void;
}

export const PauseModal: React.FC<PauseModalProps> = ({
  mode,
  settings,
  onUpdateSettings,
  onResume,
  onRestart,
  onQuitToMenu,
}) => {
  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center bg-[#06080d]/78 p-3 sm:p-4">
      <div className="w-full max-w-md max-h-[92dvh] overflow-y-auto thin-scroll bg-[#11151f] border border-white/15 rounded-2xl p-4 sm:p-6 flex flex-col gap-4 sm:gap-5">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-2xl font-bold text-white tracking-wide">
            {mode === 'pause' ? 'Paused' : 'Settings'}
          </h2>
          <button
            onClick={onResume}
            aria-label="Close"
            className="w-9 h-9 rounded-lg bg-white/8 hover:bg-white/14 flex items-center justify-center text-slate-200 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Settings Controls */}
        <div className="flex flex-col gap-4">
          {/* Volume */}
          <div>
            <div className="flex items-center justify-between text-xs mb-1.5">
              <span className="text-slate-300 font-medium">Master Volume</span>
              <span className="font-mono-num text-slate-400">
                {settings.muted ? 'Muted' : `${Math.round(settings.masterVolume * 100)}%`}
              </span>
            </div>
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={settings.muted ? 0 : settings.masterVolume}
              onChange={(e) => {
                const v = parseFloat(e.target.value);
                onUpdateSettings({ masterVolume: v, muted: v === 0 });
              }}
              className="w-full accent-red-500 cursor-pointer"
            />
          </div>

          {/* Steering Sensitivity */}
          <div>
            <div className="flex items-center justify-between text-xs mb-1.5">
              <span className="text-slate-300 font-medium">Steering Sensitivity</span>
              <span className="font-mono-num text-slate-400">
                {settings.steerSensitivity.toFixed(1)}x
              </span>
            </div>
            <input
              type="range"
              min={0.6}
              max={1.5}
              step={0.1}
              value={settings.steerSensitivity}
              onChange={(e) =>
                onUpdateSettings({ steerSensitivity: parseFloat(e.target.value) })
              }
              className="w-full accent-red-500 cursor-pointer"
            />
          </div>

          {/* Camera Mode */}
          <div className="flex items-center justify-between gap-3">
            <span className="text-xs text-slate-300 font-medium">Camera View</span>
            <div className="flex gap-1 bg-white/5 p-1 rounded-lg border border-white/10">
              {(['chase', 'hood', 'cockpit'] as CameraMode[]).map((cm) => (
                <button
                  key={cm}
                  onClick={() => onUpdateSettings({ cameraMode: cm })}
                  className={`px-2.5 py-1 rounded text-xs font-medium capitalize cursor-pointer ${
                    settings.cameraMode === cm
                      ? 'bg-red-600 text-white'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  {cm}
                </button>
              ))}
            </div>
          </div>

          {/* Control Scheme */}
          <div className="flex items-center justify-between gap-3">
            <span className="text-xs text-slate-300 font-medium">Controls</span>
            <div className="flex gap-1 bg-white/5 p-1 rounded-lg border border-white/10">
              {(['auto', 'touch', 'keyboard'] as ControlScheme[]).map((cs) => (
                <button
                  key={cs}
                  onClick={() => onUpdateSettings({ controlScheme: cs })}
                  className={`px-2.5 py-1 rounded text-xs font-medium capitalize cursor-pointer ${
                    settings.controlScheme === cs
                      ? 'bg-red-600 text-white'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  {cs}
                </button>
              ))}
            </div>
          </div>

          {/* Driving Assists: TCS & ABS */}
          <div className="flex items-center justify-between gap-3">
            <span className="text-xs text-slate-300 font-medium">Traction Control (TCS)</span>
            <div className="flex gap-1 bg-white/5 p-1 rounded-lg border border-white/10">
              {[true, false].map((on) => (
                <button
                  key={on ? 'on' : 'off'}
                  onClick={() => onUpdateSettings({ tractionControl: on })}
                  className={`px-3 py-1 rounded text-xs font-medium cursor-pointer ${
                    (settings.tractionControl ?? true) === on
                      ? 'bg-red-600 text-white'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  {on ? 'On' : 'Off'}
                </button>
              ))}
            </div>
          </div>

          <div className="flex items-center justify-between gap-3">
            <span className="text-xs text-slate-300 font-medium">Anti-Lock Brakes (ABS)</span>
            <div className="flex gap-1 bg-white/5 p-1 rounded-lg border border-white/10">
              {[true, false].map((on) => (
                <button
                  key={on ? 'on' : 'off'}
                  onClick={() => onUpdateSettings({ absEnabled: on })}
                  className={`px-3 py-1 rounded text-xs font-medium cursor-pointer ${
                    (settings.absEnabled ?? true) === on
                      ? 'bg-red-600 text-white'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  {on ? 'On' : 'Off'}
                </button>
              ))}
            </div>
          </div>

          {/* Graphics Quality */}
          <div className="flex items-center justify-between gap-3">
            <span className="text-xs text-slate-300 font-medium">Graphics</span>
            <div className="flex gap-1 bg-white/5 p-1 rounded-lg border border-white/10">
              {(['low', 'medium', 'high', 'ultra'] as GraphicsQuality[]).map((gq) => (
                <button
                  key={gq}
                  onClick={() => onUpdateSettings({ graphicsQuality: gq })}
                  className={`px-2 py-1 rounded text-xs font-medium capitalize cursor-pointer ${
                    settings.graphicsQuality === gq
                      ? 'bg-red-600 text-white'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  {gq}
                </button>
              ))}
            </div>
          </div>

          {/* Target Frame Rate */}
          <div className="flex items-center justify-between gap-3">
            <span className="text-xs text-slate-300 font-medium">Frame Rate</span>
            <div className="flex gap-1 bg-white/5 p-1 rounded-lg border border-white/10">
              {([30, 60] as TargetFpsMode[]).map((fps) => (
                <button
                  key={fps}
                  onClick={() => onUpdateSettings({ targetFps: fps })}
                  className={`px-3 py-1 rounded text-xs font-medium font-mono-num cursor-pointer ${
                    (settings.targetFps ?? 60) === fps
                      ? 'bg-red-600 text-white'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  {fps} FPS
                </button>
              ))}
            </div>
          </div>

          {/* Reflection Quality */}
          <div className="flex items-center justify-between gap-3">
            <span className="text-xs text-slate-300 font-medium">Reflections</span>
            <div className="flex gap-1 bg-white/5 p-1 rounded-lg border border-white/10">
              {(['off', 'low', 'medium', 'high'] as ReflectionQuality[]).map((rq) => (
                <button
                  key={rq}
                  onClick={() => onUpdateSettings({ reflectionQuality: rq })}
                  className={`px-2 py-1 rounded text-xs font-medium capitalize cursor-pointer ${
                    settings.reflectionQuality === rq
                      ? 'bg-red-600 text-white'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  {rq}
                </button>
              ))}
            </div>
          </div>

          {/* Time of Day Lighting */}
          <div className="flex items-center justify-between gap-3">
            <span className="text-xs text-slate-300 font-medium">Time of Day</span>
            <div className="flex gap-1 bg-white/5 p-1 rounded-lg border border-white/10">
              {(['day', 'dusk', 'night', 'auto'] as TimeOfDayMode[]).map((tod) => (
                <button
                  key={tod}
                  onClick={() => onUpdateSettings({ timeOfDay: tod })}
                  className={`px-2 py-1 rounded text-xs font-medium capitalize cursor-pointer ${
                    settings.timeOfDay === tod
                      ? 'bg-red-600 text-white'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  {tod === 'dusk' ? 'Sunset' : tod}
                </button>
              ))}
            </div>
          </div>

          {/* Weather Mood */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <span className="text-xs text-slate-300 font-medium">Weather</span>
            <div className="flex flex-wrap gap-1 bg-white/5 p-1 rounded-lg border border-white/10">
              {(['clear', 'rain', 'storm', 'fog', 'dynamic'] as WeatherMode[]).map((wm) => (
                <button
                  key={wm}
                  onClick={() => onUpdateSettings({ weather: wm })}
                  className={`px-2 py-1 rounded text-xs font-medium capitalize cursor-pointer ${
                    settings.weather === wm
                      ? 'bg-red-600 text-white'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  {wm}
                </button>
              ))}
            </div>
          </div>

          {/* Bloom Quality */}
          <div className="flex items-center justify-between gap-3">
            <span className="text-xs text-slate-300 font-medium">HDR Bloom</span>
            <div className="flex gap-1 bg-white/5 p-1 rounded-lg border border-white/10">
              {(['off', 'low', 'high'] as BloomQuality[]).map((bq) => (
                <button
                  key={bq}
                  onClick={() => onUpdateSettings({ bloomQuality: bq })}
                  className={`px-2.5 py-1 rounded text-xs font-medium capitalize cursor-pointer ${
                    settings.bloomQuality === bq
                      ? 'bg-red-600 text-white'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  {bq}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Action Buttons */}
        <div className="flex flex-col sm:flex-row gap-2.5 pt-2 border-t border-white/10">
          <button
            onClick={onResume}
            className="flex-1 flex items-center justify-center gap-2 py-2.5 px-4 rounded-lg bg-red-600 hover:bg-red-500 text-white font-semibold text-sm cursor-pointer"
          >
            <Play className="w-4 h-4 fill-current" />
            <span>{mode === 'pause' ? 'Resume' : 'Done'}</span>
          </button>

          {mode === 'pause' && (
            <>
              <button
                onClick={onRestart}
                className="flex items-center justify-center gap-2 py-2.5 px-4 rounded-lg bg-white/10 hover:bg-white/16 text-white font-medium text-sm cursor-pointer"
              >
                <RotateCcw className="w-4 h-4" />
                <span>Restart</span>
              </button>
              <button
                onClick={onQuitToMenu}
                className="flex items-center justify-center gap-2 py-2.5 px-4 rounded-lg bg-white/6 hover:bg-white/12 text-slate-200 font-medium text-sm cursor-pointer"
              >
                <Home className="w-4 h-4" />
                <span>Menu</span>
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
