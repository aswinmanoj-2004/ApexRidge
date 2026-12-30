import * as THREE from 'three';
import { MinimapPoint, TrackDefinition, TrackSegmentFeature } from './types';
import { RoadTextureSet } from './textures';
import {
  buildInstancedVegetation,
  evaluateTerrainHeight,
  VegetationSystem,
} from './vegetation';
import {
  applyWetAsphaltReflectionShader,
  createWaterSurfaceMaterial,
  ReflectionUniforms,
} from './reflections';

export interface TrackSample {
  t: number;
  distance: number;
  position: THREE.Vector3;
  tangent: THREE.Vector3;
  right: THREE.Vector3;
  normal: THREE.Vector3;
  curvature: number; // signed horizontal curvature
  feature: 'normal' | 'bridge' | 'tunnel';
}

export interface TrackProjection {
  sampleIndex: number;
  t: number;
  distance: number;
  lateralOffset: number; // signed distance along sample.right
  roadY: number;
  closestPoint: THREE.Vector3;
  tangent: THREE.Vector3;
  right: THREE.Vector3;
  curvature: number;
  feature: 'normal' | 'bridge' | 'tunnel';
}

export interface BuiltTrack {
  definition: TrackDefinition;
  curve: THREE.CatmullRomCurve3;
  samples: TrackSample[];
  totalLength: number;
  group: THREE.Group;
  minimapPoints: MinimapPoint[];
  minimapBounds: { minX: number; maxX: number; minZ: number; maxZ: number };
  checkpointTs: number[];
  getSampleAtDistance: (distance: number) => TrackSample;
  projectPoint: (x: number, z: number, hintIndex?: number) => TrackProjection;
  vegetation: VegetationSystem;
  reflectiveMeshes: THREE.Object3D[];
  updateEmissiveLighting: (nightFactor: number, tunnelFactor: number, time: number) => void;
  dispose: () => void;
}

function createNeonSignTexture(label: string, accentHex: string): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 160;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#070a12';
  ctx.fillRect(0, 0, 512, 160);

  // Outer glowing neon border frame
  ctx.strokeStyle = accentHex;
  ctx.lineWidth = 10;
  ctx.strokeRect(14, 14, 484, 132);

  // Inner sharp core frame
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 2.5;
  ctx.strokeRect(14, 14, 484, 132);

  // Side chevron accents
  ctx.fillStyle = accentHex;
  ctx.fillRect(28, 30, 14, 100);
  ctx.fillRect(470, 30, 14, 100);

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = 'bold 74px sans-serif';
  ctx.fillStyle = accentHex;
  ctx.fillText(label, 256, 82);
  ctx.lineWidth = 2.5;
  ctx.strokeStyle = '#f8fafc';
  ctx.strokeText(label, 256, 82);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function createBuildingWindowTexture(isSunset: boolean): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#090d14';
  ctx.fillRect(0, 0, 256, 256);

  let seed = isSunset ? 811 : 409;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  const cols = 8;
  const rows = 8;
  const cw = 256 / cols;
  const rh = 256 / rows;
  for (let r = 0; r < rows; r++) {
    for (let col = 0; col < cols; col++) {
      const lit = rand();
      if (lit > 0.28) {
        if (lit > 0.8) {
          ctx.fillStyle = isSunset ? '#ffe8b8' : '#e0f2fe';
        } else if (lit > 0.5) {
          ctx.fillStyle = isSunset ? '#ffbf69' : '#ffd89c';
        } else {
          ctx.fillStyle = isSunset ? '#d98a4e' : '#7dd3fc';
        }
        ctx.fillRect(col * cw + 4, r * rh + 6, cw - 8, rh - 12);
      } else {
        ctx.fillStyle = '#111827';
        ctx.fillRect(col * cw + 4, r * rh + 6, cw - 8, rh - 12);
      }
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.needsUpdate = true;
  return tex;
}

const SAMPLE_COUNT = 360;
const WORLD_UP = new THREE.Vector3(0, 1, 0);

function getFeatureAtT(features: TrackSegmentFeature[], t: number): 'normal' | 'bridge' | 'tunnel' {
  for (const f of features) {
    if (t >= f.startT && t <= f.endT) return f.type;
  }
  return 'normal';
}

function buildRibbonGeometry(
  samples: TrackSample[],
  offsetLeft: number,
  offsetRight: number,
  yOffsetLeft: number,
  yOffsetRight: number,
  uvRepeatLen: number
): THREE.BufferGeometry {
  const n = samples.length;
  const positions = new Float32Array((n + 1) * 2 * 3);
  const uvs = new Float32Array((n + 1) * 2 * 2);
  const indices: number[] = [];

  const totalLen = samples[n - 1].distance + samples[n - 1].position.distanceTo(samples[0].position);

  for (let i = 0; i <= n; i++) {
    const s = samples[i % n];
    const dist = i === n ? totalLen : s.distance;
    const v = dist / uvRepeatLen;

    const lx = s.position.x + s.right.x * offsetLeft;
    const ly = s.position.y + yOffsetLeft;
    const lz = s.position.z + s.right.z * offsetLeft;

    const rx = s.position.x + s.right.x * offsetRight;
    const ry = s.position.y + yOffsetRight;
    const rz = s.position.z + s.right.z * offsetRight;

    const vi = i * 2;
    positions[vi * 3] = lx;
    positions[vi * 3 + 1] = ly;
    positions[vi * 3 + 2] = lz;
    uvs[vi * 2] = 0;
    uvs[vi * 2 + 1] = v;

    positions[(vi + 1) * 3] = rx;
    positions[(vi + 1) * 3 + 1] = ry;
    positions[(vi + 1) * 3 + 2] = rz;
    uvs[(vi + 1) * 2] = 1;
    uvs[(vi + 1) * 2 + 1] = v;

    if (i < n) {
      const a = vi;
      const b = vi + 1;
      const c = vi + 2;
      const d = vi + 3;
      indices.push(a, b, c, b, d, c);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

function buildWallGeometry(
  samples: TrackSample[],
  lateralOffset: number,
  height: number,
  thickness: number
): THREE.BufferGeometry {
  const n = samples.length;
  const vertsPerRing = 4; // inner-bot, inner-top, outer-top, outer-bot
  const positions = new Float32Array((n + 1) * vertsPerRing * 3);
  const uvs = new Float32Array((n + 1) * vertsPerRing * 2);
  const indices: number[] = [];

  const halfT = thickness / 2;
  const totalLen = samples[n - 1].distance + samples[n - 1].position.distanceTo(samples[0].position);

  for (let i = 0; i <= n; i++) {
    const s = samples[i % n];
    const dist = i === n ? totalLen : s.distance;
    const v = dist / 8;

    const sign = lateralOffset >= 0 ? 1 : -1;
    const inner = lateralOffset - sign * halfT;
    const outer = lateralOffset + sign * halfT;

    const pts: [number, number, number][] = [
      [s.position.x + s.right.x * inner, s.position.y - 0.15, s.position.z + s.right.z * inner],
      [s.position.x + s.right.x * inner, s.position.y + height, s.position.z + s.right.z * inner],
      [s.position.x + s.right.x * outer, s.position.y + height, s.position.z + s.right.z * outer],
      [s.position.x + s.right.x * outer, s.position.y - 0.15, s.position.z + s.right.z * outer],
    ];

    for (let k = 0; k < 4; k++) {
      const idx = i * vertsPerRing + k;
      positions[idx * 3] = pts[k][0];
      positions[idx * 3 + 1] = pts[k][1];
      positions[idx * 3 + 2] = pts[k][2];
      uvs[idx * 2] = k / 3;
      uvs[idx * 2 + 1] = v;
    }

    if (i < n) {
      const base = i * vertsPerRing;
      const next = (i + 1) * vertsPerRing;
      for (let k = 0; k < 3; k++) {
        indices.push(base + k, next + k, base + k + 1);
        indices.push(base + k + 1, next + k, next + k + 1);
      }
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

export function buildTrack(
  definition: TrackDefinition,
  textures: RoadTextureSet,
  isSoftwareGl: boolean,
  reflectionUniforms?: ReflectionUniforms
): BuiltTrack {
  const group = new THREE.Group();
  const reflectiveMeshes: THREE.Object3D[] = [];
  const controlVecs = definition.controlPoints.map(
    ([x, y, z]) => new THREE.Vector3(x, y, z)
  );
  const curve = new THREE.CatmullRomCurve3(controlVecs, true, 'catmullrom', 0.45);

  const samples: TrackSample[] = [];
  let runningDist = 0;
  let prevPos = curve.getPointAt(0);

  for (let i = 0; i < SAMPLE_COUNT; i++) {
    const t = i / SAMPLE_COUNT;
    const position = curve.getPointAt(t);
    if (i > 0) runningDist += position.distanceTo(prevPos);
    prevPos = position;

    const tangent = curve.getTangentAt(t).normalize();
    const right = new THREE.Vector3().crossVectors(tangent, WORLD_UP).normalize();
    const normal = new THREE.Vector3().crossVectors(right, tangent).normalize();

    samples.push({
      t,
      distance: runningDist,
      position,
      tangent,
      right,
      normal,
      curvature: 0,
      feature: getFeatureAtT(definition.features, t),
    });
  }

  const totalLength = runningDist + samples[SAMPLE_COUNT - 1].position.distanceTo(samples[0].position);

  // Calculate signed horizontal curvature for AI braking & turn chevron markers
  for (let i = 0; i < SAMPLE_COUNT; i++) {
    const prev = samples[(i - 2 + SAMPLE_COUNT) % SAMPLE_COUNT];
    const next = samples[(i + 2) % SAMPLE_COUNT];
    const dt = new THREE.Vector3().subVectors(next.tangent, prev.tangent);
    const ds = Math.max(1, prev.position.distanceTo(next.position));
    samples[i].curvature = dt.dot(samples[i].right) / ds;
  }

  const halfW = definition.roadWidth / 2;

  // 1. Main Asphalt Road Deck (full PBR: albedo + normal + roughness + AO)
  const roadGeo = buildRibbonGeometry(samples, -halfW, halfW, 0, 0, 18);
  roadGeo.setAttribute('uv1', roadGeo.attributes.uv);
  const roadMat = new THREE.MeshStandardMaterial({
    map: textures.asphaltMap,
    normalMap: textures.asphaltNormalMap,
    normalScale: new THREE.Vector2(0.85, 0.85),
    roughnessMap: textures.asphaltRoughnessMap,
    roughness: 1.0, // roughnessMap encodes exact 0.38..0.96 range
    aoMap: textures.asphaltAoMap,
    aoMapIntensity: 0.72,
    metalness: 0.08,
    envMapIntensity: 0.9,
    side: THREE.DoubleSide,
  });
  if (reflectionUniforms) {
    applyWetAsphaltReflectionShader(roadMat, reflectionUniforms);
  }
  const roadMesh = new THREE.Mesh(roadGeo, roadMat);
  roadMesh.receiveShadow = true;
  group.add(roadMesh);
  reflectiveMeshes.push(roadMesh);

  // 2. Red / White Apex Rumble Curbs (ribbed normal + roughness)
  const curbGeoL = buildRibbonGeometry(samples, -halfW - 0.95, -halfW + 0.05, 0.05, 0.02, 5.5);
  const curbGeoR = buildRibbonGeometry(samples, halfW - 0.05, halfW + 0.95, 0.02, 0.05, 5.5);
  const curbMat = new THREE.MeshStandardMaterial({
    map: textures.curbMap,
    normalMap: textures.curbNormalMap,
    normalScale: new THREE.Vector2(0.9, 0.9),
    roughnessMap: textures.curbRoughnessMap,
    roughness: 1.0,
    metalness: 0.04,
    side: THREE.DoubleSide,
  });
  const curbL = new THREE.Mesh(curbGeoL, curbMat);
  const curbR = new THREE.Mesh(curbGeoR, curbMat);
  curbL.receiveShadow = true;
  curbR.receiveShadow = true;
  group.add(curbL, curbR);

  // 3. Structural Road Underside Bed (prevents seeing gaps on elevated curves/bridges)
  const bedGeo = buildRibbonGeometry(samples, -halfW - 1.5, halfW + 1.5, -1.6, -1.6, 20);
  const bedMat = new THREE.MeshStandardMaterial({
    color: definition.theme === 'sunset' ? 0x61443a : 0x3b4048,
    normalMap: textures.tunnelNormalMap,
    normalScale: new THREE.Vector2(0.35, 0.35),
    roughness: 0.92,
    metalness: 0.08,
    side: THREE.DoubleSide,
  });
  group.add(new THREE.Mesh(bedGeo, bedMat));

  // 4. Concrete Side Barriers & Guardrails (panel normal + roughness + AO)
  const wallMat = new THREE.MeshStandardMaterial({
    color: definition.theme === 'sunset' ? 0x9b897f : 0xa1abb6,
    normalMap: textures.tunnelNormalMap,
    normalScale: new THREE.Vector2(0.65, 0.65),
    roughnessMap: textures.tunnelRoughnessMap,
    roughness: 1.0,
    aoMap: textures.tunnelAoMap,
    aoMapIntensity: 0.55,
    metalness: 0.14,
    side: THREE.DoubleSide,
  });
  const railGeoL = buildWallGeometry(samples, -halfW - 1.25, 0.95, 0.55);
  railGeoL.setAttribute('uv1', railGeoL.attributes.uv);
  const railGeoR = buildWallGeometry(samples, halfW + 1.25, 0.95, 0.55);
  railGeoR.setAttribute('uv1', railGeoR.attributes.uv);
  const railL = new THREE.Mesh(railGeoL, wallMat);
  const railR = new THREE.Mesh(railGeoR, wallMat);
  railL.castShadow = !isSoftwareGl;
  railR.castShadow = !isSoftwareGl;
  railL.receiveShadow = true;
  railR.receiveShadow = true;
  group.add(railL, railR);

  // 5. Dramatic Suspension Bridge & Lit Mountain Tunnel Features
  const tunnelMat = new THREE.MeshStandardMaterial({
    map: textures.tunnelMap,
    normalMap: textures.tunnelNormalMap,
    normalScale: new THREE.Vector2(0.9, 0.9),
    roughnessMap: textures.tunnelRoughnessMap,
    roughness: 1.0,
    aoMap: textures.tunnelAoMap,
    aoMapIntensity: 0.85,
    metalness: 0.1,
    side: THREE.DoubleSide,
  });
  const tunnelLampMat = new THREE.MeshStandardMaterial({
    color: 0xffe4b5,
    emissive: 0xffc873,
    emissiveIntensity: 3.1,
    roughness: 0.15,
    toneMapped: false,
  });
  const tunnelPointLights: THREE.PointLight[] = [];
  const pylonMat = new THREE.MeshStandardMaterial({
    color: 0xd8dee6,
    roughness: 0.62,
    metalness: 0.18,
  });
  const cableMat = new THREE.MeshStandardMaterial({
    color: 0x334155,
    roughness: 0.45,
    metalness: 0.72,
  });

  for (const feat of definition.features) {
    if (feat.type === 'tunnel') {
      const archGeo = new THREE.CylinderGeometry(
        halfW + 1.85,
        halfW + 1.85,
        10.5,
        14,
        1,
        true,
        0,
        Math.PI
      );
      archGeo.rotateZ(Math.PI / 2);
      archGeo.rotateY(Math.PI / 2);
      archGeo.setAttribute('uv1', archGeo.attributes.uv);
      const lampGeo = new THREE.BoxGeometry(2.4, 0.25, 0.7);
      for (let i = 0; i < SAMPLE_COUNT; i += 2) {
        const s = samples[i];
        if (s.t < feat.startT || s.t > feat.endT) continue;
        const arch = new THREE.Mesh(archGeo, tunnelMat);
        arch.position.set(s.position.x, s.position.y - 0.15, s.position.z);
        arch.lookAt(
          s.position.x + s.tangent.x,
          s.position.y + s.tangent.y - 0.15,
          s.position.z + s.tangent.z
        );
        group.add(arch);

        if (i % 6 === 0) {
          const lamp = new THREE.Mesh(lampGeo, tunnelLampMat);
          lamp.position.set(s.position.x, s.position.y + halfW + 1.0, s.position.z);
          lamp.lookAt(
            s.position.x + s.tangent.x,
            s.position.y + s.tangent.y + halfW + 1.0,
            s.position.z + s.tangent.z
          );
          group.add(lamp);
        }
      }
      // Subtle warm tunnel interior point lights (max 3 per tunnel)
      if (!isSoftwareGl) {
        for (const frac of [0.25, 0.5, 0.75]) {
          const t = feat.startT + (feat.endT - feat.startT) * frac;
          const p = curve.getPointAt(t);
          const pl = new THREE.PointLight(0xffb866, 48, 62, 1.35);
          pl.position.set(p.x, p.y + 6.5, p.z);
          group.add(pl);
          tunnelPointLights.push(pl);
        }
      }
    } else if (feat.type === 'bridge') {
      const startIdx = Math.floor(feat.startT * SAMPLE_COUNT);
      const endIdx = Math.floor(feat.endT * SAMPLE_COUNT);
      const towerFracs = [0.28, 0.72];
      const towerHeight = 28;

      for (const tf of towerFracs) {
        const idx = Math.floor(startIdx + (endIdx - startIdx) * tf);
        const s = samples[idx % SAMPLE_COUNT];
        for (const side of [-1, 1]) {
          const px = s.position.x + s.right.x * side * (halfW + 1.8);
          const pz = s.position.z + s.right.z * side * (halfW + 1.8);
          const pillar = new THREE.Mesh(
            new THREE.BoxGeometry(2.1, towerHeight + 36, 2.4),
            pylonMat
          );
          pillar.position.set(px, s.position.y + towerHeight / 2 - 18, pz);
          pillar.castShadow = !isSoftwareGl;
          group.add(pillar);
        }
        // Overhead crossbeam
        const beam = new THREE.Mesh(
          new THREE.BoxGeometry(definition.roadWidth + 6.2, 2.2, 2.2),
          pylonMat
        );
        beam.position.set(s.position.x, s.position.y + towerHeight - 2, s.position.z);
        beam.lookAt(
          s.position.x + s.tangent.x,
          s.position.y + towerHeight - 2 + s.tangent.y,
          s.position.z + s.tangent.z
        );
        group.add(beam);

        // Angled suspension cables fanning out to bridge deck
        for (const side of [-1, 1]) {
          const top = new THREE.Vector3(
            s.position.x + s.right.x * side * (halfW + 1.8),
            s.position.y + towerHeight - 2,
            s.position.z + s.right.z * side * (halfW + 1.8)
          );
          for (const dOff of [-28, -16, 16, 28]) {
            const targetIdx = (idx + Math.round(dOff / 2.2) + SAMPLE_COUNT) % SAMPLE_COUNT;
            const ts = samples[targetIdx];
            const deckPt = new THREE.Vector3(
              ts.position.x + ts.right.x * side * (halfW + 1.3),
              ts.position.y + 0.8,
              ts.position.z + ts.right.z * side * (halfW + 1.3)
            );
            const len = top.distanceTo(deckPt);
            const cable = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, len, 6), cableMat);
            cable.position.copy(top).lerp(deckPt, 0.5);
            cable.lookAt(deckPt);
            cable.rotateX(Math.PI / 2);
            group.add(cable);
          }
        }
      }
    }
  }

  // 6. Start / Finish Gantry & Checkered Line Decal
  const startS = samples[0];
  const gantry = new THREE.Group();
  gantry.position.copy(startS.position);
  gantry.lookAt(
    startS.position.x + startS.tangent.x,
    startS.position.y + startS.tangent.y,
    startS.position.z + startS.tangent.z
  );

  const gantryMat = new THREE.MeshStandardMaterial({
    color: 0x111827,
    metalness: 0.65,
    roughness: 0.35,
  });
  const pillarGeo = new THREE.BoxGeometry(0.95, 9.2, 0.95);
  const gLeft = new THREE.Mesh(pillarGeo, gantryMat);
  gLeft.position.set(-halfW - 1.6, 4.6, 0);
  const gRight = new THREE.Mesh(pillarGeo, gantryMat);
  gRight.position.set(halfW + 1.6, 4.6, 0);
  const gBanner = new THREE.Mesh(
    new THREE.BoxGeometry(definition.roadWidth + 4.4, 1.9, 0.7),
    new THREE.MeshStandardMaterial({
      map: textures.checkerMap,
      roughness: 0.4,
      metalness: 0.2,
    })
  );
  gBanner.position.set(0, 8.6, 0);
  const gAccentMat = new THREE.MeshStandardMaterial({
    color: 0xef4444,
    emissive: 0xff2e2e,
    emissiveIntensity: 2.8,
    roughness: 0.18,
    toneMapped: false,
  });
  const gAccent = new THREE.Mesh(
    new THREE.BoxGeometry(definition.roadWidth + 4.6, 0.28, 0.78),
    gAccentMat
  );
  gAccent.position.set(0, 7.6, 0);
  gantry.add(gLeft, gRight, gBanner, gAccent);

  // Checkered start line strip on road (Y + 0.04 to prevent Z-fighting)
  const startLineMat = new THREE.MeshStandardMaterial({
    map: textures.checkerMap,
    roughness: 0.85,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  const startLine = new THREE.Mesh(
    new THREE.PlaneGeometry(definition.roadWidth - 0.8, 3.2),
    startLineMat
  );
  startLine.rotation.x = -Math.PI / 2;
  startLine.position.set(0, 0.04, 0);
  gantry.add(startLine);
  group.add(gantry);

  // 7. Checkpoint Arches (6 evenly spaced visual checkpoints)
  const checkpointTs = [0.16, 0.33, 0.5, 0.66, 0.83];
  const cpMat = new THREE.MeshStandardMaterial({
    color: 0x38bdf8,
    emissive: 0x0ea5e9,
    emissiveIntensity: 2.1,
    transparent: true,
    opacity: 0.86,
    roughness: 0.18,
    toneMapped: false,
  });
  for (const ct of checkpointTs) {
    const idx = Math.floor(ct * SAMPLE_COUNT) % SAMPLE_COUNT;
    const s = samples[idx];
    if (s.feature === 'tunnel') continue;
    const cpGroup = new THREE.Group();
    cpGroup.position.copy(s.position);
    cpGroup.lookAt(
      s.position.x + s.tangent.x,
      s.position.y + s.tangent.y,
      s.position.z + s.tangent.z
    );
    const leftPost = new THREE.Mesh(new THREE.BoxGeometry(0.35, 6.2, 0.35), cpMat);
    leftPost.position.set(-halfW - 1.5, 3.1, 0);
    const rightPost = new THREE.Mesh(new THREE.BoxGeometry(0.35, 6.2, 0.35), cpMat);
    rightPost.position.set(halfW + 1.5, 3.1, 0);
    const topBar = new THREE.Mesh(new THREE.BoxGeometry(definition.roadWidth + 3.4, 0.25, 0.25), cpMat);
    topBar.position.set(0, 6.1, 0);
    cpGroup.add(leftPost, rightPost, topBar);
    group.add(cpGroup);
  }

  // 8. Roadside Chevron Turn Warning Signs (InstancedMesh)
  const signPositions: THREE.Matrix4[] = [];
  const dummy = new THREE.Object3D();
  for (let i = 0; i < SAMPLE_COUNT; i += 4) {
    const s = samples[i];
    if (s.feature !== 'normal') continue;
    if (Math.abs(s.curvature) > 0.012) {
      const outsideSign = s.curvature > 0 ? -1 : 1;
      dummy.position.set(
        s.position.x + s.right.x * outsideSign * (halfW + 2.3),
        s.position.y + 1.5,
        s.position.z + s.right.z * outsideSign * (halfW + 2.3)
      );
      dummy.lookAt(
        s.position.x - s.tangent.x * 10,
        s.position.y + 1.5,
        s.position.z - s.tangent.z * 10
      );
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      signPositions.push(dummy.matrix.clone());
    }
  }
  const chevronSignMat = new THREE.MeshStandardMaterial({
    color: 0xf59e0b,
    emissive: 0xffa600,
    emissiveIntensity: 1.35,
    roughness: 0.32,
    toneMapped: false,
  });
  if (signPositions.length > 0) {
    const signGeo = new THREE.BoxGeometry(1.15, 0.95, 0.14);
    const signMesh = new THREE.InstancedMesh(signGeo, chevronSignMat, signPositions.length);
    signPositions.forEach((m, i) => signMesh.setMatrixAt(i, m));
    signMesh.instanceMatrix.needsUpdate = true;
    signMesh.computeBoundingSphere();
    group.add(signMesh);
  }

  // 9. Sculpted Surrounding Mountain Terrain (keeps clear of road & dips below bridges)
  const terrainSize = 1150;
  const terrainSegs = 82;
  const terrainGeo = new THREE.PlaneGeometry(terrainSize, terrainSize, terrainSegs, terrainSegs);
  terrainGeo.rotateX(-Math.PI / 2);
  const tPos = terrainGeo.attributes.position;

  for (let i = 0; i < tPos.count; i++) {
    const vx = tPos.getX(i);
    const vz = tPos.getZ(i);
    const { height } = evaluateTerrainHeight(vx, vz, samples, halfW);
    tPos.setY(i, height);
  }
  terrainGeo.computeVertexNormals();
  const terrainMat = new THREE.MeshStandardMaterial({
    map: textures.terrainMap,
    normalMap: textures.terrainNormalMap,
    normalScale: new THREE.Vector2(0.95, 0.95),
    roughnessMap: textures.terrainRoughnessMap,
    roughness: 1.0,
    color: new THREE.Color(definition.terrainTint),
    metalness: 0.02,
  });
  const terrainMesh = new THREE.Mesh(terrainGeo, terrainMat);
  terrainMesh.receiveShadow = true;
  group.add(terrainMesh);

  // 10. Advanced GPU-Instanced Vegetation & Roadside Props
  // (700 multi-type trees, 1,500 bushes, 5,000 wind-animated grass tufts,
  // 220 rocks, 420 wildflowers, 180 roadside posts with chunk frustum culling & LOD)
  const vegetation = buildInstancedVegetation(
    definition.id,
    definition.theme,
    samples,
    definition.roadWidth,
    isSoftwareGl
  );
  group.add(vegetation.group);

  let seed = definition.id.length * 137 + 42;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  // 12. Distant Scenic Mountain Peaks ring fading into fog
  const peakGeo = new THREE.ConeGeometry(92, 195, 6);
  const peakMat = new THREE.MeshStandardMaterial({
    color: definition.theme === 'sunset' ? 0x6e4742 : definition.theme === 'mist' ? 0x526478 : 0x60738a,
    roughness: 0.95,
    metalness: 0.02,
  });
  const peakCount = 18;
  const peakMesh = new THREE.InstancedMesh(peakGeo, peakMat, peakCount);
  for (let i = 0; i < peakCount; i++) {
    const ang = (i / peakCount) * Math.PI * 2 + rand() * 0.2;
    const rad = 540 + rand() * 140;
    const sx = 0.85 + rand() * 0.7;
    const sy = 0.75 + rand() * 1.1;
    dummy.position.set(Math.cos(ang) * rad, 38 + sy * 48, Math.sin(ang) * rad);
    dummy.rotation.set(0, rand() * Math.PI, 0);
    dummy.scale.set(sx, sy, sx);
    dummy.updateMatrix();
    peakMesh.setMatrixAt(i, dummy.matrix);
  }
  peakMesh.instanceMatrix.needsUpdate = true;
  peakMesh.computeBoundingSphere();
  group.add(peakMesh);

  // 13. Glowing Roadside Street Lights (reflected on wet asphalt, puddles & car paint)
  const poleMatrices: THREE.Matrix4[] = [];
  const lampMatrices: THREE.Matrix4[] = [];
  for (let i = 0; i < SAMPLE_COUNT; i += 10) {
    const s = samples[i];
    if (s.feature === 'tunnel') continue;
    const side = (i / 10) % 2 === 0 ? 1 : -1;
    const poleX = s.position.x + s.right.x * side * (halfW + 3.1);
    const poleZ = s.position.z + s.right.z * side * (halfW + 3.1);
    const poleY = s.position.y;
    dummy.position.set(poleX, poleY + 4.4, poleZ);
    dummy.lookAt(s.position.x, poleY + 4.4, s.position.z);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    poleMatrices.push(dummy.matrix.clone());

    dummy.position.set(
      poleX - s.right.x * side * 2.1,
      poleY + 8.75,
      poleZ - s.right.z * side * 2.1
    );
    dummy.lookAt(s.position.x, poleY + 8.75, s.position.z);
    dummy.updateMatrix();
    lampMatrices.push(dummy.matrix.clone());
  }
  const streetLampMat = new THREE.MeshStandardMaterial({
    color: 0xfff8e7,
    emissive: definition.theme === 'sunset' ? 0xffc86b : 0xffeec2,
    emissiveIntensity: 3.1,
    roughness: 0.12,
    toneMapped: false,
  });
  if (poleMatrices.length > 0) {
    const poleGeo = new THREE.CylinderGeometry(0.14, 0.22, 9.0, 6);
    const poleMat = new THREE.MeshStandardMaterial({
      color: 0x334155,
      metalness: 0.78,
      roughness: 0.34,
    });
    const poleInst = new THREE.InstancedMesh(poleGeo, poleMat, poleMatrices.length);
    poleMatrices.forEach((m, i) => poleInst.setMatrixAt(i, m));
    poleInst.instanceMatrix.needsUpdate = true;
    poleInst.computeBoundingSphere();

    const lampGeo = new THREE.BoxGeometry(0.75, 0.24, 1.55);
    const lampInst = new THREE.InstancedMesh(lampGeo, streetLampMat, lampMatrices.length);
    lampMatrices.forEach((m, i) => lampInst.setMatrixAt(i, m));
    lampInst.instanceMatrix.needsUpdate = true;
    lampInst.computeBoundingSphere();
    group.add(poleInst, lampInst);
  }

  // 14. Roadside Buildings & Illuminated Architectural Facades (reflected in puddles & cars)
  const bldgWinTex = createBuildingWindowTexture(definition.theme === 'sunset');
  const bldgWallMat = new THREE.MeshStandardMaterial({
    color: definition.theme === 'sunset' ? 0x5c463c : 0x3b4452,
    roughness: 0.72,
    metalness: 0.22,
  });
  const bldgRoofMat = new THREE.MeshStandardMaterial({
    color: 0x161b24,
    roughness: 0.52,
    metalness: 0.42,
  });
  const bldgWinMat = new THREE.MeshStandardMaterial({
    map: bldgWinTex,
    emissiveMap: bldgWinTex,
    emissive: definition.theme === 'sunset' ? 0xffd292 : 0xddeeff,
    emissiveIntensity: 2.15,
    roughness: 0.14,
    metalness: 0.28,
    toneMapped: false,
  });

  const buildingSpots: { idx: number; side: number; w: number; h: number; d: number }[] = [
    { idx: 4, side: -1, w: 18, h: 9.5, d: 9 },
    { idx: 12, side: 1, w: 12, h: 14, d: 10 },
    { idx: 35, side: -1, w: 14, h: 11, d: 8 },
    { idx: 185, side: 1, w: 16, h: 12, d: 9 },
    { idx: 295, side: -1, w: 15, h: 10, d: 9 },
    { idx: 342, side: 1, w: 20, h: 11, d: 10 },
  ];
  for (const bs of buildingSpots) {
    const s = samples[bs.idx % SAMPLE_COUNT];
    if (s.feature !== 'normal') continue;
    const bx = s.position.x + s.right.x * bs.side * (halfW + 13.5);
    const bz = s.position.z + s.right.z * bs.side * (halfW + 13.5);
    const by = evaluateTerrainHeight(bx, bz, samples, halfW).height;
    const bg = new THREE.Group();
    bg.position.set(bx, Math.max(by, s.position.y - 2.0), bz);
    bg.lookAt(s.position.x, Math.max(by, s.position.y - 2.0), s.position.z);

    const shell = new THREE.Mesh(new THREE.BoxGeometry(bs.w, bs.h, bs.d), bldgWallMat);
    shell.position.y = bs.h * 0.5;
    const roof = new THREE.Mesh(new THREE.BoxGeometry(bs.w + 1.4, 0.9, bs.d + 1.4), bldgRoofMat);
    roof.position.y = bs.h + 0.4;
    bg.add(shell, roof);

    // Emissive window curtain panel facing the road
    const winPanel = new THREE.Mesh(
      new THREE.PlaneGeometry(bs.w * 0.86, bs.h * 0.82),
      bldgWinMat
    );
    winPanel.position.set(0, bs.h * 0.52, bs.d * 0.5 + 0.08);
    bg.add(winPanel);

    // Glowing roofline neon accent strip
    const roofGlow = new THREE.Mesh(
      new THREE.BoxGeometry(bs.w + 1.45, 0.22, bs.d + 1.45),
      bs.side > 0 ? gAccentMat : cpMat
    );
    roofGlow.position.y = bs.h + 0.9;
    bg.add(roofGlow);
    group.add(bg);
  }

  // 14b. Glowing Roadside Neon Billboards & Signage (safely behind barriers)
  const neonTextures: THREE.CanvasTexture[] = [];
  const neonMaterials: THREE.MeshStandardMaterial[] = [];
  const neonSpecs: { idx: number; side: number; label: string; color: string }[] = [
    { idx: 8, side: 1, label: 'APEX RIDGE', color: '#ff3b5c' },
    { idx: 28, side: -1, label: 'NITRO ZONE', color: '#22d3ee' },
    { idx: 76, side: 1, label: 'TURBO', color: '#f59e0b' },
    { idx: 150, side: -1, label: 'DRIFT', color: '#e879f9' },
    { idx: 225, side: 1, label: 'APEX', color: '#38bdf8' },
    { idx: 322, side: -1, label: 'FINISH', color: '#ff3b5c' },
  ];
  const neonPostMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    metalness: 0.72,
    roughness: 0.4,
  });
  for (const ns of neonSpecs) {
    const s = samples[ns.idx % SAMPLE_COUNT];
    if (s.feature !== 'normal') continue;
    const tex = createNeonSignTexture(ns.label, ns.color);
    neonTextures.push(tex);
    const nMat = new THREE.MeshStandardMaterial({
      map: tex,
      emissiveMap: tex,
      emissive: 0xffffff,
      emissiveIntensity: 2.25,
      roughness: 0.16,
      toneMapped: false,
    });
    neonMaterials.push(nMat);

    const sx = s.position.x + s.right.x * ns.side * (halfW + 4.8);
    const sz = s.position.z + s.right.z * ns.side * (halfW + 4.8);
    const ng = new THREE.Group();
    ng.position.set(sx, s.position.y, sz);
    ng.lookAt(
      s.position.x - s.tangent.x * 16,
      s.position.y + 4.2,
      s.position.z - s.tangent.z * 16
    );
    const p1 = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.18, 5.2, 6), neonPostMat);
    p1.position.set(-3.1, 2.6, 0);
    const p2 = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.18, 5.2, 6), neonPostMat);
    p2.position.set(3.1, 2.6, 0);
    const backing = new THREE.Mesh(new THREE.BoxGeometry(8.6, 2.8, 0.35), neonPostMat);
    backing.position.set(0, 5.6, -0.05);
    const face = new THREE.Mesh(new THREE.PlaneGeometry(8.2, 2.55), nMat);
    face.position.set(0, 5.6, 0.14);
    ng.add(p1, p2, backing, face);
    group.add(ng);
  }

  // 15. Reflective Alpine Water Surface underneath Suspension Bridges
  if (reflectionUniforms) {
    for (const feat of definition.features) {
      if (feat.type !== 'bridge') continue;
      const midIdx = Math.floor(((feat.startT + feat.endT) * 0.5) * SAMPLE_COUNT) % SAMPLE_COUNT;
      const ms = samples[midIdx];
      const waterMat = createWaterSurfaceMaterial(
        reflectionUniforms,
        definition.theme === 'sunset' ? 0x3b6070 : 0x1c5368,
        definition.theme === 'sunset' ? 0x192936 : 0x09202e
      );
      const waterMesh = new THREE.Mesh(new THREE.PlaneGeometry(165, 165), waterMat);
      waterMesh.rotation.x = -Math.PI / 2;
      waterMesh.position.set(ms.position.x, ms.position.y - 13.5, ms.position.z);
      group.add(waterMesh);
      reflectiveMeshes.push(waterMesh);
    }
  }

  // Minimap simplified coordinates & bounds
  const minimapPoints: MinimapPoint[] = [];
  let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
  for (let i = 0; i < SAMPLE_COUNT; i += 4) {
    const p = samples[i].position;
    minimapPoints.push({ x: p.x, z: p.z });
    if (p.x < minX) minX = p.x;
    if (p.x > maxX) maxX = p.x;
    if (p.z < minZ) minZ = p.z;
    if (p.z > maxZ) maxZ = p.z;
  }

  const getSampleAtDistance = (distance: number): TrackSample => {
    let d = distance % totalLength;
    if (d < 0) d += totalLength;
    // Binary search
    let lo = 0;
    let hi = SAMPLE_COUNT - 1;
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1;
      if (samples[mid].distance <= d) lo = mid;
      else hi = mid - 1;
    }
    return samples[lo];
  };

  const projectPoint = (x: number, z: number, hintIndex?: number): TrackProjection => {
    let bestIdx = 0;
    let bestD2 = Infinity;

    if (hintIndex !== undefined && hintIndex >= 0 && hintIndex < SAMPLE_COUNT) {
      // Fast local window search around previous sample index
      const win = 26;
      for (let off = -win; off <= win; off++) {
        const idx = (hintIndex + off + SAMPLE_COUNT) % SAMPLE_COUNT;
        const p = samples[idx].position;
        const dx = x - p.x;
        const dz = z - p.z;
        const d2 = dx * dx + dz * dz;
        if (d2 < bestD2) {
          bestD2 = d2;
          bestIdx = idx;
        }
      }
      // Fallback to full scan if car somehow teleported far
      if (bestD2 > 1400) {
        bestD2 = Infinity;
      }
    }

    if (bestD2 === Infinity) {
      for (let i = 0; i < SAMPLE_COUNT; i++) {
        const p = samples[i].position;
        const dx = x - p.x;
        const dz = z - p.z;
        const d2 = dx * dx + dz * dz;
        if (d2 < bestD2) {
          bestD2 = d2;
          bestIdx = i;
        }
      }
    }

    const s = samples[bestIdx];
    const relX = x - s.position.x;
    const relZ = z - s.position.z;
    const along = relX * s.tangent.x + relZ * s.tangent.z;
    const lateralOffset = relX * s.right.x + relZ * s.right.z;
    const nextIdx = (bestIdx + 1) % SAMPLE_COUNT;
    const nextS = samples[nextIdx];
    const segLen = Math.max(0.01, s.position.distanceTo(nextS.position));
    const frac = THREE.MathUtils.clamp(along / segLen, 0, 1);

    const closestPoint = new THREE.Vector3().lerpVectors(s.position, nextS.position, frac);
    const roadY = closestPoint.y;

    return {
      sampleIndex: bestIdx,
      t: ((bestIdx + frac) / SAMPLE_COUNT) % 1,
      distance: (s.distance + frac * segLen) % totalLength,
      lateralOffset,
      roadY,
      closestPoint,
      tangent: s.tangent,
      right: s.right,
      curvature: s.curvature,
      feature: s.feature,
    };
  };

  return {
    definition,
    curve,
    samples,
    totalLength,
    group,
    minimapPoints,
    minimapBounds: { minX, maxX, minZ, maxZ },
    checkpointTs,
    getSampleAtDistance,
    projectPoint,
    vegetation,
    reflectiveMeshes,
    updateEmissiveLighting: (nightFactor: number, tunnelFactor: number, time: number) => {
      const pulse = 0.94 + Math.sin(time * 2.4) * 0.06;
      const lampBoost = 0.9 + nightFactor * 2.55;
      streetLampMat.emissiveIntensity = lampBoost;
      bldgWinMat.emissiveIntensity = 0.45 + nightFactor * 2.15;
      tunnelLampMat.emissiveIntensity = 2.4 + Math.max(nightFactor, tunnelFactor) * 1.3;
      gAccentMat.emissiveIntensity = (1.35 + nightFactor * 1.85) * pulse;
      cpMat.emissiveIntensity = 1.05 + nightFactor * 1.35;
      chevronSignMat.emissiveIntensity = 0.65 + nightFactor * 1.15;
      for (let i = 0; i < neonMaterials.length; i++) {
        const flicker = 0.93 + Math.sin(time * 3.1 + i * 1.7) * 0.07;
        neonMaterials[i].emissiveIntensity = (0.85 + nightFactor * 1.95) * flicker;
      }
      for (const pl of tunnelPointLights) {
        pl.intensity = 34 + Math.max(nightFactor, tunnelFactor) * 32;
      }
    },
    dispose: () => {
      bldgWinTex.dispose();
      neonTextures.forEach((t) => t.dispose());
      group.remove(vegetation.group);
      vegetation.dispose();
      group.traverse((obj) => {
        if (obj instanceof THREE.Mesh || obj instanceof THREE.InstancedMesh) {
          obj.geometry.dispose();
          if (Array.isArray(obj.material)) {
            obj.material.forEach((m) => m.dispose());
          } else {
            obj.material.dispose();
          }
        }
      });
    },
  };
}
