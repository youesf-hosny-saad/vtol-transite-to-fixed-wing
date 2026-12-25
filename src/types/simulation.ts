export type CameraPresetId =
  | 'chase'
  | 'profile'
  | 'top'
  | 'nacelle'
  | 'tail';

export type ScenarioId =
  | 'optimal'
  | 'earlyDrop'
  | 'asymmetricStall'
  | 'controlOscillation'
  | 'downwashPitch'
  | 'gyroPrecession'
  | 'stallCrash';

export type ChapterId =
  | 'lift-shift'
  | 'stall-zone'
  | 'control-authority'
  | 'interference-cp'
  | 'gyro-precession';

export type FlightPhaseId =
  | 'hover'
  | 'transition-start'
  | 'corridor'
  | 'blending'
  | 'cruise';

export interface VisualizerVisibility {
  forces: boolean;
  airflow: boolean;
  downwash: boolean;
  cpMarkers: boolean;
  controlSurfaces: boolean;
  gyroTorque: boolean;
}

export interface SimulationControls {
  /** Nacelle tilt angle in degrees: 90 = pure vertical hover, 0 = pure horizontal cruise */
  tiltDeg: number;
  /** True airspeed in km/h (0 to 220) */
  airspeedKmh: number;
  /** Pitch / Angle of Attack bias in degrees (-6 to 18) */
  aoaBiasDeg: number;
  /** Whether auto transition playback is running */
  isPlaying: boolean;
  /** Active scenario / failure demonstration */
  scenario: ScenarioId;
  /** Active camera preset */
  cameraPreset: CameraPresetId;
  /** Active chapter index highlighted in the Arabic engineering guide */
  activeChapter: ChapterId;
  /** Visibility toggles for 3D visualizers */
  visuals: VisualizerVisibility;
  /** Procedural audio state */
  audioEnabled: boolean;
}

export interface PhysicsState {
  phase: FlightPhaseId;
  phaseLabelAr: string;
  phaseStatusAr: string;
  severity: 'nominal' | 'caution' | 'critical';

  tiltDeg: number; // 90 hover -> 0 cruise
  tiltRateDegPerSec: number; // d(theta)/dt for gyroscopic precession
  airspeedKmh: number;
  airspeedMs: number;
  aoaDeg: number; // effective angle of attack

  // Forces normalized to Weight (1.0 = 100% of drone weight W = 1200 N)
  weightN: number;
  rotorThrustTotal: number; // T / W
  rotorLiftVertical: number; // Ty / W
  rotorThrustForward: number; // Tx / W
  wingLift: number; // L / W
  totalVerticalForce: number; // (Ty + L) / W
  drag: number; // D / W
  liftImbalance: number; // (Ty + L - W) / W

  // Rotor parameters
  rpmLeftPct: number; // 0..100
  rpmRightPct: number; // 0..100
  leftRotorSpinSign: number;
  rightRotorSpinSign: number;

  // Stall & aerodynamic stability
  stallRiskLeft: number; // 0..1
  stallRiskRight: number; // 0..1
  isStalling: boolean;
  downwashIntensity: number; // 0..1
  downwashPitchMoment: number; // -1..1 (negative nose down, positive nose up)

  // Center of pressure shift relative to CG (meters along fuselage Z; + forward, - aft)
  cpOffsetZ: number;
  rotorLiftCenterZ: number;

  // Control authority blending (sum ≈ 1.0)
  rotorAuthority: number; // 0..1
  aeroAuthority: number; // 0..1
  aileronDeflect: number; // -1..1
  elevatorDeflect: number; // -1..1
  rudderDeflect: number; // -1..1

  // Gyroscopic precession torque (normalized -1..1)
  gyroTorqueYaw: number;

  // Physical attitude & motion response in the 3D scene
  pitchDeg: number;
  rollDeg: number;
  yawDeg: number;
  altitudeOffsetM: number; // vertical excursion relative to nominal flight level
  verticalSpeedMs: number;

  // Catastrophic stall crash state
  crashStage: 'none' | 'stall-entry' | 'unrecoverable-spin' | 'impact';
  crashTimeSec: number;
  isCrashed: boolean;
  controllerSaturated: boolean;
}

export interface EngineeringChapter {
  id: ChapterId;
  number: string;
  titleAr: string;
  shortTitleAr: string;
  equation: string;
  summaryAr: string;
  mechanismPointsAr: string[];
  failureNoteAr: string;
  recommendedCamera: CameraPresetId;
  recommendedTiltDeg: number;
  recommendedAirspeedKmh: number;
  recommendedAoaDeg: number;
  recommendedScenario: ScenarioId;
  highlightVisuals: Partial<VisualizerVisibility>;
}

export interface ScenarioMeta {
  id: ScenarioId;
  labelAr: string;
  shortLabelAr: string;
  descriptionAr: string;
}
