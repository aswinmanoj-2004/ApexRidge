import * as THREE from 'three';
import { AiPersonality, ControlInputState, Difficulty } from './types';
import { BuiltTrack } from './trackBuilder';
import { VehicleState, normalizeAngle } from './physics';

export interface AiBrain {
  personality: AiPersonality;
  preferredLane: number; // -0.55..0.55 normalized road width
  laneTimer: number;
  skillFactor: number;   // 0.75..1.05
  aggression: number;    // 0.3..1.0
  nitroCooldown: number;
  stuckTimer: number;
  recoverTimer: number;
  recoverDir: number;
  overtakeOffset: number;
  overtakeTimer: number;
}

export function createAiBrain(
  index: number,
  difficulty: Difficulty,
  personality: AiPersonality = 'balanced'
): AiBrain {
  const diffBase =
    difficulty === 'easy' ? 0.79 : difficulty === 'hard' ? 0.96 : 0.88;
  const spread = (index / 4) * 0.14 - 0.05;
  const agg =
    personality === 'aggressive' ? 0.88 : personality === 'defensive' ? 0.62 : 0.52;
  return {
    personality,
    preferredLane: ((index % 3) - 1) * 0.32,
    laneTimer: 1.5 + index * 0.75,
    skillFactor: THREE.MathUtils.clamp(diffBase + spread, 0.74, 1.05),
    aggression: agg,
    nitroCooldown: personality === 'aggressive' ? 1.2 + index * 0.9 : 2.2 + index * 1.35,
    stuckTimer: 0,
    recoverTimer: 0,
    recoverDir: index % 2 === 0 ? 1 : -1,
    overtakeOffset: 0,
    overtakeTimer: 0,
  };
}

export function computeAiInput(
  ai: VehicleState,
  brain: AiBrain,
  allVehicles: VehicleState[],
  player: VehicleState,
  track: BuiltTrack,
  dt: number,
  canMove: boolean
): ControlInputState {
  const samples = track.samples;
  const n = samples.length;
  const halfW = track.definition.roadWidth / 2;
  const safeLaneMax = halfW - 2.4;

  brain.laneTimer -= dt;
  brain.nitroCooldown = Math.max(0, brain.nitroCooldown - dt);
  brain.overtakeTimer = Math.max(0, brain.overtakeTimer - dt);

  // --- Anti-stuck detection & self-recovery ---
  if (canMove && !ai.finished) {
    if (Math.abs(ai.forwardSpeed) < 2.6 || ai.wrongWay) {
      brain.stuckTimer += dt;
    } else {
      brain.stuckTimer = Math.max(0, brain.stuckTimer - dt * 1.8);
    }

    // Brief reverse-and-steer recovery before full respawn
    if (brain.stuckTimer > 1.35 && brain.recoverTimer <= 0) {
      brain.recoverTimer = 0.85;
      const lat = ai.projection?.lateralOffset ?? 0;
      brain.recoverDir = lat >= 0 ? -1 : 1;
    }

    // Hard failsafe: if stuck > 3.4s, reset smoothly onto racing line
    if (brain.stuckTimer > 3.4) {
      const s = samples[ai.sampleIndex % n];
      ai.x = s.position.x + s.right.x * ((Math.random() - 0.5) * 3.0);
      ai.y = s.position.y;
      ai.z = s.position.z + s.right.z * ((Math.random() - 0.5) * 3.0);
      ai.vx = s.tangent.x * 10;
      ai.vz = s.tangent.z * 10;
      ai.angularVel = 0;
      ai.heading = Math.atan2(s.tangent.x, s.tangent.z);
      brain.stuckTimer = 0;
      brain.recoverTimer = 0;
    }
  } else {
    brain.stuckTimer = 0;
    brain.recoverTimer = 0;
  }

  if (brain.recoverTimer > 0) {
    brain.recoverTimer -= dt;
    return {
      throttle: false,
      brake: true,
      left: false,
      right: false,
      handbrake: false,
      nitro: false,
      steerAnalog: brain.recoverDir * 0.9,
    };
  }

  // --- Apex-Seeking Optimal Racing Line ---
  // Scan curvature ahead to clip inside apex on turns & drift wide on exit
  const nearCurv = samples[(ai.sampleIndex + 4) % n].curvature;
  const midCurv = samples[(ai.sampleIndex + 10) % n].curvature;
  const farCurv = samples[(ai.sampleIndex + 16) % n].curvature;
  const dominantCurv = Math.abs(midCurv) >= Math.abs(farCurv) ? midCurv : farCurv;

  let racingLineOffset = brain.preferredLane * safeLaneMax * 0.45;
  if (Math.abs(dominantCurv) > 0.008) {
    // Move to inside apex when approaching corner, outside when setting up
    const apexDir = Math.sign(dominantCurv);
    if (Math.abs(nearCurv) > 0.007 && Math.sign(nearCurv) === apexDir) {
      racingLineOffset = apexDir * safeLaneMax * 0.72; // hug apex
    } else {
      racingLineOffset = -apexDir * safeLaneMax * 0.65; // wide entry setup
    }
  }

  let targetLaneOffset = racingLineOffset;

  // --- Overtaking, Drafting & Side-by-Side Awareness ---
  const fwdX = Math.sin(ai.heading);
  const fwdZ = Math.cos(ai.heading);
  const rightX = Math.cos(ai.heading);
  const rightZ = -Math.sin(ai.heading);

  let carAheadDrafting = false;
  let blockLeft = false;
  let blockRight = false;

  for (let i = 0; i < allVehicles.length; i++) {
    const other = allVehicles[i];
    if (other.id === ai.id) continue;
    const dx = other.x - ai.x;
    const dz = other.z - ai.z;
    const distSq = dx * dx + dz * dz;
    if (distSq > 32 * 32) continue;

    const along = dx * fwdX + dz * fwdZ;
    const side = dx * rightX + dz * rightZ;

    // Detect cars directly beside us so we never ram sideways
    if (along > -3.2 && along < 3.6 && Math.abs(side) < 3.8) {
      if (side >= 0) blockRight = true;
      else blockLeft = true;
    }

    // Car ahead in our lane: draft briefly if far, pull out cleanly to overtake when closing
    if (along > 1.8 && along < 27 && Math.abs(side) < 3.4) {
      const otherLat = other.projection?.lateralOffset ?? 0;
      const fasterThanAhead = ai.forwardSpeed >= other.forwardSpeed - 1.5;

      if (along > 14 && Math.abs(dominantCurv) < 0.01 && fasterThanAhead) {
        // Tuck behind to gain real slipstream speed!
        targetLaneOffset = THREE.MathUtils.clamp(otherLat, -safeLaneMax, safeLaneMax);
        carAheadDrafting = true;
      } else {
        // Pick the clearer side with room on track
        let passSign = otherLat >= 0 ? -1 : 1;
        if (passSign === -1 && blockLeft) passSign = 1;
        if (passSign === 1 && blockRight) passSign = -1;
        brain.overtakeOffset = THREE.MathUtils.clamp(otherLat + passSign * 4.5, -safeLaneMax, safeLaneMax);
        brain.overtakeTimer = 0.85;
      }
    }

    // Defensive move if player is close behind (stronger for defensive personality!)
    const defendDist = brain.personality === 'defensive' ? -20 : -14;
    if (
      other.isPlayer &&
      along < -2.2 &&
      along > defendDist &&
      Math.abs(side) < (brain.personality === 'defensive' ? 5.6 : 4.4) &&
      (brain.personality === 'defensive' || brain.aggression > 0.62) &&
      Math.abs(dominantCurv) < 0.011
    ) {
      targetLaneOffset = THREE.MathUtils.clamp(
        (other.projection?.lateralOffset ?? 0) * (brain.personality === 'defensive' ? 0.88 : 0.72),
        -safeLaneMax,
        safeLaneMax
      );
    }
  }

  if (brain.overtakeTimer > 0) {
    targetLaneOffset = brain.overtakeOffset;
  } else if (blockLeft && !blockRight) {
    targetLaneOffset = Math.max(targetLaneOffset, (ai.projection?.lateralOffset ?? 0) + 2.8);
  } else if (blockRight && !blockLeft) {
    targetLaneOffset = Math.min(targetLaneOffset, (ai.projection?.lateralOffset ?? 0) - 2.8);
  }

  targetLaneOffset = THREE.MathUtils.clamp(targetLaneOffset, -safeLaneMax, safeLaneMax);

  if (brain.laneTimer <= 0) {
    brain.laneTimer = 2.4 + Math.random() * 2.8;
    brain.preferredLane = (Math.random() - 0.5) * 0.72;
  }

  // Lookahead point scales dynamically with speed
  const speedLookaheadSteps = Math.round(
    THREE.MathUtils.clamp(5 + Math.abs(ai.forwardSpeed) * 0.17, 6, 16)
  );
  const lookIdx = (ai.sampleIndex + speedLookaheadSteps) % n;
  const targetSample = samples[lookIdx];

  const tx = targetSample.position.x + targetSample.right.x * targetLaneOffset;
  const tz = targetSample.position.z + targetSample.right.z * targetLaneOffset;

  const desiredHeading = Math.atan2(tx - ai.x, tz - ai.z);
  const headingErr = normalizeAngle(desiredHeading - ai.heading);

  // Corner curvature speed forecasting
  let maxCurv = 0;
  for (let k = 2; k <= 20; k += 2) {
    const c = Math.abs(samples[(ai.sampleIndex + k) % n].curvature);
    if (c > maxCurv) maxCurv = c;
  }

  // Fair subtle rubber-banding keeps races competitive without cheap teleporting
  const progressGap = player.totalProgress - ai.totalProgress;
  const catchupBoost = THREE.MathUtils.clamp(progressGap * 0.34, -0.08, 0.12);
  const personalityPace =
    brain.personality === 'aggressive' ? 1.03 : brain.personality === 'defensive' ? 0.985 : 1.0;
  const skill = THREE.MathUtils.clamp(brain.skillFactor * personalityPace + catchupBoost, 0.72, 1.1);

  const cornerTargetSpeed =
    maxCurv > 0.022
      ? 24.5 * skill
      : maxCurv > 0.015
      ? 36.5 * skill
      : maxCurv > 0.009
      ? 51 * skill
      : 82 * skill;

  const brakeMargin = brain.personality === 'aggressive' ? 8.0 : brain.personality === 'defensive' ? 4.2 : 5.5;
  const needsBrake = ai.forwardSpeed > cornerTargetSpeed + brakeMargin && Math.abs(headingErr) > 0.08;
  const needsDrift =
    maxCurv > (brain.personality === 'aggressive' ? 0.019 : 0.022) &&
    ai.forwardSpeed > 25 &&
    Math.abs(headingErr) > 0.27;

  const straightAhead = maxCurv < 0.0085 && Math.abs(headingErr) < 0.15;
  const nitroMinTank = brain.personality === 'aggressive' ? 30 : 44;
  const useNitro =
    straightAhead &&
    !carAheadDrafting &&
    ai.nitro > nitroMinTank &&
    brain.nitroCooldown <= 0 &&
    ai.forwardSpeed > 18 &&
    !ai.finished;

  if (useNitro && ai.nitro < nitroMinTank + 3) {
    brain.nitroCooldown =
      brain.personality === 'aggressive' ? 2.6 + Math.random() * 2.5 : 4.2 + Math.random() * 4;
  }

  const steerAnalog = THREE.MathUtils.clamp(headingErr * 2.25, -1, 1);

  return {
    throttle: !needsBrake,
    brake: needsBrake,
    left: false,
    right: false,
    handbrake: needsDrift,
    nitro: useNitro,
    steerAnalog,
  };
}
