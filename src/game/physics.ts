import * as THREE from 'three';
import { CarStats, ControlInputState, Drivetrain } from './types';
import { BuiltTrack, TrackProjection } from './trackBuilder';

export type DriftPhase = 'none' | 'initiating' | 'drifting' | 'recovering';

export interface VehicleState {
  id: string;
  name: string;
  color: string;
  isPlayer: boolean;
  drivetrain: Drivetrain;
  stats: CarStats;
  enginePitch: number;
  width: number;
  length: number;

  // World kinematics
  x: number;
  y: number;
  z: number;
  vx: number;
  vz: number;
  heading: number;       // radians, 0 = +Z, +PI/2 = +X
  angularVel: number;
  steerAngle: number;
  wheelSpin: number;

  // Suspension & dynamic weight transfer
  pitch: number;
  pitchVel: number;
  roll: number;
  rollVel: number;
  heave: number;
  heaveVel: number;
  frontLoadRatio: number; // dynamic front axle normal load fraction
  rearLoadRatio: number;
  prevForwardSpeed: number;
  prevLateralSpeed: number;
  longAccel: number;
  latAccel: number;

  // Drivetrain, grip & arcade systems
  forwardSpeed: number;  // m/s
  lateralSpeed: number;  // m/s
  speedKmh: number;
  rpmRatio: number;      // 0..1
  gear: number;          // -1 reverse, 1..6
  nitro: number;         // 0..100
  nitroActive: boolean;
  nitroHoldTime: number;
  perfectNitroWindow: boolean;
  perfectNitroTimer: number;
  perfectNitroUsedThisBurn: boolean;
  nitroUsedTime: number;

  // Slipstream / drafting
  drafting: boolean;
  draftIntensity: number; // 0..1

  // Drift state machine & scoring
  drifting: boolean;
  driftPhase: DriftPhase;
  driftAngle: number;     // radians signed abs
  driftAngleDeg: number;  // degrees for HUD
  driftComboPoints: number;
  driftMultiplier: number;
  driftHoldTimer: number;
  driftBankCooldown: number;
  driftRecoverTimer: number;
  totalDriftScore: number;

  // Active assists feedback
  braking: boolean;
  tcsActive: boolean;
  absActive: boolean;
  offRoad: boolean;
  wrongWay: boolean;
  shortcutWarning: boolean;
  shortcutTimer: number;
  collisionPenaltyTimer: number;

  // Track progression
  sampleIndex: number;
  splineT: number;
  lastSplineT: number;
  lap: number;
  checkpointIndex: number;
  maxProgress: number;
  totalProgress: number;
  lapStartTime: number;
  bestLapTime: number | null;
  finished: boolean;
  finishTime: number;

  // Collision flags per tick
  wallHitIntensity: number;
  lastRoadY: number;
  projection: TrackProjection | null;
}

export interface CollisionEvent {
  x: number;
  y: number;
  z: number;
  intensity: number;
  involvesPlayer: boolean;
  comboLost?: boolean;
}

export interface PhysicsStepOptions {
  steerSensitivity: number;
  canMove: boolean;
  tractionControl: boolean;
  absEnabled: boolean;
  wetFactor: number;          // 0 (dry) .. 1 (heavy rain)
  nitroJustPressed: boolean;  // edge trigger for Perfect Nitro timing
  allVehicles: VehicleState[];
  onLapCross?: (vehicle: VehicleState, isFinish: boolean) => void;
  onPerfectNitro?: (vehicle: VehicleState) => void;
  onShortcut?: (vehicle: VehicleState) => void;
  onDraftStart?: (vehicle: VehicleState) => void;
}

const GEAR_SPEED_RATIOS = [0, 0.19, 0.35, 0.52, 0.70, 0.87, 1.04];
const GRAVITY = 9.81;
const AIR_DENSITY = 1.225;

// Pacejka-inspired smooth tire lateral curve (normalized 0..1 peak around ~14° slip)
function pacejkaLateral(slipRad: number, stiffness: number): number {
  const absS = Math.abs(slipRad);
  // Sin(C * atan(B * s)) simplified for stable arcade feel
  const shape = 1.38;
  const val = Math.sin(shape * Math.atan(stiffness * absS));
  return Math.sign(slipRad) * val;
}

export function createVehicleState(
  id: string,
  name: string,
  color: string,
  isPlayer: boolean,
  drivetrain: Drivetrain,
  stats: CarStats,
  enginePitch: number,
  width: number,
  length: number,
  spawnX: number,
  spawnY: number,
  spawnZ: number,
  heading: number,
  sampleIndex: number,
  splineT: number
): VehicleState {
  return {
    id,
    name,
    color,
    isPlayer,
    drivetrain,
    stats,
    enginePitch,
    width,
    length,
    x: spawnX,
    y: spawnY,
    z: spawnZ,
    vx: 0,
    vz: 0,
    heading,
    angularVel: 0,
    steerAngle: 0,
    wheelSpin: 0,
    pitch: 0,
    pitchVel: 0,
    roll: 0,
    rollVel: 0,
    heave: 0,
    heaveVel: 0,
    frontLoadRatio: stats.weightDistFront,
    rearLoadRatio: 1 - stats.weightDistFront,
    prevForwardSpeed: 0,
    prevLateralSpeed: 0,
    longAccel: 0,
    latAccel: 0,
    forwardSpeed: 0,
    lateralSpeed: 0,
    speedKmh: 0,
    rpmRatio: 0.14,
    gear: 1,
    nitro: 55,
    nitroActive: false,
    nitroHoldTime: 0,
    perfectNitroWindow: false,
    perfectNitroTimer: 0,
    perfectNitroUsedThisBurn: false,
    nitroUsedTime: 0,
    drafting: false,
    draftIntensity: 0,
    drifting: false,
    driftPhase: 'none',
    driftAngle: 0,
    driftAngleDeg: 0,
    driftComboPoints: 0,
    driftMultiplier: 1,
    driftHoldTimer: 0,
    driftBankCooldown: 0,
    driftRecoverTimer: 0,
    totalDriftScore: 0,
    braking: false,
    tcsActive: false,
    absActive: false,
    offRoad: false,
    wrongWay: false,
    shortcutWarning: false,
    shortcutTimer: 0,
    collisionPenaltyTimer: 0,
    sampleIndex,
    splineT,
    lastSplineT: splineT,
    lap: 1,
    checkpointIndex: 0,
    maxProgress: splineT > 0.5 ? splineT - 1 : splineT,
    totalProgress: splineT > 0.5 ? splineT - 1 : splineT,
    lapStartTime: 0,
    bestLapTime: null,
    finished: false,
    finishTime: 0,
    wallHitIntensity: 0,
    lastRoadY: spawnY,
    projection: null,
  };
}

export function stepVehiclePhysics(
  v: VehicleState,
  input: ControlInputState,
  track: BuiltTrack,
  dt: number,
  raceTime: number,
  totalLaps: number,
  opts: PhysicsStepOptions
): CollisionEvent | null {
  v.wallHitIntensity = 0;
  v.tcsActive = false;
  v.absActive = false;

  const canMove = opts.canMove;
  const wet = THREE.MathUtils.clamp(opts.wetFactor, 0, 1);

  const fwdX = Math.sin(v.heading);
  const fwdZ = Math.cos(v.heading);
  const rightX = Math.cos(v.heading);
  const rightZ = -Math.sin(v.heading);

  // Decompose world velocity into vehicle local frame
  let forwardSpd = v.vx * fwdX + v.vz * fwdZ;
  let lateralSpd = v.vx * rightX + v.vz * rightZ;
  const absSpeed = Math.abs(forwardSpd);

  // Timers
  if (v.collisionPenaltyTimer > 0) v.collisionPenaltyTimer = Math.max(0, v.collisionPenaltyTimer - dt);
  if (v.perfectNitroTimer > 0) v.perfectNitroTimer = Math.max(0, v.perfectNitroTimer - dt);
  if (v.driftRecoverTimer > 0) v.driftRecoverTimer = Math.max(0, v.driftRecoverTimer - dt);
  if (v.shortcutTimer > 0) {
    v.shortcutTimer = Math.max(0, v.shortcutTimer - dt);
    if (v.shortcutTimer <= 0) v.shortcutWarning = false;
  }

  // --- 1. Steering Response (Speed-sensitive + counter-steer assist + sensitivity) ---
  let rawSteer = input.steerAnalog;
  if (Math.abs(rawSteer) < 0.01) {
    rawSteer = (input.left ? 1 : 0) - (input.right ? 1 : 0);
  }
  const sens = v.isPlayer ? opts.steerSensitivity : 1.0;
  // Slightly tighter steering angle at very high speeds for poised control
  const highSpeedLockScale = 1.0 - THREE.MathUtils.clamp(absSpeed / 105, 0, 0.34);
  const maxSteerAngle = 0.56 * highSpeedLockScale;
  const steerAttack = Math.abs(rawSteer) > 0.01 ? 9.2 * sens : 12.8;
  const targetSteer = rawSteer * maxSteerAngle;
  v.steerAngle = THREE.MathUtils.damp(v.steerAngle, targetSteer, steerAttack, dt);

  // --- 2. Slipstream / Drafting Detection (Real aerodynamic wake physics) ---
  const wasDrafting = v.drafting;
  let bestDraft = 0;
  if (canMove && forwardSpd > 14 && !v.offRoad) {
    const others = opts.allVehicles;
    for (let i = 0; i < others.length; i++) {
      const other = others[i];
      if (other.id === v.id) continue;
      const dx = other.x - v.x;
      const dz = other.z - v.z;
      const along = dx * fwdX + dz * fwdZ;
      if (along < 4.2 || along > 30.0) continue;
      const side = Math.abs(dx * rightX + dz * rightZ);
      if (side > 2.85) continue;
      // Check leader is roughly going the same direction
      const headingDot = fwdX * Math.sin(other.heading) + fwdZ * Math.cos(other.heading);
      if (headingDot < 0.68) continue;
      const distFactor = 1.0 - Math.abs(along - 13.0) / 18.0;
      const sideFactor = 1.0 - side / 2.85;
      const strength = THREE.MathUtils.clamp(distFactor * sideFactor * 1.35, 0, 1);
      if (strength > bestDraft) bestDraft = strength;
    }
  }
  v.draftIntensity = THREE.MathUtils.damp(v.draftIntensity, bestDraft, 6.5, dt);
  v.drafting = v.draftIntensity > 0.18;
  if (v.drafting && !wasDrafting && v.isPlayer) {
    opts.onDraftStart?.(v);
  }

  // --- 3. Nitro & Perfect Nitro Timing Bonus ---
  const wantsNitro =
    canMove &&
    (input.nitro || v.perfectNitroTimer > 0) &&
    v.nitro > 1.2 &&
    (input.throttle || forwardSpd > 8 || v.perfectNitroTimer > 0);

  if (wantsNitro) {
    if (!v.nitroActive) {
      v.nitroHoldTime = 0;
      v.perfectNitroUsedThisBurn = false;
    }
    v.nitroActive = true;
    v.nitroHoldTime += dt;

    // Golden timing window: between 36%..66% tank OR 0.65s..1.45s into burn
    const inGaugeSweetSpot = v.nitro >= 34 && v.nitro <= 66;
    const inTimingSweetSpot = v.nitroHoldTime >= 0.6 && v.nitroHoldTime <= 1.55;
    v.perfectNitroWindow =
      !v.perfectNitroUsedThisBurn &&
      v.perfectNitroTimer <= 0 &&
      (inGaugeSweetSpot || inTimingSweetSpot);

    // Re-tapping Nitro during window triggers PERFECT NITRO overdrive!
    if (opts.nitroJustPressed && v.perfectNitroWindow) {
      v.perfectNitroTimer = 2.05;
      v.perfectNitroUsedThisBurn = true;
      v.perfectNitroWindow = false;
      v.nitro = Math.min(100, v.nitro + 8); // small timing refund!
      opts.onPerfectNitro?.(v);
    }

    const drainRate = v.perfectNitroTimer > 1.45 ? 11.5 : v.perfectNitroTimer > 0 ? 18.5 : 23.0;
    v.nitro = Math.max(0, v.nitro - drainRate * dt);
    v.nitroUsedTime += dt;
  } else {
    v.nitroActive = false;
    v.perfectNitroWindow = false;
    v.nitroHoldTime = 0;
    // Passive recovery + extra draft recharge
    const draftCharge = v.drafting ? 11.5 * v.draftIntensity : 0;
    v.nitro = Math.min(100, v.nitro + (canMove ? 1.8 + draftCharge : 0) * dt);
  }

  // --- 4. Surface Friction & Axle Normal Loads (Weight Transfer + Aero Downforce) ---
  const proj = v.projection;
  const halfRoad = track.definition.roadWidth / 2;
  v.offRoad = proj ? Math.abs(proj.lateralOffset) > halfRoad - 0.38 : false;

  // Surface mu: dry asphalt 1.0, wet asphalt ~0.82, off-road gravel/grass ~0.58
  const baseSurfaceMu = v.offRoad ? 0.58 : THREE.MathUtils.lerp(1.0, 0.82, wet);

  const mass = Math.max(950, v.stats.mass);
  const weightN = mass * GRAVITY;
  // Aero downforce grows quadratically with speed (gives track/hypercars real cornering edge!)
  const aeroDownforceN = v.stats.downforce * 1.15 * forwardSpd * forwardSpd;
  const totalNormalN = weightN + aeroDownforceN;

  // Longitudinal dynamic weight transfer (h_cg / wheelbase ≈ 0.19)
  const cgOverWb = 0.19;
  const dFzLong = mass * v.longAccel * cgOverWb;
  const frontNormalN = THREE.MathUtils.clamp(
    totalNormalN * v.stats.weightDistFront - dFzLong,
    totalNormalN * 0.2,
    totalNormalN * 0.8
  );
  const rearNormalN = totalNormalN - frontNormalN;
  v.frontLoadRatio = frontNormalN / totalNormalN;
  v.rearLoadRatio = rearNormalN / totalNormalN;

  // --- 5. Longitudinal Forces (Engine, Aero Drag, Slope Gravity, Braking, ABS, TCS) ---
  const perfectBonus = v.perfectNitroTimer > 0;
  const nitroSpeedMult = perfectBonus
    ? 1.32 + (v.stats.nitroPower - 70) * 0.0032
    : v.nitroActive
    ? 1.24 + (v.stats.nitroPower - 70) * 0.0028
    : 1.0;

  // Shortcut & heavy collision penalties temporarily cap motor authority
  const shortcutScale = v.shortcutWarning ? 0.72 : 1.0;
  const penaltyScale = v.collisionPenaltyTimer > 0 ? 0.62 : 1.0;

  const baseTopSpeedMs = v.stats.topSpeed / 3.6;
  const maxSpeedMs = baseTopSpeedMs * nitroSpeedMult * shortcutScale;

  // Drive force scaled by car acceleration stat & mass
  const engineForceBase = mass * (11.5 + (v.stats.acceleration / 100) * 15.8);
  const nitroForce = v.nitroActive
    ? mass * (perfectBonus ? 14.5 + (v.stats.nitroPower / 100) * 12.2 : 10.2 + (v.stats.nitroPower / 100) * 9.5)
    : 0;
  const draftForce = v.drafting ? mass * (5.6 * v.draftIntensity) : 0;

  // Braking force (scaled by braking stat & ABS modulation)
  const rawBrakeForce = mass * (18.5 + (v.stats.braking / 100) * 18.5);

  v.braking = canMove && input.brake && forwardSpd > 1.2;

  if (canMove) {
    let longForce = 0;

    // Speed-sensitive torque curve
    const speedRatio = THREE.MathUtils.clamp(forwardSpd / Math.max(10, maxSpeedMs), 0, 1.12);
    const torqueCurve = Math.max(0.18, 1.08 - speedRatio * 0.68);

    // Compute driven axle normal load (FWD vs RWD vs AWD real distinction!)
    const drivenLoadN =
      v.drivetrain === 'FWD'
        ? frontNormalN
        : v.drivetrain === 'RWD'
        ? rearNormalN
        : totalNormalN * 0.96;

    const maxTireDriveForce = drivenLoadN * baseSurfaceMu * 1.65;

    if (input.throttle) {
      let requestedForce = engineForceBase * torqueCurve * penaltyScale;
      // Drivetrain traction & TCS check
      if (requestedForce > maxTireDriveForce) {
        if (opts.tractionControl) {
          // TCS smoothly modulates power right at peak traction threshold
          requestedForce = maxTireDriveForce * 0.98;
          v.tcsActive = true;
        } else {
          // TCS OFF: wheelspin loses efficiency on launch/wet, but frees raw oversteer
          requestedForce = maxTireDriveForce * 0.84;
        }
      }
      longForce += requestedForce + nitroForce + draftForce;
    } else if (v.nitroActive) {
      longForce += engineForceBase * 0.36 + nitroForce + draftForce;
    } else if (v.drafting) {
      longForce += draftForce * 0.6;
    }

    // Braking / Reverse with ABS behavior
    let brakeLockFactor = 1.0;
    if (input.brake) {
      if (forwardSpd > 1.5) {
        const brakeLimit = totalNormalN * baseSurfaceMu * 1.62;
        if (rawBrakeForce > brakeLimit) {
          if (opts.absEnabled) {
            // ABS pulses near peak threshold so driver keeps full steering control
            longForce -= brakeLimit * 0.96;
            v.absActive = true;
          } else {
            // ABS OFF: tires lock up -> slightly longer stopping distance & reduced steer bite
            longForce -= brakeLimit * 0.78;
            brakeLockFactor = 0.62;
          }
        } else {
          longForce -= rawBrakeForce;
        }
      } else {
        // Reverse gear
        if (forwardSpd > -18) {
          longForce -= mass * 13.5;
        }
      }
    }

    // Handbrake slows rear wheels cleanly while shifting weight forward
    if (input.handbrake && absSpeed > 2) {
      longForce -= mass * (5.2 + absSpeed * 0.14);
    }

    // Aerodynamic drag (cut up to 38% while drafting in opponent slipstream!)
    const dragReduction = 1.0 - v.draftIntensity * 0.38;
    const effectiveCdA = v.stats.dragCoeff * 2.15 * dragReduction;
    const aeroDragForce = 0.5 * AIR_DENSITY * effectiveCdA * forwardSpd * absSpeed;
    longForce -= aeroDragForce;

    // Rolling resistance + off-road gravel drag
    const rollCoeff = v.offRoad ? 0.085 : 0.015;
    longForce -= Math.sign(forwardSpd) * totalNormalN * rollCoeff * THREE.MathUtils.clamp(absSpeed / 2.5, 0, 1);

    // Real road slope gravity component
    const slopeSin = proj ? THREE.MathUtils.clamp(proj.tangent.y, -0.35, 0.35) : 0;
    longForce -= mass * GRAVITY * slopeSin * 0.65;

    // Engine braking when coasting
    if (!input.throttle && !input.brake && !v.nitroActive && absSpeed > 0.5) {
      longForce -= Math.sign(forwardSpd) * mass * 2.6;
    }

    // Integrate longitudinal velocity via F = ma
    const aLong = longForce / mass;
    forwardSpd += aLong * dt;
    forwardSpd = THREE.MathUtils.clamp(forwardSpd, -18, maxSpeedMs);

    // --- 6. Tire Friction, Pacejka Lateral Grip & Multi-Stage Drift Physics ---
    const speedFactor = THREE.MathUtils.clamp(absSpeed / 10.5, 0, 1);
    const reverseSign = forwardSpd >= -0.2 ? 1 : -1;
    const handlingNorm = v.stats.handling / 100;
    const driftNorm = v.stats.driftControl / 100;

    // Drivetrain handling character
    // FWD: more front traction stability, less throttle oversteer
    // RWD: snappy tail-happy rotation under hard throttle or TCS off
    // AWD: laser-planted torque vectoring with high exit grip
    const rwdThrottleOversteer =
      v.drivetrain === 'RWD' && input.throttle && Math.abs(v.steerAngle) > 0.14
        ? (opts.tractionControl ? 1.07 : 1.24)
        : 1.0;
    const fwdUndersteer =
      v.drivetrain === 'FWD' && input.throttle && absSpeed > 18 && !input.handbrake
        ? 0.90
        : 1.0;
    const awdTurnIn = v.drivetrain === 'AWD' ? 1.08 : 1.0;

    const slipAngleRad = Math.atan2(Math.abs(lateralSpd), Math.max(4, absSpeed));
    const isHandbrakeInitiating = input.handbrake && absSpeed > 8 && Math.abs(v.steerAngle) > 0.04;
    const naturalBreakaway =
      absSpeed > 15 &&
      (slipAngleRad > 0.17 || (!opts.tractionControl && v.drivetrain === 'RWD' && absSpeed > 17 && Math.abs(v.steerAngle) > 0.24 && input.throttle));

    const prevDrifting = v.drifting;
    v.drifting = isHandbrakeInitiating || (naturalBreakaway && Math.abs(v.steerAngle) > 0.08);

    // Explicit drift state machine
    if (v.drifting) {
      if (!prevDrifting || isHandbrakeInitiating && slipAngleRad < 0.18) {
        v.driftPhase = 'initiating';
      } else {
        v.driftPhase = 'drifting';
      }
      v.driftRecoverTimer = 0.45;
    } else if (v.driftRecoverTimer > 0 && slipAngleRad > 0.06) {
      v.driftPhase = 'recovering';
    } else {
      v.driftPhase = 'none';
    }

    // Yaw rate response with weight transfer, ABS brake lock, and drift swing
    const turnGain =
      (1.52 + handlingNorm * 0.96) *
      (1.0 - THREE.MathUtils.clamp(absSpeed / 108, 0, 0.34)) *
      (0.86 + v.frontLoadRatio * 0.28) * // nose loads up on braking -> sharper turn-in!
      brakeLockFactor *
      rwdThrottleOversteer *
      fwdUndersteer *
      awdTurnIn *
      (v.offRoad ? 0.78 : 1.0);

    // Counter-steering detection softens wild spinouts
    const counterSteering =
      v.drifting &&
      Math.sign(v.steerAngle) !== 0 &&
      Math.sign(v.steerAngle) === -Math.sign(lateralSpd);

    const driftYawMult = isHandbrakeInitiating
      ? 1.52
      : v.drifting
      ? (counterSteering ? 0.92 : 1.18)
      : 1.0;

    const targetYawRate = v.steerAngle * turnGain * speedFactor * reverseSign * driftYawMult;
    const yawDamp = isHandbrakeInitiating ? 6.2 : v.driftPhase === 'recovering' ? 12.5 : 10.2;
    v.angularVel = THREE.MathUtils.damp(v.angularVel, targetYawRate, yawDamp, dt);
    v.heading += v.angularVel * dt;

    // Recompute basis after yaw update
    const nFwdX = Math.sin(v.heading);
    const nFwdZ = Math.cos(v.heading);
    const nRightX = Math.cos(v.heading);
    const nRightZ = -Math.sin(v.heading);

    // Transform previous velocity vector into rotated chassis frame (preserves tail momentum!)
    const prevWorldVx = fwdX * forwardSpd + rightX * lateralSpd;
    const prevWorldVz = fwdZ * forwardSpd + rightZ * lateralSpd;
    const newLocalFwd = prevWorldVx * nFwdX + prevWorldVz * nFwdZ;
    let newLocalLat = prevWorldVx * nRightX + prevWorldVz * nRightZ;

    // Pacejka-inspired lateral restoring force scaled by axle normal load & surface mu
    const downforceGripBonus = 1.0 + Math.min(0.45, aeroDownforceN / weightN);
    const rawSlipAngle = Math.atan2(newLocalLat, Math.max(4.5, Math.abs(newLocalFwd)));
    const tireStiffness = isHandbrakeInitiating ? 3.2 : v.drifting ? 4.4 : 7.8 + handlingNorm * 2.5;
    const peakLatCoeff =
      (isHandbrakeInitiating
        ? 0.44 + driftNorm * 0.14
        : v.drifting
        ? 0.72 + driftNorm * 0.22
        : 1.24 + handlingNorm * 0.34) *
      baseSurfaceMu *
      downforceGripBonus;

    // Friction circle: hard braking/throttle subtly trims max lateral grip
    const combinedDemand =
      input.brake && !opts.absEnabled ? 0.74 : input.handbrake ? 0.56 : 1.0;

    const pacejkaLatAccel =
      pacejkaLateral(rawSlipAngle, tireStiffness) *
      GRAVITY *
      peakLatCoeff *
      combinedDemand;

    // Apply lateral tire grip force to oppose slip velocity
    const maxCancel = Math.abs(newLocalLat) / Math.max(0.001, dt);
    const appliedLatAccel = Math.sign(pacejkaLatAccel) * Math.min(Math.abs(pacejkaLatAccel), maxCancel);
    newLocalLat -= appliedLatAccel * dt;

    // Additional exponential damping for crisp arcade drift recovery
    const latDamp = isHandbrakeInitiating
      ? 1.7 + driftNorm * 0.65
      : v.driftPhase === 'recovering'
      ? 9.2 + driftNorm * 2.2
      : v.drifting
      ? 2.8 + driftNorm * 1.15
      : 6.2 + handlingNorm * 2.8;
    newLocalLat *= Math.exp(-latDamp * dt);

    // Carry forward momentum cleanly out of drift recovery
    const carryBlend = v.driftPhase === 'recovering' ? 0.28 : 0.36;
    forwardSpd = THREE.MathUtils.lerp(forwardSpd, newLocalFwd, carryBlend);
    lateralSpd = newLocalLat;

    // Clamp extreme sideways angles so cars stay controllable at arcade speeds
    const maxLat = Math.max(7.5, absSpeed * (isHandbrakeInitiating ? 0.72 : v.drifting ? 0.56 : 0.36));
    lateralSpd = THREE.MathUtils.clamp(lateralSpd, -maxLat, maxLat);

    v.vx = nFwdX * forwardSpd + nRightX * lateralSpd;
    v.vz = nFwdZ * forwardSpd + nRightZ * lateralSpd;

    v.x += v.vx * dt;
    v.z += v.vz * dt;

    // --- 7. Drift Scoring & Nitro Refill ---
    v.driftAngle = Math.atan2(Math.abs(lateralSpd), Math.max(4, absSpeed));
    v.driftAngleDeg = Math.round(THREE.MathUtils.radToDeg(v.driftAngle));

    if (v.drifting && absSpeed > 10.5 && v.driftAngle > 0.14 && !v.offRoad) {
      const angleBonus = 1 + Math.min(1.4, v.driftAngle * 1.8);
      const rate = (125 + absSpeed * 4.8 + v.driftAngle * 235) * angleBonus * (v.nitroActive ? 1.28 : 1);
      v.driftComboPoints += rate * dt;
      v.driftHoldTimer += dt;
      v.driftBankCooldown = 1.25;
      v.driftMultiplier = Math.min(5, 1 + Math.floor(v.driftHoldTimer / 1.35));
      // Drifting builds nitro faster at cleaner slip angles!
      v.nitro = Math.min(100, v.nitro + (15 + v.driftAngle * 24) * dt);
    } else if (v.driftBankCooldown > 0) {
      v.driftBankCooldown -= dt;
      if (v.driftBankCooldown <= 0 && v.driftComboPoints > 0) {
        const banked = Math.round(v.driftComboPoints * v.driftMultiplier);
        v.totalDriftScore += banked;
        v.driftComboPoints = 0;
        v.driftHoldTimer = 0;
        v.driftMultiplier = 1;
      }
    }
  } else {
    // Countdown idle revving
    v.vx = 0;
    v.vz = 0;
    forwardSpd = 0;
    lateralSpd = 0;
    v.drifting = false;
    v.driftPhase = 'none';
    v.driftAngle = 0;
    v.driftAngleDeg = 0;
  }

  // --- 8. Road Spline Projection & Barrier Collision Response ---
  const newProj = track.projectPoint(v.x, v.z, v.sampleIndex);
  v.projection = newProj;
  v.sampleIndex = newProj.sampleIndex;

  const maxOffset = track.definition.roadWidth / 2 - v.width * 0.42;
  let collisionEvt: CollisionEvent | null = null;
  if (Math.abs(newProj.lateralOffset) > maxOffset) {
    const side = Math.sign(newProj.lateralOffset);
    const excess = Math.abs(newProj.lateralOffset) - maxOffset;
    v.x -= newProj.right.x * side * excess;
    v.z -= newProj.right.z * side * excess;

    const vDotWall = v.vx * newProj.right.x * side + v.vz * newProj.right.z * side;
    if (vDotWall > 0) {
      const restitution = 0.30;
      v.vx -= newProj.right.x * side * vDotWall * (1 + restitution);
      v.vz -= newProj.right.z * side * vDotWall * (1 + restitution);
      // Scrape friction along barrier
      v.vx *= 0.91;
      v.vz *= 0.91;
      // Rotate heading back gently along road tangent so cars don't pin into guardrails
      const tangentYaw = Math.atan2(newProj.tangent.x, newProj.tangent.z);
      const diff = normalizeAngle(tangentYaw - v.heading);
      v.heading += diff * Math.min(0.2, excess * 0.08 + 0.05);
      // Real angular knockback impulse
      v.angularVel -= side * THREE.MathUtils.clamp(vDotWall * 0.09, 0.2, 1.3);

      const impact = THREE.MathUtils.clamp(vDotWall / 15, 0.15, 1.0);
      v.wallHitIntensity = impact;

      // Suspension jolt from impact
      v.rollVel += side * impact * 2.2;
      v.heaveVel -= impact * 0.7;

      let comboLost = false;
      if (impact > 0.45 && v.driftComboPoints > 80) {
        v.driftComboPoints = 0;
        v.driftMultiplier = 1;
        v.driftHoldTimer = 0;
        comboLost = true;
      }
      if (impact > 0.56) {
        v.collisionPenaltyTimer = Math.max(v.collisionPenaltyTimer, 0.65);
      }

      collisionEvt = {
        x: v.x + newProj.right.x * side * (v.width * 0.48),
        y: newProj.roadY + 0.55,
        z: v.z + newProj.right.z * side * (v.width * 0.48),
        intensity: impact,
        involvesPlayer: v.isPlayer,
        comboLost,
      };
    }
  }

  // Ground vertical follow
  const targetY = newProj.roadY;
  v.y = THREE.MathUtils.damp(v.y, targetY, 18, dt);

  // --- 9. Dynamic Suspension Pitch, Roll & Heave ---
  const longAccel = (forwardSpd - v.prevForwardSpeed) / Math.max(0.001, dt);
  const latAccel = (lateralSpd - v.prevLateralSpeed) / Math.max(0.001, dt);
  v.longAccel = THREE.MathUtils.damp(v.longAccel, longAccel, 14, dt);
  v.latAccel = THREE.MathUtils.damp(v.latAccel, latAccel, 14, dt);
  v.prevForwardSpeed = forwardSpd;
  v.prevLateralSpeed = lateralSpd;

  // Stiffer roll/pitch response for higher-downforce track cars
  const suspStiffScale = 0.85 + Math.min(0.45, v.stats.downforce * 0.35);
  const targetPitch = THREE.MathUtils.clamp(-v.longAccel * 0.0038 / suspStiffScale, -0.082, 0.072);
  const targetRoll = THREE.MathUtils.clamp(
    (v.angularVel * forwardSpd * 0.0046 + v.latAccel * 0.0016) / suspStiffScale,
    -0.12,
    0.12
  );
  const slopeDelta = (targetY - v.lastRoadY) / Math.max(0.001, dt);
  v.lastRoadY = targetY;
  const curbRipple = v.offRoad && absSpeed > 8 ? Math.sin(raceTime * 46) * 0.052 : 0;
  const targetHeave = THREE.MathUtils.clamp(-slopeDelta * 0.0042, -0.065, 0.065) + curbRipple;

  v.pitchVel += ((targetPitch - v.pitch) * 68 - v.pitchVel * 9.5) * dt;
  v.pitch += v.pitchVel * dt;
  v.rollVel += ((targetRoll - v.roll) * 60 - v.rollVel * 8.6) * dt;
  v.roll += v.rollVel * dt;
  v.heaveVel += ((targetHeave - v.heave) * 88 - v.heaveVel * 11.2) * dt;
  v.heave += v.heaveVel * dt;

  // Wheels spin (subtle braking lock cue when ABS off & braking hard)
  const wheelLockScale = input.brake && !opts.absEnabled && forwardSpd > 6 ? 0.25 : 1.0;
  v.wheelSpin += ((forwardSpd * wheelLockScale) / 0.36) * dt;
  v.forwardSpeed = forwardSpd;
  v.lateralSpeed = lateralSpd;
  v.speedKmh = Math.round(Math.abs(forwardSpd) * 3.6);

  // Automatic 6-speed gearbox & RPM ratio
  if (forwardSpd < -0.8) {
    v.gear = -1;
    v.rpmRatio = THREE.MathUtils.clamp(0.25 + Math.abs(forwardSpd) / 22, 0.25, 0.96);
  } else {
    const normSpd = THREE.MathUtils.clamp(forwardSpd / Math.max(20, baseTopSpeedMs), 0, 1.3);
    let g = 1;
    for (let i = 1; i <= 6; i++) {
      if (normSpd > GEAR_SPEED_RATIOS[i - 1] * 0.94) g = i;
    }
    v.gear = g;
    const low = GEAR_SPEED_RATIOS[g - 1];
    const high = GEAR_SPEED_RATIOS[g];
    const inGear = THREE.MathUtils.clamp((normSpd - low) / Math.max(0.08, high - low), 0, 1);
    if (!canMove && input.throttle) {
      v.rpmRatio = THREE.MathUtils.damp(v.rpmRatio, 0.88, 9, dt);
    } else {
      v.rpmRatio = THREE.MathUtils.damp(v.rpmRatio, 0.18 + inGear * 0.78, 12, dt);
    }
  }

  // Wrong-way detection
  const headingDot =
    Math.sin(v.heading) * newProj.tangent.x + Math.cos(v.heading) * newProj.tangent.z;
  v.wrongWay = canMove && forwardSpd > 3 && headingDot < -0.35;

  // --- 10. Strict Sequential Checkpoints & Anti-Shortcut Detection ---
  const prevT = v.lastSplineT;
  const currT = newProj.t;
  v.splineT = currT;
  v.lastSplineT = currT;

  const cpTs = track.checkpointTs;
  // Detect abnormal forward jump skipping a checkpoint gate
  const forwardJump = currT - prevT;
  if (canMove && forwardJump > 0.14 && forwardJump < 0.75) {
    v.shortcutWarning = true;
    v.shortcutTimer = 2.6;
    opts.onShortcut?.(v);
  }

  // Deep inner-corner cutting while off-road also triggers shortcut limiter
  if (canMove && v.offRoad && Math.abs(newProj.curvature) > 0.013 && absSpeed > 18) {
    const cutInside = Math.sign(newProj.lateralOffset) === Math.sign(newProj.curvature);
    if (cutInside && Math.abs(newProj.lateralOffset) > halfRoad - 0.15) {
      if (!v.shortcutWarning) opts.onShortcut?.(v);
      v.shortcutWarning = true;
      v.shortcutTimer = Math.max(v.shortcutTimer, 1.4);
    }
  }

  // Strict sequential gate capture
  if (v.checkpointIndex < cpTs.length) {
    const targetCpT = cpTs[v.checkpointIndex];
    if (currT >= targetCpT && currT < targetCpT + 0.14) {
      v.checkpointIndex++;
    }
  }

  // Crossed start/finish line forward only after hitting ALL checkpoints in order
  if (canMove && !v.finished && prevT > 0.82 && currT < 0.18 && v.checkpointIndex >= cpTs.length) {
    const lapTime = Math.max(0.1, raceTime - v.lapStartTime);
    if (v.bestLapTime === null || lapTime < v.bestLapTime) {
      v.bestLapTime = lapTime;
    }
    v.lapStartTime = raceTime;
    v.checkpointIndex = 0;

    if (v.lap >= totalLaps) {
      if (v.driftComboPoints > 0) {
        v.totalDriftScore += Math.round(v.driftComboPoints * v.driftMultiplier);
        v.driftComboPoints = 0;
      }
      v.finished = true;
      v.finishTime = raceTime;
      opts.onLapCross?.(v, true);
    } else {
      v.lap++;
      opts.onLapCross?.(v, false);
    }
  }

  // Continuous progress score for accurate live standings
  let effectiveT = currT;
  if (v.lap === 1 && currT > 0.8 && v.checkpointIndex === 0) {
    effectiveT = currT - 1;
  }
  v.totalProgress = (v.finished ? totalLaps + 1 : v.lap - 1) + effectiveT;
  if (v.totalProgress > v.maxProgress) {
    v.maxProgress = v.totalProgress;
  }

  return collisionEvt;
}

export function resolveCarCollisions(vehicles: VehicleState[]): CollisionEvent[] {
  const events: CollisionEvent[] = [];
  for (let i = 0; i < vehicles.length; i++) {
    for (let j = i + 1; j < vehicles.length; j++) {
      const a = vehicles[i];
      const b = vehicles[j];
      const dx = b.x - a.x;
      const dz = b.z - a.z;
      const minDist = (a.width + b.width) * 0.56 + 0.32;
      const d2 = dx * dx + dz * dz;
      if (d2 < minDist * minDist && d2 > 0.0001) {
        const dist = Math.sqrt(d2);
        const nx = dx / dist;
        const nz = dz / dist;
        const overlap = minDist - dist;

        const invMassA = 1 / a.stats.mass;
        const invMassB = 1 / b.stats.mass;
        const invSum = invMassA + invMassB;

        // Mass-weighted positional separation (heavier muscle cars push harder!)
        a.x -= nx * overlap * (invMassA / invSum);
        a.z -= nz * overlap * (invMassA / invSum);
        b.x += nx * overlap * (invMassB / invSum);
        b.z += nz * overlap * (invMassB / invSum);

        // Relative velocity along contact normal
        const rvx = b.vx - a.vx;
        const rvz = b.vz - a.vz;
        const velAlongNormal = rvx * nx + rvz * nz;
        if (velAlongNormal < 0) {
          const restitution = 0.44;
          const jImp = (-(1 + restitution) * velAlongNormal) / invSum;
          a.vx -= nx * jImp * invMassA;
          a.vz -= nz * jImp * invMassA;
          b.vx += nx * jImp * invMassB;
          b.vz += nz * jImp * invMassB;

          const intensity = THREE.MathUtils.clamp(Math.abs(velAlongNormal) / 13.5, 0.2, 1.0);

          // Angular knockback + suspension jolt
          const yawKickA = (Math.sin(a.heading) * nz - Math.cos(a.heading) * nx) * intensity * (invMassA / invSum) * 2.2;
          const yawKickB = -(Math.sin(b.heading) * nz - Math.cos(b.heading) * nx) * intensity * (invMassB / invSum) * 2.2;
          a.angularVel += yawKickA;
          b.angularVel += yawKickB;
          a.rollVel -= yawKickA * 1.4;
          b.rollVel -= yawKickB * 1.4;
          a.heaveVel -= intensity * 0.45;
          b.heaveVel -= intensity * 0.45;

          let comboLost = false;
          if (intensity > 0.58) {
            if (a.isPlayer && a.driftComboPoints > 80) {
              a.driftComboPoints = 0;
              a.driftMultiplier = 1;
              comboLost = true;
            }
            if (b.isPlayer && b.driftComboPoints > 80) {
              b.driftComboPoints = 0;
              b.driftMultiplier = 1;
              comboLost = true;
            }
            if (intensity > 0.72) {
              a.collisionPenaltyTimer = Math.max(a.collisionPenaltyTimer, 0.45);
              b.collisionPenaltyTimer = Math.max(b.collisionPenaltyTimer, 0.45);
            }
          }

          events.push({
            x: (a.x + b.x) * 0.5,
            y: (a.y + b.y) * 0.5 + 0.65,
            z: (a.z + b.z) * 0.5,
            intensity,
            involvesPlayer: a.isPlayer || b.isPlayer,
            comboLost,
          });
        }
      }
    }
  }
  return events;
}

export function normalizeAngle(a: number): number {
  let out = a;
  while (out > Math.PI) out -= Math.PI * 2;
  while (out < -Math.PI) out += Math.PI * 2;
  return out;
}
