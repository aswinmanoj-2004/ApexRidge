import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  CameraMode,
  ControlInputState,
  Difficulty,
  GameMode,
  GameSettings,
  GraphicsQuality,
  MinimapPoint,
  RaceHudSnapshot,
  RacerHudEntry,
  TargetFpsMode,
  TimeOfDayMode,
  TrackDefinition,
  UpgradeLevels,
  WeatherMode,
} from './types';
import {
  AI_DRIVERS,
  getCarById,
  getDefaultUpgrades,
  getTrackById,
  getUpgradedCarStats,
} from './data';
import { createRoadTextures, createSkyDome, RoadTextureSet } from './textures';
import { buildTrack, BuiltTrack } from './trackBuilder';
import { buildCarRig, CarRig } from './carBuilder';
import {
  createVehicleState,
  resolveCarCollisions,
  stepVehiclePhysics,
  VehicleState,
} from './physics';
import { AiBrain, computeAiInput, createAiBrain } from './ai';
import { ParticlePool } from './particles';
import { SoundEngine } from './audio';
import { ReflectionSystem } from './reflections';
import {
  COLOR_PROFILES,
  ColorGradingProfile,
  PostProcessPipeline,
} from './postProcessing';
import {
  AdaptiveResolutionScaler,
  detectHardwareProfile,
  HardwareProfile,
  QUALITY_PRESETS,
} from './performance';

export interface RaceLaunchConfig {
  mode: GameMode;
  trackId: string;
  carId: string;
  carColor: string;
  rimColor?: string;
  caliperColor?: string;
  upgrades: UpgradeLevels;
  difficulty: Difficulty;
  laps: number;
  opponentCount: number;
  careerEventId: string | null;
  timeOfDayOverride?: TimeOfDayMode;
  weatherOverride?: WeatherMode;
}

export interface RaceFinishPayload {
  standings: RacerHudEntry[];
  raceTime: number;
  bestLap: number | null;
  driftScore: number;
  nitroUsedTime: number;
  position: number;
  totalRacers: number;
}

export interface EngineCallbacks {
  onHudUpdate: (snapshot: RaceHudSnapshot) => void;
  onTrackMinimap: (
    points: MinimapPoint[],
    bounds: { minX: number; maxX: number; minZ: number; maxZ: number }
  ) => void;
  onRaceFinish: (payload: RaceFinishPayload) => void;
  onPauseRequest: () => void;
}

// Pre-allocated scratch math helpers (zero GC in render loop)
const _v1 = new THREE.Vector3();
const _v2 = new THREE.Vector3();
const _camDesired = new THREE.Vector3();
const _lookDesired = new THREE.Vector3();
const _cSkyTop = new THREE.Color();
const _cSkyHorizon = new THREE.Color();
const _cFog = new THREE.Color();
const _cSun = new THREE.Color();
const _cHemiSky = new THREE.Color();
const _cHemiGnd = new THREE.Color();
const _cNightTop = new THREE.Color(0x060b1a);
const _cNightHorizon = new THREE.Color(0x162646);
const _cNightFog = new THREE.Color(0x0d162c);
const _cNightSun = new THREE.Color(0x9fc2ff);
const _cNightHemiSky = new THREE.Color(0x3a5b94);
const _cNightHemiGnd = new THREE.Color(0x141a26);
const _cDuskTop = new THREE.Color(0x1f2247);
const _cDuskHorizon = new THREE.Color(0xd9734e);
const _cDuskFog = new THREE.Color(0x6b4752);
const _cDuskSun = new THREE.Color(0xffb46e);
const _cDayTop = new THREE.Color();
const _cDayHorizon = new THREE.Color();
const _cDayFog = new THREE.Color();
const _cDaySun = new THREE.Color();
const _cDayHemiSky = new THREE.Color();
const _cDayHemiGnd = new THREE.Color();
const _cRainFog = new THREE.Color(0x283645);
const _cRainSkyTop = new THREE.Color(0x182535);
const _cRainSkyHorizon = new THREE.Color(0x3a4d5f);
const _cStormFog = new THREE.Color(0x141d28);
const _cStormSkyTop = new THREE.Color(0x0b111b);
const _cStormSkyHorizon = new THREE.Color(0x212c3c);
const _cMistFog = new THREE.Color(0x7c8f9f);
const _cMistSkyTop = new THREE.Color(0x526475);
const _cMistSkyHorizon = new THREE.Color(0x9fb0be);
const _cCloudDay = new THREE.Color(0xf8fbff);
const _cCloudDusk = new THREE.Color(0xffb88c);
const _cCloudNight = new THREE.Color(0x22304c);
const _cCloudActive = new THREE.Color();
const _sunDir = new THREE.Vector3();

const _activeGrade: ColorGradingProfile = {
  shadowTint: [0, 0, 0],
  highlightTint: [0, 0, 0],
  splitStrength: 0.5,
  whiteBalance: [1, 1, 1],
  gradeExposure: 1,
  contrast: 1,
  saturation: 1,
  vignette: 0.2,
  grain: 0.015,
};

function lerpProfile(
  a: ColorGradingProfile,
  b: ColorGradingProfile,
  t: number,
  out: ColorGradingProfile
): void {
  const k = THREE.MathUtils.clamp(t, 0, 1);
  for (let i = 0; i < 3; i++) {
    out.shadowTint[i] = a.shadowTint[i] + (b.shadowTint[i] - a.shadowTint[i]) * k;
    out.highlightTint[i] = a.highlightTint[i] + (b.highlightTint[i] - a.highlightTint[i]) * k;
    out.whiteBalance[i] = a.whiteBalance[i] + (b.whiteBalance[i] - a.whiteBalance[i]) * k;
  }
  out.splitStrength = a.splitStrength + (b.splitStrength - a.splitStrength) * k;
  out.gradeExposure = a.gradeExposure + (b.gradeExposure - a.gradeExposure) * k;
  out.contrast = a.contrast + (b.contrast - a.contrast) * k;
  out.saturation = a.saturation + (b.saturation - a.saturation) * k;
  out.vignette = a.vignette + (b.vignette - a.vignette) * k;
  out.grain = a.grain + (b.grain - a.grain) * k;
}

const _tempGrade: ColorGradingProfile = {
  shadowTint: [0, 0, 0],
  highlightTint: [0, 0, 0],
  splitStrength: 0.5,
  whiteBalance: [1, 1, 1],
  gradeExposure: 1,
  contrast: 1,
  saturation: 1,
  vignette: 0.2,
  grain: 0.015,
};

function createRainLines(count = 280): THREE.LineSegments {
  const pos = new Float32Array(count * 6);
  for (let i = 0; i < count; i++) {
    const x = (Math.random() - 0.5) * 48;
    const y = Math.random() * 24;
    const z = (Math.random() - 0.5) * 48;
    const len = 0.85 + Math.random() * 0.55;
    pos[i * 6 + 0] = x;
    pos[i * 6 + 1] = y;
    pos[i * 6 + 2] = z;
    pos[i * 6 + 3] = x - 0.14;
    pos[i * 6 + 4] = y - len;
    pos[i * 6 + 5] = z - 0.08;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const mat = new THREE.LineBasicMaterial({
    color: 0xaad4f5,
    transparent: true,
    opacity: 0.34,
    depthWrite: false,
  });
  const lines = new THREE.LineSegments(geo, mat);
  lines.frustumCulled = false;
  lines.visible = false;
  return lines;
}

function detectSoftwareWebGl(): boolean {
  try {
    const c = document.createElement('canvas');
    const gl = c.getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return false;
  }
}

export class GameEngine {
  private readonly container: HTMLElement;
  private readonly callbacks: EngineCallbacks;
  private readonly isSoftwareGl: boolean;
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene: THREE.Scene;
  private readonly camera: THREE.PerspectiveCamera;
  private readonly sunLight: THREE.DirectionalLight;
  private readonly hemiLight: THREE.HemisphereLight;
  private readonly rimLight: THREE.DirectionalLight;
  private readonly sound = new SoundEngine();
  private readonly baseEnvironment: THREE.Texture;
  private readonly reflections: ReflectionSystem;
  private readonly postProcess: PostProcessPipeline;
  private readonly headlampLight: THREE.SpotLight;
  private readonly nitroLight: THREE.PointLight;
  private readonly rainLines: THREE.LineSegments;
  private readonly hardwareProfile: HardwareProfile;
  private readonly adaptiveScaler = new AdaptiveResolutionScaler();
  private readonly _hideProbeBuf: THREE.Object3D[] = [];

  private activeQuality: GraphicsQuality = 'high';
  private targetFps: TargetFpsMode = 60;
  private hudIntervalSec = 0.05;
  private timeOfDayMode: TimeOfDayMode = 'night';
  private weatherMode: WeatherMode = 'clear';
  private activeRainFactor = 0.0;
  private activeStormFactor = 0.0;
  private activeFogFactor = 0.0;
  private activeWetness = 0.0;
  private activeWeatherCond: 'clear' | 'rain' | 'storm' | 'fog' = 'clear';
  private activeNightFactor = 1.0;
  private activeTunnelFactor = 0.0;
  private lightningFlash = 0.0;
  private lightningTimer = 6.5;
  private rainMaxCount = 460;
  private currentTrackDef: TrackDefinition | null = null;

  private sceneMode: 'menu' | 'garage' | 'race' = 'menu';
  private paused = false;
  private frameId = 0;
  private lastTimestamp = 0;
  private elapsedTime = 0;
  private hudEmitAccum = 0;

  // Active Track & Environment
  private textures: RoadTextureSet | null = null;
  private skyDome: THREE.Mesh | null = null;
  private currentTrack: BuiltTrack | null = null;
  private currentTrackId = '';
  private particles: ParticlePool | null = null;

  // Garage Showroom
  private garageGroup: THREE.Group | null = null;
  private garageCarRig: CarRig | null = null;
  private garageCarId = '';
  private garageOrbitAngle = 0.65;
  private garageDragging = false;
  private garageLastPointerX = 0;

  // Menu Hero Car
  private menuHeroRig: CarRig | null = null;

  // Race Entities
  private activeConfig: RaceLaunchConfig | null = null;
  private activeCamYBoost = 0;
  private activeCamBackBoost = 0;
  private vehicles: VehicleState[] = [];
  private carRigs: CarRig[] = [];
  private aiBrains: (AiBrain | null)[] = [];
  private racePhase: 'countdown' | 'racing' | 'finished' = 'countdown';
  private countdownTimer = 3.2;
  private lastCountdownInt = 4;
  private raceTime = 0;
  private finishDelayTimer = 0;
  private finishEmitted = false;
  private bannerText: string | null = null;
  private bannerTone: 'info' | 'accent' | 'warn' = 'info';
  private bannerTimer = 0;
  private timeLimitSec: number | null = null;
  private eliminatedIds = new Set<string>();
  private eliminationTimer: number | null = null;
  private prevSettingsTime: TimeOfDayMode | null = null;
  private prevSettingsWeather: WeatherMode | null = null;

  // Camera state
  private cameraMode: CameraMode = 'chase';
  private camPos = new THREE.Vector3(0, 12, 20);
  private camLook = new THREE.Vector3(0, 6, 0);
  private camShake = 0;
  private hitstopTimer = 0;

  // Input state
  private keys = new Set<string>();
  private touchInput: ControlInputState = {
    throttle: false,
    brake: false,
    left: false,
    right: false,
    handbrake: false,
    nitro: false,
    steerAnalog: 0,
  };
  private steerSensitivity = 1.0;
  private tractionControl = true;
  private absEnabled = true;
  private prevNitroDown = false;

  constructor(container: HTMLElement, callbacks: EngineCallbacks, initialSettings: GameSettings) {
    this.container = container;
    this.callbacks = callbacks;
    this.isSoftwareGl = detectSoftwareWebGl();
    this.cameraMode = initialSettings.cameraMode;
    this.steerSensitivity = initialSettings.steerSensitivity;
    this.tractionControl = initialSettings.tractionControl ?? true;
    this.absEnabled = initialSettings.absEnabled ?? true;
    this.sound.setVolume(initialSettings.masterVolume, initialSettings.muted);

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.hardwareProfile = detectHardwareProfile(this.renderer, this.isSoftwareGl);
    this.activeQuality = initialSettings.graphicsQuality ?? this.hardwareProfile.recommendedQuality;
    this.targetFps = initialSettings.targetFps ?? this.hardwareProfile.recommendedFps;
    const initPreset = QUALITY_PRESETS[this.activeQuality];
    this.hudIntervalSec = initPreset.hudIntervalSec;

    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.12;
    this.renderer.setPixelRatio(
      this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, initPreset.pixelRatioCap)
    );
    this.renderer.shadowMap.enabled = !this.isSoftwareGl && initPreset.shadowsEnabled;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.setSize(container.clientWidth || window.innerWidth, container.clientHeight || window.innerHeight);

    container.appendChild(this.renderer.domElement);
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(
      62,
      (container.clientWidth || window.innerWidth) / Math.max(1, container.clientHeight || window.innerHeight),
      0.25,
      1400
    );

    // Mandatory RoomEnvironment PBR reflections (fallback & base studio env)
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.baseEnvironment = pmrem.fromScene(new RoomEnvironment(), 0.025).texture;
    this.scene.environment = this.baseEnvironment;
    pmrem.dispose();

    // Real-time Reflections (Planar mirrored camera + CubeCamera car probe + wet puddles)
    this.reflections = new ReflectionSystem(
      this.renderer,
      this.baseEnvironment,
      initialSettings.reflectionQuality ?? 'medium',
      this.isSoftwareGl
    );

    // HDR Post-Processing (EffectComposer + UnrealBloomPass + OutputPass + Cinematic Grade)
    this.timeOfDayMode = initialSettings.timeOfDay ?? 'night';
    this.weatherMode = initialSettings.weather ?? 'clear';
    this.postProcess = new PostProcessPipeline(
      this.renderer,
      this.scene,
      this.camera,
      initialSettings.bloomQuality ?? 'high',
      initialSettings.graphicsQuality ?? 'high',
      this.isSoftwareGl
    );
    this.reflections.uniforms.uOutputSrgb.value = this.postProcess.isActive ? 0.0 : 1.0;

    // Lightweight atmospheric rain streaks (dynamically scaled via setDrawRange)
    this.rainMaxCount = this.isSoftwareGl ? 200 : 460;
    this.rainLines = createRainLines(this.rainMaxCount);
    this.scene.add(this.rainLines);

    // Dynamic player headlamp SpotLight & rear nitro exhaust PointLight
    this.headlampLight = new THREE.SpotLight(0xeef6ff, 0, 58, Math.PI * 0.24, 0.55, 1.35);
    this.headlampLight.castShadow = false;
    this.scene.add(this.headlampLight);
    this.scene.add(this.headlampLight.target);

    this.nitroLight = new THREE.PointLight(0x22d3ee, 0, 18, 1.6);
    this.scene.add(this.nitroLight);

    // Warm/cool studio outdoor lighting rig
    this.hemiLight = new THREE.HemisphereLight(0x9ec5f0, 0x4a5543, 1.05);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(0xfff3d6, 2.4);
    this.sunLight.position.set(160, 200, 120);
    this.sunLight.castShadow = !this.isSoftwareGl;
    this.sunLight.shadow.mapSize.width = 2048;
    this.sunLight.shadow.mapSize.height = 2048;
    this.sunLight.shadow.camera.near = 10;
    this.sunLight.shadow.camera.far = 360;
    this.sunLight.shadow.camera.left = -65;
    this.sunLight.shadow.camera.right = 65;
    this.sunLight.shadow.camera.top = 65;
    this.sunLight.shadow.camera.bottom = -65;
    this.sunLight.shadow.bias = -0.0005;
    this.sunLight.shadow.normalBias = 0.025;
    this.scene.add(this.sunLight);
    this.scene.add(this.sunLight.target);

    this.rimLight = new THREE.DirectionalLight(0x93c5fd, 0.72);
    this.rimLight.position.set(-110, 60, -90);
    this.scene.add(this.rimLight);

    // Listeners
    window.addEventListener('resize', this.handleResize);
    window.addEventListener('keydown', this.handleKeyDown, { passive: false });
    window.addEventListener('keyup', this.handleKeyUp);
    window.addEventListener('blur', this.handleBlur);
    this.renderer.domElement.addEventListener('pointerdown', this.handlePointerDown);
    window.addEventListener('pointermove', this.handlePointerMove);
    window.addEventListener('pointerup', this.handlePointerUp);
    this.renderer.domElement.addEventListener('webglcontextlost', this.handleContextLost);

    // Load default Alpine Pass backdrop immediately for Title Screen
    this.loadTrackEnvironment(getTrackById('alpine-pass'));
    this.spawnMenuHeroCar('trailrunner-4x4', getCarById('trailrunner-4x4').defaultColor);

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    this.lastTimestamp = performance.now();
    this.scheduleNextTick();
  }

  private handleContextLost = (e: Event): void => {
    e.preventDefault();
  };

  private handleResize = (): void => {
    const w = this.container.clientWidth || window.innerWidth;
    const h = Math.max(1, this.container.clientHeight || window.innerHeight);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
    this.postProcess.resize(w, h, this.renderer.getPixelRatio());
  };

  private handleKeyDown = (e: KeyboardEvent): void => {
    this.sound.unlock();
    const code = e.code;
    if (
      [
        'ArrowUp',
        'ArrowDown',
        'ArrowLeft',
        'ArrowRight',
        'Space',
      ].includes(code)
    ) {
      e.preventDefault();
    }

    const wasDown = this.keys.has(code);
    this.keys.add(code);

    if (!wasDown) {
      if (this.sceneMode === 'race') {
        if (code === 'KeyC') {
          this.cycleCameraMode();
        } else if (code === 'KeyR') {
          this.resetPlayerToTrack();
        } else if (code === 'Escape' || code === 'KeyP') {
          this.callbacks.onPauseRequest();
        }
      }
    }
  };

  private handleKeyUp = (e: KeyboardEvent): void => {
    this.keys.delete(e.code);
  };

  private handleBlur = (): void => {
    this.keys.clear();
    this.clearTouchInput();
  };

  private handlePointerDown = (e: PointerEvent): void => {
    this.sound.unlock();
    if (this.sceneMode === 'garage') {
      this.garageDragging = true;
      this.garageLastPointerX = e.clientX;
    }
  };

  private handlePointerMove = (e: PointerEvent): void => {
    if (this.sceneMode === 'garage' && this.garageDragging) {
      const dx = e.clientX - this.garageLastPointerX;
      this.garageLastPointerX = e.clientX;
      this.garageOrbitAngle -= dx * 0.009;
    }
  };

  private handlePointerUp = (): void => {
    this.garageDragging = false;
  };

  public unlockAudio(): void {
    this.sound.unlock();
  }

  public playClick(): void {
    this.sound.unlock();
    this.sound.playClick();
  }

  public setSettings(settings: GameSettings): void {
    this.sound.setVolume(settings.masterVolume, settings.muted);
    this.steerSensitivity = settings.steerSensitivity;
    this.tractionControl = settings.tractionControl ?? true;
    this.absEnabled = settings.absEnabled ?? true;
    this.cameraMode = settings.cameraMode;
    this.targetFps = settings.targetFps ?? 60;
    this.applyGraphicsQuality(settings.graphicsQuality);
    this.reflections.configureQuality(settings.reflectionQuality ?? 'medium');
    this.timeOfDayMode = settings.timeOfDay ?? 'night';
    this.weatherMode = settings.weather ?? 'clear';
    this.postProcess.setQuality(settings.bloomQuality ?? 'high', settings.graphicsQuality);
    this.reflections.uniforms.uOutputSrgb.value = this.postProcess.isActive ? 0.0 : 1.0;
  }

  private applyGraphicsQuality(q: GraphicsQuality): void {
    this.activeQuality = q;
    const preset = QUALITY_PRESETS[q];
    this.hudIntervalSec = preset.hudIntervalSec;
    this.adaptiveScaler.reset();

    const enableShadow = !this.isSoftwareGl && preset.shadowsEnabled;
    this.renderer.shadowMap.enabled = enableShadow;
    this.sunLight.castShadow = enableShadow;
    if (enableShadow && preset.shadowMapSize > 0) {
      if (this.sunLight.shadow.mapSize.width !== preset.shadowMapSize) {
        this.sunLight.shadow.mapSize.set(preset.shadowMapSize, preset.shadowMapSize);
        this.sunLight.shadow.map?.dispose();
        this.sunLight.shadow.map = null;
      }
    }

    this.camera.far = preset.cameraFar;
    this.camera.updateProjectionMatrix();

    const pr = this.isSoftwareGl
      ? 1
      : Math.min(window.devicePixelRatio, preset.pixelRatioCap);
    this.renderer.setPixelRatio(pr);
    const w = this.container.clientWidth || window.innerWidth;
    const h = Math.max(1, this.container.clientHeight || window.innerHeight);
    this.postProcess.resize(w, h, pr);
  }

  public setCameraMode(mode: CameraMode): void {
    this.cameraMode = mode;
  }

  public cycleCameraMode(): CameraMode {
    const order: CameraMode[] = ['chase', 'hood', 'cockpit'];
    const idx = (order.indexOf(this.cameraMode) + 1) % order.length;
    this.cameraMode = order[idx];
    return this.cameraMode;
  }

  public setTouchControl(key: keyof ControlInputState, value: boolean | number): void {
    this.sound.unlock();
    if (key === 'steerAnalog') {
      this.touchInput.steerAnalog = value as number;
    } else {
      this.touchInput[key] = value as boolean;
    }
  }

  public clearTouchInput(): void {
    this.touchInput.throttle = false;
    this.touchInput.brake = false;
    this.touchInput.left = false;
    this.touchInput.right = false;
    this.touchInput.handbrake = false;
    this.touchInput.nitro = false;
    this.touchInput.steerAnalog = 0;
  }

  public setPaused(paused: boolean): void {
    this.paused = paused;
    if (paused) {
      this.sound.updateDriving(false, 0, false, 0, false, 1);
      this.keys.clear();
      this.clearTouchInput();
    } else {
      this.lastTimestamp = performance.now();
    }
  }

  private clearRaceEntities(): void {
    for (const rig of this.carRigs) {
      this.scene.remove(rig.root);
      rig.dispose();
    }
    this.carRigs = [];
    this.vehicles = [];
    this.aiBrains = [];
    this.particles?.clear();
    if (this.prevSettingsTime) {
      this.timeOfDayMode = this.prevSettingsTime;
      this.prevSettingsTime = null;
    }
    if (this.prevSettingsWeather) {
      this.weatherMode = this.prevSettingsWeather;
      this.prevSettingsWeather = null;
    }
  }

  private clearMenuHero(): void {
    if (this.menuHeroRig) {
      this.scene.remove(this.menuHeroRig.root);
      this.menuHeroRig.dispose();
      this.menuHeroRig = null;
    }
  }

  private clearGarage(): void {
    if (this.garageCarRig) {
      this.garageGroup?.remove(this.garageCarRig.root);
      this.garageCarRig.dispose();
      this.garageCarRig = null;
    }
    if (this.garageGroup) {
      this.scene.remove(this.garageGroup);
      this.garageGroup.traverse((obj) => {
        if (obj instanceof THREE.Mesh) {
          obj.geometry.dispose();
          if (Array.isArray(obj.material)) obj.material.forEach((m) => m.dispose());
          else obj.material.dispose();
        }
      });
      this.garageGroup = null;
    }
    this.garageCarId = '';
  }

  private loadTrackEnvironment(trackDef: TrackDefinition): void {
    if (this.currentTrackId === trackDef.id && this.currentTrack) return;

    if (this.currentTrack) {
      this.scene.remove(this.currentTrack.group);
      this.currentTrack.dispose();
      this.currentTrack = null;
    }
    if (this.skyDome) {
      this.scene.remove(this.skyDome);
      this.skyDome.geometry.dispose();
      (this.skyDome.material as THREE.Material).dispose();
      this.skyDome = null;
    }
    if (this.particles) {
      this.scene.remove(this.particles.mesh);
      this.particles.dispose();
      this.particles = null;
    }
    if (this.textures) {
      this.textures.dispose();
      this.textures = null;
    }

    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();
    const isMobileHint =
      this.isSoftwareGl ||
      /Android|iPhone|iPad|Mobile/i.test(navigator.userAgent);
    this.textures = createRoadTextures(trackDef.theme, maxAniso, isMobileHint);
    this.currentTrack = buildTrack(
      trackDef,
      this.textures,
      this.isSoftwareGl,
      this.reflections.uniforms
    );
    this.currentTrackId = trackDef.id;
    this.scene.add(this.currentTrack.group);

    this.skyDome = createSkyDome(trackDef.skyTop, trackDef.skyHorizon);
    this.scene.add(this.skyDome);

    this.particles = new ParticlePool(this.textures.particleMap);
    this.scene.add(this.particles.mesh);

    this.scene.fog = new THREE.FogExp2(trackDef.fogColor, trackDef.fogDensity);
    this.scene.background = new THREE.Color(trackDef.fogColor);

    this.currentTrackDef = trackDef;
    _cDayTop.set(trackDef.skyTop);
    _cDayHorizon.set(trackDef.skyHorizon);
    _cDayFog.set(trackDef.fogColor);
    _cDaySun.set(trackDef.sunColor);
    _cDayHemiSky.set(trackDef.hemiSky);
    _cDayHemiGnd.set(trackDef.hemiGround);

    this.hemiLight.color.set(trackDef.hemiSky);
    this.hemiLight.groundColor.set(trackDef.hemiGround);
    this.sunLight.color.set(trackDef.sunColor);
    this.sunLight.intensity = trackDef.sunIntensity;
    this.sunLight.position.set(...trackDef.sunPosition);

    this.applyEnvironmentLighting(0, false);
    this.callbacks.onTrackMinimap(this.currentTrack.minimapPoints, this.currentTrack.minimapBounds);
  }

  private applyEnvironmentLighting(dt: number, inTunnel: boolean): void {
    if (!this.currentTrackDef) return;
    let targetNight = 0.0;
    if (this.timeOfDayMode === 'night') targetNight = 1.0;
    else if (this.timeOfDayMode === 'dusk') targetNight = 0.56;
    else if (this.timeOfDayMode === 'auto') {
      // Smooth continuous dynamic day -> golden sunset -> night cycle (~140s full arc)
      targetNight = 0.5 - 0.5 * Math.cos(this.elapsedTime * 0.045);
    }

    const targetTunnel = inTunnel ? 1.0 : 0.0;
    let targetRain = 0.0;
    let targetStorm = 0.0;
    let targetFog = 0.0;
    let cond: 'clear' | 'rain' | 'storm' | 'fog' = 'clear';

    if (this.weatherMode === 'rain') {
      targetRain = 1.0;
      cond = 'rain';
    } else if (this.weatherMode === 'storm') {
      targetRain = 1.0;
      targetStorm = 1.0;
      cond = 'storm';
    } else if (this.weatherMode === 'fog') {
      targetFog = 1.0;
      cond = 'fog';
    } else if (this.weatherMode === 'dynamic') {
      // Live weather cycle during gameplay: Clear -> Mountain Fog -> Rain -> Thunderstorm -> Clear
      const phase = (this.elapsedTime * 0.011) % 1.0;
      if (phase < 0.24) {
        cond = 'clear';
      } else if (phase < 0.44) {
        const k = THREE.MathUtils.smoothstep(phase, 0.24, 0.34);
        targetFog = k;
        cond = k > 0.35 ? 'fog' : 'clear';
      } else if (phase < 0.68) {
        const k = THREE.MathUtils.smoothstep(phase, 0.44, 0.54);
        targetFog = 1.0 - k * 0.65;
        targetRain = k;
        cond = k > 0.3 ? 'rain' : 'fog';
      } else if (phase < 0.88) {
        const k = THREE.MathUtils.smoothstep(phase, 0.68, 0.76);
        targetRain = 1.0;
        targetStorm = k;
        targetFog = 0.35;
        cond = k > 0.3 ? 'storm' : 'rain';
      } else {
        const k = 1.0 - THREE.MathUtils.smoothstep(phase, 0.88, 0.99);
        targetRain = k;
        targetStorm = k * 0.45;
        cond = k > 0.3 ? 'rain' : 'clear';
      }
    }
    this.activeWeatherCond = cond;

    if (dt > 0) {
      this.activeNightFactor = THREE.MathUtils.damp(this.activeNightFactor, targetNight, 1.8, dt);
      this.activeTunnelFactor = THREE.MathUtils.damp(this.activeTunnelFactor, targetTunnel, 5.5, dt);
      this.activeRainFactor = THREE.MathUtils.damp(this.activeRainFactor, targetRain, 1.4, dt);
      this.activeStormFactor = THREE.MathUtils.damp(this.activeStormFactor, targetStorm, 1.2, dt);
      this.activeFogFactor = THREE.MathUtils.damp(this.activeFogFactor, targetFog, 1.2, dt);
    } else {
      this.activeNightFactor = targetNight;
      this.activeTunnelFactor = targetTunnel;
      this.activeRainFactor = targetRain;
      this.activeStormFactor = targetStorm;
      this.activeFogFactor = targetFog;
    }

    const n = this.activeNightFactor;
    const t = this.activeTunnelFactor;
    const r = this.activeRainFactor;
    const s = this.activeStormFactor;
    const f = this.activeFogFactor;

    // Coupled physical road wetness (0 dry .. 0.30 fog .. 0.70 rain .. 1.0 heavy storm)
    const targetWet = Math.min(1.0, Math.max(f * 0.28, r * 0.70, s * 1.0));
    this.activeWetness = dt > 0
      ? THREE.MathUtils.damp(this.activeWetness, targetWet, targetWet > this.activeWetness ? 0.95 : 0.38, dt)
      : targetWet;
    this.reflections.uniforms.uWeatherWetness.value = this.activeWetness;

    // Periodic lightning flashes & thunder audio during thunderstorms
    if (s > 0.38 && this.sceneMode !== 'garage' && dt > 0) {
      this.lightningTimer -= dt;
      if (this.lightningTimer <= 0) {
        this.lightningFlash = 1.0;
        this.lightningTimer = 4.8 + Math.random() * 6.5;
        if (this.sceneMode === 'race') {
          this.sound.playThunder();
        }
      }
    }
    this.lightningFlash = dt > 0 ? Math.max(0, this.lightningFlash - dt * 3.4) : 0;
    const flash = this.lightningFlash * (0.65 + 0.35 * Math.sin(this.elapsedTime * 55));

    // 3-stop blend: Day -> Sunset/Dusk (0.56) -> Night (1.0)
    if (n <= 0.56) {
      const k = n / 0.56;
      _cSkyTop.copy(_cDayTop).lerp(_cDuskTop, k);
      _cSkyHorizon.copy(_cDayHorizon).lerp(_cDuskHorizon, k);
      _cFog.copy(_cDayFog).lerp(_cDuskFog, k);
      _cSun.copy(_cDaySun).lerp(_cDuskSun, k);
      _cHemiSky.copy(_cDayHemiSky).lerp(_cDuskTop, k * 0.5);
      _cHemiGnd.copy(_cDayHemiGnd).lerp(_cNightHemiGnd, k * 0.55);
      _cCloudActive.copy(_cCloudDay).lerp(_cCloudDusk, k);
      lerpProfile(COLOR_PROFILES.day, COLOR_PROFILES.sunset, k, _tempGrade);
    } else {
      const k = (n - 0.56) / 0.44;
      _cSkyTop.copy(_cDuskTop).lerp(_cNightTop, k);
      _cSkyHorizon.copy(_cDuskHorizon).lerp(_cNightHorizon, k);
      _cFog.copy(_cDuskFog).lerp(_cNightFog, k);
      _cSun.copy(_cDuskSun).lerp(_cNightSun, k);
      _cHemiSky.copy(_cDuskTop).lerp(_cNightHemiSky, k);
      _cHemiGnd.copy(_cNightHemiGnd);
      _cCloudActive.copy(_cCloudDusk).lerp(_cCloudNight, k);
      lerpProfile(COLOR_PROFILES.sunset, COLOR_PROFILES.night, k, _tempGrade);
    }

    // Blend Foggy Mountain Atmosphere
    if (f > 0.01) {
      _cSkyTop.lerp(_cMistSkyTop, f * 0.65);
      _cSkyHorizon.lerp(_cMistSkyHorizon, f * 0.72);
      _cFog.lerp(_cMistFog, f * 0.78 * (1 - n * 0.55));
      lerpProfile(_tempGrade, COLOR_PROFILES.fog, f * 0.75, _tempGrade);
    }

    // Blend Rain weather mood
    if (r > 0.01) {
      _cSkyTop.lerp(_cRainSkyTop, r * 0.72);
      _cSkyHorizon.lerp(_cRainSkyHorizon, r * 0.68);
      _cFog.lerp(_cRainFog, r * 0.58);
      lerpProfile(_tempGrade, COLOR_PROFILES.rain, r * 0.78, _tempGrade);
    }

    // Blend Heavy Thunderstorm mood
    if (s > 0.01) {
      _cSkyTop.lerp(_cStormSkyTop, s * 0.85);
      _cSkyHorizon.lerp(_cStormSkyHorizon, s * 0.82);
      _cFog.lerp(_cStormFog, s * 0.72);
      lerpProfile(_tempGrade, COLOR_PROFILES.storm, s * 0.88, _activeGrade);
    } else {
      lerpProfile(_tempGrade, _tempGrade, 0, _activeGrade);
    }

    // Real-time orbiting sun direction (high noon -> low golden western sun -> below horizon)
    const sunElev = THREE.MathUtils.lerp(0.84, -0.18, n);
    const sunAzim = THREE.MathUtils.lerp(0.65, 2.35, n);
    _sunDir.set(
      Math.cos(sunAzim) * Math.cos(sunElev),
      Math.sin(sunElev),
      Math.sin(sunAzim) * Math.cos(sunElev)
    ).normalize();

    this.sunLight.color.copy(_cSun);
    this.sunLight.intensity =
      THREE.MathUtils.lerp(this.currentTrackDef.sunIntensity, 0.92, n) *
        (1 - t * 0.55) *
        (1 - r * 0.36) *
        (1 - s * 0.45) *
        (1 - f * 0.32) +
      flash * 2.8;
    this.hemiLight.color.copy(_cHemiSky);
    this.hemiLight.groundColor.copy(_cHemiGnd);
    this.hemiLight.intensity =
      THREE.MathUtils.lerp(1.08, 0.58, n) + r * 0.1 - s * 0.14 + f * 0.22 + flash * 1.1;
    this.rimLight.intensity = THREE.MathUtils.lerp(0.72, 0.45, n) + flash * 0.9;

    if (this.scene.fog instanceof THREE.FogExp2) {
      this.scene.fog.color.copy(_cFog);
      this.scene.fog.density =
        this.currentTrackDef.fogDensity *
        (1 + n * 0.22 + t * 0.55 + r * 0.62 + s * 0.55 + f * 2.35);
    }
    if (this.scene.background instanceof THREE.Color) {
      this.scene.background.copy(_cFog);
    }

    // Update dynamic Skybox Shader (sun disc, drifting clouds, moon/stars, lightning)
    if (this.skyDome && this.skyDome.material instanceof THREE.ShaderMaterial) {
      const u = this.skyDome.material.uniforms;
      u.topColor.value.copy(_cSkyTop);
      u.horizonColor.value.copy(_cSkyHorizon);
      u.bottomColor.value.copy(_cFog).multiplyScalar(0.6);
      u.uTime.value = this.elapsedTime;
      u.uSunDir.value.copy(_sunDir);
      u.uSunColor.value.copy(_cSun);
      u.uSunStrength.value = Math.max(0, 1.0 - THREE.MathUtils.smoothstep(n, 0.62, 0.92));
      u.uStarStrength.value =
        THREE.MathUtils.smoothstep(n, 0.45, 0.92) * (1 - r * 0.85) * (1 - f * 0.65);
      u.uCloudCover.value = THREE.MathUtils.clamp(0.32 + f * 0.28 + r * 0.42 + s * 0.24, 0, 1);
      u.uCloudDarkness.value = THREE.MathUtils.clamp(r * 0.58 + s * 0.36 + f * 0.14 + n * 0.22, 0, 1);
      u.uCloudTint.value.copy(_cCloudActive);
      u.uLightning.value = flash;
    }

    // Cinematic ACES exposure & colour-grading profile update
    this.renderer.toneMappingExposure =
      THREE.MathUtils.lerp(1.06, 1.28, n) + t * 0.08 - r * 0.04 - s * 0.08 + f * 0.04 + flash * 0.22;
    this.postProcess.updateColorGrading(_activeGrade, this.elapsedTime);

    // Activate streetlights, tunnel lights & car headlights in night, tunnels, storms, or fog
    const litBoost = Math.max(n, r * 0.68, s * 0.92, f * 0.62);
    this.currentTrack?.updateEmissiveLighting(litBoost, t, this.elapsedTime);

    // Responsive HDR bloom strength (subtle glow around lamps in fog/rain/storm)
    const playerNitro = this.getPlayerVehicle()?.nitroActive ? 0.1 : 0.0;
    const bloomStrength =
      THREE.MathUtils.lerp(0.26, 0.62, n) + t * 0.1 + r * 0.06 + s * 0.08 + f * 0.1 + playerNitro;
    this.postProcess.updateBloomParams(bloomStrength, 0.38, 1.08);

    // Animate mobile-friendly rain particle streaks (drawRange scales density cleanly!)
    const showRain = this.sceneMode !== 'garage' && r > 0.08 && t < 0.65;
    this.rainLines.visible = showRain;
    if (showRain) {
      const mat = this.rainLines.material as THREE.LineBasicMaterial;
      mat.opacity = (0.28 + s * 0.24) * r * (1 - t);
      const activeCount = Math.floor(
        THREE.MathUtils.lerp(this.rainMaxCount * 0.42, this.rainMaxCount, Math.max(r * 0.55, s))
      );
      this.rainLines.geometry.setDrawRange(0, activeCount * 2);
      this.rainLines.position.set(
        this.camera.position.x,
        this.camera.position.y - 10,
        this.camera.position.z
      );
      if (dt > 0) {
        const attr = this.rainLines.geometry.attributes.position as THREE.BufferAttribute;
        const arr = attr.array as Float32Array;
        const fall = (32 + s * 18) * dt;
        const wind = (0.14 + s * 0.34) * fall;
        const limit = activeCount * 6;
        for (let i = 0; i < limit; i += 6) {
          arr[i] -= wind * 0.08;
          arr[i + 3] -= wind * 0.08;
          arr[i + 1] -= fall;
          arr[i + 4] -= fall;
          if (arr[i + 1] < -2) {
            arr[i + 1] += 24;
            arr[i + 4] += 24;
          }
          if (arr[i] < -24) {
            arr[i] += 48;
            arr[i + 3] += 48;
          }
        }
        attr.needsUpdate = true;
      }
    }
  }

  private spawnMenuHeroCar(carId: string, color: string): void {
    this.clearMenuHero();
    if (!this.currentTrack || !this.textures) return;
    const car = getCarById(carId);
    const rig = buildCarRig(car, color, this.textures.contactShadowMap, this.textures.vehiclePbr);
    rig.setDirtLevel(0.02); // showroom clean on title screen
    const s = this.currentTrack.samples[0];
    rig.root.position.set(s.position.x, s.position.y, s.position.z);
    rig.root.rotation.y = Math.atan2(s.tangent.x, s.tangent.z);
    this.scene.add(rig.root);
    this.menuHeroRig = rig;
  }

  public showMenu(
    carId: string,
    carColor: string,
    trackId = 'alpine-pass',
    rimColor?: string,
    caliperColor?: string
  ): void {
    this.sceneMode = 'menu';
    this.paused = false;
    this.sound.updateDriving(false, 0, false, 0, false, 1);
    this.clearRaceEntities();
    this.clearGarage();
    this.loadTrackEnvironment(getTrackById(trackId));
    if (this.currentTrack) this.currentTrack.group.visible = true;
    this.spawnMenuHeroCar(carId, carColor);
    if (this.menuHeroRig) {
      if (rimColor) this.menuHeroRig.setRimColor(rimColor);
      if (caliperColor) this.menuHeroRig.setCaliperColor(caliperColor);
    }
  }

  public showGarage(carId: string, carColor: string, rimColor?: string, caliperColor?: string): void {
    this.sceneMode = 'garage';
    this.paused = false;
    this.sound.updateDriving(false, 0, false, 0, false, 1);
    this.clearRaceEntities();
    this.clearMenuHero();
    if (this.currentTrack) this.currentTrack.group.visible = false;
    if (rimColor && this.garageCarRig) this.garageCarRig.setRimColor(rimColor);
    if (caliperColor && this.garageCarRig) this.garageCarRig.setCaliperColor(caliperColor);

    this.scene.background = new THREE.Color('#0c1018');
    this.scene.fog = new THREE.FogExp2('#0c1018', 0.022);
    this.hemiLight.color.set(0xdbeafe);
    this.hemiLight.groundColor.set(0x1f2937);
    this.sunLight.color.set(0xffffff);
    this.sunLight.intensity = 2.4;
    this.sunLight.position.set(12, 18, 12);
    this.sunLight.target.position.set(0, 0, 0);

    if (!this.garageGroup) {
      this.garageGroup = new THREE.Group();
      // Polished showroom turntable plinth
      const plinth = new THREE.Mesh(
        new THREE.CylinderGeometry(4.4, 4.7, 0.28, 48),
        new THREE.MeshStandardMaterial({
          color: 0x1a202c,
          metalness: 0.65,
          roughness: 0.24,
        })
      );
      plinth.position.y = -0.14;
      plinth.receiveShadow = true;
      this.garageGroup.add(plinth);

      // Subtle rim light ring around turntable edge
      const ring = new THREE.Mesh(
        new THREE.TorusGeometry(4.42, 0.04, 8, 64),
        new THREE.MeshBasicMaterial({ color: 0xef4444 })
      );
      ring.rotation.x = Math.PI / 2;
      ring.position.y = 0.01;
      this.garageGroup.add(ring);

      // Matte studio floor plane
      const floor = new THREE.Mesh(
        new THREE.CircleGeometry(38, 48),
        new THREE.MeshStandardMaterial({
          color: 0x11151f,
          roughness: 0.6,
          metalness: 0.25,
        })
      );
      floor.rotation.x = -Math.PI / 2;
      floor.position.y = -0.28;
      floor.receiveShadow = true;
      this.garageGroup.add(floor);

      this.scene.add(this.garageGroup);
    }

    this.setGarageCar(carId, carColor, rimColor, caliperColor);
  }

  public setGarageCar(carId: string, carColor: string, rimColor?: string, caliperColor?: string): void {
    if (!this.garageGroup || !this.textures) return;
    if (this.garageCarId === carId && this.garageCarRig) {
      this.garageCarRig.setPaintColor(carColor);
      if (rimColor) this.garageCarRig.setRimColor(rimColor);
      if (caliperColor) this.garageCarRig.setCaliperColor(caliperColor);
      return;
    }
    if (this.garageCarRig) {
      this.garageGroup.remove(this.garageCarRig.root);
      this.garageCarRig.dispose();
    }
    const car = getCarById(carId);
    const rig = buildCarRig(car, carColor, this.textures.contactShadowMap, this.textures.vehiclePbr);
    if (rimColor) rig.setRimColor(rimColor);
    if (caliperColor) rig.setCaliperColor(caliperColor);
    rig.setDirtLevel(0.0); // spotless inside garage showroom
    rig.root.position.set(0, 0, 0);
    this.garageGroup.add(rig.root);
    this.garageCarRig = rig;
    this.garageCarId = carId;
  }

  public startRace(config: RaceLaunchConfig): void {
    this.sceneMode = 'race';
    this.paused = false;
    this.activeConfig = config;
    this.clearMenuHero();
    this.clearGarage();
    this.clearRaceEntities();

    const trackDef = getTrackById(config.trackId);
    this.loadTrackEnvironment(trackDef);
    this.reflections.invalidateProbe();
    if (this.currentTrack) this.currentTrack.group.visible = true;

    const track = this.currentTrack!;
    const playerCar = getCarById(config.carId);
    const bs = playerCar.bodyStyle;
    this.activeCamYBoost =
      bs === 'truck6x6' ? 1.05 : bs === 'camper' ? 0.9 : bs === 'tactical' ? 0.65 : bs === 'suv' ? 0.56 : bs === 'gto' ? 0.14 : bs === 'fastback' ? 0.1 : 0;
    this.activeCamBackBoost =
      bs === 'truck6x6' || bs === 'camper' ? 2.6 : bs === 'tactical' ? 1.5 : bs === 'suv' ? 1.1 : bs === 'roadster' ? -0.7 : 0;
    const playerStats = getUpgradedCarStats(playerCar, config.upgrades);

    // Starting grid layout (2-column staggered just behind start/finish gantry)
    const count = 1 + Math.max(0, Math.min(5, config.opponentCount));
    const gridOrder: { isPlayer: boolean; name: string; carId: string; color: string; stats?: ReturnType<typeof getUpgradedCarStats>; aiIdx: number }[] = [];

    for (let i = 0; i < count - 1; i++) {
      const driver = AI_DRIVERS[i % AI_DRIVERS.length];
      gridOrder.push({
        isPlayer: false,
        name: driver.name,
        carId: driver.carId,
        color: driver.color,
        aiIdx: i,
      });
    }
    // Player starts P6 (or P1 if solo Time Trial / Drift)
    gridOrder.push({
      isPlayer: true,
      name: 'YOU',
      carId: playerCar.id,
      color: config.carColor,
      stats: playerStats,
      aiIdx: -1,
    });

    gridOrder.forEach((entry, slot) => {
      const row = Math.floor(slot / 2);
      const col = slot % 2 === 0 ? -1 : 1;
      const distBehind = 8 + row * 8.5;
      const sampleDist = (track.totalLength - distBehind) % track.totalLength;
      const s = track.getSampleAtDistance(sampleDist);
      const lat = col * 2.85;
      const sx = s.position.x + s.right.x * lat;
      const sy = s.position.y;
      const sz = s.position.z + s.right.z * lat;
      const heading = Math.atan2(s.tangent.x, s.tangent.z);

      const cDef = getCarById(entry.carId);
      const stats = entry.stats ?? getUpgradedCarStats(cDef, getDefaultUpgrades());
      const vState = createVehicleState(
        entry.isPlayer ? 'player' : `ai-${entry.aiIdx}`,
        entry.name,
        entry.color,
        entry.isPlayer,
        cDef.drivetrain,
        stats,
        cDef.enginePitch,
        cDef.width,
        cDef.length,
        sx,
        sy,
        sz,
        heading,
        track.samples.indexOf(s),
        s.t
      );

      const rig = buildCarRig(cDef, entry.color, this.textures!.contactShadowMap, this.textures!.vehiclePbr);
      if (entry.isPlayer) {
        if (config.rimColor) rig.setRimColor(config.rimColor);
        if (config.caliperColor) rig.setCaliperColor(config.caliperColor);
      }
      rig.setDirtLevel(0.08); // slight grid tire/road patina
      rig.root.position.set(sx, sy, sz);
      rig.root.rotation.y = heading;
      this.scene.add(rig.root);

      this.vehicles.push(vState);
      this.carRigs.push(rig);
      const driver = AI_DRIVERS[Math.max(0, entry.aiIdx) % AI_DRIVERS.length];
      this.aiBrains.push(
        entry.isPlayer ? null : createAiBrain(entry.aiIdx, config.difficulty, driver.personality)
      );
    });

    // Apply event-specific atmosphere overrides temporarily if set
    if (config.timeOfDayOverride) {
      this.prevSettingsTime = this.timeOfDayMode;
      this.timeOfDayMode = config.timeOfDayOverride;
    } else {
      this.prevSettingsTime = null;
    }
    if (config.weatherOverride) {
      this.prevSettingsWeather = this.weatherMode;
      this.weatherMode = config.weatherOverride;
    } else {
      this.prevSettingsWeather = null;
    }

    this.eliminatedIds.clear();
    this.eliminationTimer = config.mode === 'elimination' ? 24 : null;
    this.racePhase = 'countdown';
    this.countdownTimer = 3.1;
    this.lastCountdownInt = 4;
    this.raceTime = 0;
    this.finishDelayTimer = 0;
    this.finishEmitted = false;
    this.timeLimitSec = config.mode === 'drift' ? 110 : null;
    const modeTitle =
      config.mode === 'drift'
        ? 'DRIFT CHALLENGE'
        : config.mode === 'elimination'
        ? 'ELIMINATION'
        : config.mode === 'sprint'
        ? 'SPRINT DASH'
        : trackDef.name.toUpperCase();
    this.showBanner(modeTitle, 'info', 2.0);
    this.camShake = 0;
    this.hitstopTimer = 0;
    this.prevNitroDown = false;

    // Position chase camera cleanly behind player car on frame 0
    const p = this.getPlayerVehicle();
    if (p) {
      const fx = Math.sin(p.heading);
      const fz = Math.cos(p.heading);
      this.camPos.set(p.x - fx * 9.5, p.y + 4.1, p.z - fz * 9.5);
      this.camLook.set(p.x + fx * 10, p.y + 1.5, p.z + fz * 10);
      this.camera.position.copy(this.camPos);
      this.camera.lookAt(this.camLook);
    }

    this.emitHud();
  }

  public resetPlayerToTrack(): void {
    if (this.sceneMode !== 'race' || !this.currentTrack) return;
    const p = this.getPlayerVehicle();
    if (!p) return;
    const s = this.currentTrack.samples[p.sampleIndex];
    p.x = s.position.x;
    p.y = s.position.y;
    p.z = s.position.z;
    p.vx = 0;
    p.vz = 0;
    p.angularVel = 0;
    p.heading = Math.atan2(s.tangent.x, s.tangent.z);
    this.showBanner('RESET TO TRACK', 'info', 1.2);
  }

  private getPlayerVehicle(): VehicleState | undefined {
    return this.vehicles.find((v) => v.isPlayer);
  }

  private showBanner(text: string, tone: 'info' | 'accent' | 'warn', duration = 1.6): void {
    this.bannerText = text;
    this.bannerTone = tone;
    this.bannerTimer = duration;
  }

  private getPlayerControlInput(): ControlInputState {
    const k = this.keys;
    return {
      throttle: k.has('KeyW') || k.has('ArrowUp') || this.touchInput.throttle,
      brake: k.has('KeyS') || k.has('ArrowDown') || this.touchInput.brake,
      left: k.has('KeyA') || k.has('ArrowLeft') || this.touchInput.left,
      right: k.has('KeyD') || k.has('ArrowRight') || this.touchInput.right,
      handbrake: k.has('Space') || this.touchInput.handbrake,
      nitro: k.has('ShiftLeft') || k.has('ShiftRight') || this.touchInput.nitro,
      steerAnalog: this.touchInput.steerAnalog,
    };
  }

  private scheduleNextTick(): void {
    if (this.isSoftwareGl) {
      const gl = this.renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync ? gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0) : null;
      if (sync) {
        gl.flush();
        const poll = () => {
          const state = gl.getSyncParameter(sync, gl.SYNC_STATUS);
          if (state === gl.UNSIGNALED) {
            this.frameId = window.setTimeout(poll, 6);
          } else {
            gl.deleteSync(sync);
            this.frameId = window.setTimeout(() => this.tick(), 60);
          }
        };
        this.frameId = window.setTimeout(poll, 6);
      } else {
        this.frameId = window.setTimeout(() => this.tick(), 60);
      }
    } else {
      this.frameId = requestAnimationFrame(() => this.tick());
    }
  }

  private tick(): void {
    const now = performance.now();
    const rawDt = (now - this.lastTimestamp) / 1000;

    // Stable 30 FPS performance mode pacing on weaker mobile devices
    if (!this.isSoftwareGl && this.targetFps === 30 && rawDt < 0.031) {
      this.scheduleNextTick();
      return;
    }

    this.lastTimestamp = now;
    const dt = Math.min(Math.max(rawDt, 0.001), 0.05);
    this.elapsedTime += dt;

    // Adaptive resolution scaling on real GPUs to protect responsive gameplay
    if (!this.isSoftwareGl && this.sceneMode === 'race' && !this.paused) {
      const newScale = this.adaptiveScaler.recordFrame(rawDt, this.targetFps);
      if (newScale !== null) {
        const cap = QUALITY_PRESETS[this.activeQuality].pixelRatioCap;
        const targetPr = Math.max(0.65, Math.min(window.devicePixelRatio, cap) * newScale);
        this.renderer.setPixelRatio(targetPr);
        const w = this.container.clientWidth || window.innerWidth;
        const h = Math.max(1, this.container.clientHeight || window.innerHeight);
        this.postProcess.resize(w, h, targetPr);
      }
    }

    if (this.sceneMode === 'menu') {
      this.applyEnvironmentLighting(dt, false);
      this.updateMenuCamera(dt);
      this.currentTrack?.vegetation.update(this.camera.position, this.elapsedTime);
      const hero = this.menuHeroRig;
      if (hero && this.currentTrack) {
        hero.setLighting(this.activeNightFactor, 0);
        hero.setDashboard(0.28, false, this.activeNightFactor);
        this.headlampLight.intensity = 0;
        this.nitroLight.intensity = 0;
        this._hideProbeBuf.length = 1;
        this._hideProbeBuf[0] = hero.root;
        this.reflections.renderReflections(
          this.renderer,
          this.scene,
          this.camera,
          hero.root.position.y,
          hero.root.position,
          this._hideProbeBuf,
          this.currentTrack.reflectiveMeshes,
          this.elapsedTime,
          dt
        );
      }
    } else if (this.sceneMode === 'garage') {
      this.updateGarageCamera(dt);
      this.rainLines.visible = false;
      this.headlampLight.intensity = 0;
      this.nitroLight.intensity = 0;
      this.renderer.toneMappingExposure = 1.1;
      this.postProcess.updateBloomParams(0.32, 0.32, 1.18);
      this.postProcess.updateColorGrading(COLOR_PROFILES.day, this.elapsedTime);
      if (this.garageCarRig) {
        this.garageCarRig.setLighting(0.35, 0);
        this.garageCarRig.setDashboard(0.45, false, 0.8);
      }
      this.scene.environment = this.baseEnvironment;
    } else if (this.sceneMode === 'race') {
      if (!this.paused) {
        this.updateRace(dt);
      }
      const player = this.getPlayerVehicle();
      const inTunnel =
        player && this.currentTrack
          ? this.currentTrack.samples[player.sampleIndex % this.currentTrack.samples.length]?.feature === 'tunnel'
          : false;
      this.applyEnvironmentLighting(dt, inTunnel);
      this.currentTrack?.vegetation.update(this.camera.position, this.elapsedTime);
      let playerRigRoot: THREE.Object3D | null = null;
      for (let i = 0; i < this.vehicles.length; i++) {
        if (this.vehicles[i].isPlayer) {
          playerRigRoot = this.carRigs[i]?.root ?? null;
          break;
        }
      }
      if (player && this.currentTrack) {
        if (playerRigRoot) {
          this._hideProbeBuf.length = 1;
          this._hideProbeBuf[0] = playerRigRoot;
        } else {
          this._hideProbeBuf.length = 0;
        }
        this.reflections.renderReflections(
          this.renderer,
          this.scene,
          this.camera,
          player.y,
          _v1.set(player.x, player.y, player.z),
          this._hideProbeBuf,
          this.currentTrack.reflectiveMeshes,
          this.elapsedTime,
          dt
        );
      }
    }

    this.reflections.uniforms.uOutputSrgb.value = this.postProcess.isActive ? 0.0 : 1.0;
    this.postProcess.render(this.scene, this.camera);
    this.scheduleNextTick();
  }

  private updateMenuCamera(dt: number): void {
    if (!this.currentTrack || !this.menuHeroRig) return;
    const pos = this.menuHeroRig.root.position;
    const ang = this.elapsedTime * 0.22 + 0.5;
    _camDesired.set(
      pos.x + Math.sin(ang) * 9.8,
      pos.y + 3.2 + Math.sin(this.elapsedTime * 0.35) * 0.45,
      pos.z + Math.cos(ang) * 9.8
    );
    _lookDesired.set(pos.x, pos.y + 1.0, pos.z);
    this.camera.position.lerp(_camDesired, 1 - Math.exp(-3.5 * dt));
    this.camera.lookAt(_lookDesired);
    this.camera.fov = THREE.MathUtils.damp(this.camera.fov, 54, 4, dt);
    this.camera.updateProjectionMatrix();

    // Keep shadow camera tight around hero
    this.sunLight.target.position.copy(pos);
    this.sunLight.position.set(pos.x + 55, pos.y + 72, pos.z + 40);
  }

  private updateGarageCamera(dt: number): void {
    if (!this.garageDragging) {
      this.garageOrbitAngle += dt * 0.24;
    }
    const radius = 7.4;
    const cx = Math.sin(this.garageOrbitAngle) * radius;
    const cz = Math.cos(this.garageOrbitAngle) * radius;
    this.camera.position.lerp(_camDesired.set(cx, 2.35, cz), 1 - Math.exp(-6 * dt));
    this.camera.lookAt(0, 0.72, 0);
    this.camera.fov = THREE.MathUtils.damp(this.camera.fov, 46, 6, dt);
    this.camera.updateProjectionMatrix();
  }

  private updateRace(dt: number): void {
    if (!this.currentTrack || !this.activeConfig) return;

    // Brief micro hitstop on heavy vehicle impacts
    if (this.hitstopTimer > 0) {
      this.hitstopTimer -= dt;
      return;
    }

    if (this.bannerTimer > 0) {
      this.bannerTimer -= dt;
      if (this.bannerTimer <= 0) this.bannerText = null;
    }

    // Countdown Phase
    if (this.racePhase === 'countdown') {
      this.countdownTimer -= dt;
      const ceilVal = Math.max(0, Math.ceil(this.countdownTimer));
      if (ceilVal < this.lastCountdownInt && ceilVal <= 3) {
        this.lastCountdownInt = ceilVal;
        this.sound.playCountdown(ceilVal === 0);
        if (ceilVal === 0) {
          this.showBanner('GO!', 'accent', 0.9);
        }
      }
      if (this.countdownTimer <= 0) {
        this.racePhase = 'racing';
      }
    } else if (this.racePhase === 'racing') {
      this.raceTime += dt;
      if (this.eliminationTimer !== null) {
        this.eliminationTimer -= dt;
        if (this.eliminationTimer <= 0) {
          // Knock out last-place active racer!
          const active = this.vehicles
            .filter((veh) => !this.eliminatedIds.has(veh.id))
            .sort((a, b) => a.totalProgress - b.totalProgress);
          if (active.length > 1) {
            const victim = active[0];
            this.eliminatedIds.add(victim.id);
            victim.finished = true;
            victim.finishTime = this.raceTime;
            const victimIdx = this.vehicles.indexOf(victim);
            if (victimIdx >= 0 && this.carRigs[victimIdx]) {
              this.carRigs[victimIdx].root.visible = victim.isPlayer;
            }
            if (victim.isPlayer) {
              this.racePhase = 'finished';
              this.showBanner('ELIMINATED!', 'warn', 2.2);
              this.sound.playPenalty();
            } else {
              this.showBanner(`ELIMINATED: ${victim.name.toUpperCase()}`, 'warn', 1.8);
              this.sound.playLapChime(false);
              if (active.length === 2) {
                // Player or remaining survivor wins!
                const survivor = active[1];
                survivor.finished = true;
                survivor.finishTime = this.raceTime;
                this.racePhase = 'finished';
                this.showBanner(survivor.isPlayer ? 'VICTORY!' : 'FINISHED', 'accent', 2.2);
                this.sound.playLapChime(true);
              } else {
                this.eliminationTimer = 20;
              }
            }
          }
        }
      }
      if (this.timeLimitSec !== null) {
        const rem = this.timeLimitSec - this.raceTime;
        if (rem <= 0) {
          const p = this.getPlayerVehicle();
          if (p && !p.finished) {
            if (p.driftComboPoints > 0) {
              p.totalDriftScore += Math.round(p.driftComboPoints * p.driftMultiplier);
              p.driftComboPoints = 0;
            }
            p.finished = true;
            p.finishTime = this.raceTime;
            this.racePhase = 'finished';
            this.showBanner('TIME UP!', 'warn', 2.0);
            this.sound.playLapChime(true);
          }
        }
      }
    } else {
      this.finishDelayTimer += dt;
      if (this.finishDelayTimer > 1.35 && !this.finishEmitted) {
        this.finishEmitted = true;
        this.emitFinishResults();
      }
    }

    const canMove = this.racePhase === 'racing';
    const player = this.getPlayerVehicle()!;
    const playerInput = this.getPlayerControlInput();
    const nitroJustPressed = playerInput.nitro && !this.prevNitroDown;
    this.prevNitroDown = playerInput.nitro;

    // Step physics for all vehicles
    for (let i = 0; i < this.vehicles.length; i++) {
      const v = this.vehicles[i];
      const input = v.isPlayer
        ? playerInput
        : computeAiInput(v, this.aiBrains[i]!, this.vehicles, player, this.currentTrack, dt, canMove);

      const wallHit = stepVehiclePhysics(
        v,
        v.finished ? { throttle: false, brake: true, left: false, right: false, handbrake: false, nitro: false, steerAnalog: 0 } : input,
        this.currentTrack,
        dt,
        this.raceTime,
        this.activeConfig.laps,
        {
          steerSensitivity: this.steerSensitivity,
          canMove,
          tractionControl: v.isPlayer ? this.tractionControl : true,
          absEnabled: v.isPlayer ? this.absEnabled : true,
          wetFactor: this.activeWetness,
          nitroJustPressed: v.isPlayer ? nitroJustPressed : false,
          allVehicles: this.vehicles,
          onLapCross: (veh, isFinish) => {
            if (veh.isPlayer) {
              this.sound.playLapChime(isFinish);
              if (isFinish) {
                this.racePhase = 'finished';
                this.showBanner('FINISH!', 'accent', 2.2);
              } else if (veh.lap === this.activeConfig!.laps) {
                this.showBanner('FINAL LAP', 'warn', 1.9);
              } else {
                this.showBanner(`LAP ${veh.lap}`, 'info', 1.5);
              }
            }
          },
          onPerfectNitro: (veh) => {
            if (veh.isPlayer) {
              this.sound.playPerfectNitro();
              this.camShake = Math.max(this.camShake, 0.36);
              this.showBanner('PERFECT NITRO!', 'accent', 1.25);
            }
          },
          onShortcut: (veh) => {
            if (veh.isPlayer) {
              this.sound.playPenalty();
              this.showBanner('CORNER CUT PENALTY', 'warn', 1.6);
            }
          },
        }
      );

      if (wallHit) {
        this.particles?.emitBurstSparks(wallHit.x, wallHit.y, wallHit.z, wallHit.involvesPlayer ? 12 : 5);
        if (wallHit.involvesPlayer) {
          this.camShake = Math.max(this.camShake, wallHit.intensity * 0.48);
          this.sound.playCollision(wallHit.intensity);
          if (wallHit.comboLost) {
            this.showBanner('COMBO LOST', 'warn', 1.1);
          }
        }
      }
    }

    // Car-to-car collisions
    const carHits = resolveCarCollisions(this.vehicles);
    for (const h of carHits) {
      this.particles?.emitBurstSparks(h.x, h.y, h.z, h.involvesPlayer ? 14 : 6);
      if (h.involvesPlayer) {
        this.camShake = Math.max(this.camShake, h.intensity * 0.72);
        this.sound.playCollision(h.intensity);
        if (h.comboLost) {
          this.showBanner('COMBO LOST', 'warn', 1.1);
        }
        if (h.intensity > 0.65) {
          this.hitstopTimer = 0.032; // crisp impact feel
        }
      }
    }

    // Sync 3D Car Rigs & Emit Drift Smoke / Nitro Exhaust Particles
    for (let i = 0; i < this.vehicles.length; i++) {
      const v = this.vehicles[i];
      const rig = this.carRigs[i];
      rig.root.position.set(v.x, v.y, v.z);
      rig.root.rotation.y = v.heading;

      // Suspension pitch, roll, heave
      rig.bodyGroup.rotation.x = v.pitch;
      rig.bodyGroup.rotation.z = v.roll;
      rig.bodyGroup.position.y = v.heave;

      // Wheels steer & spin
      rig.wheelPivots[0].rotation.y = v.steerAngle;
      rig.wheelPivots[1].rotation.y = v.steerAngle;
      for (const wm of rig.wheelMeshes) {
        wm.rotation.x = v.wheelSpin;
      }

      // Cockpit steering wheel
      rig.steeringWheel.rotation.z = -v.steerAngle * 2.6;

      rig.setBraking(v.braking || (this.racePhase === 'finished' && v.isPlayer));
      rig.setNitroVisual(v.nitroActive, this.elapsedTime);
      const headlightLevel = Math.max(
        this.activeNightFactor,
        this.activeStormFactor * 0.9,
        this.activeFogFactor * 0.7
      );
      rig.setLighting(headlightLevel, this.activeTunnelFactor);
      if (v.isPlayer) {
        rig.setDashboard(v.rpmRatio, v.nitroActive, headlightLevel);
        const fx = Math.sin(v.heading);
        const fz = Math.cos(v.heading);
        const envDark = Math.max(headlightLevel, this.activeTunnelFactor);
        this.headlampLight.position.set(v.x + fx * 2.1, v.y + 0.85, v.z + fz * 2.1);
        this.headlampLight.target.position.set(v.x + fx * 22, v.y + 0.1, v.z + fz * 22);
        this.headlampLight.intensity = !this.isSoftwareGl && envDark > 0.12 ? envDark * 92 : 0;

        this.nitroLight.position.set(v.x - fx * 2.9, v.y + 0.55, v.z - fz * 2.9);
        this.nitroLight.intensity = !this.isSoftwareGl && v.nitroActive ? 26 + Math.sin(this.elapsedTime * 48) * 6 : 0;
      }

      // Progressive dirt & mud accumulation (faster when clipping gravel/off-road shoulders!)
      const dirtFactor = Math.min(
        0.86,
        0.08 + this.raceTime * 0.0042 + (v.offRoad && v.speedKmh > 25 ? 0.24 : 0) + (v.drifting ? 0.06 : 0)
      );
      rig.setDirtLevel(dirtFactor);

      // Emit particles for drifting tires, off-road dust, wet road spray & nitro exhaust
      if (this.particles && canMove) {
        const fx = Math.sin(v.heading);
        const fz = Math.cos(v.heading);
        const rx = Math.cos(v.heading);
        const rz = -Math.sin(v.heading);

        if ((v.drifting && Math.abs(v.forwardSpeed) > 10) || (v.offRoad && Math.abs(v.forwardSpeed) > 14)) {
          for (const side of [-0.82, 0.82]) {
            const px = v.x - fx * 1.45 + rx * side;
            const pz = v.z - fz * 1.45 + rz * side;
            const isDust = v.offRoad;
            this.particles.emit(
              px,
              v.y + 0.22,
              pz,
              (Math.random() - 0.5) * 1.8 - v.vx * 0.1,
              0.7 + Math.random() * 1.1,
              (Math.random() - 0.5) * 1.8 - v.vz * 0.1,
              isDust ? 0.62 : 0.88,
              isDust ? 0.52 : 0.89,
              isDust ? 0.42 : 0.92,
              0.9,
              2.6,
              0.52
            );
          }
        } else if (this.activeWetness > 0.35 && !v.offRoad && v.speedKmh > 95 && Math.random() < this.activeWetness * 0.6) {
          // Light rooster-tail puddle spray mist at speed on wet tarmac
          const side = Math.random() < 0.5 ? -0.82 : 0.82;
          this.particles.emit(
            v.x - fx * 1.55 + rx * side,
            v.y + 0.18,
            v.z - fz * 1.55 + rz * side,
            (Math.random() - 0.5) * 1.2 - v.vx * 0.12,
            0.5 + Math.random() * 0.9,
            (Math.random() - 0.5) * 1.2 - v.vz * 0.12,
            0.78,
            0.84,
            0.9,
            0.7,
            2.1,
            0.34
          );
        }

        if (v.nitroActive) {
          this.particles.emit(
            v.x - fx * 2.55,
            v.y + 0.34,
            v.z - fz * 2.55,
            -fx * 6 + (Math.random() - 0.5),
            0.2,
            -fz * 6 + (Math.random() - 0.5),
            0.25,
            0.78,
            1.0,
            0.85,
            0.15,
            0.2
          );
        }
      }
    }

    this.particles?.update(dt);

    // Update Web Audio engine synth for player
    const driftAudio = player.drifting ? THREE.MathUtils.clamp(player.driftAngle * 1.6, 0, 1) : 0;
    this.sound.updateDriving(
      this.racePhase === 'racing' || this.racePhase === 'countdown',
      player.rpmRatio,
      playerInput.throttle,
      driftAudio,
      player.nitroActive,
      player.enginePitch
    );

    // Keep tight directional shadow frustum centered around player
    this.sunLight.target.position.set(player.x, player.y, player.z);
    this.sunLight.position.set(
      player.x + 62,
      player.y + 84,
      player.z + 45
    );

    // Update camera (Chase / Hood / Cockpit)
    this.updateRaceCamera(player, dt);

    // Throttled HUD updates scaled by active graphics tier
    this.hudEmitAccum += dt;
    if (this.hudEmitAccum >= this.hudIntervalSec) {
      this.hudEmitAccum = 0;
      this.emitHud();
    }
  }

  private updateRaceCamera(p: VehicleState, dt: number): void {
    const fx = Math.sin(p.heading);
    const fz = Math.cos(p.heading);
    const rx = Math.cos(p.heading);
    const rz = -Math.sin(p.heading);

    this.camShake = Math.max(0, this.camShake - dt * 2.4);
    const shakeX = (Math.random() - 0.5) * this.camShake;
    const shakeY = (Math.random() - 0.5) * this.camShake * 0.7;

    const suvBoost = this.activeCamYBoost;
    const extraBack = this.activeCamBackBoost;

    if (this.cameraMode === 'chase') {
      const speedFrac = THREE.MathUtils.clamp(p.speedKmh / 290, 0, 1);
      const backDist = 8.4 + extraBack + speedFrac * 1.6 + (p.nitroActive ? 1.15 : 0);
      const upHeight = 3.55 + suvBoost * 0.95 + speedFrac * 0.3;
      const driftSwing = THREE.MathUtils.clamp(p.lateralSpeed * 0.14, -2.2, 2.2);

      _camDesired.set(
        p.x - fx * backDist + rx * driftSwing,
        p.y + upHeight,
        p.z - fz * backDist + rz * driftSwing
      );
      _lookDesired.set(p.x + fx * 11, p.y + 1.35 + suvBoost * 0.65, p.z + fz * 11);

      this.camPos.lerp(_camDesired, 1 - Math.exp(-8.5 * dt));
      this.camLook.lerp(_lookDesired, 1 - Math.exp(-12 * dt));
      this.camera.position.set(
        this.camPos.x + shakeX,
        this.camPos.y + shakeY,
        this.camPos.z
      );
      this.camera.lookAt(this.camLook);

      const targetFov =
        60 +
        speedFrac * 14 +
        (p.perfectNitroTimer > 0 ? 15 : p.nitroActive ? 11 : 0) +
        (p.drafting ? 3.5 * p.draftIntensity : 0);
      this.camera.fov = THREE.MathUtils.damp(this.camera.fov, targetFov, 7, dt);
      this.camera.updateProjectionMatrix();
    } else if (this.cameraMode === 'hood') {
      _v1.set(p.x + fx * 0.95, p.y + 1.24 + suvBoost + p.heave * 0.5, p.z + fz * 0.95);
      _v2.set(p.x + fx * 28, p.y + 1.05 + suvBoost * 0.65, p.z + fz * 28);
      this.camera.position.set(_v1.x + shakeX * 0.35, _v1.y + shakeY * 0.35, _v1.z);
      this.camera.lookAt(_v2);
      const targetFov = 66 + THREE.MathUtils.clamp(p.speedKmh / 280, 0, 1) * 14 + (p.nitroActive ? 10 : 0);
      this.camera.fov = THREE.MathUtils.damp(this.camera.fov, targetFov, 8, dt);
      this.camera.updateProjectionMatrix();
    } else {
      // Cockpit view (seated behind steering wheel looking through windshield)
      _v1.set(
        p.x - rx * (suvBoost > 0.3 ? 0.4 : 0.32) - fx * 0.05,
        p.y + 1.08 + suvBoost + p.heave * 0.4,
        p.z - rz * (suvBoost > 0.3 ? 0.4 : 0.32) - fz * 0.05
      );
      _v2.set(
        p.x - rx * 0.12 + fx * 26,
        p.y + 0.98 + suvBoost * 0.85 + p.pitch * 4,
        p.z - rz * 0.12 + fz * 26
      );
      this.camera.position.set(_v1.x + shakeX * 0.25, _v1.y + shakeY * 0.25, _v1.z);
      this.camera.lookAt(_v2);
      const targetFov = 70 + (p.nitroActive ? 8 : 0);
      this.camera.fov = THREE.MathUtils.damp(this.camera.fov, targetFov, 8, dt);
      this.camera.updateProjectionMatrix();
    }
  }

  private buildStandings(): RacerHudEntry[] {
    const sorted = [...this.vehicles].sort((a, b) => {
      if (a.finished && b.finished) return a.finishTime - b.finishTime;
      if (a.finished) return -1;
      if (b.finished) return 1;
      return b.totalProgress - a.totalProgress;
    });
    const leaderProg = sorted[0]?.totalProgress ?? 0;
    const totalLen = this.currentTrack?.totalLength ?? 2000;

    return sorted.map((v, idx) => ({
      id: v.id,
      name: v.name,
      color: v.color,
      isPlayer: v.isPlayer,
      position: idx + 1,
      lap: v.lap,
      progress: v.totalProgress,
      x: v.x,
      z: v.z,
      heading: v.heading,
      finished: v.finished,
      finishTime: v.finishTime,
      bestLap: v.bestLapTime ?? 0,
      gapSec: idx === 0 ? 0 : Math.max(0.1, ((leaderProg - v.totalProgress) * totalLen) / 48),
    }));
  }

  private emitHud(): void {
    const p = this.getPlayerVehicle();
    if (!p || !this.activeConfig || !this.currentTrack) return;
    const standings = this.buildStandings();
    const myEntry = standings.find((s) => s.isPlayer);

    this.callbacks.onHudUpdate({
      phase: this.racePhase,
      countdownValue: Math.max(0, Math.ceil(this.countdownTimer)),
      speedKmh: p.speedKmh,
      maxSpeedKmh: p.stats.topSpeed,
      rpmRatio: p.rpmRatio,
      gear: p.gear,
      nitro: Math.round(p.nitro),
      nitroActive: p.nitroActive,
      perfectNitroWindow: p.perfectNitroWindow,
      perfectNitroActive: p.perfectNitroTimer > 0,
      drafting: p.drafting,
      draftIntensity: p.draftIntensity,
      drifting: p.drifting && p.driftComboPoints > 10,
      driftPhase: p.driftPhase,
      driftAngleDeg: p.driftAngleDeg,
      driftPoints: Math.round(p.driftComboPoints),
      driftMultiplier: p.driftMultiplier,
      totalDriftScore: p.totalDriftScore,
      nitroUsedTime: p.nitroUsedTime,
      tcsActive: p.tcsActive,
      absActive: p.absActive,
      tractionControl: this.tractionControl,
      absEnabled: this.absEnabled,
      drivetrain: p.drivetrain,
      shortcutWarning: p.shortcutWarning,
      collisionPenaltyActive: p.collisionPenaltyTimer > 0,
      lap: Math.min(this.activeConfig.laps, p.lap),
      totalLaps: this.activeConfig.laps,
      position: myEntry?.position ?? 1,
      totalRacers: standings.length,
      raceTime: this.raceTime,
      currentLapTime: Math.max(0, this.raceTime - p.lapStartTime),
      bestLapTime: p.bestLapTime,
      timeRemaining:
        this.timeLimitSec !== null ? Math.max(0, this.timeLimitSec - this.raceTime) : null,
      eliminationTimer:
        this.eliminationTimer !== null ? Math.max(0, this.eliminationTimer) : null,
      remainingRacers: Math.max(1, this.vehicles.length - this.eliminatedIds.size),
      wrongWay: p.wrongWay,
      offRoad: p.offRoad,
      weatherCondition: this.activeWeatherCond,
      roadWetness: this.activeWetness,
      bannerText: this.bannerText,
      bannerTone: this.bannerTone,
      cameraMode: this.cameraMode,
      racers: standings,
      playerMinimap: { x: p.x, z: p.z, heading: p.heading },
      checkpointIndex: p.checkpointIndex,
      totalCheckpoints: this.currentTrack.checkpointTs.length,
      targetTimeSec: this.currentTrack.definition.targetTimeSec,
      driftTarget: this.currentTrack.definition.driftTarget,
      mode: this.activeConfig.mode,
    });
  }

  private emitFinishResults(): void {
    const p = this.getPlayerVehicle();
    if (!p) return;
    const standings = this.buildStandings();
    const myEntry = standings.find((s) => s.isPlayer);
    this.callbacks.onRaceFinish({
      standings,
      raceTime: p.finishTime || this.raceTime,
      bestLap: p.bestLapTime,
      driftScore: p.totalDriftScore,
      nitroUsedTime: p.nitroUsedTime,
      position: myEntry?.position ?? 1,
      totalRacers: standings.length,
    });
  }

  public dispose(): void {
    cancelAnimationFrame(this.frameId);
    window.clearTimeout(this.frameId);
    window.removeEventListener('resize', this.handleResize);
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
    window.removeEventListener('blur', this.handleBlur);
    window.removeEventListener('pointermove', this.handlePointerMove);
    window.removeEventListener('pointerup', this.handlePointerUp);
    this.renderer.domElement.removeEventListener('pointerdown', this.handlePointerDown);
    this.renderer.domElement.removeEventListener('webglcontextlost', this.handleContextLost);

    this.clearRaceEntities();
    this.clearMenuHero();
    this.clearGarage();
    this.currentTrack?.dispose();
    this.particles?.dispose();
    this.textures?.dispose();
    this.postProcess.dispose();
    this.reflections.dispose();
    this.baseEnvironment.dispose();
    this.rainLines.geometry.dispose();
    (this.rainLines.material as THREE.Material).dispose();
    if (this.skyDome) {
      this.skyDome.geometry.dispose();
      (this.skyDome.material as THREE.Material).dispose();
    }
    this.sound.dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
