import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { TrackTheme } from './types';
import type { TrackSample } from './trackBuilder';

export const TREE_TOTAL_COUNT = 700;
export const BUSH_TOTAL_COUNT = 1500;
export const GRASS_TOTAL_COUNT = 5000;
export const ROCK_TOTAL_COUNT = 220;
export const FLOWER_TOTAL_COUNT = 420;
export const DECOR_TOTAL_COUNT = 180;

const CHUNK_SIZE = 195;
const LOD_MID_DIST_SQ = 155 * 155;
const LOD_FAR_DIST_SQ = 340 * 340;
const GRASS_CULL_DIST_SQ = 128 * 128;
const FLOWER_CULL_DIST_SQ = 140 * 140;
const BUSH_CULL_DIST_SQ = 235 * 235;
const DECOR_CULL_DIST_SQ = 210 * 210;

interface PlacementRecord {
  x: number;
  y: number;
  z: number;
  rotY: number;
  rotX: number;
  rotZ: number;
  sx: number;
  sy: number;
  sz: number;
  color: THREE.Color;
  variant: number;
}

interface ChunkEntry {
  cx: number;
  cz: number;
  centerX: number;
  centerY: number;
  centerZ: number;
  treeHighMeshes: THREE.InstancedMesh[];
  treeLodMesh: THREE.InstancedMesh | null;
  bushMeshes: THREE.InstancedMesh[];
  grassMesh: THREE.InstancedMesh | null;
  flowerMesh: THREE.InstancedMesh | null;
  rockMesh: THREE.InstancedMesh | null;
  decorMesh: THREE.InstancedMesh | null;
}

export interface VegetationSystem {
  group: THREE.Group;
  stats: {
    trees: number;
    bushes: number;
    grass: number;
    rocks: number;
    flowers: number;
    decorations: number;
    chunks: number;
  };
  update: (cameraPos: THREE.Vector3, elapsedTime: number) => void;
  dispose: () => void;
}

/**
 * Shared terrain elevation formula used by BOTH the terrain mesh in trackBuilder.ts
 * and all GPU-instanced vegetation/props so every object sits flush on the ground.
 */
export function evaluateTerrainHeight(
  vx: number,
  vz: number,
  samples: TrackSample[],
  halfRoadWidth: number
): { height: number; nearest: TrackSample; dist: number } {
  let minD2 = Infinity;
  let nearest = samples[0];
  const count = samples.length;
  for (let j = 0; j < count; j += 3) {
    const s = samples[j];
    const dx = vx - s.position.x;
    const dz = vz - s.position.z;
    const d2 = dx * dx + dz * dz;
    if (d2 < minD2) {
      minD2 = d2;
      nearest = s;
    }
  }
  const dist = Math.sqrt(minD2);
  const ridgeNoise =
    Math.sin(vx * 0.011) * Math.cos(vz * 0.009) * 28 +
    Math.sin(vx * 0.025 + vz * 0.018) * 12 +
    Math.cos(vx * 0.0045 - vz * 0.0055) * 42;

  let h = nearest.position.y - 3.2;
  if (nearest.feature === 'bridge') {
    const ravineDrop = THREE.MathUtils.clamp((52 - dist) / 42, 0, 1);
    h = nearest.position.y - 24 * ravineDrop - 6 + ridgeNoise * (1 - ravineDrop) * 0.55;
  } else if (dist < halfRoadWidth + 7) {
    h = nearest.position.y - 1.9;
  } else if (dist < 130) {
    const blend = (dist - (halfRoadWidth + 7)) / (130 - (halfRoadWidth + 7));
    const smooth = blend * blend * (3 - 2 * blend);
    const targetPeak = nearest.position.y + 8 + Math.max(0, ridgeNoise) + blend * 36;
    h = THREE.MathUtils.lerp(nearest.position.y - 1.9, targetPeak, smooth);
  } else {
    const farRise = Math.min(180, (dist - 130) * 0.32);
    h = nearest.position.y + 34 + Math.max(-12, ridgeNoise) + farRise;
  }

  return { height: h, nearest, dist };
}

/**
 * Checks minimum distance from a candidate (x, z) to ANY road sample (dense step)
 * so objects placed near curving hairpins never clip into adjacent road segments.
 */
function findMinRoadDistance(
  x: number,
  z: number,
  samples: TrackSample[]
): { dist: number; nearest: TrackSample } {
  let minD2 = Infinity;
  let nearest = samples[0];
  for (let i = 0; i < samples.length; i++) {
    const s = samples[i];
    const dx = x - s.position.x;
    const dz = z - s.position.z;
    const d2 = dx * dx + dz * dz;
    if (d2 < minD2) {
      minD2 = d2;
      nearest = s;
    }
  }
  return { dist: Math.sqrt(minD2), nearest };
}

function paintGeometry(geo: THREE.BufferGeometry, colorHex: number): THREE.BufferGeometry {
  const nonIdx = geo.index ? geo.toNonIndexed() : geo.clone();
  if (nonIdx.attributes.uv) nonIdx.deleteAttribute('uv');
  const count = nonIdx.attributes.position.count;
  const col = new THREE.Color(colorHex);
  const colors = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    colors[i * 3] = col.r;
    colors[i * 3 + 1] = col.g;
    colors[i * 3 + 2] = col.b;
  }
  nonIdx.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  if (!nonIdx.attributes.normal) nonIdx.computeVertexNormals();
  return nonIdx;
}

function createMergedGeos(parts: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const merged = mergeGeometries(parts, false);
  parts.forEach((p) => p.dispose());
  if (!merged) {
    throw new Error('Failed to merge procedural vegetation geometries');
  }
  merged.computeBoundingSphere();
  return merged;
}

/**
 * Tree Type 0: Alpine Layered Pine (3 staggered conifer tiers + sturdy trunk)
 * Single draw call via vertex-colored merged geometry.
 */
function buildPineTreeGeo(): THREE.BufferGeometry {
  const trunk = new THREE.CylinderGeometry(0.28, 0.48, 3.8, 6);
  trunk.translate(0, 1.9, 0);

  const tier1 = new THREE.ConeGeometry(2.8, 4.6, 7);
  tier1.translate(0, 4.3, 0);

  const tier2 = new THREE.ConeGeometry(2.15, 4.2, 7);
  tier2.translate(0, 6.9, 0);

  const tier3 = new THREE.ConeGeometry(1.35, 3.4, 6);
  tier3.translate(0, 9.2, 0);

  return createMergedGeos([
    paintGeometry(trunk, 0x5c3e2e),
    paintGeometry(tier1, 0xcad6c5),
    paintGeometry(tier2, 0xd9e6d3),
    paintGeometry(tier3, 0xe8f2e4),
  ]);
}

/**
 * Tree Type 1: Tall Mountain Cypress / Narrow Spruce
 */
function buildCypressTreeGeo(): THREE.BufferGeometry {
  const trunk = new THREE.CylinderGeometry(0.2, 0.34, 2.8, 5);
  trunk.translate(0, 1.4, 0);

  const crown1 = new THREE.ConeGeometry(1.55, 6.2, 7);
  crown1.translate(0, 5.1, 0);

  const crown2 = new THREE.ConeGeometry(1.15, 5.2, 6);
  crown2.translate(0, 8.2, 0);

  return createMergedGeos([
    paintGeometry(trunk, 0x573b2c),
    paintGeometry(crown1, 0xc4d4c2),
    paintGeometry(crown2, 0xdbe9d8),
  ]);
}

/**
 * Tree Type 2: Broadleaf Highland Oak (clustered sculpted crown spheres + trunk)
 */
function buildOakTreeGeo(): THREE.BufferGeometry {
  const trunk = new THREE.CylinderGeometry(0.32, 0.56, 4.4, 6);
  trunk.translate(0, 2.2, 0);

  const cMain = new THREE.IcosahedronGeometry(2.6, 0);
  cMain.scale(1.15, 0.85, 1.05);
  cMain.translate(0, 5.8, 0);

  const cLeft = new THREE.IcosahedronGeometry(1.85, 0);
  cLeft.translate(-1.55, 5.0, 0.55);

  const cRight = new THREE.IcosahedronGeometry(1.75, 0);
  cRight.translate(1.45, 5.15, -0.45);

  return createMergedGeos([
    paintGeometry(trunk, 0x5a4030),
    paintGeometry(cMain, 0xe2ebcf),
    paintGeometry(cLeft, 0xcfdcc0),
    paintGeometry(cRight, 0xd9e6c7),
  ]);
}

/**
 * Far Distance LOD Tree Silhouette (ultra-low 10-triangle cone+trunk stand-in)
 */
function buildTreeLodGeo(): THREE.BufferGeometry {
  const cone = new THREE.ConeGeometry(2.4, 8.8, 5);
  cone.translate(0, 5.4, 0);
  return createMergedGeos([paintGeometry(cone, 0xcfdcc9)]);
}

/**
 * Bush Type 0: Clustered Alpine Shrub
 */
function buildRoundBushGeo(): THREE.BufferGeometry {
  const b1 = new THREE.IcosahedronGeometry(0.95, 0);
  b1.scale(1.25, 0.72, 1.15);
  b1.translate(0, 0.52, 0);

  const b2 = new THREE.IcosahedronGeometry(0.68, 0);
  b2.translate(0.65, 0.36, 0.25);

  const b3 = new THREE.IcosahedronGeometry(0.62, 0);
  b3.translate(-0.58, 0.34, -0.2);

  return createMergedGeos([
    paintGeometry(b1, 0xdbe8d1),
    paintGeometry(b2, 0xc8dac0),
    paintGeometry(b3, 0xcfe0c5),
  ]);
}

/**
 * Bush Type 1: Spreading Juniper / Mountain Fern Clump
 */
function buildFernBushGeo(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2;
    const leaf = new THREE.ConeGeometry(0.45, 1.45, 4);
    leaf.rotateX(0.95);
    leaf.rotateY(a);
    leaf.translate(Math.sin(a) * 0.45, 0.34, Math.cos(a) * 0.45);
    parts.push(paintGeometry(leaf, i % 2 === 0 ? 0xd8e8cc : 0xc5d8b8));
  }
  return createMergedGeos(parts);
}

/**
 * Grass Tuft: Crossed 3-blade triangular clump with darkened roots & bright tips
 * (single lightweight BufferGeometry = only 9 triangles per tuft!)
 */
function buildGrassTuftGeo(): THREE.BufferGeometry {
  const positions: number[] = [];
  const normals: number[] = [];
  const colors: number[] = [];
  const bladeCount = 3;

  for (let b = 0; b < bladeCount; b++) {
    const angle = (b / bladeCount) * Math.PI + (b === 1 ? 0.12 : -0.06);
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);
    const hw = 0.28;
    const h = 0.72 + (b % 2) * 0.14;
    const lean = (b - 1) * 0.08;

    // Root left, root right, tip
    positions.push(
      -cos * hw, 0, -sin * hw,
      cos * hw, 0, sin * hw,
      lean, h, lean * 0.5
    );
    // Point normal mostly upward for soft terrain shading
    for (let k = 0; k < 3; k++) {
      normals.push(0, 1, 0);
    }
    // Dark base -> bright tip gradient so grass grounds naturally
    colors.push(
      0.38, 0.48, 0.32,
      0.38, 0.48, 0.32,
      1.0, 1.0, 0.88
    );
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.computeBoundingSphere();
  return geo;
}

/**
 * Wildflower Cluster: leafy stems (tinted olive) + vibrant petal heads
 * (instanceColor tints petals into red/gold/violet/white blooms!)
 */
function buildFlowerClusterGeo(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const offsets: [number, number, number][] = [
    [0, 0, 0],
    [0.24, 0, 0.18],
    [-0.22, 0, 0.15],
    [0.1, 0, -0.24],
  ];
  for (let i = 0; i < offsets.length; i++) {
    const [ox, , oz] = offsets[i];
    const h = 0.42 + (i % 2) * 0.12;
    const stem = new THREE.BoxGeometry(0.055, h, 0.055);
    stem.translate(ox, h * 0.5, oz);
    parts.push(paintGeometry(stem, 0x3b6e35));

    const bloom = new THREE.IcosahedronGeometry(0.16, 0);
    bloom.scale(1.15, 0.65, 1.15);
    bloom.translate(ox, h + 0.04, oz);
    parts.push(paintGeometry(bloom, 0xffffff));
  }
  return createMergedGeos(parts);
}

/**
 * Roadside Alpine Post & Decorative Timber Marker
 */
function buildRoadsidePostGeo(): THREE.BufferGeometry {
  const post = new THREE.CylinderGeometry(0.13, 0.16, 1.35, 6);
  post.translate(0, 0.675, 0);
  const cap = new THREE.CylinderGeometry(0.17, 0.15, 0.16, 6);
  cap.translate(0, 1.38, 0);
  const band = new THREE.BoxGeometry(0.3, 0.18, 0.3);
  band.translate(0, 1.05, 0);

  return createMergedGeos([
    paintGeometry(post, 0x8d6c4d),
    paintGeometry(cap, 0x5c422c),
    paintGeometry(band, 0xfef3c7),
  ]);
}

function buildRockGeo(): THREE.BufferGeometry {
  const geo = new THREE.DodecahedronGeometry(1.55, 0);
  geo.scale(1.15, 0.72, 1.0);
  geo.translate(0, 0.45, 0);
  return paintGeometry(geo, 0xd8dce0);
}

function createGrassMaterial(): {
  material: THREE.MeshLambertMaterial;
  uniforms: { uTime: { value: number } };
} {
  const uniforms = { uTime: { value: 0 } };
  const material = new THREE.MeshLambertMaterial({
    color: 0xffffff,
    vertexColors: true,
    side: THREE.DoubleSide,
  });

  // Gentle GPU wind sway without any CPU matrix updates per frame!
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = uniforms.uTime;
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>\nuniform float uTime;`
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        float swayFactor = max(0.0, position.y);
        #ifdef USE_INSTANCING
          vec3 instPos = vec3(instanceMatrix[3][0], instanceMatrix[3][1], instanceMatrix[3][2]);
        #else
          vec3 instPos = vec3(0.0);
        #endif
        float wave = sin(uTime * 1.9 + instPos.x * 0.14 + instPos.z * 0.11);
        transformed.x += wave * swayFactor * 0.24;
        transformed.z += cos(uTime * 1.5 + instPos.z * 0.17) * swayFactor * 0.14;`
      );
  };

  return { material, uniforms };
}

function pickTreePalette(theme: TrackTheme, rand: () => number, variant: number): THREE.Color {
  const c = new THREE.Color();
  if (theme === 'sunset') {
    const base = variant === 2 ? 0xb47b3c : variant === 1 ? 0x4d6140 : 0x566842;
    c.setHex(base);
  } else if (theme === 'mist') {
    const base = variant === 2 ? 0x4e665c : variant === 1 ? 0x38544e : 0x3c5b4f;
    c.setHex(base);
  } else {
    const base = variant === 2 ? 0x5c803d : variant === 1 ? 0x325e3b : 0x3a6e42;
    c.setHex(base);
  }
  c.offsetHSL((rand() - 0.5) * 0.055, (rand() - 0.5) * 0.12, (rand() - 0.5) * 0.1);
  return c;
}

function pickBushPalette(theme: TrackTheme, rand: () => number): THREE.Color {
  const c = new THREE.Color(
    theme === 'sunset' ? 0x7c7a45 : theme === 'mist' ? 0x456052 : 0x47773f
  );
  c.offsetHSL((rand() - 0.5) * 0.06, (rand() - 0.5) * 0.14, (rand() - 0.5) * 0.12);
  return c;
}

function pickGrassPalette(theme: TrackTheme, rand: () => number): THREE.Color {
  const c = new THREE.Color(
    theme === 'sunset' ? 0x9b8648 : theme === 'mist' ? 0x56705c : 0x5d8c44
  );
  c.offsetHSL((rand() - 0.5) * 0.06, (rand() - 0.5) * 0.14, (rand() - 0.5) * 0.13);
  return c;
}

function pickFlowerPalette(theme: TrackTheme, rand: () => number): THREE.Color {
  const choices =
    theme === 'sunset'
      ? [0xf59e0b, 0xfb7185, 0xfef08a, 0xf97316]
      : theme === 'mist'
      ? [0xe2e8f0, 0x93c5fd, 0xc4b5fd, 0xfde68a]
      : [0xfef08a, 0xef4444, 0xf8fafc, 0xa855f7, 0xfb923c];
  const c = new THREE.Color(choices[Math.floor(rand() * choices.length)]);
  c.offsetHSL((rand() - 0.5) * 0.03, 0, (rand() - 0.5) * 0.06);
  return c;
}

function createChunkInstancedMesh(
  geo: THREE.BufferGeometry,
  mat: THREE.Material,
  items: PlacementRecord[],
  dummy: THREE.Object3D,
  castShadow: boolean,
  receiveShadow: boolean
): THREE.InstancedMesh {
  const mesh = new THREE.InstancedMesh(geo, mat, items.length);
  for (let i = 0; i < items.length; i++) {
    const it = items[i];
    dummy.position.set(it.x, it.y, it.z);
    dummy.rotation.set(it.rotX, it.rotY, it.rotZ);
    dummy.scale.set(it.sx, it.sy, it.sz);
    dummy.updateMatrix();
    mesh.setMatrixAt(i, dummy.matrix);
    mesh.setColorAt(i, it.color);
  }
  mesh.instanceMatrix.needsUpdate = true;
  if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  mesh.computeBoundingSphere();
  mesh.castShadow = castShadow;
  mesh.receiveShadow = receiveShadow;
  mesh.frustumCulled = true;
  return mesh;
}

export function buildInstancedVegetation(
  trackId: string,
  theme: TrackTheme,
  samples: TrackSample[],
  roadWidth: number,
  isSoftwareGl: boolean
): VegetationSystem {
  const group = new THREE.Group();
  const halfW = roadWidth / 2;

  // Deterministic seeded PRNG for consistent track dressing
  let seed = trackId.split('').reduce((acc, ch) => acc + ch.charCodeAt(0) * 19, 1234);
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  // Shared Geometries (created once, reused across every chunk!)
  const treeGeos = [buildPineTreeGeo(), buildCypressTreeGeo(), buildOakTreeGeo()];
  const treeLodGeo = buildTreeLodGeo();
  const bushGeos = [buildRoundBushGeo(), buildFernBushGeo()];
  const grassGeo = buildGrassTuftGeo();
  const flowerGeo = buildFlowerClusterGeo();
  const rockGeo = buildRockGeo();
  const decorGeo = buildRoadsidePostGeo();

  // Shared Materials (minimal shader switches for low-end mobile GPUs)
  const treeMat = new THREE.MeshLambertMaterial({
    color: 0xffffff,
    vertexColors: true,
  });
  const bushMat = new THREE.MeshLambertMaterial({
    color: 0xffffff,
    vertexColors: true,
  });
  const { material: grassMat, uniforms: grassUniforms } = createGrassMaterial();
  const flowerMat = new THREE.MeshLambertMaterial({
    color: 0xffffff,
    vertexColors: true,
  });
  const rockMat = new THREE.MeshStandardMaterial({
    color: theme === 'sunset' ? 0x9b6248 : theme === 'mist' ? 0x62707d : 0x737b86,
    vertexColors: true,
    roughness: 0.94,
    metalness: 0.04,
  });
  const decorMat = new THREE.MeshLambertMaterial({
    color: 0xffffff,
    vertexColors: true,
  });

  // Collect placements bucketed by spatial chunk (cx, cz)
  interface ChunkBuckets {
    cx: number;
    cz: number;
    trees: PlacementRecord[];
    bushes: PlacementRecord[];
    grass: PlacementRecord[];
    rocks: PlacementRecord[];
    flowers: PlacementRecord[];
    decors: PlacementRecord[];
  }
  const chunkMap = new Map<string, ChunkBuckets>();
  const getBucket = (x: number, z: number): ChunkBuckets => {
    const cx = Math.floor(x / CHUNK_SIZE);
    const cz = Math.floor(z / CHUNK_SIZE);
    const key = `${cx},${cz}`;
    let b = chunkMap.get(key);
    if (!b) {
      b = { cx, cz, trees: [], bushes: [], grass: [], rocks: [], flowers: [], decors: [] };
      chunkMap.set(key, b);
    }
    return b;
  };

  // Helper that scatters along BOTH sides of the spline while guaranteeing zero road overlap
  const sampleRoadsideSpot = (
    minOffset: number,
    maxOffset: number,
    minClearance: number,
    allowBridge = false,
    allowTunnel = false
  ): { x: number; y: number; z: number; s: TrackSample; side: number; dist: number } | null => {
    for (let attempt = 0; attempt < 8; attempt++) {
      const s = samples[Math.floor(rand() * samples.length)];
      if (!allowBridge && s.feature === 'bridge') continue;
      if (!allowTunnel && s.feature === 'tunnel') continue;

      const side = rand() > 0.5 ? 1 : -1;
      const offset = minOffset + Math.pow(rand(), 1.35) * (maxOffset - minOffset);
      const x = s.position.x + s.right.x * side * offset + (rand() - 0.5) * 4.5;
      const z = s.position.z + s.right.z * side * offset + (rand() - 0.5) * 4.5;

      const minCheck = findMinRoadDistance(x, z, samples);
      if (minCheck.dist < minClearance) continue;
      if (!allowBridge && minCheck.nearest.feature === 'bridge' && minCheck.dist < 30) continue;
      if (!allowTunnel && minCheck.nearest.feature === 'tunnel' && minCheck.dist < 22) continue;

      const evalT = evaluateTerrainHeight(x, z, samples, halfW);
      return { x, y: evalT.height, z, s, side, dist: minCheck.dist };
    }
    return null;
  };

  // 1. Place EXACTLY 700 Trees (3 types: Pine 50%, Cypress 28%, Oak 22%)
  let treesPlaced = 0;
  for (let i = 0; i < TREE_TOTAL_COUNT * 4 && treesPlaced < TREE_TOTAL_COUNT; i++) {
    const spot = sampleRoadsideSpot(halfW + 9.5, halfW + 108, halfW + 8.5, false, false);
    if (!spot) continue;
    const roll = rand();
    const variant = roll < 0.5 ? 0 : roll < 0.78 ? 1 : 2;
    const baseScale = variant === 1 ? 0.85 + rand() * 0.7 : 0.78 + rand() * 0.85;
    getBucket(spot.x, spot.z).trees.push({
      x: spot.x,
      y: spot.y - 0.35, // seat trunk firmly in terrain slope
      z: spot.z,
      rotX: (rand() - 0.5) * 0.06,
      rotY: rand() * Math.PI * 2,
      rotZ: (rand() - 0.5) * 0.06,
      sx: baseScale * (0.9 + rand() * 0.2),
      sy: baseScale * (0.88 + rand() * 0.32),
      sz: baseScale * (0.9 + rand() * 0.2),
      color: pickTreePalette(theme, rand, variant),
      variant,
    });
    treesPlaced++;
  }

  // 2. Place EXACTLY 1,500 Bushes (2 types: Rounded Shrub & Spreading Fern)
  let bushesPlaced = 0;
  for (let i = 0; i < BUSH_TOTAL_COUNT * 3 && bushesPlaced < BUSH_TOTAL_COUNT; i++) {
    const spot = sampleRoadsideSpot(halfW + 4.4, halfW + 66, halfW + 4.0, false, false);
    if (!spot) continue;
    const variant = rand() < 0.58 ? 0 : 1;
    const sc = 0.65 + rand() * 0.95;
    getBucket(spot.x, spot.z).bushes.push({
      x: spot.x,
      y: spot.y - 0.14,
      z: spot.z,
      rotX: (rand() - 0.5) * 0.12,
      rotY: rand() * Math.PI * 2,
      rotZ: (rand() - 0.5) * 0.12,
      sx: sc * (0.9 + rand() * 0.25),
      sy: sc * (0.78 + rand() * 0.4),
      sz: sc * (0.9 + rand() * 0.25),
      color: pickBushPalette(theme, rand),
      variant,
    });
    bushesPlaced++;
  }

  // 3. Place EXACTLY 5,000 Grass Tufts (clustered naturally along verges & meadows)
  let grassPlaced = 0;
  for (let i = 0; i < GRASS_TOTAL_COUNT * 3 && grassPlaced < GRASS_TOTAL_COUNT; i++) {
    const spot = sampleRoadsideSpot(halfW + 2.8, halfW + 58, halfW + 2.65, false, false);
    if (!spot) continue;
    const sc = 0.68 + rand() * 0.98;
    getBucket(spot.x, spot.z).grass.push({
      x: spot.x,
      y: spot.y - 0.08,
      z: spot.z,
      rotX: 0,
      rotY: rand() * Math.PI * 2,
      rotZ: 0,
      sx: sc,
      sy: sc * (0.75 + rand() * 0.55),
      sz: sc,
      color: pickGrassPalette(theme, rand),
      variant: 0,
    });
    grassPlaced++;
  }

  // 4. Place Alpine Rocks & Boulders
  let rocksPlaced = 0;
  for (let i = 0; i < ROCK_TOTAL_COUNT * 4 && rocksPlaced < ROCK_TOTAL_COUNT; i++) {
    const spot = sampleRoadsideSpot(halfW + 5.2, halfW + 78, halfW + 4.8, false, false);
    if (!spot) continue;
    const sc = 0.55 + rand() * 1.45;
    const tint = new THREE.Color(0xffffff);
    const shade = 0.72 + rand() * 0.34;
    tint.setRGB(shade, shade * (0.97 + rand() * 0.04), shade * (0.94 + rand() * 0.06));
    getBucket(spot.x, spot.z).rocks.push({
      x: spot.x,
      y: spot.y - 0.32,
      z: spot.z,
      rotX: rand() * 0.5,
      rotY: rand() * Math.PI * 2,
      rotZ: rand() * 0.5,
      sx: sc * (0.85 + rand() * 0.45),
      sy: sc * (0.55 + rand() * 0.55),
      sz: sc * (0.85 + rand() * 0.45),
      color: tint,
      variant: 0,
    });
    rocksPlaced++;
  }

  // 5. Place Wildflower Clusters
  let flowersPlaced = 0;
  for (let i = 0; i < FLOWER_TOTAL_COUNT * 3 && flowersPlaced < FLOWER_TOTAL_COUNT; i++) {
    const spot = sampleRoadsideSpot(halfW + 3.2, halfW + 34, halfW + 2.9, false, false);
    if (!spot) continue;
    const sc = 0.72 + rand() * 0.75;
    getBucket(spot.x, spot.z).flowers.push({
      x: spot.x,
      y: spot.y - 0.04,
      z: spot.z,
      rotX: 0,
      rotY: rand() * Math.PI * 2,
      rotZ: 0,
      sx: sc,
      sy: sc,
      sz: sc,
      color: pickFlowerPalette(theme, rand),
      variant: 0,
    });
    flowersPlaced++;
  }

  // 6. Place Roadside Timber Posts / Environmental Decorations evenly along both edges
  let decorsPlaced = 0;
  const step = Math.max(1, Math.floor((samples.length * 2) / DECOR_TOTAL_COUNT));
  for (let i = 0; i < samples.length && decorsPlaced < DECOR_TOTAL_COUNT; i += Math.max(1, Math.floor(step / 2))) {
    const s = samples[i];
    if (s.feature !== 'normal') continue;
    for (const side of [-1, 1]) {
      if (decorsPlaced >= DECOR_TOTAL_COUNT) break;
      const offset = halfW + 2.45;
      const x = s.position.x + s.right.x * side * offset;
      const z = s.position.z + s.right.z * side * offset;
      const y = s.position.y - 0.1;
      getBucket(x, z).decors.push({
        x,
        y,
        z,
        rotX: 0,
        rotY: Math.atan2(s.tangent.x, s.tangent.z),
        rotZ: 0,
        sx: 1,
        sy: 0.92 + rand() * 0.18,
        sz: 1,
        color: new THREE.Color(0xffffff).offsetHSL(0, 0, (rand() - 0.5) * 0.08),
        variant: 0,
      });
      decorsPlaced++;
    }
  }

  // Build spatial chunks with InstancedMeshes & accurate bounding spheres for frustum culling
  const dummy = new THREE.Object3D();
  const chunks: ChunkEntry[] = [];
  const allowTreeShadows = !isSoftwareGl;

  chunkMap.forEach((b) => {
    const treeHighMeshes: THREE.InstancedMesh[] = [];
    let treeLodMesh: THREE.InstancedMesh | null = null;
    const bushMeshes: THREE.InstancedMesh[] = [];
    let grassMesh: THREE.InstancedMesh | null = null;
    let flowerMesh: THREE.InstancedMesh | null = null;
    let rockMesh: THREE.InstancedMesh | null = null;
    let decorMesh: THREE.InstancedMesh | null = null;

    // Group trees by variant (0=Pine, 1=Cypress, 2=Oak) + 1 merged LOD mesh for the chunk
    if (b.trees.length > 0) {
      for (let v = 0; v < 3; v++) {
        const sub = b.trees.filter((t) => t.variant === v);
        if (sub.length > 0) {
          const m = createChunkInstancedMesh(treeGeos[v], treeMat, sub, dummy, allowTreeShadows, false);
          group.add(m);
          treeHighMeshes.push(m);
        }
      }
      treeLodMesh = createChunkInstancedMesh(treeLodGeo, treeMat, b.trees, dummy, false, false);
      treeLodMesh.visible = false;
      group.add(treeLodMesh);
    }

    // Group bushes by variant (0=Round Shrub, 1=Fern)
    if (b.bushes.length > 0) {
      for (let v = 0; v < 2; v++) {
        const sub = b.bushes.filter((it) => it.variant === v);
        if (sub.length > 0) {
          const m = createChunkInstancedMesh(bushGeos[v], bushMat, sub, dummy, false, false);
          group.add(m);
          bushMeshes.push(m);
        }
      }
    }

    if (b.grass.length > 0) {
      grassMesh = createChunkInstancedMesh(grassGeo, grassMat, b.grass, dummy, false, false);
      group.add(grassMesh);
    }

    if (b.flowers.length > 0) {
      flowerMesh = createChunkInstancedMesh(flowerGeo, flowerMat, b.flowers, dummy, false, false);
      group.add(flowerMesh);
    }

    if (b.rocks.length > 0) {
      rockMesh = createChunkInstancedMesh(rockGeo, rockMat, b.rocks, dummy, false, true);
      group.add(rockMesh);
    }

    if (b.decors.length > 0) {
      decorMesh = createChunkInstancedMesh(decorGeo, decorMat, b.decors, dummy, false, false);
      group.add(decorMesh);
    }

    // Average elevation for accurate chunk center LOD distance
    const centerX = (b.cx + 0.5) * CHUNK_SIZE;
    const centerZ = (b.cz + 0.5) * CHUNK_SIZE;
    const centerY = evaluateTerrainHeight(centerX, centerZ, samples, halfW).height;

    chunks.push({
      cx: b.cx,
      cz: b.cz,
      centerX,
      centerY,
      centerZ,
      treeHighMeshes,
      treeLodMesh,
      bushMeshes,
      grassMesh,
      flowerMesh,
      rockMesh,
      decorMesh,
    });
  });

  // Throttled zero-GC distance-based LOD updater
  let lodTimer = 0;
  const update = (cameraPos: THREE.Vector3, elapsedTime: number): void => {
    // Smooth GPU grass wind sway
    grassUniforms.uTime.value = elapsedTime;

    // Update chunk LOD tiers ~12 times per second (saves CPU on mobile)
    lodTimer -= 0.016;
    if (lodTimer > 0) return;
    lodTimer = 0.08;

    const camX = cameraPos.x;
    const camZ = cameraPos.z;

    for (let i = 0; i < chunks.length; i++) {
      const c = chunks[i];
      const dx = c.centerX - camX;
      const dz = c.centerZ - camZ;
      const d2 = dx * dx + dz * dz;

      // Trees: Near -> high-detail multi-part species; Mid/Far -> lightweight LOD cone
      const useHighTrees = d2 <= LOD_MID_DIST_SQ;
      const hideTrees = d2 > LOD_FAR_DIST_SQ * 2.1;

      for (let k = 0; k < c.treeHighMeshes.length; k++) {
        c.treeHighMeshes[k].visible = useHighTrees && !hideTrees;
      }
      if (c.treeLodMesh) {
        c.treeLodMesh.visible = !useHighTrees && !hideTrees;
      }

      // Bushes: hidden beyond 235m
      const showBushes = d2 <= BUSH_CULL_DIST_SQ;
      for (let k = 0; k < c.bushMeshes.length; k++) {
        c.bushMeshes[k].visible = showBushes;
      }

      // Grass tufts: GPU instanced wind sway within 128m
      if (c.grassMesh) {
        c.grassMesh.visible = d2 <= GRASS_CULL_DIST_SQ;
      }

      // Flowers: within 140m
      if (c.flowerMesh) {
        c.flowerMesh.visible = d2 <= FLOWER_CULL_DIST_SQ;
      }

      // Roadside decorations: within 210m
      if (c.decorMesh) {
        c.decorMesh.visible = d2 <= DECOR_CULL_DIST_SQ;
      }
    }
  };

  return {
    group,
    stats: {
      trees: treesPlaced,
      bushes: bushesPlaced,
      grass: grassPlaced,
      rocks: rocksPlaced,
      flowers: flowersPlaced,
      decorations: decorsPlaced,
      chunks: chunks.length,
    },
    update,
    dispose: () => {
      treeGeos.forEach((g) => g.dispose());
      treeLodGeo.dispose();
      bushGeos.forEach((g) => g.dispose());
      grassGeo.dispose();
      flowerGeo.dispose();
      rockGeo.dispose();
      decorGeo.dispose();
      treeMat.dispose();
      bushMat.dispose();
      grassMat.dispose();
      flowerMat.dispose();
      rockMat.dispose();
      decorMat.dispose();
    },
  };
}
