import React, { useEffect, useState } from 'react';
import {
  ChevronRight,
  Lock,
  Play,
  Sliders,
  Trophy,
  Wrench,
  Volume2,
  VolumeX,
  Check,
  CloudRain,
  Moon,
  Sun,
  CloudFog,
  Zap,
} from 'lucide-react';
import {
  CareerEvent,
  Difficulty,
  GameMode,
  LeagueId,
  PlayerSaveData,
} from '../game/types';
import {
  CAREER_EVENTS,
  CAREER_LEAGUES,
  getCarById,
  getLeagueEvents,
  getTrackById,
  getXpForLevel,
  isLeagueUnlocked,
  TRACKS,
} from '../game/data';

interface TitleMenuProps {
  save: PlayerSaveData;
  selectedMode: GameMode;
  selectedTrackId: string;
  selectedDifficulty: Difficulty;
  selectedEventId: string;
  onSelectMode: (mode: GameMode) => void;
  onSelectTrack: (trackId: string) => void;
  onSelectDifficulty: (difficulty: Difficulty) => void;
  onSelectEvent: (eventId: string) => void;
  onStartRace: () => void;
  onOpenGarage: () => void;
  onOpenSettings: () => void;
  onToggleMute: () => void;
}

const MODE_OPTIONS: { id: GameMode; label: string }[] = [
  { id: 'quick', label: 'Quick Race' },
  { id: 'sprint', label: 'Sprint' },
  { id: 'elimination', label: 'Elimination' },
  { id: 'career', label: 'Career' },
  { id: 'championship', label: 'Championship' },
  { id: 'time-trial', label: 'Time Trial' },
  { id: 'drift', label: 'Drift Challenge' },
];

export const TitleMenu: React.FC<TitleMenuProps> = ({
  save,
  selectedMode,
  selectedTrackId,
  selectedDifficulty,
  selectedEventId,
  onSelectMode,
  onSelectTrack,
  onSelectDifficulty,
  onSelectEvent,
  onStartRace,
  onOpenGarage,
  onOpenSettings,
  onToggleMute,
}) => {
  const activeCar = getCarById(save.selectedCarId);
  const xpNeeded = getXpForLevel(save.level);
  const xpPct = Math.min(100, Math.round((save.xp / xpNeeded) * 100));
  const selectedTrack = TRACKS.find((t) => t.id === selectedTrackId) ?? TRACKS[0];
  const selectedEvent: CareerEvent =
    CAREER_EVENTS.find((e) => e.id === selectedEventId) ?? CAREER_EVENTS[0];

  const [activeLeagueId, setActiveLeagueId] = useState<LeagueId>(selectedEvent.leagueId);

  useEffect(() => {
    setActiveLeagueId(selectedEvent.leagueId);
  }, [selectedEvent.leagueId]);

  const activeLeague =
    CAREER_LEAGUES.find((l) => l.id === activeLeagueId) ?? CAREER_LEAGUES[0];
  const leagueEvents = getLeagueEvents(activeLeague.id);
  const activeLeagueUnlocked = isLeagueUnlocked(activeLeague, save);

  const selectedEventLeague =
    CAREER_LEAGUES.find((l) => l.id === selectedEvent.leagueId) ?? CAREER_LEAGUES[0];
  const isSelectedEventLocked = !isLeagueUnlocked(selectedEventLeague, save);
  const isSelectedTrackLocked =
    selectedMode !== 'career' &&
    selectedMode !== 'championship' &&
    save.level < selectedTrack.unlockLevel;
  const startDisabled =
    selectedMode === 'career' ? isSelectedEventLocked : isSelectedTrackLocked;

  const totalCareerDone = CAREER_EVENTS.filter((e) =>
    save.completedEventIds.includes(e.id)
  ).length;

  const renderConditionTag = (ev: CareerEvent) => {
    if (ev.weather === 'storm') {
      return (
        <span className="inline-flex items-center gap-0.5 text-[10px] text-sky-300">
          <Zap className="w-2.5 h-2.5" /> Storm
        </span>
      );
    }
    if (ev.weather === 'rain') {
      return (
        <span className="inline-flex items-center gap-0.5 text-[10px] text-sky-400">
          <CloudRain className="w-2.5 h-2.5" /> Wet
        </span>
      );
    }
    if (ev.weather === 'fog') {
      return (
        <span className="inline-flex items-center gap-0.5 text-[10px] text-slate-300">
          <CloudFog className="w-2.5 h-2.5" /> Fog
        </span>
      );
    }
    if (ev.timeOfDay === 'night') {
      return (
        <span className="inline-flex items-center gap-0.5 text-[10px] text-indigo-300">
          <Moon className="w-2.5 h-2.5" /> Night
        </span>
      );
    }
    if (ev.timeOfDay === 'dusk') {
      return (
        <span className="inline-flex items-center gap-0.5 text-[10px] text-amber-300">
          <Sun className="w-2.5 h-2.5" /> Dusk
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-0.5 text-[10px] text-amber-200/80">
        <Sun className="w-2.5 h-2.5" /> Day
      </span>
    );
  };

  return (
    <div className="pointer-events-none fixed inset-0 z-10 flex flex-col justify-between p-4 sm:p-6">
      {/* Top Status Strip */}
      <div className="pointer-events-auto flex items-center justify-between gap-4">
        <div className="flex items-center gap-4 bg-[#0b0e14]/88 border border-white/12 px-4 py-2 rounded-lg">
          <div className="flex items-baseline gap-2">
            <span className="text-[11px] text-slate-400">LV</span>
            <span className="font-display text-lg font-bold text-white tabular-nums">
              {save.level}
            </span>
          </div>
          <div className="hidden sm:flex items-center gap-2 w-24">
            <div className="h-1.5 w-full bg-white/12 rounded-full overflow-hidden">
              <div
                className="h-full bg-red-500 transition-all duration-300"
                style={{ width: `${xpPct}%` }}
              />
            </div>
          </div>
          <span className="text-white/20" aria-hidden="true">·</span>
          <div className="flex items-baseline gap-1.5">
            <span className="font-mono-num text-sm font-bold text-amber-400">
              {save.credits.toLocaleString()}
            </span>
            <span className="text-[11px] text-slate-400">CR</span>
          </div>
          <span className="hidden md:inline text-white/20" aria-hidden="true">·</span>
          <div className="hidden md:flex items-baseline gap-1.5 text-[11px] text-slate-300">
            <Trophy className="w-3.5 h-3.5 text-amber-400 self-center" />
            <span className="font-mono-num font-semibold text-white">
              {totalCareerDone}/{CAREER_EVENTS.length}
            </span>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={onOpenGarage}
            className="flex items-center gap-2 bg-[#0b0e14]/88 hover:bg-[#161b26] border border-white/14 px-3.5 py-2 rounded-lg text-sm font-medium text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Wrench className="w-4 h-4 text-red-400" />
            <span>Garage</span>
          </button>
          <button
            onClick={onToggleMute}
            aria-label={save.settings.muted ? 'Unmute audio' : 'Mute audio'}
            className="flex items-center justify-center w-10 h-10 bg-[#0b0e14]/88 hover:bg-[#161b26] border border-white/14 rounded-lg text-slate-200 transition-colors shrink-0 cursor-pointer"
          >
            {save.settings.muted ? (
              <VolumeX className="w-4 h-4 text-slate-400" />
            ) : (
              <Volume2 className="w-4 h-4" />
            )}
          </button>
          <button
            onClick={onOpenSettings}
            aria-label="Open settings"
            className="flex items-center justify-center w-10 h-10 bg-[#0b0e14]/88 hover:bg-[#161b26] border border-white/14 rounded-lg text-slate-200 transition-colors shrink-0 cursor-pointer"
          >
            <Sliders className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Left-Center Hero Title Lockup (leaves live 3D car unobstructed) */}
      <div className="flex-1 flex flex-col justify-start sm:justify-center pt-4 sm:pt-0 max-w-md">
        <div className="bg-gradient-to-r from-[#0b0e14]/82 via-[#0b0e14]/55 to-transparent p-4 sm:p-5 rounded-xl">
          <svg
            viewBox="0 0 380 86"
            className="w-60 sm:w-80 h-auto mb-2"
            aria-label="Apex Ridge"
          >
            <polygon points="0,72 18,14 34,14 16,72" fill="#ef4444" />
            <polygon points="24,72 34,40 46,40 36,72" fill="#f59e0b" />
            <text
              x="54"
              y="46"
              fill="#f8fafc"
              fontFamily="Chakra Petch, sans-serif"
              fontWeight="700"
              fontSize="44"
              fontStyle="italic"
              letterSpacing="2"
            >
              APEX
            </text>
            <text
              x="56"
              y="76"
              fill="#ef4444"
              fontFamily="Chakra Petch, sans-serif"
              fontWeight="700"
              fontSize="28"
              fontStyle="italic"
              letterSpacing="8"
            >
              RIDGE
            </text>
          </svg>
          <p className="text-xs sm:text-sm text-slate-200/90 flex items-center gap-2">
            <span>{activeCar.name}</span>
            <span aria-hidden="true">·</span>
            <span>Class {activeCar.tier}</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono-num">{save.totalWins} Wins</span>
          </p>
        </div>
      </div>

      {/* Bottom Consolidated Racing Dock */}
      <div className="pointer-events-auto w-full max-w-6xl mx-auto flex flex-col gap-2">
        {/* Mode Tabs */}
        <div className="flex items-center gap-1.5 overflow-x-auto thin-scroll pb-0.5">
          {MODE_OPTIONS.map((m) => {
            const active = selectedMode === m.id;
            return (
              <button
                key={m.id}
                onClick={() => onSelectMode(m.id)}
                className={`px-3.5 py-2 rounded-lg text-xs sm:text-sm font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer border ${
                  active
                    ? 'bg-red-600 text-white border-red-400/50'
                    : 'bg-[#0b0e14]/88 text-slate-300 hover:text-white border-white/12'
                }`}
              >
                {m.label}
              </button>
            );
          })}
        </div>

        {/* Career League Selector + Event Details Strip */}
        {selectedMode === 'career' && (
          <div className="bg-[#0b0e14]/92 border border-white/14 rounded-xl px-3 py-2 flex flex-col gap-2">
            <div className="flex items-center gap-1.5 overflow-x-auto thin-scroll">
              {CAREER_LEAGUES.map((league) => {
                const unlocked = isLeagueUnlocked(league, save);
                const events = getLeagueEvents(league.id);
                const done = events.filter((e) =>
                  save.completedEventIds.includes(e.id)
                ).length;
                const active = activeLeagueId === league.id;
                const complete = done === events.length;
                return (
                  <button
                    key={league.id}
                    onClick={() => {
                      setActiveLeagueId(league.id);
                      if (events.length > 0) {
                        const firstIncomplete =
                          events.find((e) => !save.completedEventIds.includes(e.id)) ??
                          events[0];
                        onSelectEvent(firstIncomplete.id);
                      }
                    }}
                    className={`flex items-center gap-2 px-3 py-1.5 rounded-lg border text-xs font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                      active
                        ? 'bg-white/14 border-white/35 text-white'
                        : 'bg-white/4 border-white/10 text-slate-300 hover:bg-white/10'
                    } ${!unlocked ? 'opacity-65' : ''}`}
                  >
                    <span
                      className="w-2 h-2 rounded-full shrink-0"
                      style={{ backgroundColor: unlocked ? league.accentHex : '#475569' }}
                    />
                    <span>{league.name}</span>
                    {!unlocked ? (
                      <Lock className="w-3 h-3 text-amber-400" />
                    ) : complete ? (
                      <Check className="w-3.5 h-3.5 text-emerald-400" />
                    ) : (
                      <span className="font-mono-num text-[10px] text-slate-400">
                        {done}/{events.length}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>

            {selectedEvent.leagueId === activeLeagueId && (
              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-300 border-t border-white/10 pt-1.5">
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                  <span className="font-semibold text-white">
                    {selectedEvent.title}
                  </span>
                  <span className="text-slate-400">
                    {getTrackById(selectedEvent.trackId).name}
                  </span>
                  <span className="capitalize text-slate-400">
                    {selectedEvent.eventLabel} · {selectedEvent.difficulty}
                  </span>
                  {renderConditionTag(selectedEvent)}
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {selectedEvent.missions.map((m) => {
                    const done = save.completedMissionIds.includes(m.id);
                    return (
                      <span
                        key={m.id}
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded border text-[10px] ${
                          done
                            ? 'bg-emerald-500/15 border-emerald-400/40 text-emerald-300'
                            : 'bg-white/5 border-white/10 text-slate-300'
                        }`}
                      >
                        {done && <Check className="w-2.5 h-2.5" />}
                        {m.description}
                      </span>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        )}

        {/* Context Bar + Start Action */}
        <div className="bg-[#0b0e14]/92 border border-white/14 rounded-xl p-3 sm:p-3.5 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          {/* Dynamic Selection Content */}
          <div className="flex-1 min-w-0">
            {selectedMode === 'career' ? (
              <div className="flex items-center gap-2 overflow-x-auto thin-scroll pb-1">
                {leagueEvents.map((ev) => {
                  const locked = !activeLeagueUnlocked;
                  const done = save.completedEventIds.includes(ev.id);
                  const active = selectedEventId === ev.id;
                  const tr = getTrackById(ev.trackId);
                  return (
                    <button
                      key={ev.id}
                      onClick={() => onSelectEvent(ev.id)}
                      className={`flex flex-col items-start min-w-[162px] px-3 py-2 rounded-lg border text-left transition-colors shrink-0 cursor-pointer ${
                        active
                          ? 'bg-white/12 border-red-500 text-white'
                          : 'bg-white/5 border-white/10 text-slate-300 hover:bg-white/10'
                      } ${locked ? 'opacity-60' : ''}`}
                    >
                      <div className="w-full flex items-center justify-between gap-2 text-[10px] text-slate-400">
                        <span className="uppercase tracking-wide font-semibold">
                          #{ev.index} · {ev.eventLabel}
                        </span>
                        {locked ? (
                          <Lock className="w-3 h-3 text-amber-400 shrink-0" />
                        ) : done ? (
                          <Check className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                        ) : (
                          <span className="text-amber-400 font-mono-num">
                            {ev.rewardCredits.toLocaleString()}
                          </span>
                        )}
                      </div>
                      <span className="text-xs font-semibold truncate w-full mt-0.5">
                        {ev.title}
                      </span>
                      <div className="w-full flex items-center justify-between gap-2 mt-0.5 text-[10px] text-slate-400">
                        <span className="truncate">{tr.name}</span>
                        {renderConditionTag(ev)}
                      </div>
                    </button>
                  );
                })}
              </div>
            ) : selectedMode === 'championship' ? (
              <div className="flex items-center gap-3 text-sm text-slate-200">
                <Trophy className="w-5 h-5 text-amber-400 shrink-0" />
                <div className="min-w-0">
                  <div className="font-semibold text-white">
                    Alpine Grand Series
                  </div>
                  <div className="text-xs text-slate-400 truncate">
                    3-race points championship · Alpine Pass, Sunset Canyon, Cloud Summit · +8,000 CR Trophy Bonus
                  </div>
                </div>
              </div>
            ) : (
              <div className="flex flex-col sm:flex-row sm:items-center gap-2.5 sm:gap-4">
                <div className="flex items-center gap-2 overflow-x-auto thin-scroll">
                  {TRACKS.map((tr) => {
                    const locked = save.level < tr.unlockLevel;
                    const active = selectedTrackId === tr.id;
                    return (
                      <button
                        key={tr.id}
                        onClick={() => onSelectTrack(tr.id)}
                        className={`px-3 py-2 rounded-lg border text-left transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                          active
                            ? 'bg-white/12 border-red-500 text-white'
                            : 'bg-white/5 border-white/10 text-slate-300 hover:bg-white/10'
                        } ${locked ? 'opacity-60' : ''}`}
                      >
                        <div className="text-xs font-semibold flex items-center gap-1.5">
                          <span>{tr.name}</span>
                          {locked && <Lock className="w-3 h-3 text-amber-400" />}
                        </div>
                        <div className="text-[11px] text-slate-400">
                          {locked
                            ? `Level ${tr.unlockLevel}`
                            : `${tr.lengthLabel} · ${tr.difficulty}`}
                        </div>
                      </button>
                    );
                  })}
                </div>

                {(selectedMode === 'quick' ||
                  selectedMode === 'sprint' ||
                  selectedMode === 'elimination') && (
                  <div className="flex items-center gap-1 bg-white/5 p-1 rounded-lg border border-white/10 shrink-0 self-start sm:self-auto">
                    {(['easy', 'medium', 'hard'] as Difficulty[]).map((d) => (
                      <button
                        key={d}
                        onClick={() => onSelectDifficulty(d)}
                        className={`px-2.5 py-1 rounded text-xs font-medium capitalize transition-colors cursor-pointer ${
                          selectedDifficulty === d
                            ? 'bg-white text-slate-950'
                            : 'text-slate-400 hover:text-white'
                        }`}
                      >
                        {d}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Primary Play Action */}
          <button
            onClick={onStartRace}
            disabled={startDisabled}
            className={`flex items-center justify-center gap-2 px-7 py-3 rounded-lg font-display font-bold text-base tracking-wide whitespace-nowrap shrink-0 transition-transform active:scale-[0.98] ${
              startDisabled
                ? 'bg-slate-800 text-slate-500 cursor-not-allowed border border-white/10'
                : 'bg-red-600 hover:bg-red-500 text-white cursor-pointer border border-red-400/50'
            }`}
          >
            <Play className="w-4 h-4 fill-current" />
            <span>{startDisabled ? 'Locked' : 'Start Race'}</span>
            {!startDisabled && <ChevronRight className="w-4 h-4" />}
          </button>
        </div>

        {/* Single flat control hint line */}
        <div className="hidden sm:flex items-center justify-center gap-3 text-[11px] text-slate-300/80">
          <span>WASD / Arrows Drive</span>
          <span aria-hidden="true">·</span>
          <span>Space Drift</span>
          <span aria-hidden="true">·</span>
          <span>Shift Nitro</span>
          <span aria-hidden="true">·</span>
          <span>C Camera</span>
          <span aria-hidden="true">·</span>
          <span>R Reset</span>
          <span aria-hidden="true">·</span>
          <span>Esc Pause</span>
        </div>
      </div>
    </div>
  );
};
