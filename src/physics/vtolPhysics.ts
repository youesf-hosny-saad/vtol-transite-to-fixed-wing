import type {
  FlightPhaseId,
  PhysicsState,
  ScenarioId,
} from '../types/simulation';

/** Reference drone parameters (educational tilt-rotor UAV class ~122 kg) */
export const DRONE_WEIGHT_N = 1200; // W = mg
export const CRUISE_SPEED_KMH = 210;
export const MAX_AIRSPEED_KMH = 220;
export const STALL_SPEED_KMH = 92; // clean 1g stall speed at optimal AoA
export const CORRIDOR_START_KMH = 38;
export const CORRIDOR_END_KMH = 128;

export function clamp(v: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, v));
}

export function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

/**
 * Airfoil lift coefficient C_L(alpha) with smooth pre-stall slope
 * and realistic post-stall drop-off above critical AoA (~13.5 deg).
 */
export function computeAirfoilCL(aoaDeg: number): number {
  const alphaZeroLift = -2.2;
  const effAlpha = aoaDeg - alphaZeroLift;
  const criticalAlpha = 14.5;

  if (effAlpha <= 0) {
    return clamp(effAlpha * 0.085, -0.45, 0);
  }

  if (aoaDeg <= criticalAlpha) {
    // Linear lift slope softening near stall peak
    const linear = effAlpha * 0.092;
    const peakDrop = Math.pow(Math.max(0, (aoaDeg - 9.5) / 5.0), 2) * 0.16;
    return clamp(linear - peakDrop, 0, 1.42);
  }

  // Post-stall sharp collapse into turbulent separated flow
  const stallOver = aoaDeg - criticalAlpha;
  return clamp(1.32 * Math.exp(-stallOver * 0.14) + 0.34, 0.38, 1.32);
}

/**
 * Optimal airspeed associated with a given nacelle tilt angle during a nominal
 * coordinated corridor transition (90° hover = 0 km/h, 0° cruise = 200 km/h).
 */
export function nominalAirspeedForTilt(tiltDeg: number): number {
  const t = clamp(1 - tiltDeg / 90, 0, 1);
  // S-curve: slow acceleration initially, faster once wing starts unloading rotors
  const eased = Math.pow(t, 1.18);
  return eased * 205;
}

/**
 * Optimal nacelle tilt angle for a given airspeed.
 */
export function nominalTiltForAirspeed(airspeedKmh: number): number {
  const u = clamp(airspeedKmh / 205, 0, 1);
  const t = Math.pow(u, 1 / 1.18);
  return (1 - t) * 90;
}

export interface ComputePhysicsInput {
  tiltDeg: number;
  tiltRateDegPerSec: number;
  airspeedKmh: number;
  aoaBiasDeg: number;
  scenario: ScenarioId;
  simTimeSec: number;
  crashTimeSec?: number;
}

/**
 * Compute full real-time VTOL transition physics state from current controls
 * and active failure demonstration scenario.
 */
export function computeVtolPhysics(input: ComputePhysicsInput): PhysicsState {
  const {
    tiltDeg,
    tiltRateDegPerSec,
    airspeedKmh,
    aoaBiasDeg,
    scenario,
    simTimeSec,
    crashTimeSec = 0,
  } = input;

  // --- Dedicated Catastrophic Unrecoverable Stall -> Crash Sequence ---
  if (scenario === 'stallCrash') {
    const t = Math.max(0, crashTimeSec);
    const tEntryEnd = 1.6;
    const tImpact = 4.1;
    const groundAltY = -10.55; // rests right on the tarmac runway (runway plane at -11.36)

    if (t < tEntryEnd) {
      // Stage 1: Stall entry — speed bleeds, AoA climbs past critical, wing lift collapses
      const p = t / tEntryEnd;
      const spd = lerp(82, 60, p);
      const aoa = lerp(12.5, 19.5, p);
      const wingL = lerp(0.54, 0.19, p);
      const thrustV = lerp(0.46, 0.3, p);
      const buffet = Math.sin(t * 24) * (1.2 + p * 2.5);
      return {
        phase: 'corridor',
        phaseLabelAr: 'Stall Entry',
        phaseStatusAr:
          'Airspeed bleeding and AoA surging past critical — wing losing lift as controller attempts recovery',
        severity: 'critical',
        tiltDeg: lerp(42, 34, p),
        tiltRateDegPerSec: -5,
        airspeedKmh: spd,
        airspeedMs: spd / 3.6,
        aoaDeg: aoa,
        weightN: DRONE_WEIGHT_N,
        rotorThrustTotal: Math.hypot(thrustV, 0.14),
        rotorLiftVertical: thrustV,
        rotorThrustForward: 0.14,
        wingLift: wingL,
        totalVerticalForce: wingL + thrustV,
        drag: 0.28 + p * 0.18,
        liftImbalance: wingL + thrustV - 1.0,
        rpmLeftPct: 72 + p * 14,
        rpmRightPct: 86 + p * 14,
        leftRotorSpinSign: 1,
        rightRotorSpinSign: -1,
        stallRiskLeft: 0.62 + p * 0.28,
        stallRiskRight: 0.85 + p * 0.15,
        isStalling: true,
        downwashIntensity: 0.42,
        downwashPitchMoment: -0.35 - p * 0.3,
        cpOffsetZ: lerp(-0.35, -0.58, p),
        rotorLiftCenterZ: 0.06,
        rotorAuthority: 0.52,
        aeroAuthority: 0.48,
        aileronDeflect: clamp(0.45 + p * 0.55, 0, 1),
        elevatorDeflect: -0.75,
        rudderDeflect: -0.45,
        gyroTorqueYaw: -0.22,
        pitchDeg: 7.5 - p * 10 + buffet * 0.6,
        rollDeg: p * 18 + buffet,
        yawDeg: p * 12,
        altitudeOffsetM: -p * p * 1.4,
        verticalSpeedMs: -p * 4.8,
        crashStage: 'stall-entry',
        crashTimeSec: t,
        isCrashed: false,
        controllerSaturated: p > 0.7,
      };
    }

    if (t < tImpact) {
      // Stage 2: Unrecoverable Wing Drop & Spiral Plunge — controller saturated at 100%!
      const p = (t - tEntryEnd) / (tImpact - tEntryEnd);
      const diveCurve = Math.pow(p, 1.75);
      const spd = lerp(60, 118, p);
      const buffet = Math.sin(t * 28) * 3.0;
      const wingL = lerp(0.19, 0.08, p);
      const thrustV = lerp(0.28, 0.08, p);
      return {
        phase: 'corridor',
        phaseLabelAr: 'Loss of Control & Spiral Dive',
        phaseStatusAr:
          'Controller saturated at 100% — aerodynamic surfaces unable to arrest spin as altitude collapses',
        severity: 'critical',
        tiltDeg: lerp(34, 24, p),
        tiltRateDegPerSec: -4,
        airspeedKmh: spd,
        airspeedMs: spd / 3.6,
        aoaDeg: 21.5,
        weightN: DRONE_WEIGHT_N,
        rotorThrustTotal: 0.36,
        rotorLiftVertical: thrustV,
        rotorThrustForward: 0.12,
        wingLift: wingL,
        totalVerticalForce: wingL + thrustV,
        drag: 0.56,
        liftImbalance: wingL + thrustV - 1.0,
        rpmLeftPct: 38, // controller desynchronized/saturated
        rpmRightPct: 100, // maxed out desperately
        leftRotorSpinSign: 1,
        rightRotorSpinSign: -1,
        stallRiskLeft: 0.92,
        stallRiskRight: 1.0,
        isStalling: true,
        downwashIntensity: 0.25,
        downwashPitchMoment: -0.92,
        cpOffsetZ: -0.64,
        rotorLiftCenterZ: 0.06,
        rotorAuthority: 0.22,
        aeroAuthority: 0.15, // ineffective due to deep stall separation!
        aileronDeflect: 1.0, // saturated hard right-wing up command
        elevatorDeflect: -1.0, // saturated full pull-up command
        rudderDeflect: -1.0, // saturated full anti-spin rudder
        gyroTorqueYaw: -0.58,
        pitchDeg: lerp(-4, -56, p) + buffet * 0.5,
        rollDeg: lerp(18, 86, p) + Math.sin(p * Math.PI * 2) * 14,
        yawDeg: lerp(12, 138, diveCurve),
        altitudeOffsetM: lerp(-1.4, groundAltY, diveCurve),
        verticalSpeedMs: lerp(-5.0, -24.5, p),
        crashStage: 'unrecoverable-spin',
        crashTimeSec: t,
        isCrashed: false,
        controllerSaturated: true,
      };
    }

    // Stage 3: Impact & Wreckage Rest on Runway
    const post = t - tImpact;
    const settle = Math.exp(-post * 5.0);
    return {
      phase: 'corridor',
      phaseLabelAr: 'Aircraft Crashed on Runway',
      phaseStatusAr:
        'Controller failed to recover lift after deep stall — full ground impact',
      severity: 'critical',
      tiltDeg: 28,
      tiltRateDegPerSec: 0,
      airspeedKmh: 0,
      airspeedMs: 0,
      aoaDeg: 0,
      weightN: DRONE_WEIGHT_N,
      rotorThrustTotal: 0,
      rotorLiftVertical: 0,
      rotorThrustForward: 0,
      wingLift: 0,
      totalVerticalForce: 0,
      drag: 0,
      liftImbalance: -1.0,
      rpmLeftPct: Math.max(0, 12 * settle),
      rpmRightPct: 0, // broken right rotor
      leftRotorSpinSign: 1,
      rightRotorSpinSign: -1,
      stallRiskLeft: 1.0,
      stallRiskRight: 1.0,
      isStalling: true,
      downwashIntensity: 0,
      downwashPitchMoment: 0,
      cpOffsetZ: -0.68,
      rotorLiftCenterZ: 0.06,
      rotorAuthority: 0,
      aeroAuthority: 0,
      aileronDeflect: 1.0,
      elevatorDeflect: -1.0,
      rudderDeflect: -1.0,
      gyroTorqueYaw: 0,
      pitchDeg: -16 + Math.sin(post * 18) * 5 * settle,
      rollDeg: 26 + Math.cos(post * 15) * 6 * settle,
      yawDeg: 142,
      altitudeOffsetM: groundAltY + 0.14 + Math.abs(Math.sin(post * 10)) * 0.45 * settle,
      verticalSpeedMs: 0,
      crashStage: 'impact',
      crashTimeSec: t,
      isCrashed: true,
      controllerSaturated: true,
    };
  }

  const airspeedMs = airspeedKmh / 3.6;
  const tiltRad = (tiltDeg * Math.PI) / 180;
  const sinTilt = Math.sin(tiltRad);
  const cosTilt = Math.cos(tiltRad);

  // Dynamic pressure ratio normalized so at v = 135 km/h & C_L = 0.85, L = W
  const qNorm = Math.pow(airspeedMs / 25.0, 2); // 25 m/s = 90 km/h

  // Effective angle of attack
  let baseAoa = aoaBiasDeg;
  if (scenario === 'asymmetricStall') {
    baseAoa = Math.max(baseAoa, 14.8 + Math.sin(simTimeSec * 2.2) * 1.4);
  } else if (scenario === 'downwashPitch') {
    baseAoa += 2.6 + Math.sin(simTimeSec * 1.8) * 1.1;
  }
  const aoaDeg = clamp(baseAoa, -6, 22);

  // Airfoil lift for left and right wing halves (allowing asymmetric stall)
  const clNominal = computeAirfoilCL(aoaDeg);
  const clRight =
    scenario === 'asymmetricStall'
      ? computeAirfoilCL(aoaDeg + 3.4) // right wing stalls first!
      : clNominal;
  const clLeft =
    scenario === 'asymmetricStall'
      ? computeAirfoilCL(aoaDeg - 1.2)
      : clNominal;

  // Scale wing area so L/W = 1.0 around 108 km/h at CL = 1.12, or 180 km/h at CL = 0.40
  const liftScale = 0.62;
  const wingLiftLeft = clamp(qNorm * clLeft * liftScale, 0, 1.45);
  const wingLiftRight = clamp(qNorm * clRight * liftScale, 0, 1.45);
  const wingLift = (wingLiftLeft + wingLiftRight) * 0.5;

  // Drag (parasitic + induced)
  const parasiticDrag = Math.pow(airspeedMs / 58, 2) * 0.24;
  const inducedDrag = wingLift * wingLift * (airspeedKmh > 25 ? 0.08 : 0);
  const drag = clamp(parasiticDrag + inducedDrag, 0.01, 0.65);

  // Stall risk evaluation (peaks in the low-speed / high-AoA grey corridor)
  const lowSpeedFactor =
    airspeedKmh > 12 ? clamp(1 - (airspeedKmh - 82) / 55, 0, 1) * clamp((airspeedKmh - 12) / 28, 0, 1) : 0;
  const aoaProximity = clamp((aoaDeg - 7.5) / 8.0, 0, 1);

  let stallRiskLeft = clamp(lowSpeedFactor * (0.25 + aoaProximity * 0.85), 0, 1);
  let stallRiskRight = stallRiskLeft;

  if (scenario === 'asymmetricStall') {
    stallRiskRight = clamp(0.84 + Math.sin(simTimeSec * 5.0) * 0.12, 0.6, 1.0);
    stallRiskLeft = clamp(0.32 + Math.sin(simTimeSec * 4.2) * 0.08, 0.15, 0.55);
  } else if (scenario === 'earlyDrop') {
    stallRiskLeft = clamp(Math.max(stallRiskLeft, 0.62), 0, 1);
    stallRiskRight = stallRiskLeft;
  }

  const isStalling = stallRiskLeft > 0.68 || stallRiskRight > 0.68;

  // Desired vertical thrust from rotors to maintain T_y + L = W
  const idealVerticalThrust = clamp(1.0 - wingLift, 0.0, 1.2);

  // Compute total rotor thrust T needed
  let rotorLiftVertical = idealVerticalThrust;
  if (scenario === 'earlyDrop') {
    // Premature thrust reduction before wing generates sufficient lift!
    rotorLiftVertical = idealVerticalThrust * 0.42;
  } else if (scenario === 'controlOscillation') {
    // Out-of-phase lag oscillation in the flight controller
    rotorLiftVertical = clamp(
      idealVerticalThrust + Math.sin(simTimeSec * 4.4) * 0.24,
      0,
      1.3
    );
  } else if (scenario === 'asymmetricStall') {
    // Controller struggles to hold altitude while losing wing lift
    rotorLiftVertical = clamp(idealVerticalThrust * 0.82, 0, 1.15);
  }

  // Forward thrust needed to overcome drag (or accelerate in cruise)
  const idealForwardThrust = clamp(drag + (1 - sinTilt) * 0.04, 0.0, 0.68);
  let rotorThrustForward = idealForwardThrust;

  // Combine thrust vector magnitude obeying nacelle angle loosely (with slight blade pitch/vectoring)
  let rotorThrustTotal = Math.hypot(rotorLiftVertical, rotorThrustForward);

  // Enforce physical constraint: if nacelle is near 0° (cruise), rotors cannot easily provide vertical thrust
  if (tiltDeg < 18 && wingLift < 0.72) {
    const cap = sinTilt + 0.08;
    rotorLiftVertical = Math.min(rotorLiftVertical, rotorThrustTotal * cap + 0.15);
  }
  // If nacelle is near 90° (hover), forward thrust comes mostly from pitching nose down
  if (tiltDeg > 76 && scenario === 'optimal') {
    rotorThrustForward = Math.max(rotorThrustForward, cosTilt * rotorThrustTotal);
  }

  // Recompute net vertical force balance
  const totalVerticalForce = rotorLiftVertical + wingLift;
  const liftImbalance = totalVerticalForce - 1.0;

  // Control authority blend: RPM dominates at low airspeed, aerodynamic surfaces take over smoothly
  const aeroAuthority = clamp(Math.pow(airspeedKmh / 150, 1.35), 0, 1);
  const rotorAuthority = clamp(1.0 - aeroAuthority * 0.92, 0.08, 1.0);

  // Downwash interference peaks when rotors are still carrying large load AND aircraft has forward motion
  // sweeping turbulent rotor wake straight across the wings & tail
  const forwardSweep = clamp(airspeedKmh / 55, 0, 1) * clamp(1 - (airspeedKmh - 95) / 65, 0, 1);
  let downwashIntensity = clamp(
    rotorLiftVertical * sinTilt * (0.35 + forwardSweep * 0.85),
    0,
    1
  );
  if (scenario === 'downwashPitch') {
    downwashIntensity = clamp(Math.max(downwashIntensity, 0.88), 0, 1);
  }

  // Downwash strikes horizontal tail & wing leading edge causing nose-up / nose-down pitching moment
  const downwashPitchMoment =
    scenario === 'downwashPitch'
      ? clamp(-0.78 + Math.sin(simTimeSec * 2.1) * 0.18, -1, 1)
      : clamp(-downwashIntensity * 0.48 * (1 - aeroAuthority * 0.4), -1, 0);

  // Center of pressure shifts aft from rotor thrust center (z ≈ +0.05) toward wing aerodynamic center (z ≈ -0.68)
  const rotorLiftCenterZ = 0.06;
  const wingCpZ = -0.68;
  const cpShiftBlend = clamp(wingLift / Math.max(0.05, totalVerticalForce), 0, 1);
  const cpOffsetZ = lerp(rotorLiftCenterZ, wingCpZ, cpShiftBlend);

  // Gyroscopic precession torque τ = Iω × Ω_tilt
  // High during rapid nacelle tilting at high rotor RPM
  const baseRpmPct = clamp(32 + Math.sqrt(clamp(rotorThrustTotal, 0, 1.5)) * 64, 24, 100);
  const effectiveTiltRate =
    scenario === 'gyroPrecession'
      ? Math.sin(simTimeSec * 1.9) * 38
      : tiltRateDegPerSec;
  const gyroTorqueYaw = clamp(
    (baseRpmPct / 100) * (effectiveTiltRate / 30),
    -1,
    1
  );

  // Control surface deflections & differential RPM
  let rpmLeftPct = baseRpmPct;
  let rpmRightPct = baseRpmPct;
  let aileronDeflect = 0;
  let elevatorDeflect = clamp(-downwashPitchMoment * 0.55 - (cpOffsetZ < -0.3 ? 0.18 : 0), -1, 1);
  let rudderDeflect = clamp(-gyroTorqueYaw * 0.72, -1, 1);

  if (scenario === 'controlOscillation') {
    const osc = Math.sin(simTimeSec * 5.2);
    rpmLeftPct = clamp(baseRpmPct + osc * 19, 20, 100);
    rpmRightPct = clamp(baseRpmPct - osc * 19, 20, 100);
    aileronDeflect = -osc * 0.85;
    elevatorDeflect = Math.sin(simTimeSec * 3.9) * 0.78;
    rudderDeflect = Math.cos(simTimeSec * 3.1) * 0.45;
  } else if (scenario === 'asymmetricStall') {
    // Flight controller desperately tries to counter right-wing stall roll!
    rpmRightPct = clamp(baseRpmPct + 18, 25, 100);
    rpmLeftPct = clamp(baseRpmPct - 14, 20, 100);
    aileronDeflect = 0.88; // right wing down-aileron trying to recover
    elevatorDeflect = -0.35;
  } else if (scenario === 'gyroPrecession') {
    rudderDeflect = clamp(-gyroTorqueYaw * 0.92, -1, 1);
    rpmLeftPct = clamp(baseRpmPct + gyroTorqueYaw * 10, 20, 100);
    rpmRightPct = clamp(baseRpmPct - gyroTorqueYaw * 10, 20, 100);
  } else {
    // Gentle micro-corrections showing real-time authority handoff
    const micro = Math.sin(simTimeSec * 2.4) * 0.08;
    rpmLeftPct = clamp(baseRpmPct + micro * 16 * rotorAuthority, 20, 100);
    rpmRightPct = clamp(baseRpmPct - micro * 16 * rotorAuthority, 20, 100);
    aileronDeflect = micro * 1.4 * aeroAuthority;
  }

  // Physical attitude response in the 3D scene
  let pitchDeg = aoaDeg * 0.45;
  let rollDeg = 0;
  let yawDeg = 0;
  let altitudeOffsetM = 0;
  let verticalSpeedMs = 0;

  if (scenario === 'earlyDrop') {
    // Nose dips and drone drops noticeably in altitude
    pitchDeg = -7.5 + Math.sin(simTimeSec * 3.5) * 1.5;
    altitudeOffsetM = -2.2 + Math.sin(simTimeSec * 1.4) * 0.35;
    verticalSpeedMs = -5.8;
  } else if (scenario === 'asymmetricStall') {
    // Sudden right-wing drop (roll) and buffet vibration
    rollDeg = 21 + Math.sin(simTimeSec * 5.8) * 3.8;
    pitchDeg = 8.5 + Math.sin(simTimeSec * 6.5) * 1.8;
    yawDeg = 6 + Math.sin(simTimeSec * 2.6) * 2.2;
    altitudeOffsetM = -1.6 + Math.sin(simTimeSec * 2.0) * 0.25;
    verticalSpeedMs = -4.2;
  } else if (scenario === 'controlOscillation') {
    // Violent PIO / blending oscillation
    pitchDeg = Math.sin(simTimeSec * 4.2) * 10.5;
    rollDeg = Math.sin(simTimeSec * 5.2 + 0.6) * 14.0;
    yawDeg = Math.sin(simTimeSec * 2.9) * 5.0;
    altitudeOffsetM = Math.sin(simTimeSec * 4.2) * 0.65;
    verticalSpeedMs = Math.cos(simTimeSec * 4.2) * 2.6;
  } else if (scenario === 'downwashPitch') {
    pitchDeg = -11.5 + Math.sin(simTimeSec * 2.1) * 2.8;
    altitudeOffsetM = -0.35 + Math.sin(simTimeSec * 2.1) * 0.22;
    verticalSpeedMs = -0.8;
  } else if (scenario === 'gyroPrecession') {
    yawDeg = gyroTorqueYaw * 14.5;
    rollDeg = gyroTorqueYaw * 4.5;
    pitchDeg = aoaDeg * 0.35;
  } else {
    // Gentle lift imbalance feedback
    altitudeOffsetM = clamp(liftImbalance * 3.0, -2.5, 2.2) + Math.sin(simTimeSec * 1.2) * 0.14;
    verticalSpeedMs = liftImbalance * 4.5;
    pitchDeg = (tiltDeg > 78 ? -2.2 : aoaDeg * 0.42) + Math.sin(simTimeSec * 1.5) * 0.35;
    rollDeg = Math.sin(simTimeSec * 1.1) * 0.6;
  }

  // Classify flight phase & severity label
  let phase: FlightPhaseId = 'hover';
  let phaseLabelAr = 'Vertical Hover';
  let phaseStatusAr = 'Rotors carry 100% of aircraft weight';
  let severity: 'nominal' | 'caution' | 'critical' = 'nominal';

  if (airspeedKmh < 18 && tiltDeg > 76) {
    phase = 'hover';
    phaseLabelAr = 'Vertical Hover';
    phaseStatusAr = 'All lift generated by the rotors (T = W)';
  } else if (airspeedKmh < 65) {
    phase = 'transition-start';
    phaseLabelAr = 'Tilt Initiation & Acceleration';
    phaseStatusAr = 'Downwash interference peaks as airflow builds over the wing';
    severity = 'caution';
  } else if (airspeedKmh < 120) {
    phase = 'corridor';
    phaseLabelAr = 'Critical Transition Corridor';
    phaseStatusAr = 'Active blend between rotor thrust and wing lift with stall risk';
    severity = 'caution';
  } else if (airspeedKmh < 168) {
    phase = 'blending';
    phaseLabelAr = 'Aerodynamic Authority Handoff';
    phaseStatusAr = 'Wings carry most of the weight; control surfaces lead attitude';
  } else {
    phase = 'cruise';
    phaseLabelAr = 'Forward Cruise';
    phaseStatusAr = 'Wings carry 100% of weight while rotors overcome drag';
  }

  // Escalate severity for active failure demonstrations
  if (scenario === 'earlyDrop') {
    phaseStatusAr = 'Warning: Rotor thrust reduced before wing lift reached W — vertical sink';
    severity = 'critical';
  } else if (scenario === 'asymmetricStall') {
    phaseStatusAr = 'Warning: Asymmetric right-wing stall inducing sudden roll';
    severity = 'critical';
  } else if (scenario === 'controlOscillation') {
    phaseStatusAr = 'Warning: Violent oscillation from delayed RPM/surface blending';
    severity = 'critical';
  } else if (scenario === 'downwashPitch') {
    phaseStatusAr = 'Caution: Rotor downwash impinging tailplane causing nose-down pitch';
    severity = 'caution';
  } else if (scenario === 'gyroPrecession') {
    phaseStatusAr = 'Caution: Gyroscopic reaction torque yawing fuselage during tilt';
    severity = 'caution';
  } else if (isStalling) {
    phaseStatusAr = 'Warning: High angle of attack at low airspeed — wing stall imminent';
    severity = 'critical';
  } else if (liftImbalance < -0.14) {
    phaseStatusAr = 'Warning: Total lift below aircraft weight — sudden drop';
    severity = 'critical';
  } else if (liftImbalance > 0.16) {
    phaseStatusAr = 'Caution: Rotor thrust exceeds requirement — ballooning upward';
    severity = 'caution';
  }

  return {
    phase,
    phaseLabelAr,
    phaseStatusAr,
    severity,
    tiltDeg,
    tiltRateDegPerSec: effectiveTiltRate,
    airspeedKmh,
    airspeedMs,
    aoaDeg,
    weightN: DRONE_WEIGHT_N,
    rotorThrustTotal,
    rotorLiftVertical,
    rotorThrustForward,
    wingLift,
    totalVerticalForce,
    drag,
    liftImbalance,
    rpmLeftPct,
    rpmRightPct,
    leftRotorSpinSign: 1,
    rightRotorSpinSign: -1,
    stallRiskLeft,
    stallRiskRight,
    isStalling,
    downwashIntensity,
    downwashPitchMoment,
    cpOffsetZ,
    rotorLiftCenterZ,
    rotorAuthority,
    aeroAuthority,
    aileronDeflect,
    elevatorDeflect,
    rudderDeflect,
    gyroTorqueYaw,
    pitchDeg,
    rollDeg,
    yawDeg,
    altitudeOffsetM,
    verticalSpeedMs,
    crashStage: 'none',
    crashTimeSec: 0,
    isCrashed: false,
    controllerSaturated: false,
  };
}
