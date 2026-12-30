import React from 'react';
import { Check, ChevronRight, Home, RotateCcw, Trophy, Wrench } from 'lucide-react';
import { RaceResultData } from '../game/types';
import { formatTime } from '../game/data';

interface ResultsModalProps {
  result: RaceResultData;
  hasNextChampionshipRace: boolean;
  onNextRace: () => void;
  onRetry: () => void;
  onOpenGarage: () => void;
  onMenu: () => void;
}

function getOrdinal(n: number): string {
  if (n === 1) return '1st';
  if (n === 2) return '2nd';
  if (n === 3) return '3rd';
  return `${n}th`;
}

export const ResultsModal: React.FC<ResultsModalProps> = ({
  result,
  hasNextChampionshipRace,
  onNextRace,
  onRetry,
  onOpenGarage,
  onMenu,
}) => {
  const isWin = result.position === 1;

  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center bg-[#06080d]/82 p-4">
      <div className="w-full max-w-2xl max-h-[92vh] overflow-y-auto thin-scroll bg-[#11151f] border border-white/15 rounded-2xl p-5 sm:p-6 flex flex-col gap-4">
        {/* Header */}
        <div className="flex items-start justify-between gap-4 border-b border-white/10 pb-4">
          <div>
            <div className="text-xs text-slate-400">
              {result.trackName} · {result.mode.replace('-', ' ')}
            </div>
            <h2 className="font-display text-3xl sm:text-4xl font-bold italic text-white flex items-center gap-3 mt-0.5">
              <span>{getOrdinal(result.position)} Place</span>
              {isWin && <Trophy className="w-7 h-7 text-amber-400" />}
            </h2>
          </div>

          <div className="text-right">
            <div className="text-[11px] text-slate-400">REWARDS</div>
            <div className="font-mono-num text-lg font-bold text-amber-400">
              +{result.creditsEarned.toLocaleString()} CR
            </div>
            <div className="font-mono-num text-xs text-sky-400">
              +{result.xpEarned} XP{result.leveledUp ? ` · Level ${result.newLevel}!` : ''}
            </div>
          </div>
        </div>

        {/* Summary Metrics Row */}
        <div className="grid grid-cols-3 gap-3 text-center bg-white/4 border border-white/8 rounded-xl p-3">
          <div>
            <div className="text-[11px] text-slate-400">Race Time</div>
            <div className="font-mono-num text-sm sm:text-base font-bold text-white">
              {formatTime(result.raceTime)}
            </div>
          </div>
          <div>
            <div className="text-[11px] text-slate-400">Best Lap</div>
            <div className="font-mono-num text-sm sm:text-base font-bold text-white">
              {result.bestLap !== null ? formatTime(result.bestLap) : '--'}
            </div>
          </div>
          <div>
            <div className="text-[11px] text-slate-400">Drift Score</div>
            <div className="font-mono-num text-sm sm:text-base font-bold text-amber-400">
              {result.driftScore.toLocaleString()}
            </div>
          </div>
        </div>

        {/* Career Missions */}
        {result.missionsCompleted.length > 0 && (
          <div className="flex flex-col gap-1.5">
            <div className="text-xs font-semibold text-slate-300">Missions</div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              {result.missionsCompleted.map((m) => (
                <div
                  key={m.id}
                  className={`flex items-center gap-2 px-3 py-2 rounded-lg border text-xs ${
                    m.completed
                      ? 'bg-emerald-500/12 border-emerald-500/35 text-emerald-200'
                      : 'bg-white/4 border-white/8 text-slate-400'
                  }`}
                >
                  <Check className={`w-4 h-4 shrink-0 ${m.completed ? 'text-emerald-400' : 'text-slate-600'}`} />
                  <span>{m.description}</span>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Race Standings / Championship Table */}
        <div className="flex flex-col gap-1.5">
          <div className="text-xs font-semibold text-slate-300">
            {result.championshipStandings ? 'Championship Standings' : 'Classification'}
          </div>
          <div className="border border-white/10 rounded-xl overflow-hidden divide-y divide-white/8">
            {result.championshipStandings
              ? result.championshipStandings.map((cs, i) => (
                  <div
                    key={cs.id}
                    className={`flex items-center justify-between px-3.5 py-2 text-xs ${
                      cs.isPlayer ? 'bg-red-500/15 text-white font-semibold' : 'text-slate-300'
                    }`}
                  >
                    <div className="flex items-center gap-3">
                      <span className="font-mono-num w-5 text-slate-400">{i + 1}.</span>
                      <span
                        className="w-2.5 h-2.5 rounded-full shrink-0"
                        style={{ backgroundColor: cs.color }}
                      />
                      <span>{cs.name}</span>
                    </div>
                    <span className="font-mono-num font-bold">{cs.points} PTS</span>
                  </div>
                ))
              : result.standings.map((st) => (
                  <div
                    key={st.id}
                    className={`flex items-center justify-between px-3.5 py-2 text-xs ${
                      st.isPlayer ? 'bg-red-500/15 text-white font-semibold' : 'text-slate-300'
                    }`}
                  >
                    <div className="flex items-center gap-3">
                      <span className="font-mono-num w-5 text-slate-400">{st.position}.</span>
                      <span
                        className="w-2.5 h-2.5 rounded-full shrink-0"
                        style={{ backgroundColor: st.color }}
                      />
                      <span>{st.name}</span>
                    </div>
                    <span className="font-mono-num text-slate-300">
                      {st.position === 1
                        ? st.finished
                          ? formatTime(st.finishTime)
                          : 'Leader'
                        : `+${st.gapSec.toFixed(1)}s`}
                    </span>
                  </div>
                ))}
          </div>
        </div>

        {/* Actions */}
        <div className="flex flex-wrap gap-2.5 pt-2 border-t border-white/10">
          {hasNextChampionshipRace ? (
            <button
              onClick={onNextRace}
              className="flex-1 min-w-[150px] flex items-center justify-center gap-2 py-2.5 px-4 rounded-lg bg-red-600 hover:bg-red-500 text-white font-display font-bold text-sm cursor-pointer"
            >
              <span>Next Race</span>
              <ChevronRight className="w-4 h-4" />
            </button>
          ) : (
            <button
              onClick={onRetry}
              className="flex-1 min-w-[130px] flex items-center justify-center gap-2 py-2.5 px-4 rounded-lg bg-red-600 hover:bg-red-500 text-white font-display font-bold text-sm cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" />
              <span>Race Again</span>
            </button>
          )}

          <button
            onClick={onOpenGarage}
            className="flex items-center justify-center gap-2 py-2.5 px-4 rounded-lg bg-white/10 hover:bg-white/16 text-white font-medium text-sm cursor-pointer"
          >
            <Wrench className="w-4 h-4" />
            <span>Garage</span>
          </button>

          <button
            onClick={onMenu}
            className="flex items-center justify-center gap-2 py-2.5 px-4 rounded-lg bg-white/6 hover:bg-white/12 text-slate-200 font-medium text-sm cursor-pointer"
          >
            <Home className="w-4 h-4" />
            <span>Menu</span>
          </button>
        </div>
      </div>
    </div>
  );
};
