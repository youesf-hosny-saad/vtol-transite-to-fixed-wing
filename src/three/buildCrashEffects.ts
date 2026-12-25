import * as THREE from 'three';

export interface CrashEffectsRig {
  group: THREE.Group;
  triggerImpact: () => void;
  reset: () => void;
  update: (dt: number) => void;
  dispose: () => void;
}

const RUNWAY_Y = -11.32;
const GRAVITY = -22.5;

interface DebrisPiece {
  mesh: THREE.Mesh;
  vel: THREE.Vector3;
  rotVel: THREE.Vector3;
  settled: boolean;
}

interface SmokePuff {
  mesh: THREE.Mesh;
  mat: THREE.MeshStandardMaterial;
  age: number;
  maxAge: number;
  vel: THREE.Vector3;
  isFire: boolean;
}

function makeSmokeCanvasTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  const g = ctx.createRadialGradient(64, 64, 8, 64, 64, 60);
  g.addColorStop(0, 'rgba(30, 32, 36, 0.92)');
  g.addColorStop(0.55, 'rgba(20, 22, 26, 0.65)');
  g.addColorStop(1, 'rgba(10, 12, 16, 0.0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeScorchTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  const g = ctx.createRadialGradient(128, 128, 12, 128, 128, 118);
  g.addColorStop(0, 'rgba(8, 8, 10, 0.94)');
  g.addColorStop(0.45, 'rgba(22, 18, 16, 0.72)');
  g.addColorStop(0.75, 'rgba(54, 42, 34, 0.25)');
  g.addColorStop(1, 'rgba(0, 0, 0, 0.0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 256, 256);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Procedural 3D crash impact effects:
 * scorched tarmac decal, dust shockwave ring, fireball flash, flickering glow,
 * billowing dark smoke plume, and bouncing composite debris chunks.
 */
export function buildCrashEffects(): CrashEffectsRig {
  const group = new THREE.Group();
  group.visible = false;

  const geos: THREE.BufferGeometry[] = [];
  const mats: THREE.Material[] = [];
  const textures: THREE.Texture[] = [];

  const scorchTex = makeScorchTexture();
  textures.push(scorchTex);
  const smokeTex = makeSmokeCanvasTexture();
  textures.push(smokeTex);

  // 1. Scorch mark on runway surface
  const scorchGeo = new THREE.PlaneGeometry(11.5, 11.5);
  scorchGeo.rotateX(-Math.PI / 2);
  const scorchMat = new THREE.MeshBasicMaterial({
    map: scorchTex,
    transparent: true,
    opacity: 0.9,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });
  const scorchMesh = new THREE.Mesh(scorchGeo, scorchMat);
  scorchMesh.position.set(0, RUNWAY_Y + 0.04, 0);
  group.add(scorchMesh);
  geos.push(scorchGeo);
  mats.push(scorchMat);

  // 2. Expanding dust & impact shockwave ring
  const shockGeo = new THREE.RingGeometry(0.8, 1.55, 40);
  shockGeo.rotateX(-Math.PI / 2);
  const shockMat = new THREE.MeshBasicMaterial({
    color: 0xd6bfa2,
    transparent: true,
    opacity: 0.85,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const shockMesh = new THREE.Mesh(shockGeo, shockMat);
  shockMesh.position.set(0, RUNWAY_Y + 0.12, 0);
  group.add(shockMesh);
  geos.push(shockGeo);
  mats.push(shockMat);

  // 3. Initial fireball core + warm flickering wreckage point light
  const fireGeo = new THREE.IcosahedronGeometry(1.15, 2);
  const fireMat = new THREE.MeshBasicMaterial({
    color: 0xff8c24,
    transparent: true,
    opacity: 0.95,
    depthWrite: false,
  });
  const fireBall = new THREE.Mesh(fireGeo, fireMat);
  fireBall.position.set(0, RUNWAY_Y + 1.0, 0);
  group.add(fireBall);
  geos.push(fireGeo);
  mats.push(fireMat);

  const fireLight = new THREE.PointLight(0xff6b1a, 0, 26, 1.8);
  fireLight.position.set(0, RUNWAY_Y + 2.2, 0);
  group.add(fireLight);

  // 4. Shattered Composite Debris Pool (wing shards, carbon spars, broken rotor blades)
  const debrisPieces: DebrisPiece[] = [];
  const debrisColors = [0xdce4ee, 0x222c3a, 0x3b4859, 0xf59e0b, 0x1e293b];
  const baseShardGeo = new THREE.BoxGeometry(0.75, 0.08, 0.36);
  geos.push(baseShardGeo);

  for (let i = 0; i < 16; i++) {
    const mat = new THREE.MeshStandardMaterial({
      color: debrisColors[i % debrisColors.length],
      roughness: i % 2 === 0 ? 0.55 : 0.32,
      metalness: i % 3 === 0 ? 0.72 : 0.18,
    });
    const mesh = new THREE.Mesh(baseShardGeo, mat);
    const sx = 0.45 + ((i * 37) % 100) / 85;
    const sz = 0.45 + ((i * 53) % 100) / 90;
    mesh.scale.set(sx, 0.7 + (i % 3) * 0.45, sz);
    mesh.castShadow = true;
    group.add(mesh);
    mats.push(mat);

    debrisPieces.push({
      mesh,
      vel: new THREE.Vector3(),
      rotVel: new THREE.Vector3(),
      settled: false,
    });
  }

  // 5. Continuous rising dark smoke & inner ember puffs
  const smokePuffs: SmokePuff[] = [];
  const puffGeo = new THREE.IcosahedronGeometry(0.68, 1);
  geos.push(puffGeo);

  const puffCount = 28;
  for (let i = 0; i < puffCount; i++) {
    const isFire = i < 7;
    const mat = new THREE.MeshStandardMaterial({
      color: isFire ? 0xff6b1a : 0x262930,
      emissive: isFire ? 0xff4800 : 0x000000,
      emissiveIntensity: isFire ? 1.4 : 0,
      roughness: 1.0,
      metalness: 0.0,
      transparent: true,
      opacity: 0.0,
      depthWrite: false,
    });
    const mesh = new THREE.Mesh(puffGeo, mat);
    group.add(mesh);
    mats.push(mat);

    smokePuffs.push({
      mesh,
      mat,
      age: (i / puffCount) * (isFire ? 0.9 : 3.2),
      maxAge: isFire ? 0.85 + (i % 3) * 0.2 : 2.8 + (i % 5) * 0.42,
      vel: new THREE.Vector3(),
      isFire,
    });
  }

  let active = false;
  let impactTime = 0;

  const respawnPuff = (p: SmokePuff, idx: number, initial: boolean) => {
    p.age = initial ? ((idx * 0.43) % p.maxAge) : 0;
    const angle = (idx * 2.3999 + impactTime * 1.7) % (Math.PI * 2);
    const r = p.isFire ? 0.15 + (idx % 4) * 0.18 : 0.25 + (idx % 5) * 0.22;
    p.mesh.position.set(
      Math.cos(angle) * r,
      RUNWAY_Y + (p.isFire ? 0.5 : 0.75) + (initial ? p.age * 1.8 : 0),
      Math.sin(angle) * r
    );
    p.vel.set(
      (Math.cos(angle) * 0.55) + 0.45, // slight crosswind drift
      p.isFire ? 2.4 + (idx % 3) * 0.9 : 3.1 + (idx % 4) * 0.65,
      Math.sin(angle) * 0.55 - 0.35
    );
  };

  const triggerImpact = () => {
    if (active) return;
    active = true;
    impactTime = 0;
    group.visible = true;

    shockMesh.scale.set(0.8, 0.8, 0.8);
    shockMat.opacity = 0.88;
    fireBall.visible = true;
    fireBall.scale.set(0.8, 0.8, 0.8);
    fireMat.opacity = 0.95;

    // Launch composite debris outward from fuselage crash center
    for (let i = 0; i < debrisPieces.length; i++) {
      const d = debrisPieces[i];
      const angle = (i / debrisPieces.length) * Math.PI * 2 + (i % 3) * 0.28;
      const speed = 3.8 + ((i * 19) % 11) * 0.72;
      d.mesh.position.set(
        Math.cos(angle) * 0.5,
        RUNWAY_Y + 0.9,
        Math.sin(angle) * 0.5
      );
      d.vel.set(
        Math.cos(angle) * speed,
        4.6 + ((i * 13) % 7) * 1.15,
        Math.sin(angle) * speed
      );
      d.rotVel.set(
        ((i % 2 === 0 ? 1 : -1) * (4 + (i % 5) * 1.5)),
        ((i % 3 === 0 ? 1 : -1) * (3 + (i % 4) * 1.4)),
        ((i % 2 === 1 ? 1 : -1) * (5 + (i % 3) * 1.6))
      );
      d.settled = false;
    }

    for (let i = 0; i < smokePuffs.length; i++) {
      respawnPuff(smokePuffs[i], i, true);
    }
  };

  const reset = () => {
    active = false;
    impactTime = 0;
    group.visible = false;
    fireLight.intensity = 0;
  };

  const update = (dt: number) => {
    if (!active) return;
    impactTime += dt;

    // 1. Expanding dust shockwave ring
    if (impactTime < 1.35) {
      const p = impactTime / 1.35;
      const s = 0.8 + Math.pow(p, 0.55) * 10.5;
      shockMesh.scale.set(s, s, s);
      shockMat.opacity = (1 - p) * 0.78;
      shockMesh.visible = true;
    } else {
      shockMesh.visible = false;
    }

    // 2. Initial fireball core expanding and fading cleanly
    if (impactTime < 0.95) {
      const p = impactTime / 0.95;
      const s = 0.9 + Math.sin(p * Math.PI * 0.65) * 3.1;
      fireBall.scale.set(s, s * 0.85, s);
      fireBall.position.y = RUNWAY_Y + 0.9 + p * 2.1;
      fireMat.opacity = (1 - p * p) * 0.95;
      fireBall.visible = true;
    } else {
      fireBall.visible = false;
    }

    // Flickering warm wreckage glow light
    fireLight.intensity =
      (impactTime < 0.8 ? 42 * (1 - impactTime * 0.6) : 12) +
      Math.sin(impactTime * 19) * 3.5 +
      Math.cos(impactTime * 11) * 2.0;

    // 3. Debris ballistic bounce physics on runway tarmac
    for (const d of debrisPieces) {
      if (d.settled) continue;
      d.vel.y += GRAVITY * dt;
      d.mesh.position.addScaledVector(d.vel, dt);
      d.mesh.rotation.x += d.rotVel.x * dt;
      d.mesh.rotation.y += d.rotVel.y * dt;
      d.mesh.rotation.z += d.rotVel.z * dt;

      if (d.mesh.position.y <= RUNWAY_Y + 0.14) {
        d.mesh.position.y = RUNWAY_Y + 0.14;
        if (Math.abs(d.vel.y) > 1.2) {
          d.vel.y = -d.vel.y * 0.38;
          d.vel.x *= 0.62;
          d.vel.z *= 0.62;
          d.rotVel.multiplyScalar(0.55);
        } else {
          d.vel.set(0, 0, 0);
          d.rotVel.set(0, 0, 0);
          d.settled = true;
        }
      }
    }

    // 4. Continuous billowing dark smoke & flickering ember plume
    for (let i = 0; i < smokePuffs.length; i++) {
      const p = smokePuffs[i];
      p.age += dt;
      if (p.age >= p.maxAge) {
        respawnPuff(p, i, false);
      }
      const life = p.age / p.maxAge;
      p.mesh.position.addScaledVector(p.vel, dt);
      const scale = p.isFire
        ? 0.55 + life * 1.15
        : 0.72 + life * 3.45;
      p.mesh.scale.set(scale, scale * 0.9, scale);
      p.mat.opacity = p.isFire
        ? (1 - life) * 0.85
        : Math.sin(life * Math.PI) * 0.62;
      if (p.isFire) {
        p.mat.emissiveIntensity = (1 - life) * 1.8;
      }
    }
  };

  return {
    group,
    triggerImpact,
    reset,
    update,
    dispose: () => {
      geos.forEach((g) => g.dispose());
      mats.forEach((m) => m.dispose());
      textures.forEach((t) => t.dispose());
    },
  };
}
