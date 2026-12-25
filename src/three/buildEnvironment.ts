import * as THREE from 'three';
import type { ProceduralTextureSet } from './textures';

export interface FlightEnvironment {
  group: THREE.Group;
  contactShadow: THREE.Mesh;
  update: (dt: number, airspeedMs: number, droneAltitudeM: number, tiltDeg: number) => void;
  dispose: () => void;
}

/**
 * Generates an expansive 6th-gen aircraft flight-test environment:
 * - Atmospheric daylight sky dome shader with crisp solar disc & horizon glow
 * - Rolling canyon/desert-ridge procedural terrain extending far into fog
 * - VTOL test range runway strip & helipad scrolling according to true airspeed
 * - Layered drifting cloud puffs & speed streak particles
 */
export function buildEnvironment(
  textures: ProceduralTextureSet
): FlightEnvironment {
  const group = new THREE.Group();
  const geos: THREE.BufferGeometry[] = [];
  const mats: THREE.Material[] = [];

  // 1. Sky Dome Shader (clean high-altitude daylight-golden aerospace mood)
  const skyGeo = new THREE.SphereGeometry(280, 32, 20);
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      topColor: { value: new THREE.Color(0x0f2544) },
      midColor: { value: new THREE.Color(0x28588a) },
      horizonColor: { value: new THREE.Color(0xb6cde0) },
      sunDir: { value: new THREE.Vector3(0.55, 0.34, 0.76).normalize() },
      sunColor: { value: new THREE.Color(0xfff1d6) },
    },
    vertexShader: `
      varying vec3 vWorldPos;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform vec3 topColor;
      uniform vec3 midColor;
      uniform vec3 horizonColor;
      uniform vec3 sunDir;
      uniform vec3 sunColor;
      varying vec3 vWorldPos;
      void main() {
        vec3 dir = normalize(vWorldPos);
        float h = clamp(dir.y, 0.0, 1.0);
        vec3 col = mix(horizonColor, midColor, smoothstep(0.0, 0.32, h));
        col = mix(col, topColor, smoothstep(0.28, 0.92, h));
        float sunAmt = max(dot(dir, sunDir), 0.0);
        col += sunColor * pow(sunAmt, 24.0) * 0.28;
        col += sunColor * pow(sunAmt, 260.0) * 0.85;
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  const skyDome = new THREE.Mesh(skyGeo, skyMat);
  group.add(skyDome);
  geos.push(skyGeo);
  mats.push(skyMat);

  // 2. Expansive Terrain Mesh with mesas & ridges outside the flat runway corridor
  const terrainSize = 360;
  const terrainGeo = new THREE.PlaneGeometry(terrainSize, terrainSize, 72, 72);
  terrainGeo.rotateX(-Math.PI / 2);

  const posAttr = terrainGeo.attributes.position as THREE.BufferAttribute;
  const colors = new Float32Array(posAttr.count * 3);
  const cLow = new THREE.Color(0x7c7469);
  const cMid = new THREE.Color(0x9a8c79);
  const cRidge = new THREE.Color(0x636b75);
  const tmpColor = new THREE.Color();

  for (let i = 0; i < posAttr.count; i++) {
    const x = posAttr.getX(i);
    const z = posAttr.getZ(i);
    const absX = Math.abs(x);

    // Keep central flight-test runway valley flat
    const corridorMask = THREE.MathUtils.smoothstep(absX, 18, 52);
    const ridge1 = Math.sin(x * 0.048 + 0.6) * Math.cos(z * 0.036) * 14;
    const ridge2 = Math.sin(x * 0.11 - z * 0.08) * 5.2;
    const mesa = Math.max(0, Math.sin(x * 0.025 + 1.4) * Math.cos(z * 0.022 + 0.9)) * 26;
    const y = (ridge1 + ridge2 + mesa) * corridorMask;
    posAttr.setY(i, Math.max(-2.5, y));

    const hNorm = THREE.MathUtils.clamp((y + 2) / 30, 0, 1);
    if (hNorm < 0.45) {
      tmpColor.lerpColors(cLow, cMid, hNorm / 0.45);
    } else {
      tmpColor.lerpColors(cMid, cRidge, (hNorm - 0.45) / 0.55);
    }
    colors[i * 3] = tmpColor.r;
    colors[i * 3 + 1] = tmpColor.g;
    colors[i * 3 + 2] = tmpColor.b;
  }
  terrainGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  terrainGeo.computeVertexNormals();

  const terrainMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.94,
    metalness: 0.02,
    flatShading: true,
  });
  const terrain = new THREE.Mesh(terrainGeo, terrainMat);
  terrain.position.y = -11.5;
  terrain.receiveShadow = true;
  group.add(terrain);
  geos.push(terrainGeo);
  mats.push(terrainMat);

  // 3. Flight Test Runway Strip & Helipad scrolling directly below the drone
  const runwayGeo = new THREE.PlaneGeometry(16, 220);
  runwayGeo.rotateX(-Math.PI / 2);
  const runwayMat = new THREE.MeshStandardMaterial({
    map: textures.runwayTex,
    roughness: 0.85,
    metalness: 0.04,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  const runway = new THREE.Mesh(runwayGeo, runwayMat);
  runway.position.y = -11.36;
  runway.receiveShadow = true;
  group.add(runway);
  geos.push(runwayGeo);
  mats.push(runwayMat);

  // Subtle range distance pylon markers flanking the runway corridor (InstancedMesh)
  const pylonGeo = new THREE.BoxGeometry(0.45, 3.2, 0.45);
  const pylonMat = new THREE.MeshStandardMaterial({
    color: 0xe2e8f0,
    roughness: 0.5,
    metalness: 0.35,
  });
  const pylonCount = 24;
  const pylons = new THREE.InstancedMesh(pylonGeo, pylonMat, pylonCount);
  const dummy = new THREE.Object3D();
  const pylonZOffsets: number[] = [];
  for (let i = 0; i < pylonCount; i++) {
    const side = i % 2 === 0 ? 1 : -1;
    const row = Math.floor(i / 2);
    const z = (row - pylonCount / 4) * 20;
    pylonZOffsets.push(z);
    dummy.position.set(side * 15, -9.8, z);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    pylons.setMatrixAt(i, dummy.matrix);
  }
  pylons.instanceMatrix.needsUpdate = true;
  pylons.frustumCulled = false;
  group.add(pylons);
  geos.push(pylonGeo);
  mats.push(pylonMat);

  // 4. Soft Contact Shadow Plane directly beneath drone (projected onto runway height)
  const shadowGeo = new THREE.PlaneGeometry(8.2, 6.2);
  shadowGeo.rotateX(-Math.PI / 2);
  const shadowMat = new THREE.MeshBasicMaterial({
    map: textures.contactShadowTex,
    transparent: true,
    opacity: 0.42,
    depthWrite: false,
  });
  const contactShadow = new THREE.Mesh(shadowGeo, shadowMat);
  contactShadow.position.y = -11.32;
  group.add(contactShadow);
  geos.push(shadowGeo);
  mats.push(shadowMat);

  // 5. Layered Floating Clouds (InstancedMesh moving relative to drone airspeed)
  const cloudGeo = new THREE.IcosahedronGeometry(1, 1);
  const cloudMat = new THREE.MeshStandardMaterial({
    color: 0xf4f8fc,
    roughness: 0.96,
    metalness: 0.0,
    transparent: true,
    opacity: 0.72,
  });
  const cloudCount = 46;
  const clouds = new THREE.InstancedMesh(cloudGeo, cloudMat, cloudCount);
  const cloudData: { x: number; y: number; z: number; sx: number; sy: number; sz: number }[] = [];

  for (let i = 0; i < cloudCount; i++) {
    // Keep center flight path clear of clouds
    const side = i % 2 === 0 ? 1 : -1;
    const x = side * (22 + ((i * 29) % 105));
    const y = 8 + ((i * 17) % 34);
    const z = ((i * 37) % 260) - 130;
    const sx = 6 + (i % 5) * 3.1;
    const sy = 1.8 + (i % 3) * 0.95;
    const sz = 7 + (i % 4) * 3.5;
    cloudData.push({ x, y, z, sx, sy, sz });
    dummy.position.set(x, y, z);
    dummy.scale.set(sx, sy, sz);
    dummy.updateMatrix();
    clouds.setMatrixAt(i, dummy.matrix);
  }
  clouds.instanceMatrix.needsUpdate = true;
  clouds.frustumCulled = false;
  group.add(clouds);
  geos.push(cloudGeo);
  mats.push(cloudMat);

  // 6. Subtle Airspeed Reference Streaks passing past the aircraft (feels fast like a 6th-gen jet sim!)
  const streakCount = 42;
  const streakPositions = new Float32Array(streakCount * 2 * 3);
  const streakMeta: { x: number; y: number; z: number; len: number }[] = [];
  for (let i = 0; i < streakCount; i++) {
    const angle = (i * 2.3999) % (Math.PI * 2);
    const r = 4.8 + (i % 7) * 1.45;
    const x = Math.cos(angle) * r;
    const y = Math.sin(angle) * r * 0.55;
    const z = ((i * 11.3) % 44) - 22;
    const len = 1.8 + (i % 4) * 0.9;
    streakMeta.push({ x, y, z, len });
  }
  const streakGeo = new THREE.BufferGeometry();
  streakGeo.setAttribute('position', new THREE.BufferAttribute(streakPositions, 3));
  const streakMat = new THREE.LineBasicMaterial({
    color: 0xe0f2fe,
    transparent: true,
    opacity: 0.0,
    depthWrite: false,
  });
  const streaks = new THREE.LineSegments(streakGeo, streakMat);
  group.add(streaks);
  geos.push(streakGeo);
  mats.push(streakMat);

  const update = (
    dt: number,
    airspeedMs: number,
    droneAltitudeM: number,
    tiltDeg: number
  ) => {
    // Scroll runway UV toward -Z as drone flies forward toward +Z
    textures.runwayTex.offset.y -= airspeedMs * dt * 0.0135;

    // Move distance pylons past the drone
    for (let i = 0; i < pylonCount; i++) {
      pylonZOffsets[i] -= airspeedMs * dt * 0.65;
      if (pylonZOffsets[i] < -110) pylonZOffsets[i] += 220;
      const side = i % 2 === 0 ? 1 : -1;
      dummy.position.set(side * 15, -9.8, pylonZOffsets[i]);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      pylons.setMatrixAt(i, dummy.matrix);
    }
    pylons.instanceMatrix.needsUpdate = true;

    // Drift clouds gently opposite flight direction
    const cloudSpeed = Math.max(1.2, airspeedMs * 0.42);
    for (let i = 0; i < cloudCount; i++) {
      const c = cloudData[i];
      c.z -= cloudSpeed * dt;
      if (c.z < -135) c.z += 270;
      dummy.position.set(c.x, c.y, c.z);
      dummy.scale.set(c.sx, c.sy, c.sz);
      dummy.updateMatrix();
      clouds.setMatrixAt(i, dummy.matrix);
    }
    clouds.instanceMatrix.needsUpdate = true;

    // Update speed streaks (fade in above 35 km/h / ~10 m/s)
    const streakOpacity = THREE.MathUtils.clamp((airspeedMs - 8) / 38, 0, 0.42);
    streakMat.opacity = streakOpacity;
    if (streakOpacity > 0.01) {
      const arr = streakGeo.attributes.position.array as Float32Array;
      const streakSpeed = Math.max(12, airspeedMs * 1.15);
      for (let i = 0; i < streakCount; i++) {
        const s = streakMeta[i];
        s.z -= streakSpeed * dt;
        if (s.z < -22) s.z += 44;
        const dynamicLen = s.len * (0.45 + airspeedMs / 35);
        arr[i * 6 + 0] = s.x;
        arr[i * 6 + 1] = s.y;
        arr[i * 6 + 2] = s.z;
        arr[i * 6 + 3] = s.x;
        arr[i * 6 + 4] = s.y;
        arr[i * 6 + 5] = s.z - dynamicLen;
      }
      streakGeo.attributes.position.needsUpdate = true;
    }

    // Contact shadow softens & widens slightly as drone climbs or tilts
    const shadowScale = 1.0 + Math.max(0, droneAltitudeM * 0.08) + (1 - tiltDeg / 90) * 0.06;
    contactShadow.scale.set(shadowScale, 1, shadowScale);
    shadowMat.opacity = THREE.MathUtils.clamp(0.42 - droneAltitudeM * 0.05, 0.16, 0.48);
  };

  return {
    group,
    contactShadow,
    update,
    dispose: () => {
      geos.forEach((g) => g.dispose());
      mats.forEach((m) => m.dispose());
    },
  };
}
