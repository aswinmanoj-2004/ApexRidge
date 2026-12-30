import * as THREE from 'three';
import { TrackTheme } from './types';

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  return [canvas, ctx];
}

function finalizeTexture(
  canvas: HTMLCanvasElement,
  isColor: boolean,
  maxAnisotropy: number,
  repeatX = 1,
  repeatY = 1
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.generateMipmaps = true;
  tex.anisotropy = Math.min(8, maxAnisotropy);
  tex.needsUpdate = true;
  return tex;
}

/**
 * Converts a normalized [0..1] tileable heightfield into a tangent-space normal map DataTexture.
 * Uses wrapped indexing so normals tile seamlessly across roads and surfaces.
 */
function heightFieldToNormalTexture(
  heights: Float32Array,
  size: number,
  strength: number,
  maxAnisotropy: number,
  repeatX = 1,
  repeatY = 1
): THREE.DataTexture {
  const data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) {
    const ym = (y - 1 + size) % size;
    const yp = (y + 1) % size;
    for (let x = 0; x < size; x++) {
      const xm = (x - 1 + size) % size;
      const xp = (x + 1) % size;

      const dX = (heights[y * size + xp] - heights[y * size + xm]) * strength;
      const dY = (heights[yp * size + x] - heights[ym * size + x]) * strength;

      const nx = -dX;
      const ny = -dY;
      const nz = 1.0;
      const invLen = 1 / Math.sqrt(nx * nx + ny * ny + nz * nz);

      const idx = (y * size + x) * 4;
      data[idx] = Math.round((nx * invLen * 0.5 + 0.5) * 255);
      data[idx + 1] = Math.round((ny * invLen * 0.5 + 0.5) * 255);
      data[idx + 2] = Math.round((nz * invLen * 0.5 + 0.5) * 255);
      data[idx + 3] = 255;
    }
  }

  const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  tex.colorSpace = THREE.NoColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.generateMipmaps = true;
  tex.anisotropy = Math.min(8, maxAnisotropy);
  tex.needsUpdate = true;
  return tex;
}

function makeSeededRand(seedInit: number): () => number {
  let seed = seedInit;
  return () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
}

export interface VehiclePbrSet {
  flakeNormalMap: THREE.DataTexture;
  tireMap: THREE.CanvasTexture;
  tireNormalMap: THREE.DataTexture;
  tireRoughnessMap: THREE.CanvasTexture;
  carbonMap: THREE.CanvasTexture;
  carbonNormalMap: THREE.DataTexture;
  carbonRoughnessMap: THREE.CanvasTexture;
  brushedMetalMap: THREE.CanvasTexture;
  brushedMetalNormalMap: THREE.DataTexture;
  brushedMetalRoughnessMap: THREE.CanvasTexture;
  dirtMaskMap: THREE.CanvasTexture;
  dispose: () => void;
}

export interface RoadTextureSet {
  asphaltMap: THREE.CanvasTexture;
  asphaltNormalMap: THREE.DataTexture;
  asphaltRoughnessMap: THREE.CanvasTexture;
  asphaltAoMap: THREE.CanvasTexture;
  curbMap: THREE.CanvasTexture;
  curbNormalMap: THREE.DataTexture;
  curbRoughnessMap: THREE.CanvasTexture;
  tunnelMap: THREE.CanvasTexture;
  tunnelNormalMap: THREE.DataTexture;
  tunnelRoughnessMap: THREE.CanvasTexture;
  tunnelAoMap: THREE.CanvasTexture;
  terrainMap: THREE.CanvasTexture;
  terrainNormalMap: THREE.DataTexture;
  terrainRoughnessMap: THREE.CanvasTexture;
  checkerMap: THREE.CanvasTexture;
  contactShadowMap: THREE.CanvasTexture;
  particleMap: THREE.CanvasTexture;
  vehiclePbr: VehiclePbrSet;
  dispose: () => void;
}

function createVehiclePbrSet(maxAnisotropy: number, isLowMem: boolean): VehiclePbrSet {
  const rand = makeSeededRand(9021);
  const sz = isLowMem ? 128 : 256;

  // 1. Metallic Paint Micro-Flake Normal Map (linear)
  const flakeH = new Float32Array(sz * sz);
  for (let i = 0; i < sz * sz; i++) {
    flakeH[i] = rand() * 0.65;
  }
  const flakeNormalMap = heightFieldToNormalTexture(flakeH, sz, 0.85, maxAnisotropy, 6, 6);

  // 2. Vulcanized Rubber Tire Tread (Albedo, Normal, Roughness)
  const [tiCanvas, tiCtx] = makeCanvas(sz, sz);
  const [trCanvas, trCtx] = makeCanvas(sz, sz);
  const tireH = new Float32Array(sz * sz);
  tiCtx.fillStyle = '#181a1f';
  tiCtx.fillRect(0, 0, sz, sz);
  trCtx.fillStyle = '#dbdbdb'; // ~0.86 matte rubber
  trCtx.fillRect(0, 0, sz, sz);

  const grooveCount = 4;
  for (let y = 0; y < sz; y++) {
    for (let x = 0; x < sz; x++) {
      const u = x / sz;
      const v = y / sz;
      // Longitudinal water channels + angled tread sipes
      const mainGroove =
        Math.abs(u - 0.22) < 0.032 ||
        Math.abs(u - 0.42) < 0.028 ||
        Math.abs(u - 0.58) < 0.028 ||
        Math.abs(u - 0.78) < 0.032;
      const sipePhase = ((v * grooveCount * 2 + Math.abs(u - 0.5) * 2.1) % 1);
      const sideSipe = sipePhase < 0.14 && Math.abs(u - 0.5) > 0.07;
      const grain = (rand() - 0.5) * 0.08;
      tireH[y * sz + x] = mainGroove ? 0.15 : sideSipe ? 0.38 : 0.92 + grain;
    }
  }
  tiCtx.fillStyle = '#0c0d10';
  trCtx.fillStyle = '#f2f2f2';
  for (let g = 0; g < 4; g++) {
    const gx = sz * [0.22, 0.42, 0.58, 0.78][g];
    tiCtx.fillRect(gx - sz * 0.028, 0, sz * 0.056, sz);
    trCtx.fillRect(gx - sz * 0.028, 0, sz * 0.056, sz);
  }
  // Subtle sidewall sheen noise
  for (let i = 0; i < sz * 8; i++) {
    const x = rand() * sz;
    const y = rand() * sz;
    const v = 22 + Math.floor(rand() * 20);
    tiCtx.fillStyle = `rgba(${v},${v},${v + 2},0.3)`;
    tiCtx.fillRect(x, y, 2, 2);
  }
  const tireMap = finalizeTexture(tiCanvas, true, maxAnisotropy, 1, 2);
  const tireRoughnessMap = finalizeTexture(trCanvas, false, maxAnisotropy, 1, 2);
  const tireNormalMap = heightFieldToNormalTexture(tireH, sz, 2.8, maxAnisotropy, 1, 2);

  // 3. Carbon Fiber Diagonal Twill Weave (Albedo, Normal, Roughness)
  const cfSz = 128;
  const [cfCanvas, cfCtx] = makeCanvas(cfSz, cfSz);
  const [cfrCanvas, cfrCtx] = makeCanvas(cfSz, cfSz);
  const cfH = new Float32Array(cfSz * cfSz);
  const cell = 8;
  for (let y = 0; y < cfSz; y++) {
    for (let x = 0; x < cfSz; x++) {
      const gx = Math.floor(x / cell);
      const gy = Math.floor(y / cell);
      const diag = (gx + gy) % 2 === 0;
      const lx = (x % cell) / cell;
      const ly = (y % cell) / cell;
      const arch = Math.sin((diag ? lx : ly) * Math.PI);
      cfH[y * cfSz + x] = diag ? 0.35 + arch * 0.65 : 0.15 + arch * 0.55;

      const shade = diag ? Math.round(28 + arch * 34) : Math.round(14 + arch * 18);
      cfCtx.fillStyle = `rgb(${shade},${shade + 1},${shade + 3})`;
      cfCtx.fillRect(x, y, 1, 1);

      const rough = diag ? Math.round(78 + (1 - arch) * 65) : Math.round(120 + (1 - arch) * 55);
      cfrCtx.fillStyle = `rgb(${rough},${rough},${rough})`;
      cfrCtx.fillRect(x, y, 1, 1);
    }
  }
  const carbonMap = finalizeTexture(cfCanvas, true, maxAnisotropy, 5, 5);
  const carbonRoughnessMap = finalizeTexture(cfrCanvas, false, maxAnisotropy, 5, 5);
  const carbonNormalMap = heightFieldToNormalTexture(cfH, cfSz, 1.9, maxAnisotropy, 5, 5);

  // 4. Brushed Titanium / Steel Metal (Albedo, Normal, Roughness)
  const bmSz = 128;
  const [bmCanvas, bmCtx] = makeCanvas(bmSz, bmSz);
  const [bmrCanvas, bmrCtx] = makeCanvas(bmSz, bmSz);
  const bmH = new Float32Array(bmSz * bmSz);
  bmCtx.fillStyle = '#c8ced6';
  bmCtx.fillRect(0, 0, bmSz, bmSz);
  bmrCtx.fillStyle = '#484848';
  bmrCtx.fillRect(0, 0, bmSz, bmSz);
  for (let y = 0; y < bmSz; y++) {
    const streak = 0.35 + rand() * 0.45;
    const tone = Math.round(176 + streak * 55);
    const rough = Math.round(48 + (1 - streak) * 54);
    bmCtx.fillStyle = `rgb(${tone},${tone + 2},${tone + 5})`;
    bmCtx.fillRect(0, y, bmSz, 1);
    bmrCtx.fillStyle = `rgb(${rough},${rough},${rough})`;
    bmrCtx.fillRect(0, y, bmSz, 1);
    for (let x = 0; x < bmSz; x++) {
      bmH[y * bmSz + x] = streak + (rand() - 0.5) * 0.14;
    }
  }
  const brushedMetalMap = finalizeTexture(bmCanvas, true, maxAnisotropy, 2, 2);
  const brushedMetalRoughnessMap = finalizeTexture(bmrCanvas, false, maxAnisotropy, 2, 2);
  const brushedMetalNormalMap = heightFieldToNormalTexture(bmH, bmSz, 0.9, maxAnisotropy, 2, 2);

  // 5. Realistic Dirt & Mud Splatter Mask (linear)
  const dSz = 256;
  const [dCanvas, dCtx] = makeCanvas(dSz, dSz);
  dCtx.fillStyle = '#000000';
  dCtx.fillRect(0, 0, dSz, dSz);
  // Broad grime streaks
  for (let i = 0; i < 420; i++) {
    const x = rand() * dSz;
    const y = rand() * dSz;
    const rx = 2 + rand() * 14;
    const ry = 2 + rand() * 8;
    const val = Math.round(90 + rand() * 165);
    dCtx.fillStyle = `rgba(${val},${val},${val},${0.28 + rand() * 0.45})`;
    dCtx.beginPath();
    dCtx.ellipse(x, y, rx, ry, rand() * Math.PI, 0, Math.PI * 2);
    dCtx.fill();
  }
  // Fine spray droplets
  for (let i = 0; i < 1600; i++) {
    const v = Math.round(120 + rand() * 135);
    dCtx.fillStyle = `rgba(${v},${v},${v},0.55)`;
    dCtx.fillRect(rand() * dSz, rand() * dSz, 1 + rand() * 2.5, 1 + rand() * 2);
  }
  const dirtMaskMap = finalizeTexture(dCanvas, false, maxAnisotropy, 1, 1);

  return {
    flakeNormalMap,
    tireMap,
    tireNormalMap,
    tireRoughnessMap,
    carbonMap,
    carbonNormalMap,
    carbonRoughnessMap,
    brushedMetalMap,
    brushedMetalNormalMap,
    brushedMetalRoughnessMap,
    dirtMaskMap,
    dispose: () => {
      flakeNormalMap.dispose();
      tireMap.dispose();
      tireNormalMap.dispose();
      tireRoughnessMap.dispose();
      carbonMap.dispose();
      carbonNormalMap.dispose();
      carbonRoughnessMap.dispose();
      brushedMetalMap.dispose();
      brushedMetalNormalMap.dispose();
      brushedMetalRoughnessMap.dispose();
      dirtMaskMap.dispose();
    },
  };
}

export function createRoadTextures(
  theme: TrackTheme,
  maxAnisotropy: number,
  isMobileOrSoft = false
): RoadTextureSet {
  const rand = makeSeededRand(theme === 'sunset' ? 401 : theme === 'mist' ? 709 : 113);
  const aSz = isMobileOrSoft ? 512 : 512; // crisp 512px power-of-2 optimized for mobile VRAM
  const normalSz = isMobileOrSoft ? 256 : 512;

  // 1. Detailed Asphalt Albedo + Height + Roughness + AO
  const [aCanvas, aCtx] = makeCanvas(aSz, aSz);
  const [rCanvas, rCtx] = makeCanvas(aSz, aSz);
  const [aoCanvas, aoCtx] = makeCanvas(aSz, aSz);
  const asphaltH = new Float32Array(normalSz * normalSz);

  aCtx.fillStyle = theme === 'sunset' ? '#393232' : theme === 'mist' ? '#2c3138' : '#31353c';
  aCtx.fillRect(0, 0, aSz, aSz);
  rCtx.fillStyle = '#cfcfcf'; // ~0.81 base gritty asphalt
  rCtx.fillRect(0, 0, aSz, aSz);
  aoCtx.fillStyle = '#fafafa';
  aoCtx.fillRect(0, 0, aSz, aSz);

  // Subtle shoulder wear & polished racing lane tracks
  const laneGrad = aCtx.createLinearGradient(0, 0, aSz, 0);
  laneGrad.addColorStop(0.0, 'rgba(14, 15, 18, 0.58)');
  laneGrad.addColorStop(0.09, 'rgba(28, 30, 35, 0.14)');
  laneGrad.addColorStop(0.27, 'rgba(14, 15, 18, 0.28)');
  laneGrad.addColorStop(0.5, 'rgba(65, 70, 78, 0.08)');
  laneGrad.addColorStop(0.73, 'rgba(14, 15, 18, 0.28)');
  laneGrad.addColorStop(0.91, 'rgba(28, 30, 35, 0.14)');
  laneGrad.addColorStop(1.0, 'rgba(14, 15, 18, 0.58)');
  aCtx.fillStyle = laneGrad;
  aCtx.fillRect(0, 0, aSz, aSz);

  // AO darkening along road shoulders and worn tire troughs
  const aoGrad = aoCtx.createLinearGradient(0, 0, aSz, 0);
  aoGrad.addColorStop(0.0, 'rgba(40,40,40,0.62)');
  aoGrad.addColorStop(0.1, 'rgba(255,255,255,0)');
  aoGrad.addColorStop(0.27, 'rgba(90,90,90,0.2)');
  aoGrad.addColorStop(0.5, 'rgba(255,255,255,0)');
  aoGrad.addColorStop(0.73, 'rgba(90,90,90,0.2)');
  aoGrad.addColorStop(0.9, 'rgba(255,255,255,0)');
  aoGrad.addColorStop(1.0, 'rgba(40,40,40,0.62)');
  aoCtx.fillStyle = aoGrad;
  aoCtx.fillRect(0, 0, aSz, aSz);

  // Smoother roughness inside worn tire tracks (gives subtle grazing sun sheen!)
  const tireBands = [0.2, 0.32, 0.68, 0.8];
  for (const bx of tireBands) {
    const x = aSz * bx;
    rCtx.fillStyle = 'rgba(128, 128, 128, 0.45)';
    rCtx.fillRect(x - 16, 0, 32, aSz);
    aCtx.fillStyle = 'rgba(10, 11, 14, 0.2)';
    aCtx.fillRect(x - 13, 0, 26, aSz);
  }

  // Dark rubber skid marks curving subtly across racing line
  aCtx.strokeStyle = 'rgba(9, 10, 12, 0.48)';
  rCtx.strokeStyle = 'rgba(96, 96, 96, 0.6)';
  for (let s = 0; s < 5; s++) {
    const startX = aSz * (0.2 + rand() * 0.6);
    const driftX = (rand() - 0.5) * 48;
    const y0 = rand() * aSz * 0.4;
    const y1 = y0 + 130 + rand() * 200;
    for (const pairOff of [-11, 11]) {
      aCtx.lineWidth = 4 + rand() * 3;
      aCtx.beginPath();
      aCtx.moveTo(startX + pairOff, y0);
      aCtx.quadraticCurveTo(startX + driftX * 0.5 + pairOff, (y0 + y1) * 0.5, startX + driftX + pairOff, y1);
      aCtx.stroke();

      rCtx.lineWidth = 5;
      rCtx.beginPath();
      rCtx.moveTo(startX + pairOff, y0);
      rCtx.quadraticCurveTo(startX + driftX * 0.5 + pairOff, (y0 + y1) * 0.5, startX + driftX + pairOff, y1);
      rCtx.stroke();
    }
  }

  // Mineral aggregate noise (albedo + roughness + normal height)
  for (let y = 0; y < normalSz; y++) {
    for (let x = 0; x < normalSz; x++) {
      asphaltH[y * normalSz + x] = 0.42 + rand() * 0.34;
    }
  }
  for (let i = 0; i < 18000; i++) {
    const x = rand() * aSz;
    const y = rand() * aSz;
    const v = 36 + Math.floor(rand() * 58);
    aCtx.fillStyle = `rgba(${v},${v},${v + 2},${0.1 + rand() * 0.16})`;
    aCtx.fillRect(x, y, 2, 2);

    const rv = 155 + Math.floor(rand() * 88);
    rCtx.fillStyle = `rgba(${rv},${rv},${rv},0.28)`;
    rCtx.fillRect(x, y, 2, 2);
  }

  // Subtle damp/tar sheen patches (gives lively sunlight variation while driving)
  for (let i = 0; i < 14; i++) {
    const px = 40 + rand() * (aSz - 80);
    const py = rand() * aSz;
    const rx = 16 + rand() * 34;
    const ry = 20 + rand() * 55;
    aCtx.fillStyle = 'rgba(18, 20, 24, 0.18)';
    aCtx.beginPath();
    aCtx.ellipse(px, py, rx, ry, rand() * 0.4, 0, Math.PI * 2);
    aCtx.fill();
    rCtx.fillStyle = 'rgba(85, 85, 85, 0.38)'; // glossier smooth patch
    rCtx.beginPath();
    rCtx.ellipse(px, py, rx * 0.85, ry * 0.85, rand() * 0.4, 0, Math.PI * 2);
    rCtx.fill();
  }

  // Procedural branching road cracks (carved into albedo, roughness, AO, and heightfield!)
  const drawCrack = (sx: number, sy: number, segs: number, angle: number) => {
    let cx = sx;
    let cy = sy;
    let ang = angle;
    aCtx.strokeStyle = 'rgba(12, 12, 14, 0.82)';
    rCtx.strokeStyle = 'rgba(248, 248, 248, 0.9)';
    aoCtx.strokeStyle = 'rgba(25, 25, 25, 0.88)';
    aCtx.lineWidth = 1.6;
    rCtx.lineWidth = 2.4;
    aoCtx.lineWidth = 3.2;

    aCtx.beginPath();
    rCtx.beginPath();
    aoCtx.beginPath();
    aCtx.moveTo(cx, cy);
    rCtx.moveTo(cx, cy);
    aoCtx.moveTo(cx, cy);

    for (let k = 0; k < segs; k++) {
      ang += (rand() - 0.5) * 0.9;
      const len = 8 + rand() * 14;
      const nx = cx + Math.cos(ang) * len;
      const ny = cy + Math.sin(ang) * len;
      aCtx.lineTo(nx, ny);
      rCtx.lineTo(nx, ny);
      aoCtx.lineTo(nx, ny);

      // Carve recessed line into normal heightfield
      for (let t = 0; t <= 1; t += 0.12) {
        const hx = Math.round(((cx + (nx - cx) * t) / aSz) * normalSz + normalSz) % normalSz;
        const hy = Math.round(((cy + (ny - cy) * t) / aSz) * normalSz + normalSz) % normalSz;
        asphaltH[hy * normalSz + hx] = 0.04;
      }
      cx = nx;
      cy = ny;
    }
    aCtx.stroke();
    rCtx.stroke();
    aoCtx.stroke();
  };

  for (let c = 0; c < 11; c++) {
    drawCrack(30 + rand() * (aSz - 60), rand() * aSz, 7 + Math.floor(rand() * 8), rand() * Math.PI * 2);
  }

  // Painted outer shoulder lines & dashed center divider (slightly worn)
  aCtx.fillStyle = '#e6ecf2';
  aCtx.fillRect(24, 0, 11, aSz);
  aCtx.fillRect(aSz - 35, 0, 11, aSz);
  aCtx.fillStyle = theme === 'sunset' ? '#f5b841' : '#eef2f6';
  aCtx.fillRect(aSz * 0.5 - 6, 0, 12, 214);
  aCtx.fillRect(aSz * 0.5 - 6, 256, 12, 214);

  // Subtle paint wear scuffs over markings
  aCtx.fillStyle = 'rgba(42, 46, 52, 0.35)';
  for (let i = 0; i < 65; i++) {
    aCtx.fillRect(24 + rand() * 11, rand() * aSz, 4, 3);
    aCtx.fillRect(aSz - 35 + rand() * 11, rand() * aSz, 4, 3);
    aCtx.fillRect(aSz * 0.5 - 6 + rand() * 12, rand() * aSz, 4, 3);
  }

  // Painted lines are slightly less rough than raw asphalt
  rCtx.fillStyle = 'rgba(138, 138, 138, 0.72)';
  rCtx.fillRect(24, 0, 11, aSz);
  rCtx.fillRect(aSz - 35, 0, 11, aSz);

  const asphaltMap = finalizeTexture(aCanvas, true, maxAnisotropy, 1, 1);
  const asphaltRoughnessMap = finalizeTexture(rCanvas, false, maxAnisotropy, 1, 1);
  const asphaltAoMap = finalizeTexture(aoCanvas, false, maxAnisotropy, 1, 1);
  const asphaltNormalMap = heightFieldToNormalTexture(asphaltH, normalSz, 2.2, maxAnisotropy, 1, 1);

  // 2. Red / White Apex Rumble Curb (Albedo, Normal, Roughness)
  const cSz = 128;
  const [cCanvas, cCtx] = makeCanvas(cSz, 256);
  const [crCanvas, crCtx] = makeCanvas(cSz, 256);
  const curbH = new Float32Array(cSz * cSz);
  cCtx.fillStyle = '#f2f5f8';
  cCtx.fillRect(0, 0, cSz, 256);
  cCtx.fillStyle = theme === 'sunset' ? '#d9480f' : '#c91827';
  cCtx.fillRect(0, 0, cSz, 128);
  crCtx.fillStyle = '#c4c4c4';
  crCtx.fillRect(0, 0, cSz, 256);
  // Subtle rubber scuffs on curbs
  cCtx.fillStyle = 'rgba(20, 20, 22, 0.18)';
  for (let i = 0; i < 42; i++) {
    cCtx.fillRect(rand() * cSz, rand() * 256, 8 + rand() * 14, 3);
  }
  // Ribbed rumble strip bumps
  for (let y = 0; y < cSz; y++) {
    const rib = Math.sin((y / cSz) * Math.PI * 16) * 0.5 + 0.5;
    for (let x = 0; x < cSz; x++) {
      curbH[y * cSz + x] = rib * 0.8 + rand() * 0.16;
    }
  }
  const curbMap = finalizeTexture(cCanvas, true, maxAnisotropy, 1, 1);
  const curbRoughnessMap = finalizeTexture(crCanvas, false, maxAnisotropy, 1, 1);
  const curbNormalMap = heightFieldToNormalTexture(curbH, cSz, 2.4, maxAnisotropy, 1, 1);

  // 3. Concrete Tunnel & Wall Lining (Albedo, Normal, Roughness, AO)
  const tSz = 256;
  const [tCanvas, tCtx] = makeCanvas(tSz, tSz);
  const [trCanvas, trCtx] = makeCanvas(tSz, tSz);
  const [taoCanvas, taoCtx] = makeCanvas(tSz, tSz);
  const tunnelH = new Float32Array(tSz * tSz);

  tCtx.fillStyle = '#2d3238';
  tCtx.fillRect(0, 0, tSz, tSz);
  trCtx.fillStyle = '#dedede';
  trCtx.fillRect(0, 0, tSz, tSz);
  taoCtx.fillStyle = '#f8f8f8';
  taoCtx.fillRect(0, 0, tSz, tSz);

  for (let y = 0; y < tSz; y++) {
    const seam = y % 64 < 4;
    for (let x = 0; x < tSz; x++) {
      const vSeam = x % 128 < 3;
      tunnelH[y * tSz + x] = seam || vSeam ? 0.12 : 0.72 + (rand() - 0.5) * 0.22;
    }
  }
  for (let y = 0; y < tSz; y += 64) {
    tCtx.fillStyle = 'rgba(12,14,17,0.6)';
    tCtx.fillRect(0, y, tSz, 4);
    taoCtx.fillStyle = 'rgba(40,40,40,0.85)';
    taoCtx.fillRect(0, y, tSz, 5);
  }
  for (let i = 0; i < 2800; i++) {
    const v = 35 + Math.floor(rand() * 38);
    tCtx.fillStyle = `rgba(${v},${v},${v + 2},0.22)`;
    tCtx.fillRect(rand() * tSz, rand() * tSz, 3, 2);
  }
  // Reflective amber hazard stripe near base
  tCtx.fillStyle = '#f59e0b';
  tCtx.fillRect(0, 210, 128, 10);
  trCtx.fillStyle = '#606060';
  trCtx.fillRect(0, 210, 128, 10);

  const tunnelMap = finalizeTexture(tCanvas, true, maxAnisotropy, 1, 1);
  const tunnelRoughnessMap = finalizeTexture(trCanvas, false, maxAnisotropy, 1, 1);
  const tunnelAoMap = finalizeTexture(taoCanvas, false, maxAnisotropy, 1, 1);
  const tunnelNormalMap = heightFieldToNormalTexture(tunnelH, tSz, 2.5, maxAnisotropy, 1, 1);

  // 4. Mountain Terrain PBR (Albedo, Normal, Roughness)
  const mSz = 256;
  const [mCanvas, mCtx] = makeCanvas(mSz, mSz);
  const [mrCanvas, mrCtx] = makeCanvas(mSz, mSz);
  const terrainH = new Float32Array(mSz * mSz);
  const baseTerrain =
    theme === 'sunset' ? '#7d4732' : theme === 'mist' ? '#44525c' : '#4a6144';
  const patchA =
    theme === 'sunset' ? '#9e5f41' : theme === 'mist' ? '#586773' : '#5f7650';
  const patchB =
    theme === 'sunset' ? '#593428' : theme === 'mist' ? '#333d45' : '#3a4a3a';
  mCtx.fillStyle = baseTerrain;
  mCtx.fillRect(0, 0, mSz, mSz);
  mrCtx.fillStyle = '#efefef';
  mrCtx.fillRect(0, 0, mSz, mSz);
  for (let i = 0; i < 320; i++) {
    const px = rand() * mSz;
    const py = rand() * mSz;
    const rx = 8 + rand() * 28;
    const ry = 6 + rand() * 18;
    mCtx.fillStyle = i % 2 === 0 ? patchA : patchB;
    mCtx.globalAlpha = 0.25 + rand() * 0.25;
    mCtx.beginPath();
    mCtx.ellipse(px, py, rx, ry, rand() * Math.PI, 0, Math.PI * 2);
    mCtx.fill();
  }
  mCtx.globalAlpha = 1;
  for (let y = 0; y < mSz; y++) {
    for (let x = 0; x < mSz; x++) {
      const n =
        Math.sin(x * 0.12) * Math.cos(y * 0.12) * 0.28 +
        Math.sin(x * 0.31 - y * 0.24) * 0.12 +
        rand() * 0.22;
      terrainH[y * mSz + x] = 0.5 + n;
    }
  }
  const terrainMap = finalizeTexture(mCanvas, true, maxAnisotropy, 18, 18);
  const terrainRoughnessMap = finalizeTexture(mrCanvas, false, maxAnisotropy, 18, 18);
  const terrainNormalMap = heightFieldToNormalTexture(terrainH, mSz, 2.0, maxAnisotropy, 18, 18);

  // 5. Start / Finish Checkered Banner
  const [kCanvas, kCtx] = makeCanvas(512, 128);
  const sq = 32;
  for (let y = 0; y < 4; y++) {
    for (let x = 0; x < 16; x++) {
      kCtx.fillStyle = (x + y) % 2 === 0 ? '#f8fafc' : '#111827';
      kCtx.fillRect(x * sq, y * sq, sq, sq);
    }
  }
  const checkerMap = finalizeTexture(kCanvas, true, maxAnisotropy, 1, 1);

  // 6. Soft Radial Contact Shadow Texture
  const [sCanvas, sCtx] = makeCanvas(128, 128);
  const sg = sCtx.createRadialGradient(64, 64, 14, 64, 64, 60);
  sg.addColorStop(0, 'rgba(0, 0, 0, 0.76)');
  sg.addColorStop(0.55, 'rgba(0, 0, 0, 0.44)');
  sg.addColorStop(1, 'rgba(0, 0, 0, 0.0)');
  sCtx.fillStyle = sg;
  sCtx.fillRect(0, 0, 128, 128);
  const contactShadowMap = new THREE.CanvasTexture(sCanvas);
  contactShadowMap.colorSpace = THREE.SRGBColorSpace;
  contactShadowMap.needsUpdate = true;

  // 7. Soft Particle Sprite Texture
  const [pCanvas, pCtx] = makeCanvas(64, 64);
  const pg = pCtx.createRadialGradient(32, 32, 2, 32, 32, 30);
  pg.addColorStop(0, 'rgba(255,255,255,1)');
  pg.addColorStop(0.45, 'rgba(255,255,255,0.65)');
  pg.addColorStop(1, 'rgba(255,255,255,0)');
  pCtx.fillStyle = pg;
  pCtx.fillRect(0, 0, 64, 64);
  const particleMap = new THREE.CanvasTexture(pCanvas);
  particleMap.colorSpace = THREE.SRGBColorSpace;
  particleMap.needsUpdate = true;

  const vehiclePbr = createVehiclePbrSet(maxAnisotropy, isMobileOrSoft);

  return {
    asphaltMap,
    asphaltNormalMap,
    asphaltRoughnessMap,
    asphaltAoMap,
    curbMap,
    curbNormalMap,
    curbRoughnessMap,
    tunnelMap,
    tunnelNormalMap,
    tunnelRoughnessMap,
    tunnelAoMap,
    terrainMap,
    terrainNormalMap,
    terrainRoughnessMap,
    checkerMap,
    contactShadowMap,
    particleMap,
    vehiclePbr,
    dispose: () => {
      asphaltMap.dispose();
      asphaltNormalMap.dispose();
      asphaltRoughnessMap.dispose();
      asphaltAoMap.dispose();
      curbMap.dispose();
      curbNormalMap.dispose();
      curbRoughnessMap.dispose();
      tunnelMap.dispose();
      tunnelNormalMap.dispose();
      tunnelRoughnessMap.dispose();
      tunnelAoMap.dispose();
      terrainMap.dispose();
      terrainNormalMap.dispose();
      terrainRoughnessMap.dispose();
      checkerMap.dispose();
      contactShadowMap.dispose();
      particleMap.dispose();
      vehiclePbr.dispose();
    },
  };
}

export function createSkyDome(topHex: string, horizonHex: string): THREE.Mesh {
  const geo = new THREE.SphereGeometry(920, 24, 16);
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: {
      topColor: { value: new THREE.Color(topHex) },
      horizonColor: { value: new THREE.Color(horizonHex) },
      bottomColor: { value: new THREE.Color(horizonHex).multiplyScalar(0.65) },
      uTime: { value: 0.0 },
      uStarStrength: { value: 0.0 },
      uSunDir: { value: new THREE.Vector3(0.45, 0.52, 0.72).normalize() },
      uSunColor: { value: new THREE.Color(0xfff1cf) },
      uSunStrength: { value: 1.0 },
      uMoonDir: { value: new THREE.Vector3(0.45, 0.38, -0.8).normalize() },
      uMoonColor: { value: new THREE.Color(0xc7dcff) },
      uCloudCover: { value: 0.35 },
      uCloudDarkness: { value: 0.0 },
      uCloudTint: { value: new THREE.Color(0xffffff) },
      uLightning: { value: 0.0 },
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
      uniform vec3 horizonColor;
      uniform vec3 bottomColor;
      uniform float uTime;
      uniform float uStarStrength;
      uniform vec3 uSunDir;
      uniform vec3 uSunColor;
      uniform float uSunStrength;
      uniform vec3 uMoonDir;
      uniform vec3 uMoonColor;
      uniform float uCloudCover;
      uniform float uCloudDarkness;
      uniform vec3 uCloudTint;
      uniform float uLightning;
      varying vec3 vWorldPos;

      float hash31(vec3 p) {
        p = fract(p * 0.1031);
        p += dot(p, p.yzx + 33.33);
        return fract((p.x + p.y) * p.z);
      }

      float hash21(vec2 p) {
        p = fract(p * vec2(123.34, 456.21));
        p += dot(p, p + 45.32);
        return fract(p.x * p.y);
      }

      float vnoise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        vec2 u = f * f * (3.0 - 2.0 * f);
        float a = hash21(i);
        float b = hash21(i + vec2(1.0, 0.0));
        float c = hash21(i + vec2(0.0, 1.0));
        float d = hash21(i + vec2(1.0, 1.0));
        return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
      }

      // Lightweight 2-octave FBM (mobile-safe)
      float fbm2(vec2 p) {
        float v = vnoise(p) * 0.65;
        v += vnoise(p * 2.13 + vec2(7.3, -4.1)) * 0.35;
        return v;
      }

      void main() {
        vec3 dir = normalize(vWorldPos);
        float h = dir.y;
        vec3 col = h >= 0.0
          ? mix(horizonColor, topColor, pow(clamp(h, 0.0, 1.0), 0.52))
          : mix(horizonColor, bottomColor, clamp(-h * 3.0, 0.0, 1.0));

        // Dynamic sun disc + warm Mie atmospheric glow (hidden under overcast storm)
        if (uSunStrength > 0.01 && h > -0.05) {
          float sunDot = max(dot(dir, normalize(uSunDir)), 0.0);
          float clearVis = 1.0 - clamp(uCloudDarkness * 0.85, 0.0, 0.9);
          float glow = pow(sunDot, 10.0) * 0.34 + pow(sunDot, 90.0) * 0.58;
          float disc = smoothstep(0.9986, 0.99945, sunDot);
          col += uSunColor * (glow + disc * 1.95) * uSunStrength * clearVis;
        }

        // Crisp night starfield & moon disc
        if (uStarStrength > 0.01 && h > 0.03) {
          float starVis = 1.0 - clamp(uCloudCover * 0.9, 0.0, 0.92);
          vec3 grid = floor(dir * 210.0);
          float n = hash31(grid);
          float star = smoothstep(0.9965, 0.9997, n) * smoothstep(0.03, 0.28, h);
          col += vec3(0.92, 0.96, 1.0) * star * uStarStrength * starVis * 1.45;

          float moonDot = max(dot(dir, normalize(uMoonDir)), 0.0);
          float halo = pow(moonDot, 16.0) * 0.22 + pow(moonDot, 160.0) * 0.45;
          float disc = smoothstep(0.9990, 0.99945, moonDot);
          col += uMoonColor * (halo + disc * 1.55) * uStarStrength * (0.35 + 0.65 * starVis);
        }

        // Drifting procedural clouds projected onto gentle dome plane
        if (h > 0.01 && uCloudCover > 0.02) {
          vec2 cloudUv = dir.xz / (h + 0.22) * 1.35 + vec2(uTime * 0.016, uTime * 0.006);
          float n1 = fbm2(cloudUv);
          float n2 = fbm2(cloudUv * 1.85 - vec2(uTime * 0.022, -uTime * 0.011));
          float density = n1 * 0.62 + n2 * 0.38;
          float thresh = mix(0.76, 0.24, clamp(uCloudCover, 0.0, 1.0));
          float cloudMask = smoothstep(thresh, thresh + 0.26, density) * smoothstep(0.01, 0.22, h);

          // Cloud shade: warm sunlit edges on clear/sunset, dark brooding bellies in rain/storm
          vec3 cloudCol = mix(uCloudTint, horizonColor * 0.42 + vec3(0.08, 0.1, 0.14), uCloudDarkness);
          float sunEdge = max(dot(dir, normalize(uSunDir)), 0.0);
          cloudCol += uSunColor * pow(sunEdge, 4.0) * 0.28 * uSunStrength * (1.0 - uCloudDarkness * 0.65);
          cloudCol += vec3(0.68, 0.80, 1.0) * uLightning * 1.15;

          col = mix(col, cloudCol, cloudMask * mix(0.55, 0.92, uCloudDarkness));
        }

        // Brief lightning flash illuminating upper sky dome
        if (uLightning > 0.005) {
          col += vec3(0.58, 0.72, 1.0) * uLightning * smoothstep(-0.1, 0.65, h) * 0.75;
        }

        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  return new THREE.Mesh(geo, mat);
}
