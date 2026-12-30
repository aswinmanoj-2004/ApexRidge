import {
  AiPersonality,
  CarDefinition,
  CarStats,
  CareerEvent,
  CareerLeague,
  LeagueId,
  PlayerSaveData,
  TrackDefinition,
  UpgradeLevels,
} from './types';
import { writeSaveToIndexedDb } from './storage';

export const SAVE_STORAGE_KEY = 'apex_ridge_save_v2';
const LEGACY_SAVE_KEY = 'apex_ridge_save_v1';

export const RIM_COLOR_OPTIONS = [
  { id: 'silver', label: 'Silver', hex: '#cbd5e1' },
  { id: 'gunmetal', label: 'Gunmetal', hex: '#475569' },
  { id: 'gold', label: 'Gold', hex: '#d4a13e' },
  { id: 'bronze', label: 'Bronze', hex: '#9a6b43' },
  { id: 'black', label: 'Black', hex: '#18181b' },
  { id: 'white', label: 'White', hex: '#f1f5f9' },
];

export const CALIPER_COLOR_OPTIONS = [
  { id: 'red', label: 'Red', hex: '#dc2626' },
  { id: 'amber', label: 'Amber', hex: '#f59e0b' },
  { id: 'cyan', label: 'Cyan', hex: '#0ea5e9' },
  { id: 'lime', label: 'Lime', hex: '#84cc16' },
  { id: 'silver', label: 'Silver', hex: '#cbd5e1' },
  { id: 'purple', label: 'Violet', hex: '#9333ea' },
];

export const AI_DRIVERS: {
  name: string;
  carId: string;
  color: string;
  personality: AiPersonality;
}[] = [
  { name: 'K. Mercer', carId: 'tempest-65', color: '#14457a', personality: 'balanced' },
  { name: 'R. Sato', carId: 'phantom-67', color: '#4b525a', personality: 'aggressive' },
  { name: 'L. Conti', carId: 'sakura-s800', color: '#dc2626', personality: 'defensive' },
  { name: 'M. Lind', carId: 'nomad-camper', color: '#cf9635', personality: 'balanced' },
  { name: 'T. Navarro', carId: 'ironclad-tac', color: '#1b1f25', personality: 'aggressive' },
  { name: 'E. Novak', carId: 'boreal-6x6', color: '#2b6e78', personality: 'defensive' },
  { name: 'D. Voss', carId: 'trailrunner-4x4', color: '#a81d1d', personality: 'aggressive' },
  { name: 'S. Richter', carId: 'vortex-gt3', color: '#f27d10', personality: 'aggressive' },
];

export const CARS: CarDefinition[] = [
  // === KEPT: TRAILRUNNER 4X4 (Class B, AWD) ===
  {
    id: 'trailrunner-4x4',
    name: 'Trailrunner 4x4',
    brand: 'OVERLAND WORKS',
    tier: 'B',
    price: 0,
    unlockLevel: 1,
    bodyStyle: 'suv',
    defaultColor: '#a81d1d',
    accentColor: '#15181e',
    palette: ['#a81d1d', '#cbd5e1', '#1e3a5f', '#3f6212', '#18181b', '#d97706'],
    length: 4.68,
    width: 2.02,
    height: 1.92,
    wingHeight: 0,
    exhaustCount: 2,
    drivetrain: 'AWD',
    enginePitch: 0.72,
    stats: {
      topSpeed: 248,
      acceleration: 84,
      handling: 81,
      driftControl: 86,
      nitroPower: 83,
      braking: 84,
      mass: 1860,
      downforce: 0.68,
      dragCoeff: 0.39,
      weightDistFront: 0.52,
    },
  },
  // === 1. TEMPEST 65 (Blue Classic Muscle Coupe) ===
  {
    id: 'tempest-65',
    name: 'Tempest 65',
    brand: 'DETROIT IRON',
    tier: 'B',
    price: 0,
    unlockLevel: 1,
    bodyStyle: 'gto',
    defaultColor: '#14457a',
    accentColor: '#cbd5e1',
    palette: ['#14457a', '#991b1b', '#14532d', '#18181b', '#e2e8f0', '#b45309'],
    length: 5.02,
    width: 1.94,
    height: 1.4,
    wingHeight: 0,
    exhaustCount: 2,
    drivetrain: 'RWD',
    enginePitch: 0.76,
    stats: {
      topSpeed: 266,
      acceleration: 86,
      handling: 78,
      driftControl: 88,
      nitroPower: 85,
      braking: 79,
      mass: 1580,
      downforce: 0.56,
      dragCoeff: 0.35,
      weightDistFront: 0.54,
    },
  },
  // === 2. PHANTOM 67 (Gunmetal Fastback Muscle) ===
  {
    id: 'phantom-67',
    name: 'Phantom 67',
    brand: 'IRONHALL',
    tier: 'A',
    price: 0,
    unlockLevel: 1,
    bodyStyle: 'fastback',
    defaultColor: '#4b525a',
    accentColor: '#111827',
    palette: ['#4b525a', '#1e3a5f', '#991b1b', '#18181b', '#e2e8f0', '#0f766e'],
    length: 4.78,
    width: 1.98,
    height: 1.32,
    wingHeight: 0,
    exhaustCount: 2,
    drivetrain: 'RWD',
    enginePitch: 0.82,
    stats: {
      topSpeed: 288,
      acceleration: 91,
      handling: 85,
      driftControl: 92,
      nitroPower: 90,
      braking: 86,
      mass: 1470,
      downforce: 0.74,
      dragCoeff: 0.32,
      weightDistFront: 0.52,
    },
  },
  // === 3. NOMAD CAMPER (6-Wheel Vintage Mustard RV) ===
  {
    id: 'nomad-camper',
    name: 'Nomad Camper',
    brand: 'PACIFIC COACH',
    tier: 'C',
    price: 0,
    unlockLevel: 1,
    bodyStyle: 'camper',
    defaultColor: '#cf9635',
    accentColor: '#f3ead6',
    palette: ['#cf9635', '#2563eb', '#991b1b', '#3f6212', '#e2e8f0', '#475569'],
    length: 6.32,
    width: 2.32,
    height: 2.52,
    wingHeight: 0,
    exhaustCount: 2,
    drivetrain: 'FWD',
    enginePitch: 0.62,
    stats: {
      topSpeed: 212,
      acceleration: 70,
      handling: 68,
      driftControl: 74,
      nitroPower: 82,
      braking: 72,
      mass: 2950,
      downforce: 0.72,
      dragCoeff: 0.44,
      weightDistFront: 0.5,
    },
  },
  // === 4. BOREAL 6X6 (Teal & Cream Cargo Truck) ===
  {
    id: 'boreal-6x6',
    name: 'Boreal 6x6',
    brand: 'URAL HEAVY',
    tier: 'C',
    price: 0,
    unlockLevel: 1,
    bodyStyle: 'truck6x6',
    defaultColor: '#2b6e78',
    accentColor: '#e3dcc8',
    palette: ['#2b6e78', '#4d5d43', '#7c2d12', '#334155', '#b45309', '#1e293b'],
    length: 6.18,
    width: 2.36,
    height: 2.76,
    wingHeight: 0,
    exhaustCount: 2,
    drivetrain: 'AWD',
    enginePitch: 0.52,
    stats: {
      topSpeed: 204,
      acceleration: 74,
      handling: 65,
      driftControl: 72,
      nitroPower: 88,
      braking: 75,
      mass: 3850,
      downforce: 0.85,
      dragCoeff: 0.49,
      weightDistFront: 0.48,
    },
  },
  // === 5. SAKURA S800 (Red Open-Top Vintage Roadster) ===
  {
    id: 'sakura-s800',
    name: 'Sakura S800',
    brand: 'KAZE WORKS',
    tier: 'C',
    price: 0,
    unlockLevel: 1,
    bodyStyle: 'roadster',
    defaultColor: '#dc2626',
    accentColor: '#cbd5e1',
    palette: ['#dc2626', '#f8fafc', '#eab308', '#0284c7', '#16a34a', '#18181b'],
    length: 3.92,
    width: 1.72,
    height: 1.24,
    wingHeight: 0,
    exhaustCount: 2,
    drivetrain: 'RWD',
    enginePitch: 1.32,
    stats: {
      topSpeed: 238,
      acceleration: 82,
      handling: 90,
      driftControl: 87,
      nitroPower: 78,
      braking: 86,
      mass: 840,
      downforce: 0.52,
      dragCoeff: 0.34,
      weightDistFront: 0.49,
    },
  },
  // === 6. IRONCLAD TAC (Armored Matte-Black Tactical Pickup) ===
  {
    id: 'ironclad-tac',
    name: 'Ironclad Tac',
    brand: 'AEGIS DEFENSE',
    tier: 'A',
    price: 0,
    unlockLevel: 1,
    bodyStyle: 'tactical',
    defaultColor: '#1b1f25',
    accentColor: '#3f4754',
    palette: ['#1b1f25', '#3f4754', '#4d5d43', '#7f1d1d', '#713f12', '#cbd5e1'],
    length: 5.26,
    width: 2.22,
    height: 2.08,
    wingHeight: 0,
    exhaustCount: 2,
    drivetrain: 'AWD',
    enginePitch: 0.66,
    stats: {
      topSpeed: 264,
      acceleration: 88,
      handling: 80,
      driftControl: 82,
      nitroPower: 92,
      braking: 87,
      mass: 2650,
      downforce: 0.88,
      dragCoeff: 0.41,
      weightDistFront: 0.53,
    },
  },
  // === 7. VORTEX GT3 (Signal Orange Rear-Engine Track Coupe) ===
  {
    id: 'vortex-gt3',
    name: 'Vortex GT3',
    brand: 'RIDGE MOTORSPORT',
    tier: 'S',
    price: 0,
    unlockLevel: 1,
    bodyStyle: 'gt3',
    defaultColor: '#f27d10',
    accentColor: '#111318',
    palette: ['#f27d10', '#f8fafc', '#16a34a', '#2563eb', '#eab308', '#dc2626'],
    length: 4.57,
    width: 1.96,
    height: 1.28,
    wingHeight: 0.42,
    exhaustCount: 2,
    drivetrain: 'RWD',
    enginePitch: 1.18,
    stats: {
      topSpeed: 312,
      acceleration: 95,
      handling: 97,
      driftControl: 93,
      nitroPower: 94,
      braking: 96,
      mass: 1290,
      downforce: 1.18,
      dragCoeff: 0.29,
      weightDistFront: 0.41,
    },
  },
];

export const TRACKS: TrackDefinition[] = [
  {
    id: 'alpine-pass',
    name: 'Alpine Pass',
    region: 'Swiss Highlands',
    lengthLabel: '2.4 km',
    difficulty: 'Beginner',
    theme: 'alpine',
    roadWidth: 16,
    defaultLaps: 2,
    unlockLevel: 1,
    skyTop: '#245d9c',
    skyHorizon: '#cfe2f3',
    fogColor: '#bfd6ea',
    fogDensity: 0.00145,
    sunColor: '#fff3d6',
    sunIntensity: 2.4,
    sunPosition: [180, 210, 120],
    hemiSky: '#9ec5f0',
    hemiGround: '#4a5543',
    terrainTint: '#4f6448',
    targetTimeSec: 52,
    driftTarget: 3500,
    controlPoints: [
      [0, 6, 0],
      [0, 6, -110],
      [-28, 9, -220],
      [-105, 16, -295],
      [-215, 22, -295],
      [-295, 26, -210],
      [-325, 28, -90],
      [-285, 24, 30],
      [-215, 20, 125],
      [-215, 20, 235],
      [-135, 14, 305],
      [-30, 8, 280],
      [35, 6, 205],
      [42, 6, 105],
    ],
    features: [
      { type: 'bridge', startT: 0.25, endT: 0.36 },
      { type: 'tunnel', startT: 0.56, endT: 0.67 },
    ],
  },
  {
    id: 'sunset-canyon',
    name: 'Sunset Canyon',
    region: 'Red Rock Ridge',
    lengthLabel: '2.8 km',
    difficulty: 'Intermediate',
    theme: 'sunset',
    roadWidth: 15.5,
    defaultLaps: 2,
    unlockLevel: 2,
    skyTop: '#2c2246',
    skyHorizon: '#f29b60',
    fogColor: '#d98c64',
    fogDensity: 0.00155,
    sunColor: '#ffbe7d',
    sunIntensity: 2.5,
    sunPosition: [-220, 95, -140],
    hemiSky: '#f4a278',
    hemiGround: '#59372a',
    terrainTint: '#8e513b',
    targetTimeSec: 58,
    driftTarget: 4800,
    controlPoints: [
      [0, 10, 0],
      [0, 10, -125],
      [60, 15, -240],
      [175, 22, -285],
      [275, 26, -225],
      [285, 20, -105],
      [205, 16, -25],
      [230, 18, 95],
      [285, 24, 210],
      [215, 28, 310],
      [95, 24, 325],
      [-5, 18, 255],
      [-45, 12, 165],
      [-28, 10, 82],
    ],
    features: [
      { type: 'tunnel', startT: 0.19, endT: 0.29 },
      { type: 'bridge', startT: 0.61, endT: 0.72 },
    ],
  },
  {
    id: 'cloud-tunnel',
    name: 'Cloud Summit',
    region: 'Mist Peaks',
    lengthLabel: '3.1 km',
    difficulty: 'Expert',
    theme: 'mist',
    roadWidth: 14.5,
    defaultLaps: 2,
    unlockLevel: 3,
    skyTop: '#1d324c',
    skyHorizon: '#9fb8d1',
    fogColor: '#98afc5',
    fogDensity: 0.00175,
    sunColor: '#e9f2ff',
    sunIntensity: 2.2,
    sunPosition: [140, 175, -180],
    hemiSky: '#9fb8d1',
    hemiGround: '#323c47',
    terrainTint: '#485662',
    targetTimeSec: 63,
    driftTarget: 6000,
    controlPoints: [
      [0, 14, 0],
      [0, 14, -120],
      [-55, 22, -230],
      [-155, 32, -295],
      [-270, 38, -265],
      [-335, 34, -165],
      [-265, 24, -75],
      [-310, 26, 35],
      [-320, 36, 155],
      [-235, 42, 260],
      [-120, 34, 315],
      [-10, 24, 290],
      [55, 18, 200],
      [38, 14, 95],
    ],
    features: [
      { type: 'tunnel', startT: 0.24, endT: 0.36 },
      { type: 'bridge', startT: 0.49, endT: 0.6 },
      { type: 'tunnel', startT: 0.76, endT: 0.85 },
    ],
  },
];

export const CAREER_LEAGUES: CareerLeague[] = [
  {
    id: 'rookie',
    index: 1,
    name: 'Rookie League',
    requiredLevel: 1,
    requiredPriorEvents: 0,
    priorLeagueId: null,
    rewardCredits: 4000,
    rewardXp: 500,
    accentHex: '#22c55e',
  },
  {
    id: 'amateur',
    index: 2,
    name: 'Amateur League',
    requiredLevel: 2,
    requiredPriorEvents: 3,
    priorLeagueId: 'rookie',
    rewardCredits: 7500,
    rewardXp: 900,
    accentHex: '#38bdf8',
  },
  {
    id: 'pro',
    index: 3,
    name: 'Pro League',
    requiredLevel: 3,
    requiredPriorEvents: 4,
    priorLeagueId: 'amateur',
    rewardCredits: 12000,
    rewardXp: 1400,
    accentHex: '#f59e0b',
  },
  {
    id: 'elite',
    index: 4,
    name: 'Elite League',
    requiredLevel: 4,
    requiredPriorEvents: 4,
    priorLeagueId: 'pro',
    rewardCredits: 18500,
    rewardXp: 2000,
    accentHex: '#a855f7',
  },
  {
    id: 'world',
    index: 5,
    name: 'World Championship',
    requiredLevel: 5,
    requiredPriorEvents: 5,
    priorLeagueId: 'elite',
    rewardCredits: 32000,
    rewardXp: 3500,
    accentHex: '#ef4444',
  },
];

export const CAREER_EVENTS: CareerEvent[] = [
  // === 1. ROOKIE LEAGUE (6 events) ===
  {
    id: 'rk-1', index: 1, leagueId: 'rookie', title: 'Pass Opening',
    trackId: 'alpine-pass', mode: 'quick', eventLabel: 'Circuit', laps: 2, difficulty: 'easy', opponentCount: 5,
    rewardCredits: 2400, rewardXp: 320, requiredLevel: 1, timeOfDay: 'day', weather: 'clear',
    missions: [
      { id: 'm-rk1-p', description: 'Finish Top 3', type: 'position', target: 3 },
      { id: 'm-rk1-d', description: 'Score 900 Drift Pts', type: 'drift', target: 900 },
    ],
  },
  {
    id: 'rk-2', index: 2, leagueId: 'rookie', title: 'First Dash',
    trackId: 'alpine-pass', mode: 'sprint', eventLabel: 'Sprint', laps: 1, difficulty: 'easy', opponentCount: 5,
    rewardCredits: 2200, rewardXp: 300, requiredLevel: 1, timeOfDay: 'dusk', weather: 'clear',
    missions: [
      { id: 'm-rk2-p', description: 'Finish Top 2', type: 'position', target: 2 },
      { id: 'm-rk2-n', description: 'Use Nitro 2s', type: 'nitro', target: 2 },
    ],
  },
  {
    id: 'rk-3', index: 3, leagueId: 'rookie', title: 'Timberline Drift',
    trackId: 'alpine-pass', mode: 'drift', eventLabel: 'Drift', laps: 2, difficulty: 'easy', opponentCount: 0,
    rewardCredits: 2800, rewardXp: 360, requiredLevel: 1, timeOfDay: 'dusk', weather: 'clear',
    missions: [
      { id: 'm-rk3-d', description: 'Score 2,400 Drift Pts', type: 'drift', target: 2400 },
    ],
  },
  {
    id: 'rk-4', index: 4, leagueId: 'rookie', title: 'Alpine Pace Test',
    trackId: 'alpine-pass', mode: 'time-trial', eventLabel: 'Time Trial', laps: 1, difficulty: 'easy', opponentCount: 0,
    rewardCredits: 2500, rewardXp: 340, requiredLevel: 1, timeOfDay: 'day', weather: 'fog',
    missions: [
      { id: 'm-rk4-t', description: 'Finish under 1:05', type: 'time', target: 65 },
    ],
  },
  {
    id: 'rk-5', index: 5, leagueId: 'rookie', title: 'Knockout Heat',
    trackId: 'alpine-pass', mode: 'elimination', eventLabel: 'Elimination', laps: 4, difficulty: 'easy', opponentCount: 5,
    rewardCredits: 3200, rewardXp: 420, requiredLevel: 1, timeOfDay: 'night', weather: 'clear',
    missions: [
      { id: 'm-rk5-p', description: 'Survive Top 2', type: 'position', target: 2 },
    ],
  },
  {
    id: 'rk-6', index: 6, leagueId: 'rookie', title: 'Rookie Finale',
    trackId: 'alpine-pass', mode: 'quick', eventLabel: 'Circuit', laps: 2, difficulty: 'easy', opponentCount: 5,
    rewardCredits: 3800, rewardXp: 500, requiredLevel: 1, timeOfDay: 'dusk', weather: 'rain',
    missions: [
      { id: 'm-rk6-p', description: 'Win 1st Place', type: 'position', target: 1 },
      { id: 'm-rk6-n', description: 'Use Nitro 4s', type: 'nitro', target: 4 },
    ],
  },

  // === 2. AMATEUR LEAGUE (6 events) ===
  {
    id: 'am-1', index: 7, leagueId: 'amateur', title: 'Red Rock Sprint',
    trackId: 'sunset-canyon', mode: 'sprint', eventLabel: 'Sprint', laps: 1, difficulty: 'medium', opponentCount: 5,
    rewardCredits: 4000, rewardXp: 480, requiredLevel: 2, timeOfDay: 'dusk', weather: 'clear',
    missions: [
      { id: 'm-am1-p', description: 'Finish Top 3', type: 'position', target: 3 },
    ],
  },
  {
    id: 'am-2', index: 8, leagueId: 'amateur', title: 'Canyon Circuit',
    trackId: 'sunset-canyon', mode: 'quick', eventLabel: 'Circuit', laps: 2, difficulty: 'medium', opponentCount: 5,
    rewardCredits: 4600, rewardXp: 540, requiredLevel: 2, timeOfDay: 'day', weather: 'clear',
    missions: [
      { id: 'm-am2-p', description: 'Finish Top 2', type: 'position', target: 2 },
      { id: 'm-am2-d', description: 'Score 2,000 Drift Pts', type: 'drift', target: 2000 },
    ],
  },
  {
    id: 'am-3', index: 9, leagueId: 'amateur', title: 'Dusk Slide',
    trackId: 'sunset-canyon', mode: 'drift', eventLabel: 'Drift', laps: 2, difficulty: 'medium', opponentCount: 0,
    rewardCredits: 4800, rewardXp: 560, requiredLevel: 2, timeOfDay: 'dusk', weather: 'clear',
    missions: [
      { id: 'm-am3-d', description: 'Score 3,400 Drift Pts', type: 'drift', target: 3400 },
    ],
  },
  {
    id: 'am-4', index: 10, leagueId: 'amateur', title: 'Rain Valley Elim',
    trackId: 'alpine-pass', mode: 'elimination', eventLabel: 'Elimination', laps: 4, difficulty: 'medium', opponentCount: 5,
    rewardCredits: 5200, rewardXp: 600, requiredLevel: 2, timeOfDay: 'night', weather: 'rain',
    missions: [
      { id: 'm-am4-p', description: 'Win Elimination', type: 'position', target: 1 },
    ],
  },
  {
    id: 'am-5', index: 11, leagueId: 'amateur', title: 'Canyon Hot Lap',
    trackId: 'sunset-canyon', mode: 'time-trial', eventLabel: 'Time Trial', laps: 2, difficulty: 'medium', opponentCount: 0,
    rewardCredits: 5400, rewardXp: 620, requiredLevel: 2, timeOfDay: 'day', weather: 'fog',
    missions: [
      { id: 'm-am5-t', description: 'Finish under 2:10', type: 'time', target: 130 },
    ],
  },
  {
    id: 'am-6', index: 12, leagueId: 'amateur', title: 'Amateur Cup',
    trackId: 'sunset-canyon', mode: 'quick', eventLabel: 'Circuit', laps: 2, difficulty: 'medium', opponentCount: 5,
    rewardCredits: 6400, rewardXp: 760, requiredLevel: 2, timeOfDay: 'night', weather: 'clear',
    missions: [
      { id: 'm-am6-p', description: 'Win 1st Place', type: 'position', target: 1 },
      { id: 'm-am6-n', description: 'Use Nitro 5s', type: 'nitro', target: 5 },
    ],
  },

  // === 3. PRO LEAGUE (6 events) ===
  {
    id: 'pr-1', index: 13, leagueId: 'pro', title: 'Mist Peak Dash',
    trackId: 'cloud-tunnel', mode: 'sprint', eventLabel: 'Sprint', laps: 1, difficulty: 'medium', opponentCount: 5,
    rewardCredits: 6800, rewardXp: 780, requiredLevel: 3, timeOfDay: 'day', weather: 'fog',
    missions: [
      { id: 'm-pr1-p', description: 'Finish Top 2', type: 'position', target: 2 },
    ],
  },
  {
    id: 'pr-2', index: 14, leagueId: 'pro', title: 'Thunder Pass',
    trackId: 'alpine-pass', mode: 'quick', eventLabel: 'Circuit', laps: 2, difficulty: 'medium', opponentCount: 5,
    rewardCredits: 7400, rewardXp: 820, requiredLevel: 3, timeOfDay: 'night', weather: 'storm',
    missions: [
      { id: 'm-pr2-p', description: 'Finish Top 2', type: 'position', target: 2 },
      { id: 'm-pr2-n', description: 'Use Nitro 5s', type: 'nitro', target: 5 },
    ],
  },
  {
    id: 'pr-3', index: 15, leagueId: 'pro', title: 'Cloud Drift King',
    trackId: 'cloud-tunnel', mode: 'drift', eventLabel: 'Drift', laps: 2, difficulty: 'medium', opponentCount: 0,
    rewardCredits: 7600, rewardXp: 850, requiredLevel: 3, timeOfDay: 'dusk', weather: 'rain',
    missions: [
      { id: 'm-pr3-d', description: 'Score 4,400 Drift Pts', type: 'drift', target: 4400 },
    ],
  },
  {
    id: 'pr-4', index: 16, leagueId: 'pro', title: 'Midnight Knockout',
    trackId: 'sunset-canyon', mode: 'elimination', eventLabel: 'Elimination', laps: 4, difficulty: 'hard', opponentCount: 5,
    rewardCredits: 8200, rewardXp: 900, requiredLevel: 3, timeOfDay: 'night', weather: 'clear',
    missions: [
      { id: 'm-pr4-p', description: 'Survive Top 2', type: 'position', target: 2 },
    ],
  },
  {
    id: 'pr-5', index: 17, leagueId: 'pro', title: 'Summit Qualifier',
    trackId: 'cloud-tunnel', mode: 'time-trial', eventLabel: 'Time Trial', laps: 2, difficulty: 'hard', opponentCount: 0,
    rewardCredits: 8600, rewardXp: 940, requiredLevel: 3, timeOfDay: 'day', weather: 'clear',
    missions: [
      { id: 'm-pr5-t', description: 'Finish under 2:18', type: 'time', target: 138 },
    ],
  },
  {
    id: 'pr-6', index: 18, leagueId: 'pro', title: 'Pro Grand Prix',
    trackId: 'cloud-tunnel', mode: 'quick', eventLabel: 'Circuit', laps: 3, difficulty: 'hard', opponentCount: 5,
    rewardCredits: 10200, rewardXp: 1120, requiredLevel: 3, timeOfDay: 'dusk', weather: 'dynamic',
    missions: [
      { id: 'm-pr6-p', description: 'Win 1st Place', type: 'position', target: 1 },
      { id: 'm-pr6-d', description: 'Score 3,200 Drift Pts', type: 'drift', target: 3200 },
    ],
  },

  // === 4. ELITE LEAGUE (7 events) ===
  {
    id: 'el-1', index: 19, leagueId: 'elite', title: 'Storm Sprint',
    trackId: 'sunset-canyon', mode: 'sprint', eventLabel: 'Sprint', laps: 1, difficulty: 'hard', opponentCount: 5,
    rewardCredits: 10800, rewardXp: 1150, requiredLevel: 4, timeOfDay: 'night', weather: 'storm',
    missions: [
      { id: 'm-el1-p', description: 'Finish 1st Place', type: 'position', target: 1 },
    ],
  },
  {
    id: 'el-2', index: 20, leagueId: 'elite', title: 'Alpine Endurance',
    trackId: 'alpine-pass', mode: 'quick', eventLabel: 'Circuit', laps: 3, difficulty: 'hard', opponentCount: 5,
    rewardCredits: 12000, rewardXp: 1280, requiredLevel: 4, timeOfDay: 'auto', weather: 'dynamic',
    missions: [
      { id: 'm-el2-p', description: 'Finish Top 2', type: 'position', target: 2 },
      { id: 'm-el2-n', description: 'Use Nitro 7s', type: 'nitro', target: 7 },
    ],
  },
  {
    id: 'el-3', index: 21, leagueId: 'elite', title: 'Peak Drift Masters',
    trackId: 'cloud-tunnel', mode: 'drift', eventLabel: 'Drift', laps: 2, difficulty: 'hard', opponentCount: 0,
    rewardCredits: 11800, rewardXp: 1250, requiredLevel: 4, timeOfDay: 'night', weather: 'fog',
    missions: [
      { id: 'm-el3-d', description: 'Score 5,600 Drift Pts', type: 'drift', target: 5600 },
    ],
  },
  {
    id: 'el-4', index: 22, leagueId: 'elite', title: 'Zero Visibility',
    trackId: 'cloud-tunnel', mode: 'time-trial', eventLabel: 'Time Trial', laps: 2, difficulty: 'hard', opponentCount: 0,
    rewardCredits: 12200, rewardXp: 1300, requiredLevel: 4, timeOfDay: 'night', weather: 'fog',
    missions: [
      { id: 'm-el4-t', description: 'Finish under 2:12', type: 'time', target: 132 },
    ],
  },
  {
    id: 'el-5', index: 23, leagueId: 'elite', title: 'Last Car Standing',
    trackId: 'cloud-tunnel', mode: 'elimination', eventLabel: 'Elimination', laps: 4, difficulty: 'hard', opponentCount: 5,
    rewardCredits: 13200, rewardXp: 1400, requiredLevel: 4, timeOfDay: 'night', weather: 'rain',
    missions: [
      { id: 'm-el5-p', description: 'Win Elimination', type: 'position', target: 1 },
    ],
  },
  {
    id: 'el-6', index: 24, leagueId: 'elite', title: 'Canyon Overdrive',
    trackId: 'sunset-canyon', mode: 'quick', eventLabel: 'Circuit', laps: 3, difficulty: 'hard', opponentCount: 5,
    rewardCredits: 14000, rewardXp: 1480, requiredLevel: 4, timeOfDay: 'dusk', weather: 'storm',
    missions: [
      { id: 'm-el6-p', description: 'Finish 1st Place', type: 'position', target: 1 },
      { id: 'm-el6-d', description: 'Score 4,000 Drift Pts', type: 'drift', target: 4000 },
    ],
  },
  {
    id: 'el-7', index: 25, leagueId: 'elite', title: 'Elite Finale',
    trackId: 'cloud-tunnel', mode: 'quick', eventLabel: 'Circuit', laps: 3, difficulty: 'hard', opponentCount: 5,
    rewardCredits: 16500, rewardXp: 1750, requiredLevel: 4, timeOfDay: 'auto', weather: 'dynamic',
    missions: [
      { id: 'm-el7-p', description: 'Win 1st Place', type: 'position', target: 1 },
    ],
  },

  // === 5. WORLD CHAMPIONSHIP (7 events) ===
  {
    id: 'wc-1', index: 26, leagueId: 'world', title: 'World Opener',
    trackId: 'alpine-pass', mode: 'sprint', eventLabel: 'Sprint', laps: 1, difficulty: 'hard', opponentCount: 5,
    rewardCredits: 17500, rewardXp: 1850, requiredLevel: 5, timeOfDay: 'day', weather: 'storm',
    missions: [
      { id: 'm-wc1-p', description: 'Finish 1st Place', type: 'position', target: 1 },
    ],
  },
  {
    id: 'wc-2', index: 27, leagueId: 'world', title: 'Canyon Knockout',
    trackId: 'sunset-canyon', mode: 'elimination', eventLabel: 'Elimination', laps: 4, difficulty: 'hard', opponentCount: 5,
    rewardCredits: 19000, rewardXp: 2000, requiredLevel: 5, timeOfDay: 'dusk', weather: 'clear',
    missions: [
      { id: 'm-wc2-p', description: 'Win Elimination', type: 'position', target: 1 },
    ],
  },
  {
    id: 'wc-3', index: 28, leagueId: 'world', title: 'Apex Time Attack',
    trackId: 'alpine-pass', mode: 'time-trial', eventLabel: 'Time Trial', laps: 2, difficulty: 'hard', opponentCount: 0,
    rewardCredits: 19500, rewardXp: 2050, requiredLevel: 5, timeOfDay: 'night', weather: 'rain',
    missions: [
      { id: 'm-wc3-t', description: 'Finish under 1:52', type: 'time', target: 112 },
    ],
  },
  {
    id: 'wc-4', index: 29, leagueId: 'world', title: 'Storm Drift World',
    trackId: 'sunset-canyon', mode: 'drift', eventLabel: 'Drift', laps: 2, difficulty: 'hard', opponentCount: 0,
    rewardCredits: 21000, rewardXp: 2200, requiredLevel: 5, timeOfDay: 'night', weather: 'storm',
    missions: [
      { id: 'm-wc4-d', description: 'Score 7,200 Drift Pts', type: 'drift', target: 7200 },
    ],
  },
  {
    id: 'wc-5', index: 30, leagueId: 'world', title: 'World Semi-Final',
    trackId: 'sunset-canyon', mode: 'quick', eventLabel: 'Circuit', laps: 3, difficulty: 'hard', opponentCount: 5,
    rewardCredits: 24000, rewardXp: 2450, requiredLevel: 5, timeOfDay: 'auto', weather: 'dynamic',
    missions: [
      { id: 'm-wc5-p', description: 'Win 1st Place', type: 'position', target: 1 },
      { id: 'm-wc5-n', description: 'Use Nitro 8s', type: 'nitro', target: 8 },
    ],
  },
  {
    id: 'wc-6', index: 31, leagueId: 'world', title: 'Summit Eliminator',
    trackId: 'cloud-tunnel', mode: 'elimination', eventLabel: 'Elimination', laps: 4, difficulty: 'hard', opponentCount: 5,
    rewardCredits: 26500, rewardXp: 2700, requiredLevel: 5, timeOfDay: 'night', weather: 'storm',
    missions: [
      { id: 'm-wc6-p', description: 'Win Elimination', type: 'position', target: 1 },
    ],
  },
  {
    id: 'wc-7', index: 32, leagueId: 'world', title: 'Crown Grand Final',
    trackId: 'cloud-tunnel', mode: 'quick', eventLabel: 'Circuit', laps: 3, difficulty: 'hard', opponentCount: 5,
    rewardCredits: 36000, rewardXp: 4000, requiredLevel: 5, timeOfDay: 'auto', weather: 'dynamic',
    missions: [
      { id: 'm-wc7-p', description: 'Win 1st Place', type: 'position', target: 1 },
      { id: 'm-wc7-d', description: 'Score 5,000 Drift Pts', type: 'drift', target: 5000 },
      { id: 'm-wc7-n', description: 'Use Nitro 9s', type: 'nitro', target: 9 },
    ],
  },
];

export const UPGRADE_COSTS = [900, 1800, 3200, 5200, 8000];

export function getDefaultUpgrades(): UpgradeLevels {
  return { engine: 0, acceleration: 0, handling: 0, nitro: 0 };
}

export function getUpgradedCarStats(car: CarDefinition, upgrades: UpgradeLevels): CarStats {
  return {
    topSpeed: Math.round(car.stats.topSpeed + upgrades.engine * 8),
    acceleration: Math.min(100, car.stats.acceleration + upgrades.acceleration * 4),
    handling: Math.min(100, car.stats.handling + upgrades.handling * 3.5),
    driftControl: Math.min(100, car.stats.driftControl + upgrades.handling * 3),
    nitroPower: Math.min(100, car.stats.nitroPower + upgrades.nitro * 4.5),
    braking: Math.min(100, car.stats.braking + upgrades.handling * 2.5),
    mass: car.stats.mass,
    downforce: Math.min(1.5, car.stats.downforce + upgrades.handling * 0.045),
    dragCoeff: Math.max(0.24, car.stats.dragCoeff - upgrades.engine * 0.005),
    weightDistFront: car.stats.weightDistFront,
  };
}

export function getCarById(id: string): CarDefinition {
  return CARS.find((c) => c.id === id) ?? CARS[0];
}

export function getTrackById(id: string): TrackDefinition {
  return TRACKS.find((t) => t.id === id) ?? TRACKS[0];
}

export function getLeagueEvents(leagueId: LeagueId): CareerEvent[] {
  return CAREER_EVENTS.filter((e) => e.leagueId === leagueId);
}

export function isLeagueUnlocked(league: CareerLeague, save: PlayerSaveData): boolean {
  if (!league.priorLeagueId) return true;
  const priorCompleted = getLeagueEvents(league.priorLeagueId).filter((e) =>
    save.completedEventIds.includes(e.id)
  ).length;
  return priorCompleted >= league.requiredPriorEvents || save.level >= league.requiredLevel;
}

export function getXpForLevel(level: number): number {
  return 400 + (level - 1) * 350;
}

export function createDefaultSaveData(): PlayerSaveData {
  const allIds = CARS.map((c) => c.id);
  const colors: Record<string, string> = {};
  const rims: Record<string, string> = {};
  const calipers: Record<string, string> = {};
  const upgrades: Record<string, UpgradeLevels> = {};
  for (const c of CARS) {
    colors[c.id] = c.defaultColor;
    rims[c.id] = '#cbd5e1';
    calipers[c.id] = '#dc2626';
    upgrades[c.id] = getDefaultUpgrades();
  }
  rims['trailrunner-4x4'] = '#3b4250';
  rims['vortex-gt3'] = '#18181b';
  return {
    credits: 3500,
    xp: 0,
    level: 1,
    selectedCarId: 'trailrunner-4x4',
    ownedCarIds: allIds,
    carColors: colors,
    carRimColors: rims,
    carCaliperColors: calipers,
    upgrades,
    completedEventIds: [],
    completedMissionIds: [],
    claimedLeagueIds: [],
    bestLapTimes: {},
    bestDriftScores: {},
    totalRaces: 0,
    totalWins: 0,
    settings: {
      masterVolume: 0.7,
      muted: false,
      controlScheme: 'auto',
      steerSensitivity: 1.0,
      graphicsQuality: 'high',
      targetFps: 60,
      reflectionQuality: 'medium',
      timeOfDay: 'night',
      weather: 'clear',
      bloomQuality: 'high',
      cameraMode: 'chase',
      tractionControl: true,
      absEnabled: true,
    },
  };
}

export function mergeSaveWithDefaults(parsed: Partial<PlayerSaveData>): PlayerSaveData {
  const defaults = createDefaultSaveData();
  const validIds = new Set(CARS.map((c) => c.id));
  const selectedCarId =
    parsed.selectedCarId && validIds.has(parsed.selectedCarId)
      ? parsed.selectedCarId
      : 'trailrunner-4x4';
  return {
    ...defaults,
    ...parsed,
    selectedCarId,
    ownedCarIds: defaults.ownedCarIds,
    carColors: { ...defaults.carColors, ...(parsed.carColors ?? {}) },
    carRimColors: { ...defaults.carRimColors, ...(parsed.carRimColors ?? {}) },
    carCaliperColors: { ...defaults.carCaliperColors, ...(parsed.carCaliperColors ?? {}) },
    upgrades: { ...defaults.upgrades, ...(parsed.upgrades ?? {}) },
    claimedLeagueIds: Array.isArray(parsed.claimedLeagueIds) ? parsed.claimedLeagueIds : [],
    settings: {
      ...defaults.settings,
      ...(parsed.settings ?? {}),
      graphicsQuality:
        (parsed.settings?.graphicsQuality as string | undefined) === 'balanced'
          ? 'medium'
          : parsed.settings?.graphicsQuality ?? defaults.settings.graphicsQuality,
      tractionControl: parsed.settings?.tractionControl ?? true,
      absEnabled: parsed.settings?.absEnabled ?? true,
    },
  };
}

export function loadSaveData(): PlayerSaveData {
  try {
    const raw =
      window.localStorage.getItem(SAVE_STORAGE_KEY) ??
      window.localStorage.getItem(LEGACY_SAVE_KEY);
    if (!raw) return createDefaultSaveData();
    return mergeSaveWithDefaults(JSON.parse(raw) as Partial<PlayerSaveData>);
  } catch {
    return createDefaultSaveData();
  }
}

export function savePlayerData(data: PlayerSaveData): void {
  try {
    window.localStorage.setItem(SAVE_STORAGE_KEY, JSON.stringify(data));
  } catch {
    // Ignore storage quota / privacy mode errors
  }
  void writeSaveToIndexedDb(data);
}

export function formatTime(seconds: number): string {
  const safe = Math.max(0, seconds);
  const mins = Math.floor(safe / 60);
  const secs = Math.floor(safe % 60);
  const ms = Math.floor((safe % 1) * 100);
  return `${mins}:${secs.toString().padStart(2, '0')}.${ms.toString().padStart(2, '0')}`;
}
