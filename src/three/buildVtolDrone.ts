import * as THREE from 'three';
import type { ProceduralTextureSet } from './textures';

export interface VtolDroneRig {
  root: THREE.Group;
  bodyTiltGroup: THREE.Group;
  leftNacellePivot: THREE.Group;
  rightNacellePivot: THREE.Group;
  leftRotorSpin: THREE.Group;
  rightRotorSpin: THREE.Group;
  leftBlurDisc: THREE.Mesh;
  rightBlurDisc: THREE.Mesh;
  leftAileron: THREE.Mesh;
  rightAileron: THREE.Mesh;
  leftRuddervator: THREE.Mesh;
  rightRuddervator: THREE.Mesh;
  leftRpmRing: THREE.Mesh;
  rightRpmRing: THREE.Mesh;
  leftWingMat: THREE.MeshStandardMaterial;
  rightWingMat: THREE.MeshStandardMaterial;
  aileronMat: THREE.MeshStandardMaterial;
  ruddervatorMat: THREE.MeshStandardMaterial;
  leftRotorAnchor: THREE.Object3D;
  rightRotorAnchor: THREE.Object3D;
  wingCenterAnchor: THREE.Object3D;
  dispose: () => void;
}

/**
 * Helper to create a smooth tapered extruded airfoil shape oriented along Z (chord)
 * and extruded along X (span).
 */
function createAirfoilGeometry(
  chord: number,
  thickness: number,
  span: number
): THREE.ExtrudeGeometry {
  const shape = new THREE.Shape();
  // Coordinates in (x=chord along +Z after rotation, y=thickness)
  shape.moveTo(chord * 0.5, 0); // leading edge
  shape.bezierCurveTo(
    chord * 0.34,
    thickness * 0.65,
    chord * 0.08,
    thickness * 0.52,
    -chord * 0.5,
    0.008
  ); // upper camber
  shape.lineTo(-chord * 0.5, -0.008); // trailing edge
  shape.bezierCurveTo(
    chord * 0.05,
    -thickness * 0.24,
    chord * 0.34,
    -thickness * 0.38,
    chord * 0.5,
    0
  ); // lower surface

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: span,
    bevelEnabled: true,
    bevelSegments: 2,
    steps: 1,
    bevelSize: 0.012,
    bevelThickness: 0.014,
  });
  // Rotate so chord runs along +Z (leading edge at +Z) and span runs along +X
  geo.rotateY(-Math.PI / 2);
  geo.center();
  return geo;
}

/**
 * Creates a sculpted 3-blade twisted propeller hub assembly.
 */
function createRotorAssembly(
  bladeMat: THREE.Material,
  tipMat: THREE.Material,
  titaniumMat: THREE.Material,
  spinnerMat: THREE.Material,
  blurTex: THREE.Texture,
  ringColor: number
): {
  spinGroup: THREE.Group;
  blurDisc: THREE.Mesh;
  rpmRing: THREE.Mesh;
} {
  const spinGroup = new THREE.Group();

  // Machined spinner cone pointing along +Y (thrust direction)
  const spinnerPoints = [
    new THREE.Vector2(0.0, 0.36),
    new THREE.Vector2(0.09, 0.31),
    new THREE.Vector2(0.17, 0.19),
    new THREE.Vector2(0.21, 0.04),
    new THREE.Vector2(0.19, -0.06),
    new THREE.Vector2(0.0, -0.06),
  ];
  const spinnerGeo = new THREE.LatheGeometry(spinnerPoints, 28);
  const spinner = new THREE.Mesh(spinnerGeo, spinnerMat);
  spinner.castShadow = true;
  spinGroup.add(spinner);

  // Titanium blade collar ring
  const hubRing = new THREE.Mesh(
    new THREE.CylinderGeometry(0.22, 0.22, 0.09, 20),
    titaniumMat
  );
  hubRing.position.y = 0.01;
  spinGroup.add(hubRing);

  // 3 swept composite blades with yellow/amber tip stripes
  const bladeLength = 1.48;
  const bladeGeo = new THREE.BoxGeometry(bladeLength, 0.024, 0.145);
  bladeGeo.translate(bladeLength / 2 + 0.12, 0, 0);

  const tipGeo = new THREE.BoxGeometry(0.18, 0.028, 0.14);
  tipGeo.translate(bladeLength + 0.06, 0, 0);

  const rootGeo = new THREE.CylinderGeometry(0.042, 0.052, 0.24, 12);
  rootGeo.rotateZ(Math.PI / 2);
  rootGeo.translate(0.22, 0, 0);

  for (let i = 0; i < 3; i++) {
    const bladeHolder = new THREE.Group();
    bladeHolder.rotation.y = (i * Math.PI * 2) / 3;

    const root = new THREE.Mesh(rootGeo, titaniumMat);
    bladeHolder.add(root);

    const blade = new THREE.Mesh(bladeGeo, bladeMat);
    blade.rotation.x = 0.18; // aerodynamic collective pitch
    blade.position.y = 0.02;
    blade.castShadow = true;
    bladeHolder.add(blade);

    const tip = new THREE.Mesh(tipGeo, tipMat);
    tip.rotation.x = 0.18;
    tip.position.y = 0.02;
    bladeHolder.add(tip);

    spinGroup.add(bladeHolder);
  }

  // Translucent motion-blur rotor disc
  const blurGeo = new THREE.CircleGeometry(1.63, 40);
  blurGeo.rotateX(-Math.PI / 2);
  const blurMat = new THREE.MeshBasicMaterial({
    map: blurTex,
    transparent: true,
    opacity: 0.72,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const blurDisc = new THREE.Mesh(blurGeo, blurMat);
  blurDisc.position.y = 0.03;

  // Educational RPM Differential Ring around rotor perimeter
  const rpmRingGeo = new THREE.TorusGeometry(1.74, 0.032, 12, 56);
  rpmRingGeo.rotateX(Math.PI / 2);
  const rpmRingMat = new THREE.MeshBasicMaterial({
    color: ringColor,
    transparent: true,
    opacity: 0.65,
    depthWrite: false,
  });
  const rpmRing = new THREE.Mesh(rpmRingGeo, rpmRingMat);
  rpmRing.position.y = 0.03;

  return { spinGroup, blurDisc, rpmRing };
}

/**
 * Builds a sleek, multi-part procedural Tilt-Rotor VTOL Drone inspired by
 * next-gen aerospace UAVs (V-22 Osprey / Joby / stealth tilt-rotor hybrid).
 * Coordinate convention:
 *   +Z = Forward (Nose)
 *   +Y = Up
 *   +X = Left wing, -X = Right wing
 */
export function buildVtolDrone(textures: ProceduralTextureSet): VtolDroneRig {
  const root = new THREE.Group();
  const bodyTiltGroup = new THREE.Group();
  root.add(bodyTiltGroup);

  const geometriesToDispose: THREE.BufferGeometry[] = [];
  const materialsToDispose: THREE.Material[] = [];

  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    geometriesToDispose.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    materialsToDispose.push(m);
    return m;
  };

  // --- PBR Material Palette (distinct roughness/metalness contrast) ---
  const hullCompositeMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xdce4ee,
      roughness: 0.28,
      metalness: 0.12,
    })
  );

  const carbonMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: textures.carbonAlbedo,
      bumpMap: textures.carbonBump,
      bumpScale: 0.015,
      roughness: 0.56,
      metalness: 0.22,
    })
  );

  const gunmetalMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x3a4656,
      roughness: 0.34,
      metalness: 0.84,
    })
  );

  const titaniumMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0xbec8d6,
      roughness: 0.2,
      metalness: 0.92,
      clearcoat: 0.4,
      clearcoatRoughness: 0.2,
    })
  );

  const canopyGlassMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0x0b2238,
      roughness: 0.08,
      metalness: 0.25,
      clearcoat: 1.0,
      clearcoatRoughness: 0.05,
      envMapIntensity: 1.5,
    })
  );

  const safetyAmberMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xf59e0b,
      roughness: 0.38,
      metalness: 0.15,
    })
  );

  const leftWingMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xd3dde9,
      roughness: 0.32,
      metalness: 0.14,
      emissive: 0x000000,
      emissiveIntensity: 0.0,
    })
  );

  const rightWingMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xd3dde9,
      roughness: 0.32,
      metalness: 0.14,
      emissive: 0x000000,
      emissiveIntensity: 0.0,
    })
  );

  const aileronMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x334155,
      roughness: 0.4,
      metalness: 0.3,
      emissive: 0x000000,
      emissiveIntensity: 0,
    })
  );

  const ruddervatorMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x334155,
      roughness: 0.4,
      metalness: 0.3,
      emissive: 0x000000,
      emissiveIntensity: 0,
    })
  );

  // --- 1. Primary Fuselage (Sculpted stealth profile via Lathe + Dorsal Spine) ---
  const fuseProfile = [
    new THREE.Vector2(0.0, 2.55), // nose tip
    new THREE.Vector2(0.18, 2.38),
    new THREE.Vector2(0.36, 1.98),
    new THREE.Vector2(0.5, 1.38),
    new THREE.Vector2(0.56, 0.55),
    new THREE.Vector2(0.52, -0.45),
    new THREE.Vector2(0.41, -1.45),
    new THREE.Vector2(0.26, -2.35),
    new THREE.Vector2(0.14, -2.95),
    new THREE.Vector2(0.0, -3.08), // tail cone
  ];
  const fuseGeo = trackGeo(new THREE.LatheGeometry(fuseProfile, 32));
  fuseGeo.rotateX(Math.PI / 2); // align nose to +Z
  fuseGeo.scale(1.06, 0.72, 1.0); // sleek flattened fuselage
  const fuselage = new THREE.Mesh(fuseGeo, hullCompositeMat);
  fuselage.castShadow = true;
  fuselage.receiveShadow = true;
  bodyTiltGroup.add(fuselage);

  // Carbon belly keel & lower avionics bay
  const bellyGeo = trackGeo(new THREE.BoxGeometry(0.76, 0.16, 3.25));
  const belly = new THREE.Mesh(bellyGeo, carbonMat);
  belly.position.set(0, -0.34, 0.05);
  belly.castShadow = true;
  bodyTiltGroup.add(belly);

  // Forward tinted autonomous sensor visor
  const canopyGeo = trackGeo(new THREE.SphereGeometry(0.38, 24, 18));
  canopyGeo.scale(1.05, 0.56, 2.15);
  const canopy = new THREE.Mesh(canopyGeo, canopyGlassMat);
  canopy.position.set(0, 0.25, 1.16);
  canopy.rotation.x = 0.12;
  bodyTiltGroup.add(canopy);

  // Under-nose EO/IR gimbal turret
  const turretBase = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.17, 0.2, 0.12, 20)),
    gunmetalMat
  );
  turretBase.position.set(0, -0.32, 1.56);
  bodyTiltGroup.add(turretBase);

  const turretBall = new THREE.Mesh(
    trackGeo(new THREE.SphereGeometry(0.165, 20, 16)),
    gunmetalMat
  );
  turretBall.position.set(0, -0.42, 1.56);
  bodyTiltGroup.add(turretBall);

  const lensRing = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.085, 0.095, 0.06, 20)),
    titaniumMat
  );
  lensRing.rotation.x = Math.PI / 2;
  lensRing.position.set(0, -0.42, 1.71);
  bodyTiltGroup.add(lensRing);

  const lensGlass = new THREE.Mesh(
    trackGeo(new THREE.CircleGeometry(0.072, 20)),
    canopyGlassMat
  );
  lensGlass.position.set(0, -0.42, 1.742);
  bodyTiltGroup.add(lensGlass);

  // Dorsal spine / satcom ridge running from wing box to tail
  const spineGeo = trackGeo(new THREE.BoxGeometry(0.32, 0.22, 3.05));
  const spine = new THREE.Mesh(spineGeo, carbonMat);
  spine.position.set(0, 0.34, -0.58);
  spine.castShadow = true;
  bodyTiltGroup.add(spine);

  // Subtle aerodynamic safety stripe on nose
  const stripeGeo = trackGeo(new THREE.BoxGeometry(0.09, 0.03, 1.1));
  const noseStripe = new THREE.Mesh(stripeGeo, safetyAmberMat);
  noseStripe.position.set(0, 0.24, 1.98);
  noseStripe.rotation.x = 0.26;
  bodyTiltGroup.add(noseStripe);

  // --- 2. High-Mounted Main Wing (Left +X, Right -X) ---
  const wingCenterAnchor = new THREE.Object3D();
  wingCenterAnchor.position.set(0, 0.44, -0.15);
  bodyTiltGroup.add(wingCenterAnchor);

  // Central carry-through wing box
  const centerWingGeo = trackGeo(createAirfoilGeometry(1.18, 0.19, 1.48));
  const centerWing = new THREE.Mesh(centerWingGeo, carbonMat);
  centerWing.position.set(0, 0.44, -0.15);
  centerWing.castShadow = true;
  bodyTiltGroup.add(centerWing);

  // Left Wing (+X)
  const wingSpan = 2.65;
  const wingGeo = trackGeo(createAirfoilGeometry(1.06, 0.16, wingSpan));
  const leftWing = new THREE.Mesh(wingGeo, leftWingMat);
  leftWing.position.set(1.98, 0.45, -0.22);
  leftWing.rotation.y = -0.04; // subtle forward sweep for tilt-rotor clearance
  leftWing.castShadow = true;
  leftWing.receiveShadow = true;
  bodyTiltGroup.add(leftWing);

  // Right Wing (-X)
  const rightWing = new THREE.Mesh(wingGeo, rightWingMat);
  rightWing.position.set(-1.98, 0.45, -0.22);
  rightWing.rotation.y = 0.04;
  rightWing.castShadow = true;
  rightWing.receiveShadow = true;
  bodyTiltGroup.add(rightWing);

  // Left & Right Animated Ailerons (pivoted at trailing edge hinge)
  const aileronGeo = trackGeo(new THREE.BoxGeometry(1.48, 0.055, 0.28));
  aileronGeo.translate(0, 0, -0.14);

  const leftAileron = new THREE.Mesh(aileronGeo, aileronMat);
  leftAileron.position.set(1.92, 0.44, -0.76);
  leftAileron.rotation.y = -0.04;
  bodyTiltGroup.add(leftAileron);

  const rightAileron = new THREE.Mesh(aileronGeo, aileronMat);
  rightAileron.position.set(-1.92, 0.44, -0.76);
  rightAileron.rotation.y = 0.04;
  bodyTiltGroup.add(rightAileron);

  // Wing root aerodynamic fairings
  const fairingGeo = trackGeo(new THREE.BoxGeometry(0.28, 0.24, 1.32));
  const leftFairing = new THREE.Mesh(fairingGeo, gunmetalMat);
  leftFairing.position.set(0.66, 0.36, -0.18);
  bodyTiltGroup.add(leftFairing);
  const rightFairing = new THREE.Mesh(fairingGeo, gunmetalMat);
  rightFairing.position.set(-0.66, 0.36, -0.18);
  bodyTiltGroup.add(rightFairing);

  // --- 3. Sleek V-Tail Empennage with Animated Ruddervators ---
  const tailGeo = trackGeo(createAirfoilGeometry(0.68, 0.09, 1.56));
  const rudGeo = trackGeo(new THREE.BoxGeometry(1.18, 0.04, 0.22));
  rudGeo.translate(0, 0, -0.11);

  const leftTailGroup = new THREE.Group();
  leftTailGroup.position.set(0.18, 0.26, -2.55);
  leftTailGroup.rotation.z = 0.62; // ~35 deg V-tail dihedral
  const leftTailFin = new THREE.Mesh(tailGeo, hullCompositeMat);
  leftTailFin.position.set(0.76, 0, 0);
  leftTailFin.rotation.y = -0.16;
  leftTailFin.castShadow = true;
  leftTailGroup.add(leftTailFin);

  const leftRuddervator = new THREE.Mesh(rudGeo, ruddervatorMat);
  leftRuddervator.position.set(0.78, 0, -0.34);
  leftRuddervator.rotation.y = -0.16;
  leftTailGroup.add(leftRuddervator);
  bodyTiltGroup.add(leftTailGroup);

  const rightTailGroup = new THREE.Group();
  rightTailGroup.position.set(-0.18, 0.26, -2.55);
  rightTailGroup.rotation.z = -0.62;
  const rightTailFin = new THREE.Mesh(tailGeo, hullCompositeMat);
  rightTailFin.position.set(-0.76, 0, 0);
  rightTailFin.rotation.y = 0.16;
  rightTailFin.castShadow = true;
  rightTailGroup.add(rightTailFin);

  const rightRuddervator = new THREE.Mesh(rudGeo, ruddervatorMat);
  rightRuddervator.position.set(-0.78, 0, -0.34);
  rightRuddervator.rotation.y = 0.16;
  rightTailGroup.add(rightRuddervator);
  bodyTiltGroup.add(rightTailGroup);

  // Subtle navigation lights on tail tips (static, no pulsing dots)
  const navRed = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.08, 0.05, 0.14)),
    trackMat(new THREE.MeshBasicMaterial({ color: 0xef4444 }))
  );
  navRed.position.set(-3.3, 0.45, -0.16);
  bodyTiltGroup.add(navRed);

  const navGreen = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.08, 0.05, 0.14)),
    trackMat(new THREE.MeshBasicMaterial({ color: 0x10b981 }))
  );
  navGreen.position.set(3.3, 0.45, -0.16);
  bodyTiltGroup.add(navGreen);

  // --- 4. Wingtip Tilt Nacelles & Prop-Rotors ---
  const createNacellePod = (sideSign: 1 | -1) => {
    const pivot = new THREE.Group();
    // Slightly ahead of CG so rotor thrust center is near z = +0.06
    pivot.position.set(sideSign * 3.38, 0.45, -0.05);

    // Fixed titanium pivot collar attached to wingtip
    const collarGeo = trackGeo(new THREE.CylinderGeometry(0.18, 0.18, 0.42, 20));
    collarGeo.rotateZ(Math.PI / 2);
    const collar = new THREE.Mesh(collarGeo, titaniumMat);
    collar.position.set(sideSign * 3.22, 0.45, -0.05);
    bodyTiltGroup.add(collar);

    // Nacelle cowling (oriented vertically along +Y at tiltDeg=90°)
    const podPoints = [
      new THREE.Vector2(0.0, 0.56),
      new THREE.Vector2(0.24, 0.52),
      new THREE.Vector2(0.32, 0.34),
      new THREE.Vector2(0.34, -0.05),
      new THREE.Vector2(0.3, -0.45),
      new THREE.Vector2(0.22, -0.78),
      new THREE.Vector2(0.11, -0.96),
      new THREE.Vector2(0.0, -0.98),
    ];
    const podGeo = trackGeo(new THREE.LatheGeometry(podPoints, 28));
    const pod = new THREE.Mesh(podGeo, carbonMat);
    pod.castShadow = true;
    pod.receiveShadow = true;
    pivot.add(pod);

    // Brushed titanium upper shroud ring
    const shroud = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.34, 0.35, 0.18, 24)),
      titaniumMat
    );
    shroud.position.y = 0.25;
    pivot.add(shroud);

    // Safety accent collar on nacelle
    const accentBand = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.348, 0.348, 0.05, 24)),
      safetyAmberMat
    );
    accentBand.position.y = 0.08;
    pivot.add(accentBand);

    // Exhaust / cooling duct rear ring
    const exhaust = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.14, 0.18, 0.14, 18)),
      gunmetalMat
    );
    exhaust.position.y = -0.84;
    pivot.add(exhaust);

    // Rotor assembly mounted on top of nacelle (+Y)
    const rotorAnchor = new THREE.Object3D();
    rotorAnchor.position.y = 0.6;
    pivot.add(rotorAnchor);

    const { spinGroup, blurDisc, rpmRing } = createRotorAssembly(
      gunmetalMat,
      safetyAmberMat,
      titaniumMat,
      hullCompositeMat,
      textures.rotorBlurTex,
      0x38bdf8
    );
    rotorAnchor.add(spinGroup);
    rotorAnchor.add(blurDisc);
    rotorAnchor.add(rpmRing);

    bodyTiltGroup.add(pivot);
    return { pivot, spinGroup, blurDisc, rpmRing, rotorAnchor };
  };

  const leftPod = createNacellePod(1);
  const rightPod = createNacellePod(-1);

  // --- 5. Sleek Twin Carbon Landing Skids ---
  const skidGeo = trackGeo(new THREE.CylinderGeometry(0.042, 0.042, 2.35, 14));
  skidGeo.rotateX(Math.PI / 2);

  const strutGeo = trackGeo(new THREE.CylinderGeometry(0.028, 0.032, 0.72, 10));

  for (const s of [1, -1]) {
    const skid = new THREE.Mesh(skidGeo, gunmetalMat);
    skid.position.set(s * 0.72, -0.84, 0.06);
    skid.castShadow = true;
    bodyTiltGroup.add(skid);

    // Curved upturned front skid tip
    const tip = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.035, 0.042, 0.28, 12)),
      gunmetalMat
    );
    tip.position.set(s * 0.72, -0.78, 1.32);
    tip.rotation.x = Math.PI / 2 - 0.45;
    bodyTiltGroup.add(tip);

    // Front and rear diagonal struts
    for (const zPos of [0.64, -0.54]) {
      const strut = new THREE.Mesh(strutGeo, titaniumMat);
      strut.position.set(s * 0.52, -0.56, zPos);
      strut.rotation.z = s * 0.58;
      bodyTiltGroup.add(strut);
    }
  }

  return {
    root,
    bodyTiltGroup,
    leftNacellePivot: leftPod.pivot,
    rightNacellePivot: rightPod.pivot,
    leftRotorSpin: leftPod.spinGroup,
    rightRotorSpin: rightPod.spinGroup,
    leftBlurDisc: leftPod.blurDisc,
    rightBlurDisc: rightPod.blurDisc,
    leftAileron,
    rightAileron,
    leftRuddervator,
    rightRuddervator,
    leftRpmRing: leftPod.rpmRing,
    rightRpmRing: rightPod.rpmRing,
    leftWingMat,
    rightWingMat,
    aileronMat,
    ruddervatorMat,
    leftRotorAnchor: leftPod.rotorAnchor,
    rightRotorAnchor: rightPod.rotorAnchor,
    wingCenterAnchor,
    dispose: () => {
      geometriesToDispose.forEach((g) => g.dispose());
      materialsToDispose.forEach((m) => m.dispose());
    },
  };
}
