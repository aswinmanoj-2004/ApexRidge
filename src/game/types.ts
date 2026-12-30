export type ScreenMode = 'menu' | 'garage' | 'racing' | 'paused' | 'results';

export type GameMode =
  | 'career'
  | 'quick'
  | 'time-trial'
  | 'championship'
  | 'drift'
  | 'sprint'
  | 'elimination';

export type LeagueId = 'rookie' | 'amateur' | 'pro' | 'elite' | 'world';

export type AiPersonality = 'aggressive' | 'defensive' | 'balanced';

export type CameraMode = 'chase' | 'hood' | 'cockpit';

export type Difficulty = 'easy' | 'medium' | 'hard';

export type ControlScheme = 'auto' | 'touch' | 'keyboard';

export type GraphicsQuality = 'low' | 'medium' | 'high' | 'ultra';

export type TargetFpsMode = 30 | 60;

export type ReflectionQuality = 'off' | 'low' | 'medium' | 'high';

export type TimeOfDayMode = 'auto' | 'day' | 'dusk' | 'night';

export type WeatherMode = 'clear' | 'rain' | 'storm' | 'fog' | 'dynamic';

export type BloomQuality = 'off' | 'low' | 'high';

export type CarBodyStyle =
  | 'suv'
  | 'gto'
  | 'fastback'
  | 'camper'
  | 'truck6x6'
  | 'roadster'
  | 'tactical'
  | 'gt3';

export type Drivetrain = 'FWD' | 'RWD' | 'AWD';

export interface CarStats {
  topSpeed: number;        // km/h base
  acceleration: number;    // m/s^2 base scaling (1..100)
  handling: number;        // lateral grip & steering responsiveness (1..100)
  driftControl: number;    // stability during drift (1..100)
  nitroPower: number;      // nitro impulse multiplier (1..100)
  braking: number;         // deceleration power (1..100)
  mass: number;            // kg for force & collision impulse
  downforce: number;       // aero downforce scaling (0.4..1.4)
  dragCoeff: number;       // aerodynamic drag coeff (CdA-like)
  weightDistFront: number; // static front axle weight fraction (0.40..0.65)
}

export interface CarDefinition {
  id: string;
  name: string;
  brand: string;
  tier: 'S' | 'A' | 'B' | 'C';
  price: number;
  unlockLevel: number;
  bodyStyle: CarBodyStyle;
  defaultColor: string;
  accentColor: string;
  palette: string[];
  length: number;
  width: number;
  height: number;
  wingHeight: number;
  exhaustCount: 2 | 4;
  drivetrain: Drivetrain;
  stats: CarStats;
  enginePitch: number; // Hz base pitch multiplier
}

export interface UpgradeLevels {
  engine: number;       // 0..5
  acceleration: number; // 0..5
  handling: number;     // 0..5
  nitro: number;        // 0..5
}

export type TrackTheme = 'alpine' | 'sunset' | 'mist';

export interface TrackSegmentFeature {
  type: 'bridge' | 'tunnel';
  startT: number; // 0..1 spline parameter
  endT: number;   // 0..1 spline parameter
}

export interface TrackDefinition {
  id: string;
  name: string;
  region: string;
  lengthLabel: string;
  difficulty: 'Beginner' | 'Intermediate' | 'Expert';
  theme: TrackTheme;
  roadWidth: number;
  defaultLaps: number;
  unlockLevel: number;
  skyTop: string;
  skyHorizon: string;
  fogColor: string;
  fogDensity: number;
  sunColor: string;
  sunIntensity: number;
  sunPosition: [number, number, number];
  hemiSky: string;
  hemiGround: string;
  terrainTint: string;
  controlPoints: [number, number, number][];
  features: TrackSegmentFeature[];
  targetTimeSec: number; // Time trial gold target per lap
  driftTarget: number;   // Drift challenge target
}

export interface CareerMission {
  id: string;
  description: string;
  type: 'position' | 'drift' | 'time' | 'nitro';
  target: number;
}

export interface CareerLeague {
  id: LeagueId;
  index: number;
  name: string;
  requiredLevel: number;
  requiredPriorEvents: number; // events required from previous league
  priorLeagueId: LeagueId | null;
  rewardCredits: number;
  rewardXp: number;
  accentHex: string;
}

export interface CareerEvent {
  id: string;
  index: number;
  leagueId: LeagueId;
  title: string;
  trackId: string;
  mode: GameMode;
  eventLabel: 'Circuit' | 'Sprint' | 'Elimination' | 'Drift' | 'Time Trial';
  laps: number;
  difficulty: Difficulty;
  opponentCount: number;
  rewardCredits: number;
  rewardXp: number;
  requiredLevel: number;
  timeOfDay?: TimeOfDayMode;
  weather?: WeatherMode;
  missions: CareerMission[];
}

export interface ChampionshipStanding {
  id: string;
  name: string;
  carName: string;
  color: string;
  isPlayer: boolean;
  points: number;
}

export interface RacerHudEntry {
  id: string;
  name: string;
  color: string;
  isPlayer: boolean;
  position: number;
  lap: number;
  progress: number; // total laps + normalized spline t
  x: number;
  z: number;
  heading: number;
  finished: boolean;
  finishTime: number;
  bestLap: number;
  gapSec: number;
}

export interface MinimapPoint {
  x: number;
  z: number;
}

export interface RaceHudSnapshot {
  phase: 'countdown' | 'racing' | 'finished';
  countdownValue: number; // 3, 2, 1, 0 (GO)
  speedKmh: number;
  maxSpeedKmh: number;
  rpmRatio: number; // 0..1
  gear: number;     // -1 reverse, 0 neutral, 1..6
  nitro: number;    // 0..100
  nitroActive: boolean;
  perfectNitroWindow: boolean; // sweet spot active for timing bonus
  perfectNitroActive: boolean;
  drafting: boolean;
  draftIntensity: number;  // 0..1 slipstream strength
  drifting: boolean;
  driftPhase: 'none' | 'initiating' | 'drifting' | 'recovering';
  driftAngleDeg: number;
  driftPoints: number;     // active combo points
  driftMultiplier: number; // 1..5
  totalDriftScore: number;
  nitroUsedTime: number;
  tcsActive: boolean;
  absActive: boolean;
  tractionControl: boolean;
  absEnabled: boolean;
  drivetrain: Drivetrain;
  shortcutWarning: boolean;
  collisionPenaltyActive: boolean;
  lap: number;
  totalLaps: number;
  position: number;
  totalRacers: number;
  raceTime: number;
  currentLapTime: number;
  bestLapTime: number | null;
  timeRemaining: number | null; // for Drift Challenge
  eliminationTimer: number | null; // for Elimination mode
  remainingRacers: number;
  wrongWay: boolean;
  offRoad: boolean;
  weatherCondition: 'clear' | 'rain' | 'storm' | 'fog';
  roadWetness: number; // 0..1
  bannerText: string | null;
  bannerTone: 'info' | 'accent' | 'warn';
  cameraMode: CameraMode;
  racers: RacerHudEntry[];
  playerMinimap: { x: number; z: number; heading: number };
  checkpointIndex: number;
  totalCheckpoints: number;
  targetTimeSec: number;
  driftTarget: number;
  mode: GameMode;
}

export interface RaceResultData {
  mode: GameMode;
  trackId: string;
  trackName: string;
  careerEventId: string | null;
  position: number;
  totalRacers: number;
  raceTime: number;
  bestLap: number | null;
  driftScore: number;
  nitroUsedTime: number;
  creditsEarned: number;
  xpEarned: number;
  leveledUp: boolean;
  newLevel: number;
  missionsCompleted: { id: string; description: string; completed: boolean }[];
  standings: RacerHudEntry[];
  championshipStandings?: ChampionshipStanding[];
  championshipComplete?: boolean;
  isNewBestLap?: boolean;
}

export interface GameSettings {
  masterVolume: number; // 0..1
  muted: boolean;
  controlScheme: ControlScheme;
  steerSensitivity: number; // 0.6..1.5
  graphicsQuality: GraphicsQuality;
  targetFps: TargetFpsMode;
  reflectionQuality: ReflectionQuality;
  timeOfDay: TimeOfDayMode;
  weather: WeatherMode;
  bloomQuality: BloomQuality;
  cameraMode: CameraMode;
  tractionControl: boolean;
  absEnabled: boolean;
}

export interface PlayerSaveData {
  credits: number;
  xp: number;
  level: number;
  selectedCarId: string;
  ownedCarIds: string[];
  carColors: Record<string, string>;
  carRimColors: Record<string, string>;
  carCaliperColors: Record<string, string>;
  upgrades: Record<string, UpgradeLevels>;
  completedEventIds: string[];
  completedMissionIds: string[];
  claimedLeagueIds: string[];
  bestLapTimes: Record<string, number>;
  bestDriftScores: Record<string, number>;
  totalRaces: number;
  totalWins: number;
  settings: GameSettings;
}

export interface ControlInputState {
  throttle: boolean;
  brake: boolean;
  left: boolean;
  right: boolean;
  handbrake: boolean;
  nitro: boolean;
  steerAnalog: number; // -1..1 optional analog steer
}
