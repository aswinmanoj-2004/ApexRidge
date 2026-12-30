import React, { useState } from 'react';
import { ArrowLeft, Check, Download, Lock, Zap } from 'lucide-react';
import { PlayerSaveData, UpgradeLevels } from '../game/types';
import {
  CALIPER_COLOR_OPTIONS,
  CARS,
  getDefaultUpgrades,
  getUpgradedCarStats,
  RIM_COLOR_OPTIONS,
  UPGRADE_COSTS,
} from '../game/data';
import { exportSupercarGlb } from '../game/carExporter';

interface GarageViewProps {
  save: PlayerSaveData;
  viewingCarId: string;
  onSelectViewingCar: (carId: string) => void;
  onBuyCar: (carId: string) => void;
  onEquipCar: (carId: string) => void;
  onSetColor: (carId: string, hex: string) => void;
  onSetRimColor: (carId: string, hex: string) => void;
  onSetCaliperColor: (carId: string, hex: string) => void;
  onUpgradeStat: (carId: string, key: keyof UpgradeLevels) => void;
  onBack: () => void;
  onRaceNow: () => void;
}

const UPGRADE_LABELS: { key: keyof UpgradeLevels; label: string }[] = [
  { key: 'engine', label: 'Engine' },
  { key: 'acceleration', label: 'Accel' },
  { key: 'handling', label: 'Handling' },
  { key: 'nitro', label: 'Nitro' },
];

type TierFilter = 'ALL' | 'C' | 'B' | 'A' | 'S';
type StyleTab = 'paint' | 'rims' | 'calipers';

export const GarageView: React.FC<GarageViewProps> = ({
  save,
  viewingCarId,
  onSelectViewingCar,
  onBuyCar,
  onEquipCar,
  onSetColor,
  onSetRimColor,
  onSetCaliperColor,
  onUpgradeStat,
  onBack,
  onRaceNow,
}) => {
  const car = CARS.find((c) => c.id === viewingCarId) ?? CARS[0];
  const owned = save.ownedCarIds.includes(car.id);
  const equipped = save.selectedCarId === car.id;
  const unlockedByLevel = save.level >= car.unlockLevel;
  const canAfford = save.credits >= car.price;
  const upgrades = save.upgrades[car.id] ?? getDefaultUpgrades();
  const stats = getUpgradedCarStats(car, upgrades);
  const activeColor = save.carColors[car.id] ?? car.defaultColor;
  const activeRimColor = save.carRimColors[car.id] ?? '#cbd5e1';
  const activeCaliperColor = save.carCaliperColors[car.id] ?? '#dc2626';
  const [exporting, setExporting] = useState(false);
  const [tierFilter, setTierFilter] = useState<TierFilter>('ALL');
  const [styleTab, setStyleTab] = useState<StyleTab>('paint');

  const filteredCars =
    tierFilter === 'ALL' ? CARS : CARS.filter((c) => c.tier === tierFilter);

  const handleExportGlb = async () => {
    if (exporting) return;
    setExporting(true);
    try {
      await exportSupercarGlb(car, activeColor);
    } finally {
      setExporting(false);
    }
  };

  const activeSwatches =
    styleTab === 'paint'
      ? car.palette.map((hex) => ({ hex, label: hex }))
      : styleTab === 'rims'
      ? RIM_COLOR_OPTIONS.map((o) => ({ hex: o.hex, label: o.label }))
      : CALIPER_COLOR_OPTIONS.map((o) => ({ hex: o.hex, label: o.label }));

  const currentSwatchHex =
    styleTab === 'paint'
      ? activeColor
      : styleTab === 'rims'
      ? activeRimColor
      : activeCaliperColor;

  const handleSelectSwatch = (hex: string) => {
    if (styleTab === 'paint') onSetColor(car.id, hex);
    else if (styleTab === 'rims') onSetRimColor(car.id, hex);
    else onSetCaliperColor(car.id, hex);
  };

  return (
    <div className="pointer-events-none fixed inset-0 z-10 flex flex-col justify-between p-4 sm:p-6">
      {/* Top Bar */}
      <div className="pointer-events-auto flex items-center justify-between gap-3">
        <button
          onClick={onBack}
          className="flex items-center gap-2 bg-[#0b0e14]/90 hover:bg-[#171c28] border border-white/14 px-3.5 py-2 rounded-lg text-sm font-medium text-white cursor-pointer transition-colors"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Back</span>
        </button>

        <div className="text-center">
          <div className="font-display text-lg sm:text-xl font-bold text-white tracking-wide">
            {car.name}
          </div>
          <div className="text-[11px] text-slate-400">
            {car.brand} · Class {car.tier} · {car.drivetrain} · {car.stats.mass} kg · Drag to orbit
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={handleExportGlb}
            disabled={exporting}
            title="Export Three.js / Rapier-compatible GLB model"
            className="hidden sm:flex items-center gap-1.5 bg-[#0b0e14]/90 hover:bg-[#171c28] border border-white/14 px-3 py-2 rounded-lg text-xs font-medium text-slate-200 cursor-pointer transition-colors disabled:opacity-60"
          >
            <Download className="w-3.5 h-3.5" />
            <span>{exporting ? 'Exporting…' : 'GLB'}</span>
          </button>
          <div className="flex items-center gap-2 bg-[#0b0e14]/90 border border-white/14 px-3.5 py-2 rounded-lg">
            <span className="font-mono-num text-sm font-bold text-amber-400">
              {save.credits.toLocaleString()}
            </span>
            <span className="text-[11px] text-slate-400">CR</span>
          </div>
        </div>
      </div>

      {/* Bottom Consolidated Showroom Dock */}
      <div className="pointer-events-auto w-full max-w-6xl mx-auto flex flex-col gap-2">
        {/* Class Filter Pills */}
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 overflow-x-auto thin-scroll">
            {(['ALL', 'C', 'B', 'A', 'S'] as TierFilter[])
              .filter(
                (tier) =>
                  tier === 'ALL' || CARS.some((c) => c.tier === tier)
              )
              .map((tier) => {
                const active = tierFilter === tier;
                const count =
                  tier === 'ALL'
                    ? CARS.length
                    : CARS.filter((c) => c.tier === tier).length;
                return (
                  <button
                    key={tier}
                    onClick={() => setTierFilter(tier)}
                    className={`px-3 py-1 rounded-lg text-[11px] font-semibold border whitespace-nowrap transition-colors cursor-pointer ${
                      active
                        ? 'bg-white text-slate-950 border-white'
                        : 'bg-[#0b0e14]/88 text-slate-300 border-white/12 hover:bg-[#171c28]'
                    }`}
                  >
                    {tier === 'ALL' ? `All (${count})` : `Class ${tier} (${count})`}
                  </button>
                );
              })}
          </div>
          <div className="hidden sm:block text-[11px] text-slate-300 bg-[#0b0e14]/86 border border-white/12 px-2.5 py-1 rounded-lg font-mono-num">
            {save.ownedCarIds.length}/{CARS.length} Owned
          </div>
        </div>

        {/* Car Carousel */}
        <div className="flex items-center gap-2 overflow-x-auto thin-scroll pb-0.5">
          {filteredCars.map((c) => {
            const isOwned = save.ownedCarIds.includes(c.id);
            const isEquipped = save.selectedCarId === c.id;
            const isActive = c.id === car.id;
            const lockedLvl = !isOwned && save.level < c.unlockLevel;
            return (
              <button
                key={c.id}
                onClick={() => onSelectViewingCar(c.id)}
                className={`flex flex-col items-start min-w-[144px] px-3 py-2 rounded-lg border text-left transition-colors shrink-0 cursor-pointer ${
                  isActive
                    ? 'bg-[#171c28]/95 border-red-500 text-white'
                    : 'bg-[#0b0e14]/88 border-white/12 text-slate-300 hover:bg-[#171c28]/80'
                } ${lockedLvl ? 'opacity-70' : ''}`}
              >
                <div className="w-full flex items-center justify-between text-[10px]">
                  <span className="text-slate-400">
                    {c.tier} · {c.drivetrain}
                  </span>
                  {isEquipped ? (
                    <span className="text-emerald-400 font-semibold">Active</span>
                  ) : isOwned ? (
                    <span className="text-slate-400">Owned</span>
                  ) : lockedLvl ? (
                    <span className="text-slate-400 flex items-center gap-0.5">
                      <Lock className="w-2.5 h-2.5" /> LV {c.unlockLevel}
                    </span>
                  ) : (
                    <span className="text-amber-400 font-mono-num">
                      {c.price.toLocaleString()}
                    </span>
                  )}
                </div>
                <div className="text-xs font-semibold truncate w-full mt-0.5">
                  {c.name}
                </div>
              </button>
            );
          })}
        </div>

        {/* Stats + Upgrades + Visual Customization + Action */}
        <div className="bg-[#0b0e14]/94 border border-white/14 rounded-xl p-3.5 sm:p-4 grid grid-cols-1 lg:grid-cols-12 gap-4 items-center">
          {/* Performance Stats */}
          <div className="lg:col-span-4 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-2 gap-x-4 gap-y-2">
            {[
              { label: 'Top Speed', val: `${stats.topSpeed} km/h`, pct: (stats.topSpeed / 400) * 100 },
              { label: 'Accel', val: `${Math.round(stats.acceleration)}`, pct: stats.acceleration },
              { label: 'Handling', val: `${Math.round(stats.handling)}`, pct: stats.handling },
              { label: 'Braking', val: `${Math.round(stats.braking)}`, pct: stats.braking },
              { label: 'Nitro', val: `${Math.round(stats.nitroPower)}`, pct: stats.nitroPower },
              { label: 'Drift', val: `${Math.round(stats.driftControl)}`, pct: stats.driftControl },
            ].map((st) => (
              <div key={st.label}>
                <div className="flex items-center justify-between text-[10px] mb-0.5">
                  <span className="text-slate-400">{st.label}</span>
                  <span className="font-mono-num text-white">{st.val}</span>
                </div>
                <div className="h-1.5 w-full bg-white/10 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-red-500 transition-all duration-300"
                    style={{ width: `${Math.min(100, st.pct)}%` }}
                  />
                </div>
              </div>
            ))}
          </div>

          {/* Upgrade Shop */}
          <div className="lg:col-span-5 grid grid-cols-2 sm:grid-cols-4 gap-2">
            {UPGRADE_LABELS.map(({ key, label }) => {
              const lvl = upgrades[key];
              const isMax = lvl >= 5;
              const cost = isMax ? 0 : UPGRADE_COSTS[lvl];
              const affordable = owned && !isMax && save.credits >= cost;
              return (
                <button
                  key={key}
                  disabled={!affordable}
                  onClick={() => onUpgradeStat(car.id, key)}
                  className={`flex flex-col items-start px-2.5 py-2 rounded-lg border text-left transition-colors ${
                    affordable
                      ? 'bg-white/8 hover:bg-white/14 border-white/15 text-white cursor-pointer'
                      : 'bg-white/3 border-white/8 text-slate-500 cursor-not-allowed'
                  }`}
                >
                  <div className="w-full flex items-center justify-between text-[11px]">
                    <span>{label}</span>
                    <span className="font-mono-num text-[10px]">Lv {lvl}/5</span>
                  </div>
                  <div className="flex gap-0.5 my-1 w-full">
                    {[0, 1, 2, 3, 4].map((idx) => (
                      <div
                        key={idx}
                        className={`h-1 flex-1 rounded-xs ${
                          idx < lvl ? 'bg-amber-400' : 'bg-white/12'
                        }`}
                      />
                    ))}
                  </div>
                  <div className="text-[11px] font-mono-num text-amber-400">
                    {!owned ? 'Buy car' : isMax ? 'Maxed' : `${cost.toLocaleString()} CR`}
                  </div>
                </button>
              );
            })}
          </div>

          {/* Paint / Rims / Calipers Swatches & Buy/Equip CTA */}
          <div className="lg:col-span-3 flex flex-col gap-2.5">
            <div className="flex flex-col gap-1.5">
              <div className="flex items-center gap-1 bg-white/5 p-0.5 rounded-lg border border-white/10">
                {(['paint', 'rims', 'calipers'] as StyleTab[]).map((tab) => (
                  <button
                    key={tab}
                    onClick={() => setStyleTab(tab)}
                    className={`flex-1 py-1 rounded text-[10px] font-semibold capitalize cursor-pointer transition-colors ${
                      styleTab === tab
                        ? 'bg-white text-slate-950'
                        : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    {tab}
                  </button>
                ))}
              </div>
              <div className="flex items-center justify-between gap-1.5 px-0.5">
                {activeSwatches.map((sw) => (
                  <button
                    key={sw.hex}
                    onClick={() => handleSelectSwatch(sw.hex)}
                    title={sw.label}
                    aria-label={`${styleTab} color ${sw.label}`}
                    className={`w-6 h-6 rounded-full border-2 transition-transform cursor-pointer ${
                      currentSwatchHex.toLowerCase() === sw.hex.toLowerCase()
                        ? 'border-white scale-110'
                        : 'border-white/25 hover:scale-105'
                    }`}
                    style={{ backgroundColor: sw.hex }}
                  />
                ))}
              </div>
            </div>

            {owned ? (
              <div className="flex gap-2">
                {!equipped ? (
                  <button
                    onClick={() => onEquipCar(car.id)}
                    className="flex-1 flex items-center justify-center gap-1.5 py-2.5 px-4 rounded-lg bg-white hover:bg-slate-200 text-slate-950 font-semibold text-sm cursor-pointer transition-colors"
                  >
                    <Check className="w-4 h-4" />
                    <span>Equip</span>
                  </button>
                ) : (
                  <button
                    onClick={onRaceNow}
                    className="flex-1 flex items-center justify-center gap-1.5 py-2.5 px-4 rounded-lg bg-red-600 hover:bg-red-500 text-white font-display font-bold text-sm tracking-wide cursor-pointer transition-colors"
                  >
                    <Zap className="w-4 h-4 fill-current" />
                    <span>Race Now</span>
                  </button>
                )}
              </div>
            ) : (
              <button
                disabled={!unlockedByLevel || !canAfford}
                onClick={() => onBuyCar(car.id)}
                className={`w-full flex items-center justify-center gap-2 py-2.5 px-4 rounded-lg font-semibold text-sm transition-colors ${
                  unlockedByLevel && canAfford
                    ? 'bg-amber-500 hover:bg-amber-400 text-slate-950 cursor-pointer'
                    : 'bg-slate-800 text-slate-500 cursor-not-allowed border border-white/10'
                }`}
              >
                {!unlockedByLevel ? (
                  <>
                    <Lock className="w-4 h-4" />
                    <span>Requires Level {car.unlockLevel}</span>
                  </>
                ) : (
                  <span>Buy · {car.price.toLocaleString()} CR</span>
                )}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
