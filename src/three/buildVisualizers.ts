import * as THREE from 'three';
import type { PhysicsState, VisualizerVisibility } from '../types/simulation';
import type { VtolDroneRig } from './buildVtolDrone';

interface VectorArrow {
  group: THREE.Group;
  shaft: THREE.Mesh;
  head: THREE.Mesh;
  mat: THREE.MeshBasicMaterial;
  setLength: (len: number) => void;
}

function createVectorArrow(colorHex: number, radius = 0.045): VectorArrow {
  const group = new THREE.Group();
  const mat = new THREE.MeshBasicMaterial({
    color: colorHex,
    transparent: true,
    opacity: 0.92,
    depthWrite: false,
  });

  const shaftGeo = new THREE.CylinderGeometry(radius, radius, 1, 12);
  shaftGeo.translate(0, 0.5, 0);
  const shaft = new THREE.Mesh(shaftGeo, mat);

  const headGeo = new THREE.ConeGeometry(radius * 2.75, 0.34, 14);
  headGeo.translate(0, 0.17, 0);
  const head = new THREE.Mesh(headGeo, mat);

  group.add(shaft);
  group.add(head);

  const setLength = (len: number) => {
    const safeLen = Math.max(0.001, len);
    if (safeLen < 0.18) {
      group.visible = false;
      return;
    }
    group.visible = true;
    const shaftLen = Math.max(0.05, safeLen - 0.32);
    shaft.scale.set(1, shaftLen, 1);
    head.position.y = shaftLen;
  };

  return { group, shaft, head, mat, setLength };
}

export interface VtolVisualizers {
  group: THREE.Group;
  update: (
    dt: number,
    time: number,
    physics: PhysicsState,
    visuals: VisualizerVisibility,
    drone: VtolDroneRig
  ) => void;
  dispose: () => void;
}

/**
 * Builds dynamic 3D educational physics overlays attached directly to the VTOL drone:
 * - Force vectors (Thrust T, Vertical Ty, Forward Tx, Wing Lift L, Weight W, Drag D)
 * - Laminar/Stall Airflow streamlines over both wings
 * - Swirling Rotor Downwash wake deflected across wings & tail
 * - CG vs CP shift markers & moment arm rail
 * - Gyroscopic Precession reaction torque arc
 */
export function buildVisualizers(drone: VtolDroneRig): VtolVisualizers {
  const group = new THREE.Group();
  const geos: THREE.BufferGeometry[] = [];
  const mats: THREE.Material[] = [];

  // --- 1. Force Vectors Group (attached to bodyTiltGroup so they follow drone motion) ---
  const forceGroup = new THREE.Group();
  drone.bodyTiltGroup.add(forceGroup);

  // Individual rotor thrust arrows mounted inside nacelle local frame (+Y = thrust axis)
  const leftThrustArrow = createVectorArrow(0x38bdf8, 0.048);
  leftThrustArrow.group.position.set(0, 0.18, 0);
  drone.leftRotorAnchor.add(leftThrustArrow.group);

  const rightThrustArrow = createVectorArrow(0x38bdf8, 0.048);
  rightThrustArrow.group.position.set(0, 0.18, 0);
  drone.rightRotorAnchor.add(rightThrustArrow.group);

  // Wing Lift arrow (emerald, rises vertically from moving CP location)
  const wingLiftArrow = createVectorArrow(0x10b981, 0.068);
  forceGroup.add(wingLiftArrow.group);

  // Net Weight arrow (amber, always straight down from CG)
  const weightArrow = createVectorArrow(0xf59e0b, 0.062);
  weightArrow.group.position.set(0, -0.36, 0);
  weightArrow.group.rotation.z = Math.PI; // points straight -Y
  forceGroup.add(weightArrow.group);

  // Forward Thrust component arrow (cyan-white, points +Z)
  const txArrow = createVectorArrow(0x7dd3fc, 0.042);
  txArrow.group.position.set(0, 0.05, 1.35);
  txArrow.group.rotation.x = Math.PI / 2;
  forceGroup.add(txArrow.group);

  // Drag arrow (coral, points -Z from tail)
  const dragArrow = createVectorArrow(0xf43f5e, 0.042);
  dragArrow.group.position.set(0, 0.08, -1.9);
  dragArrow.group.rotation.x = -Math.PI / 2;
  forceGroup.add(dragArrow.group);

  // --- 2. Airflow Streamline Ribbons over Left (+X) & Right (-X) Wings ---
  const airflowGroup = new THREE.Group();
  drone.bodyTiltGroup.add(airflowGroup);

  const ribbonsPerWing = 5;
  const ptsPerRibbon = 26;
  interface RibbonData {
    line: THREE.Line;
    mat: THREE.LineBasicMaterial;
    side: 1 | -1;
    xPos: number;
    phase: number;
  }
  const ribbons: RibbonData[] = [];

  for (const side of [1, -1] as const) {
    for (let i = 0; i < ribbonsPerWing; i++) {
      const xPos = side * (0.98 + i * 0.48);
      const geo = new THREE.BufferGeometry();
      const posArr = new Float32Array(ptsPerRibbon * 3);
      geo.setAttribute('position', new THREE.BufferAttribute(posArr, 3));
      const mat = new THREE.LineBasicMaterial({
        color: 0x38bdf8,
        transparent: true,
        opacity: 0.72,
        depthWrite: false,
      });
      const line = new THREE.Line(geo, mat);
      airflowGroup.add(line);
      ribbons.push({ line, mat, side, xPos, phase: i * 1.15 });
      geos.push(geo);
      mats.push(mat);
    }
  }

  // --- 3. Rotor Downwash Wake Particle Streaks (Deflected back by forward airspeed) ---
  const downwashGroup = new THREE.Group();
  drone.bodyTiltGroup.add(downwashGroup);

  const dwRingsPerRotor = 4;
  interface DownwashRing {
    mesh: THREE.Mesh;
    mat: THREE.MeshBasicMaterial;
    side: 1 | -1;
    offset: number;
  }
  const dwRings: DownwashRing[] = [];
  const dwRingGeo = new THREE.TorusGeometry(1.15, 0.025, 8, 36);
  dwRingGeo.rotateX(Math.PI / 2);
  geos.push(dwRingGeo);

  for (const side of [1, -1] as const) {
    for (let i = 0; i < dwRingsPerRotor; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: 0x93c5fd,
        transparent: true,
        opacity: 0.36,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(dwRingGeo, mat);
      downwashGroup.add(mesh);
      dwRings.push({
        mesh,
        mat,
        side,
        offset: i / dwRingsPerRotor,
      });
      mats.push(mat);
    }
  }

  // --- 4. CG vs CP Shift Markers & Moment Arm Beam ---
  const cpGroup = new THREE.Group();
  drone.bodyTiltGroup.add(cpGroup);

  // CG / Rotor Center Marker (crisp white sphere + cross ring)
  const cgGeo = new THREE.SphereGeometry(0.14, 16, 16);
  const cgMat = new THREE.MeshBasicMaterial({ color: 0xf8fafc, depthTest: false });
  const cgMarker = new THREE.Mesh(cgGeo, cgMat);
  cgMarker.renderOrder = 10;
  cgMarker.position.set(0, 0.92, 0.06);
  cpGroup.add(cgMarker);
  geos.push(cgGeo);
  mats.push(cgMat);

  // Wing CP Marker (bright violet/cyan diamond that slides aft as wing lift grows)
  const cpGeo = new THREE.OctahedronGeometry(0.16, 0);
  const cpMat = new THREE.MeshBasicMaterial({ color: 0xa78bfa, depthTest: false });
  const cpMarker = new THREE.Mesh(cpGeo, cpMat);
  cpMarker.renderOrder = 10;
  cpMarker.position.set(0, 0.92, -0.35);
  cpGroup.add(cpMarker);
  geos.push(cpGeo);
  mats.push(cpMat);

  // Connecting fuselage rail showing exact moment arm distance between CG and CP
  const armGeo = new THREE.BoxGeometry(0.05, 0.05, 1);
  const armMat = new THREE.MeshBasicMaterial({
    color: 0xc4b5fd,
    transparent: true,
    opacity: 0.85,
    depthTest: false,
  });
  const armBeam = new THREE.Mesh(armGeo, armMat);
  armBeam.renderOrder = 9;
  cpGroup.add(armBeam);
  geos.push(armGeo);
  mats.push(armMat);

  // Pitch Moment curved arc indicator near the tail
  const pitchArcGeo = new THREE.TorusGeometry(0.75, 0.036, 10, 32, Math.PI * 0.72);
  pitchArcGeo.rotateY(Math.PI / 2);
  const pitchArcMat = new THREE.MeshBasicMaterial({
    color: 0xfb923c,
    transparent: true,
    opacity: 0.85,
    depthWrite: false,
  });
  const pitchArc = new THREE.Mesh(pitchArcGeo, pitchArcMat);
  pitchArc.position.set(0, 0.35, -1.6);
  const pitchCone = new THREE.Mesh(
    new THREE.ConeGeometry(0.1, 0.28, 12),
    pitchArcMat
  );
  pitchCone.position.set(0, 0.35, -2.35);
  pitchCone.rotation.x = Math.PI;
  cpGroup.add(pitchArc);
  cpGroup.add(pitchCone);
  geos.push(pitchArcGeo);
  mats.push(pitchArcMat);

  // --- 5. Gyroscopic Precession Yaw Torque Arc ---
  const gyroGroup = new THREE.Group();
  drone.bodyTiltGroup.add(gyroGroup);

  const gyroArcGeo = new THREE.TorusGeometry(1.95, 0.048, 12, 56, Math.PI * 1.45);
  gyroArcGeo.rotateX(Math.PI / 2);
  const gyroArcMat = new THREE.MeshBasicMaterial({
    color: 0xf59e0b,
    transparent: true,
    opacity: 0.88,
    depthWrite: false,
  });
  const gyroArc = new THREE.Mesh(gyroArcGeo, gyroArcMat);
  gyroArc.position.set(0, 0.95, 0);
  gyroGroup.add(gyroArc);

  const gyroHead = new THREE.Mesh(
    new THREE.ConeGeometry(0.14, 0.38, 14),
    gyroArcMat
  );
  gyroHead.position.set(1.95, 0.95, 0);
  gyroHead.rotation.x = Math.PI / 2;
  gyroGroup.add(gyroHead);
  geos.push(gyroArcGeo);
  mats.push(gyroArcMat);

  // Reusable color helpers (zero GC in loop)
  const _colLaminar = new THREE.Color(0x38bdf8);
  const _colWarn = new THREE.Color(0xf59e0b);
  const _colStall = new THREE.Color(0xef4444);
  const _colTmp = new THREE.Color();
  const _wingNormalEmissive = new THREE.Color(0x000000);
  const _wingStallEmissive = new THREE.Color(0xdc2626);
  const _ctrlHighlight = new THREE.Color(0xf59e0b);
  const _ctrlNeutral = new THREE.Color(0x000000);
  const _ringLow = new THREE.Color(0x64748b);
  const _ringMid = new THREE.Color(0x38bdf8);
  const _ringHigh = new THREE.Color(0xf59e0b);

  const update = (
    dt: number,
    time: number,
    physics: PhysicsState,
    visuals: VisualizerVisibility,
    rig: VtolDroneRig
  ) => {
    void dt;

    // --- 1. Force Vectors ---
    forceGroup.visible = visuals.forces;
    leftThrustArrow.group.visible = visuals.forces;
    rightThrustArrow.group.visible = visuals.forces;

    if (visuals.forces) {
      const thrustLen = 0.35 + physics.rotorThrustTotal * 1.95;
      const diff = (physics.rpmLeftPct - physics.rpmRightPct) * 0.015;
      leftThrustArrow.setLength(thrustLen + diff);
      rightThrustArrow.setLength(thrustLen - diff);

      wingLiftArrow.group.position.set(0, 0.56, physics.cpOffsetZ);
      wingLiftArrow.setLength(physics.wingLift * 2.55);

      weightArrow.setLength(2.25); // constant reference length for W = 1200 N
      txArrow.setLength(physics.rotorThrustForward * 2.8);
      dragArrow.setLength(physics.drag * 2.6);
    }

    // --- 2. Wing Airflow Streamlines & Stall Separation ---
    airflowGroup.visible = visuals.airflow;
    if (visuals.airflow) {
      const speedFactor = THREE.MathUtils.clamp(0.45 + physics.airspeedKmh / 140, 0.45, 1.85);
      for (const r of ribbons) {
        const risk = r.side === 1 ? physics.stallRiskLeft : physics.stallRiskRight;
        const pos = r.line.geometry.attributes.position.array as Float32Array;

        // Color smoothly shifts cyan -> amber -> red with stall risk
        if (risk < 0.45) {
          _colTmp.lerpColors(_colLaminar, _colWarn, risk / 0.45);
        } else {
          _colTmp.lerpColors(_colWarn, _colStall, (risk - 0.45) / 0.55);
        }
        r.mat.color.copy(_colTmp);
        r.mat.opacity = 0.38 + Math.min(0.55, physics.airspeedKmh / 90 + risk * 0.35);

        for (let i = 0; i < ptsPerRibbon; i++) {
          const u = i / (ptsPerRibbon - 1); // 0 = ahead of leading edge, 1 = behind trailing edge
          const z = 1.65 - u * 4.4;

          // Base airfoil contour hug
          const chordBlend = Math.exp(-Math.pow((z + 0.15) / 0.82, 2));
          let y = 0.52 + chordBlend * 0.19;
          let x = r.xPos;

          // Flow animation wave
          const wave = Math.sin(u * 14 - time * 9.5 * speedFactor + r.phase);

          // Detached vortex turbulence past leading edge when stalling
          if (risk > 0.2 && z < 0.35) {
            const sepDist = THREE.MathUtils.clamp((0.35 - z) / 2.2, 0, 1);
            const turb = risk * risk * sepDist;
            y += turb * (0.48 + wave * 0.28);
            x += turb * Math.cos(u * 18 - time * 11 + r.phase) * 0.22 * r.side;
          } else {
            y += wave * 0.015;
          }

          pos[i * 3 + 0] = x;
          pos[i * 3 + 1] = y;
          pos[i * 3 + 2] = z;
        }
        r.line.geometry.attributes.position.needsUpdate = true;
      }
    }

    // Visual stall glow tint on the stalling wing surface
    const lGlow = Math.max(0, (physics.stallRiskLeft - 0.48) / 0.52);
    const rGlow = Math.max(0, (physics.stallRiskRight - 0.48) / 0.52);
    rig.leftWingMat.emissive.lerpColors(_wingNormalEmissive, _wingStallEmissive, lGlow);
    rig.leftWingMat.emissiveIntensity = lGlow * 0.45;
    rig.rightWingMat.emissive.lerpColors(_wingNormalEmissive, _wingStallEmissive, rGlow);
    rig.rightWingMat.emissiveIntensity = rGlow * 0.45;

    // --- 3. Rotor Downwash Wake Deflection ---
    downwashGroup.visible = visuals.downwash;
    if (visuals.downwash) {
      const tiltRad = THREE.MathUtils.degToRad(90 - physics.tiltDeg);
      const speedSweep = THREE.MathUtils.clamp(physics.airspeedKmh / 105, 0, 1.5);
      const activeAlpha = THREE.MathUtils.clamp(physics.downwashIntensity * 0.72 + 0.08, 0, 0.75);

      for (const dw of dwRings) {
        const cycle = (time * (0.95 + speedSweep * 0.5) + dw.offset) % 1;
        // Start just below rotor nacelle hub, blow down & backward across wing/tail
        const x = dw.side * 3.38;
        const y = 0.65 - cycle * 3.1 * Math.cos(tiltRad * 0.65);
        const z = -0.05 - cycle * (0.25 + speedSweep * 2.85 + Math.sin(tiltRad) * 1.4);

        dw.mesh.position.set(x, y, z);
        dw.mesh.rotation.x = tiltRad * (1 - cycle * 0.25);
        const spread = 0.92 + cycle * 0.52;
        dw.mesh.scale.set(spread, spread, spread);

        dw.mat.color.setHex(physics.downwashIntensity > 0.55 ? 0xf59e0b : 0x60a5fa);
        dw.mat.opacity = activeAlpha * Math.sin(cycle * Math.PI);
      }
    }

    // --- 4. CG vs CP Shift Markers ---
    cpGroup.visible = visuals.cpMarkers;
    if (visuals.cpMarkers) {
      cgMarker.position.set(0, 1.05, physics.rotorLiftCenterZ);
      cpMarker.position.set(0, 1.05, physics.cpOffsetZ);
      cpMarker.rotation.y = time * 1.4;

      const armLen = Math.max(0.02, Math.abs(physics.rotorLiftCenterZ - physics.cpOffsetZ));
      armBeam.scale.set(1, 1, armLen);
      armBeam.position.set(0, 1.05, (physics.rotorLiftCenterZ + physics.cpOffsetZ) * 0.5);

      const momMag = Math.abs(physics.downwashPitchMoment);
      pitchArc.visible = momMag > 0.12;
      pitchCone.visible = momMag > 0.12;
      if (pitchArc.visible) {
        pitchArcMat.opacity = THREE.MathUtils.clamp(0.35 + momMag * 0.65, 0, 0.95);
      }
    }

    // --- 5. Control Authority Highlights (Surfaces + RPM Perimeter Rings) ---
    const aeroHighlight = visuals.controlSurfaces ? physics.aeroAuthority : 0;
    rig.aileronMat.emissive.lerpColors(_ctrlNeutral, _ctrlHighlight, aeroHighlight);
    rig.aileronMat.emissiveIntensity = aeroHighlight * 0.85;
    rig.ruddervatorMat.emissive.lerpColors(_ctrlNeutral, _ctrlHighlight, aeroHighlight);
    rig.ruddervatorMat.emissiveIntensity = aeroHighlight * 0.85;

    const ringVisible = visuals.controlSurfaces || visuals.forces;
    rig.leftRpmRing.visible = ringVisible;
    rig.rightRpmRing.visible = ringVisible;
    if (ringVisible) {
      const lMat = rig.leftRpmRing.material as THREE.MeshBasicMaterial;
      const rMat = rig.rightRpmRing.material as THREE.MeshBasicMaterial;
      const lNorm = physics.rpmLeftPct / 100;
      const rNorm = physics.rpmRightPct / 100;
      lMat.color.lerpColors(lNorm > 0.8 ? _ringMid : _ringLow, _ringHigh, Math.max(0, (lNorm - 0.72) / 0.28));
      rMat.color.lerpColors(rNorm > 0.8 ? _ringMid : _ringLow, _ringHigh, Math.max(0, (rNorm - 0.72) / 0.28));
      lMat.opacity = 0.25 + physics.rotorAuthority * 0.55;
      rMat.opacity = 0.25 + physics.rotorAuthority * 0.55;
      const lScale = 0.95 + lNorm * 0.08;
      const rScale = 0.95 + rNorm * 0.08;
      rig.leftRpmRing.scale.set(lScale, lScale, lScale);
      rig.rightRpmRing.scale.set(rScale, rScale, rScale);
    }

    // --- 6. Gyroscopic Precession Yaw Torque Arc ---
    const gyroMag = Math.abs(physics.gyroTorqueYaw);
    gyroGroup.visible = visuals.gyroTorque && gyroMag > 0.08;
    if (gyroGroup.visible) {
      gyroArcMat.opacity = THREE.MathUtils.clamp(0.35 + gyroMag * 0.65, 0, 0.95);
      gyroGroup.rotation.y = time * (physics.gyroTorqueYaw >= 0 ? 1.8 : -1.8);
      const s = 0.88 + gyroMag * 0.22;
      gyroGroup.scale.set(s, 1, s);
      gyroHead.rotation.x = physics.gyroTorqueYaw >= 0 ? Math.PI / 2 : -Math.PI / 2;
    }
  };

  return {
    group,
    update,
    dispose: () => {
      geos.forEach((g) => g.dispose());
      mats.forEach((m) => m.dispose());
      drone.bodyTiltGroup.remove(forceGroup, airflowGroup, downwashGroup, cpGroup, gyroGroup);
      drone.leftRotorAnchor.remove(leftThrustArrow.group);
      drone.rightRotorAnchor.remove(rightThrustArrow.group);
    },
  };
}
