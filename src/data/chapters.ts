import type { EngineeringChapter, ScenarioMeta } from '../types/simulation';

export const SCENARIOS: ScenarioMeta[] = [
  {
    id: 'optimal',
    labelAr: 'Balanced Transition (Flight Controller)',
    shortLabelAr: 'Balanced',
    descriptionAr:
      'The flight controller smoothly transfers aircraft weight from the rotors to the wings.',
  },
  {
    id: 'earlyDrop',
    labelAr: 'Premature Rotor Thrust Drop',
    shortLabelAr: 'Early Drop',
    descriptionAr:
      'Reducing vertical rotor thrust before the wing generates sufficient lift causes an immediate sink.',
  },
  {
    id: 'asymmetricStall',
    labelAr: 'Asymmetric Wing Stall',
    shortLabelAr: 'Wing Stall',
    descriptionAr:
      'The right wing stalls before the left wing at high angle of attack, triggering a sudden roll.',
  },
  {
    id: 'controlOscillation',
    labelAr: 'Control Blending Oscillation',
    shortLabelAr: 'Oscillation',
    descriptionAr:
      'Delayed synchronization between RPM control and aerodynamic surfaces causes violent oscillations.',
  },
  {
    id: 'downwashPitch',
    labelAr: 'Downwash Pitch Moment',
    shortLabelAr: 'Downwash',
    descriptionAr:
      'Turbulent rotor downwash hits the wings and tail, pushing the nose downward unexpectedly.',
  },
  {
    id: 'gyroPrecession',
    labelAr: 'Gyroscopic Precession Torque',
    shortLabelAr: 'Gyroscope',
    descriptionAr:
      'Rapidly tilting high-RPM rotors produces a perpendicular reaction torque that yaws the fuselage.',
  },
  {
    id: 'stallCrash',
    labelAr: 'Unrecoverable Stall & Catastrophic Crash',
    shortLabelAr: 'Stall Crash',
    descriptionAr:
      'The aircraft loses wing lift completely, saturates its controller, enters a spiral dive, and crashes on the runway.',
  },
];

export const ENGINEERING_CHAPTERS: EngineeringChapter[] = [
  {
    id: 'lift-shift',
    number: '01',
    titleAr: 'Complete Lift Source Shift',
    shortTitleAr: 'Lift Transfer',
    equation: 'Ty + L = W  |  T = W (Hover) → L = W (Cruise)',
    summaryAr:
      'In vertical hover, the rotors carry 100% of the aircraft weight while the wings act as dead weight. In horizontal cruise, the wings carry 100% of the weight and the rotors only overcome aerodynamic drag.',
    mechanismPointsAr: [
      'Cyan arrows show rotor vertical thrust (Ty), which decreases as nacelles tilt forward.',
      'Emerald arrow shows wing lift (L), scaling with airspeed squared.',
      'Amber downward arrow represents constant aircraft weight (W = 1200 N).',
    ],
    failureNoteAr:
      'Reducing rotor thrust too early drops the drone immediately; keeping it too high causes ballooning and instability.',
    recommendedCamera: 'profile',
    recommendedTiltDeg: 46,
    recommendedAirspeedKmh: 84,
    recommendedAoaDeg: 5.5,
    recommendedScenario: 'optimal',
    highlightVisuals: {
      forces: true,
      airflow: true,
      downwash: false,
      cpMarkers: false,
      controlSurfaces: false,
      gyroTorque: false,
    },
  },
  {
    id: 'stall-zone',
    number: '02',
    titleAr: 'The Dangerous Stall Corridor',
    shortTitleAr: 'Stall Zone',
    equation: 'L = ½ · ρ · v² · S · CL(α)  |  α > αcrit → Stall',
    summaryAr:
      'Early in the transition, airflow over the wings is very slow while the angle of attack (AoA) can be steep or turbulent. In this grey zone, one wing can stall before the other.',
    mechanismPointsAr: [
      'Blue streamline ribbons show smooth laminar flow hugging the wing camber.',
      'During stall, airflow separates into turbulent red vortices above the stalling wing.',
      'Asymmetric stall induces a sudden roll moment that is difficult to recover at low altitude.',
    ],
    failureNoteAr:
      'Try the "Wing Stall" or "Stall Crash" scenario to see right-wing flow separation and controller saturation.',
    recommendedCamera: 'chase',
    recommendedTiltDeg: 52,
    recommendedAirspeedKmh: 76,
    recommendedAoaDeg: 14.2,
    recommendedScenario: 'asymmetricStall',
    highlightVisuals: {
      forces: true,
      airflow: true,
      downwash: false,
      cpMarkers: false,
      controlSurfaces: true,
      gyroTorque: false,
    },
  },
  {
    id: 'control-authority',
    number: '03',
    titleAr: 'Control Authority Blending',
    shortTitleAr: 'Control Blend',
    equation: 'u = (1 - β(v)) · uRPM + β(v) · uAero',
    summaryAr:
      'In hover, attitude is controlled by varying rotor RPM while wing control surfaces are useless without airflow. In forward flight, ailerons and tail surfaces take over completely.',
    mechanismPointsAr: [
      'Perimeter rings around the nacelles show differential RPM driving hover stability.',
      'Amber-highlighted ailerons and ruddervators gain effectiveness as airspeed climbs.',
      'The blending ratio shifts continuously hundreds of times per second in flight.',
    ],
    failureNoteAr:
      'Any latency or mismatch between RPM and aerodynamic blending triggers violent pitch/roll oscillations.',
    recommendedCamera: 'tail',
    recommendedTiltDeg: 38,
    recommendedAirspeedKmh: 108,
    recommendedAoaDeg: 4.5,
    recommendedScenario: 'controlOscillation',
    highlightVisuals: {
      forces: false,
      airflow: false,
      downwash: false,
      cpMarkers: false,
      controlSurfaces: true,
      gyroTorque: false,
    },
  },
  {
    id: 'interference-cp',
    number: '04',
    titleAr: 'Center of Pressure Shift & Downwash',
    shortTitleAr: 'CP & Downwash',
    equation: 'Mpitch = (xCP - xCG) · L + Mdownwash',
    summaryAr:
      'During transition, turbulent rotor downwash strikes the wings and tail, while the lift pivot shifts aft from the rotor thrust center to the wing center of pressure.',
    mechanismPointsAr: [
      'The white marker indicates the center of gravity and rotor lift center (CG).',
      'The violet diamond moves aft as wing lift grows, tracking the center of pressure (CP).',
      'Deflected flow rings illustrate turbulent rotor wake sweeping over the tailplane.',
    ],
    failureNoteAr:
      'Any uncompensated gap between CG and CP—plus downwash impingement—forces the nose abruptly up or down.',
    recommendedCamera: 'top',
    recommendedTiltDeg: 58,
    recommendedAirspeedKmh: 68,
    recommendedAoaDeg: 5.0,
    recommendedScenario: 'downwashPitch',
    highlightVisuals: {
      forces: true,
      airflow: false,
      downwash: true,
      cpMarkers: true,
      controlSurfaces: false,
      gyroTorque: false,
    },
  },
  {
    id: 'gyro-precession',
    number: '05',
    titleAr: 'Mechanical & Gyroscopic Precession',
    shortTitleAr: 'Gyro Precession',
    equation: 'τgyro = Ωtilt × (I · ωrotor)',
    summaryAr:
      'In tilt-rotor aircraft such as the V-22 Osprey and this drone, tilting a high-RPM rotor generates a perpendicular gyroscopic reaction torque that attempts to twist or yaw the fuselage.',
    mechanismPointsAr: [
      'Curved amber torque arcs appear around the yaw axis whenever nacelles tilt rapidly.',
      'Counter-rotating left and right rotors cancel net torque during nominal balanced flight.',
      'Risk spikes during fast nacelle tilting or asymmetric RPM commands.',
    ],
    failureNoteAr:
      'Flight controllers strictly rate-limit nacelle tilting and apply immediate rudder compensation.',
    recommendedCamera: 'nacelle',
    recommendedTiltDeg: 48,
    recommendedAirspeedKmh: 92,
    recommendedAoaDeg: 3.5,
    recommendedScenario: 'gyroPrecession',
    highlightVisuals: {
      forces: true,
      airflow: false,
      downwash: true,
      cpMarkers: false,
      controlSurfaces: true,
      gyroTorque: true,
    },
  },
];
