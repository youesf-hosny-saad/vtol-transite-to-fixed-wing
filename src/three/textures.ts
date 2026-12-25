import * as THREE from 'three';

export interface ProceduralTextureSet {
  carbonAlbedo: THREE.CanvasTexture;
  carbonBump: THREE.CanvasTexture;
  runwayTex: THREE.CanvasTexture;
  rotorBlurTex: THREE.CanvasTexture;
  contactShadowTex: THREE.CanvasTexture;
  dispose: () => void;
}

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  return [canvas, ctx];
}

export function createProceduralTextures(maxAnisotropy: number): ProceduralTextureSet {
  // 1. Carbon fiber diagonal twill weave (albedo + bump)
  const [cCanvas, cCtx] = makeCanvas(256, 256);
  const [cbCanvas, cbCtx] = makeCanvas(256, 256);

  cCtx.fillStyle = '#202833';
  cCtx.fillRect(0, 0, 256, 256);
  cbCtx.fillStyle = '#707070';
  cbCtx.fillRect(0, 0, 256, 256);

  const cell = 16;
  for (let y = 0; y < 256; y += cell) {
    for (let x = 0; x < 256; x += cell) {
      const parity = ((x / cell + y / cell) & 1) === 0;
      const g = cCtx.createLinearGradient(x, y, x + cell, y + cell);
      if (parity) {
        g.addColorStop(0, '#1e252e');
        g.addColorStop(0.5, '#333f4f');
        g.addColorStop(1, '#1b212a');
      } else {
        g.addColorStop(0, '#252f3d');
        g.addColorStop(0.5, '#192029');
        g.addColorStop(1, '#2b3646');
      }
      cCtx.fillStyle = g;
      cCtx.fillRect(x, y, cell, cell);

      cbCtx.fillStyle = parity ? '#b8b8b8' : '#4a4a4a';
      cbCtx.fillRect(x + 1, y + 1, cell - 2, cell - 2);
    }
  }

  // Subtle aerospace panel seam lines
  cCtx.strokeStyle = 'rgba(10, 14, 20, 0.55)';
  cCtx.lineWidth = 2;
  cCtx.strokeRect(2, 2, 252, 252);
  cCtx.beginPath();
  cCtx.moveTo(0, 128);
  cCtx.lineTo(256, 128);
  cCtx.stroke();

  const carbonAlbedo = new THREE.CanvasTexture(cCanvas);
  carbonAlbedo.colorSpace = THREE.SRGBColorSpace;
  carbonAlbedo.wrapS = carbonAlbedo.wrapT = THREE.RepeatWrapping;
  carbonAlbedo.repeat.set(3, 3);
  carbonAlbedo.anisotropy = maxAnisotropy;

  const carbonBump = new THREE.CanvasTexture(cbCanvas);
  carbonBump.wrapS = carbonBump.wrapT = THREE.RepeatWrapping;
  carbonBump.repeat.set(3, 3);
  carbonBump.anisotropy = maxAnisotropy;

  // 2. Flight Test Range Runway & VTOL Helipad Strip
  const [rCanvas, rCtx] = makeCanvas(512, 1024);
  rCtx.fillStyle = '#313740';
  rCtx.fillRect(0, 0, 512, 1024);

  // Subtle asphalt grain streaks
  for (let i = 0; i < 650; i++) {
    const gx = (i * 97) % 512;
    const gy = (i * 193) % 1024;
    const alpha = 0.03 + (i % 5) * 0.012;
    rCtx.fillStyle = i % 2 === 0 ? `rgba(255,255,255,${alpha})` : `rgba(0,0,0,${alpha + 0.02})`;
    rCtx.fillRect(gx, gy, 2 + (i % 3), 24 + (i % 40));
  }

  // Runway edge lines
  rCtx.fillStyle = 'rgba(232, 238, 246, 0.78)';
  rCtx.fillRect(28, 0, 10, 1024);
  rCtx.fillRect(474, 0, 10, 1024);

  // Center dashed line
  rCtx.fillStyle = 'rgba(232, 238, 246, 0.7)';
  for (let y = 24; y < 1024; y += 128) {
    rCtx.fillRect(250, y, 12, 68);
  }

  // Safety amber VTOL zone markings
  rCtx.strokeStyle = 'rgba(245, 158, 11, 0.78)';
  rCtx.lineWidth = 10;
  rCtx.beginPath();
  rCtx.arc(256, 512, 125, 0, Math.PI * 2);
  rCtx.stroke();

  // "H" pad inside circle
  rCtx.fillStyle = 'rgba(235, 241, 248, 0.78)';
  rCtx.fillRect(202, 444, 22, 136);
  rCtx.fillRect(288, 444, 22, 136);
  rCtx.fillRect(202, 502, 108, 20);

  // Threshold chevron bars
  rCtx.fillStyle = 'rgba(232, 238, 246, 0.52)';
  for (let i = 0; i < 4; i++) {
    rCtx.fillRect(92 + i * 30, 880, 14, 72);
    rCtx.fillRect(306 + i * 30, 880, 14, 72);
  }

  const runwayTex = new THREE.CanvasTexture(rCanvas);
  runwayTex.colorSpace = THREE.SRGBColorSpace;
  runwayTex.wrapS = THREE.ClampToEdgeWrapping;
  runwayTex.wrapT = THREE.RepeatWrapping;
  runwayTex.repeat.set(1, 3);
  runwayTex.anisotropy = maxAnisotropy;

  // 3. Rotor spun motion-blur disc
  const [rbCanvas, rbCtx] = makeCanvas(256, 256);
  rbCtx.clearRect(0, 0, 256, 256);
  const cx = 128;
  const cy = 128;

  const radGrad = rbCtx.createRadialGradient(cx, cy, 18, cx, cy, 124);
  radGrad.addColorStop(0, 'rgba(220, 235, 250, 0.08)');
  radGrad.addColorStop(0.7, 'rgba(186, 214, 240, 0.14)');
  radGrad.addColorStop(0.92, 'rgba(56, 189, 248, 0.34)');
  radGrad.addColorStop(0.98, 'rgba(245, 158, 11, 0.42)');
  radGrad.addColorStop(1, 'rgba(245, 158, 11, 0.0)');
  rbCtx.fillStyle = radGrad;
  rbCtx.beginPath();
  rbCtx.arc(cx, cy, 124, 0, Math.PI * 2);
  rbCtx.fill();

  // Three translucent swept blade arcs
  for (let b = 0; b < 3; b++) {
    const startA = (b * Math.PI * 2) / 3;
    rbCtx.save();
    rbCtx.translate(cx, cy);
    rbCtx.rotate(startA);
    rbCtx.fillStyle = 'rgba(226, 236, 246, 0.24)';
    rbCtx.beginPath();
    rbCtx.moveTo(0, 0);
    rbCtx.arc(0, 0, 120, -0.26, 0.26);
    rbCtx.closePath();
    rbCtx.fill();
    rbCtx.restore();
  }

  const rotorBlurTex = new THREE.CanvasTexture(rbCanvas);
  rotorBlurTex.colorSpace = THREE.SRGBColorSpace;
  rotorBlurTex.anisotropy = maxAnisotropy;

  // 4. Soft radial contact shadow plane
  const [shCanvas, shCtx] = makeCanvas(256, 256);
  const shGrad = shCtx.createRadialGradient(128, 128, 12, 128, 128, 120);
  shGrad.addColorStop(0, 'rgba(10, 16, 26, 0.46)');
  shGrad.addColorStop(0.55, 'rgba(10, 16, 26, 0.18)');
  shGrad.addColorStop(1, 'rgba(10, 16, 26, 0.0)');
  shCtx.fillStyle = shGrad;
  shCtx.fillRect(0, 0, 256, 256);

  const contactShadowTex = new THREE.CanvasTexture(shCanvas);

  return {
    carbonAlbedo,
    carbonBump,
    runwayTex,
    rotorBlurTex,
    contactShadowTex,
    dispose: () => {
      carbonAlbedo.dispose();
      carbonBump.dispose();
      runwayTex.dispose();
      rotorBlurTex.dispose();
      contactShadowTex.dispose();
    },
  };
}
