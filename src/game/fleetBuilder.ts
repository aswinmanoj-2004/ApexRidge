import * as THREE from 'three';
import { CarDefinition } from './types';
import { VehiclePbrSet } from './textures';
import type { CarRig } from './carBuilder';

function makeBeamTex(rgb = '255,246,220'): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  const g = ctx.createLinearGradient(0, 128, 0, 0);
  g.addColorStop(0, `rgba(${rgb}, 0.52)`);
  g.addColorStop(0.28, `rgba(${rgb}, 0.2)`);
  g.addColorStop(1, `rgba(${rgb}, 0.0)`);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 128);
  const m = ctx.createLinearGradient(0, 0, 64, 0);
  m.addColorStop(0, 'rgba(0,0,0,0.88)');
  m.addColorStop(0.22, 'rgba(0,0,0,0)');
  m.addColorStop(0.78, 'rgba(0,0,0,0)');
  m.addColorStop(1, 'rgba(0,0,0,0.88)');
  ctx.globalCompositeOperation = 'destination-out';
  ctx.fillStyle = m;
  ctx.fillRect(0, 0, 64, 128);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function makeDashTex(label: string, accent = '#38bdf8'): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 96;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#090b10';
  ctx.fillRect(0, 0, 256, 96);
  ctx.strokeStyle = '#334155';
  ctx.lineWidth = 4;
  ctx.strokeRect(4, 4, 248, 88);
  for (const cx of [64, 192]) {
    ctx.strokeStyle = '#1e293b';
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.arc(cx, 52, 27, Math.PI * 0.78, Math.PI * 2.22);
    ctx.stroke();
    ctx.strokeStyle = accent;
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.arc(cx, 52, 27, Math.PI * 0.78, Math.PI * 1.92);
    ctx.stroke();
  }
  ctx.fillStyle = '#f8fafc';
  ctx.font = 'bold 16px monospace';
  ctx.textAlign = 'center';
  ctx.fillText(label, 128, 54);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function makeCamperStripeTex(baseHex: string): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, 256, 128);
  ctx.fillStyle = '#f3ead6';
  ctx.fillRect(0, 62, 256, 14);
  ctx.fillRect(0, 82, 256, 4);
  ctx.fillStyle = 'rgba(20,20,20,0.4)';
  ctx.fillRect(0, 94, 256, 5);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function attachDirtShader(
  mat: THREE.MeshPhysicalMaterial,
  pbr: VehiclePbrSet | undefined,
  dirtUniforms: { uDirtLevel: { value: number }; uDirtColor: { value: THREE.Color }; uDirtMask: { value: THREE.Texture | null } },
  lowY = 0.2,
  highY = 0.9
): void {
  if (!pbr?.dirtMaskMap) return;
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uDirtLevel = dirtUniforms.uDirtLevel;
    shader.uniforms.uDirtColor = dirtUniforms.uDirtColor;
    shader.uniforms.uDirtMask = dirtUniforms.uDirtMask;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vCarLocalPos;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\nvCarLocalPos = position;`);
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>\nuniform float uDirtLevel;\nuniform vec3 uDirtColor;\nuniform sampler2D uDirtMask;\nvarying vec3 vCarLocalPos;`
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        float hM = 1.0 - smoothstep(${lowY.toFixed(2)}, ${highY.toFixed(2)}, vCarLocalPos.y);
        float sp = texture2D(uDirtMask, vec2(vCarLocalPos.z * 0.42, vCarLocalPos.y * 1.1)).r;
        diffuseColor.rgb = mix(diffuseColor.rgb, uDirtColor, clamp(sp * hM * uDirtLevel * 2.0, 0.0, 0.86));`
      )
      .replace(
        '#include <roughnessmap_fragment>',
        `#include <roughnessmap_fragment>
        float rH = 1.0 - smoothstep(${lowY.toFixed(2)}, ${highY.toFixed(2)}, vCarLocalPos.y);
        float rS = texture2D(uDirtMask, vec2(vCarLocalPos.z * 0.42, vCarLocalPos.y * 1.1)).r;
        roughnessFactor = mix(roughnessFactor, 0.94, clamp(rS * rH * uDirtLevel * 2.0, 0.0, 0.86));`
      );
  };
}

function makeTireGeo(radius: number, width: number, chunky = false): THREE.BufferGeometry {
  const hw = width / 2;
  const rimR = radius * (chunky ? 0.52 : 0.6);
  const sh = radius * (chunky ? 0.97 : 0.96);
  const pts = [
    new THREE.Vector2(rimR, -hw * 0.72),
    new THREE.Vector2(rimR + 0.03, -hw * 0.96),
    new THREE.Vector2(radius * 0.78, -hw * 1.03),
    new THREE.Vector2(sh, -hw * 0.94),
    new THREE.Vector2(radius, -hw * 0.72),
    new THREE.Vector2(radius, -hw * 0.25),
    new THREE.Vector2(radius * 0.985, 0),
    new THREE.Vector2(radius, hw * 0.25),
    new THREE.Vector2(radius, hw * 0.72),
    new THREE.Vector2(sh, hw * 0.94),
    new THREE.Vector2(radius * 0.78, hw * 1.03),
    new THREE.Vector2(rimR + 0.03, hw * 0.96),
    new THREE.Vector2(rimR, hw * 0.72),
  ];
  const geo = new THREE.LatheGeometry(pts, 26);
  geo.rotateZ(Math.PI / 2);
  geo.computeVertexNormals();
  return geo;
}

interface CommonRigContext {
  root: THREE.Group;
  bodyGroup: THREE.Group;
  paintMaterial: THREE.MeshPhysicalMaterial;
  chromeMat: THREE.MeshPhysicalMaterial;
  blackMat: THREE.MeshStandardMaterial;
  rubberMat: THREE.MeshStandardMaterial;
  tireMat: THREE.MeshStandardMaterial;
  rimMat: THREE.MeshPhysicalMaterial;
  caliperMat: THREE.MeshPhysicalMaterial;
  glassMat: THREE.MeshPhysicalMaterial;
  headlightMat: THREE.MeshStandardMaterial;
  amberMat: THREE.MeshStandardMaterial;
  brakeMaterial: THREE.MeshStandardMaterial;
  beamMat: THREE.MeshBasicMaterial;
  headlightBeams: THREE.Mesh[];
  wheelPivots: THREE.Group[];
  wheelMeshes: THREE.Group[];
  nitroFlames: THREE.Mesh[];
  nitroCores: THREE.Mesh[];
  steeringWheel: THREE.Group;
  dashScreenMat: THREE.MeshStandardMaterial;
  shiftLedMat: THREE.MeshStandardMaterial;
  textures: THREE.Texture[];
  dirtUniforms: { uDirtLevel: { value: number }; uDirtColor: { value: THREE.Color }; uDirtMask: { value: THREE.Texture | null } };
}

function createRigContext(
  car: CarDefinition,
  overrideColor: string | undefined,
  pbr: VehiclePbrSet | undefined,
  opts: {
    metalness?: number;
    roughness?: number;
    clearcoat?: number;
    rimColor?: number;
    glassOpacity?: number;
    dashLabel: string;
    dashAccent?: string;
    dirtLowY?: number;
    dirtHighY?: number;
  }
): CommonRigContext {
  const root = new THREE.Group();
  root.name = `vehicle_${car.id}`;
  const bodyGroup = new THREE.Group();
  bodyGroup.name = 'body_group';
  root.add(bodyGroup);

  const dirtUniforms = {
    uDirtLevel: { value: 0.05 },
    uDirtColor: { value: new THREE.Color(0x5b4632) },
    uDirtMask: { value: pbr?.dirtMaskMap ?? null },
  };

  const paintMaterial = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(overrideColor ?? car.defaultColor),
    metalness: opts.metalness ?? 0.78,
    roughness: opts.roughness ?? 0.2,
    clearcoat: opts.clearcoat ?? 1.0,
    clearcoatRoughness: 0.06,
    clearcoatNormalMap: pbr?.flakeNormalMap ?? null,
    clearcoatNormalScale: new THREE.Vector2(0.06, 0.06),
    envMapIntensity: 1.5,
  });
  attachDirtShader(paintMaterial, pbr, dirtUniforms, opts.dirtLowY ?? 0.2, opts.dirtHighY ?? 0.85);

  const chromeMat = new THREE.MeshPhysicalMaterial({
    color: pbr ? 0xf8fafc : 0xe5e7eb,
    map: pbr?.brushedMetalMap ?? null,
    normalMap: pbr?.brushedMetalNormalMap ?? null,
    normalScale: new THREE.Vector2(0.12, 0.12),
    metalness: 1.0,
    roughness: 0.08,
    envMapIntensity: 1.75,
  });

  const blackMat = new THREE.MeshStandardMaterial({
    color: 0x16191f,
    roughness: 0.64,
    metalness: 0.4,
  });

  const rubberMat = new THREE.MeshStandardMaterial({
    color: 0x121418,
    roughness: 0.92,
    metalness: 0.04,
  });

  const tireMat = new THREE.MeshStandardMaterial({
    color: pbr ? 0xffffff : 0x14161b,
    map: pbr?.tireMap ?? null,
    normalMap: pbr?.tireNormalMap ?? null,
    normalScale: new THREE.Vector2(1.15, 1.15),
    roughnessMap: pbr?.tireRoughnessMap ?? null,
    roughness: pbr ? 1.0 : 0.9,
    metalness: 0.03,
  });

  const rimMat = new THREE.MeshPhysicalMaterial({
    color: opts.rimColor ?? 0xcbd5e1,
    map: pbr?.brushedMetalMap ?? null,
    metalness: 0.94,
    roughness: 0.2,
    envMapIntensity: 1.6,
  });

  const caliperMat = new THREE.MeshPhysicalMaterial({
    color: 0xdc2626,
    metalness: 0.45,
    roughness: 0.25,
    clearcoat: 0.85,
  });

  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0x9bb5ce,
    metalness: 0.1,
    roughness: 0.04,
    ior: 1.52,
    clearcoat: 1.0,
    transparent: true,
    opacity: opts.glassOpacity ?? 0.4,
    depthWrite: false,
    side: THREE.DoubleSide,
    envMapIntensity: 1.6,
  });

  const headlightMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    emissive: 0xfff8dc,
    emissiveIntensity: 3.1,
    roughness: 0.08,
    toneMapped: false,
  });

  const amberMat = new THREE.MeshStandardMaterial({
    color: 0xd97706,
    emissive: 0xf59e0b,
    emissiveIntensity: 1.15,
    roughness: 0.18,
    toneMapped: false,
  });

  const brakeMaterial = new THREE.MeshStandardMaterial({
    color: 0x991b1b,
    emissive: 0xff2424,
    emissiveIntensity: 1.5,
    roughness: 0.16,
    toneMapped: false,
  });

  const beamTex = makeBeamTex();
  const beamMat = new THREE.MeshBasicMaterial({
    map: beamTex,
    color: 0xfff3d4,
    transparent: true,
    opacity: 0.22,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });

  const dashTex = makeDashTex(opts.dashLabel, opts.dashAccent);
  const dashScreenMat = new THREE.MeshStandardMaterial({
    map: dashTex,
    emissiveMap: dashTex,
    emissive: 0xffffff,
    emissiveIntensity: 1.2,
    roughness: 0.25,
    toneMapped: false,
  });

  const shiftLedMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    emissive: 0x38bdf8,
    emissiveIntensity: 1.0,
    toneMapped: false,
  });

  const steeringWheel = new THREE.Group();
  steeringWheel.name = 'steering_wheel';

  return {
    root,
    bodyGroup,
    paintMaterial,
    chromeMat,
    blackMat,
    rubberMat,
    tireMat,
    rimMat,
    caliperMat,
    glassMat,
    headlightMat,
    amberMat,
    brakeMaterial,
    beamMat,
    headlightBeams: [],
    wheelPivots: [],
    wheelMeshes: [],
    nitroFlames: [],
    nitroCores: [],
    steeringWheel,
    dashScreenMat,
    shiftLedMat,
    textures: [beamTex, dashTex],
    dirtUniforms,
  };
}

function addNitroPair(ctx: CommonRigContext, positions: [number, number, number][], scale = 1.0): void {
  const outerMat = new THREE.MeshBasicMaterial({
    color: 0x38bdf8,
    transparent: true,
    opacity: 0.85,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const coreMat = new THREE.MeshBasicMaterial({
    color: 0xe0f2fe,
    transparent: true,
    opacity: 0.96,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const outerGeo = new THREE.ConeGeometry(0.1 * scale, 1.05 * scale, 10);
  outerGeo.rotateX(-Math.PI / 2);
  outerGeo.translate(0, 0, -0.5 * scale);
  const coreGeo = new THREE.ConeGeometry(0.055 * scale, 0.62 * scale, 8);
  coreGeo.rotateX(-Math.PI / 2);
  coreGeo.translate(0, 0, -0.3 * scale);
  for (const [x, y, z] of positions) {
    const f = new THREE.Mesh(outerGeo, outerMat);
    f.position.set(x, y, z);
    f.visible = false;
    const c = new THREE.Mesh(coreGeo, coreMat);
    c.position.set(x, y, z);
    c.visible = false;
    ctx.bodyGroup.add(f, c);
    ctx.nitroFlames.push(f);
    ctx.nitroCores.push(c);
  }
}

function addHeadlightBeams(ctx: CommonRigContext, xs: number[], zStart: number, y = 0.25): void {
  for (const x of xs) {
    const beam = new THREE.Mesh(new THREE.PlaneGeometry(1.15, 7.6), ctx.beamMat);
    beam.rotation.x = -Math.PI / 2;
    beam.position.set(x, y, zStart + 3.7);
    ctx.bodyGroup.add(beam);
    ctx.headlightBeams.push(beam);
  }
}

function addWheel(
  ctx: CommonRigContext,
  label: string,
  x: number,
  y: number,
  z: number,
  radius: number,
  width: number,
  isSteering: boolean,
  style: 'hubcap' | 'spokes' | 'star' | 'lug8' | 'offroad',
  tireGeo: THREE.BufferGeometry
): void {
  const out = x < 0 ? -1 : 1;
  const pivot = new THREE.Group();
  pivot.name = `wheel_pivot_${label}`;
  pivot.position.set(x, y, z);

  const spin = new THREE.Group();
  spin.name = `wheel_${label}`;
  const tire = new THREE.Mesh(tireGeo, ctx.tireMat);
  tire.castShadow = true;
  tire.receiveShadow = true;
  spin.add(tire);

  const rimR = radius * (style === 'offroad' || style === 'lug8' ? 0.54 : 0.62);
  const barrel = new THREE.Mesh(
    (() => {
      const g = new THREE.CylinderGeometry(rimR, rimR, width * 0.84, 18, 1, true);
      g.rotateZ(Math.PI / 2);
      return g;
    })(),
    style === 'hubcap' || style === 'offroad' ? ctx.chromeMat : ctx.rimMat
  );
  const lip = new THREE.Mesh(
    (() => {
      const g = new THREE.TorusGeometry(rimR, 0.018, 6, 22);
      g.rotateY(Math.PI / 2);
      return g;
    })(),
    style === 'hubcap' || style === 'offroad' ? ctx.chromeMat : ctx.rimMat
  );
  lip.position.x = out * width * 0.4;
  spin.add(barrel, lip);

  if (style === 'hubcap') {
    const face = new THREE.Mesh(
      new THREE.CylinderGeometry(rimR * 0.94, rimR * 0.94, 0.06, 18).rotateZ(Math.PI / 2),
      ctx.rimMat
    );
    face.position.x = out * width * 0.22;
    const dome = new THREE.Mesh(
      new THREE.SphereGeometry(rimR * 0.52, 14, 10).scale(0.45, 1, 1),
      ctx.chromeMat
    );
    dome.position.x = out * width * 0.28;
    spin.add(face, dome);
  } else if (style === 'spokes' || style === 'offroad') {
    const count = style === 'spokes' ? 10 : 8;
    const sg = new THREE.BoxGeometry(0.055, rimR * 1.0, 0.036);
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2;
      const sp = new THREE.Mesh(sg, ctx.rimMat);
      sp.position.set(out * width * 0.2, Math.cos(a) * rimR * 0.45, Math.sin(a) * rimR * 0.45);
      sp.rotation.x = -a;
      spin.add(sp);
    }
    const hub = new THREE.Mesh(
      new THREE.CylinderGeometry(rimR * 0.26, rimR * 0.26, width * 0.9, 10).rotateZ(Math.PI / 2),
      ctx.chromeMat
    );
    spin.add(hub);
  } else if (style === 'star') {
    const sg = new THREE.BoxGeometry(0.06, rimR * 0.92, 0.075);
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      const sp = new THREE.Mesh(sg, ctx.rimMat);
      sp.position.set(out * width * 0.2, Math.cos(a) * rimR * 0.44, Math.sin(a) * rimR * 0.44);
      sp.rotation.x = -a;
      spin.add(sp);
    }
    const hub = new THREE.Mesh(
      new THREE.CylinderGeometry(rimR * 0.25, rimR * 0.25, width * 0.72, 10).rotateZ(Math.PI / 2),
      ctx.blackMat
    );
    spin.add(hub);
  } else {
    // lug8 heavy military steel wheel
    const dish = new THREE.Mesh(
      new THREE.CylinderGeometry(rimR * 0.92, rimR * 0.92, width * 0.5, 16).rotateZ(Math.PI / 2),
      ctx.rimMat
    );
    dish.position.x = out * width * 0.04;
    const hub = new THREE.Mesh(
      new THREE.CylinderGeometry(rimR * 0.34, rimR * 0.38, width * 0.92, 12).rotateZ(Math.PI / 2),
      ctx.blackMat
    );
    spin.add(dish, hub);
    const lg = new THREE.CylinderGeometry(0.025, 0.025, 0.08, 6).rotateZ(Math.PI / 2);
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const l = new THREE.Mesh(lg, ctx.chromeMat);
      l.position.set(out * width * 0.3, Math.cos(a) * rimR * 0.45, Math.sin(a) * rimR * 0.45);
      spin.add(l);
    }
  }

  const caliper = new THREE.Mesh(new THREE.BoxGeometry(0.11, radius * 0.38, radius * 0.24), ctx.caliperMat);
  caliper.name = `caliper_${label}`;
  caliper.position.set(-out * 0.05, 0.06, -radius * 0.32);

  pivot.add(spin, caliper);
  ctx.root.add(pivot);
  ctx.wheelMeshes.push(spin);
  if (isSteering) ctx.wheelPivots.push(pivot);
}

function finalizeRig(ctx: CommonRigContext, car: CarDefinition, contactShadowTex: THREE.Texture, wheelRadius: number, wheelbase: number, trackWidth: number): CarRig {
  ctx.root.userData = {
    gltfExportable: true,
    rapierCollider: {
      type: 'cuboid',
      halfExtents: [car.width / 2, car.height / 2, car.length / 2],
      mass: car.stats.mass,
      wheelRadius,
      wheelbase,
      trackWidth,
    },
  };

  const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(car.width * 1.48, car.length * 1.24),
    new THREE.MeshBasicMaterial({
      map: contactShadowTex,
      transparent: true,
      opacity: 0.6,
      depthWrite: false,
    })
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.03;
  shadow.name = 'contact_shadow';
  ctx.root.add(shadow);

  let brakeActive = false;
  let envDark = 1.0;

  return {
    root: ctx.root,
    bodyGroup: ctx.bodyGroup,
    paintMaterial: ctx.paintMaterial,
    headlightMaterial: ctx.headlightMat,
    brakeMaterial: ctx.brakeMaterial,
    headlightBeams: ctx.headlightBeams,
    wheelPivots: ctx.wheelPivots,
    wheelMeshes: ctx.wheelMeshes,
    nitroFlames: ctx.nitroFlames,
    nitroCores: ctx.nitroCores,
    steeringWheel: ctx.steeringWheel,
    setPaintColor: (hex: string) => ctx.paintMaterial.color.set(hex),
    setRimColor: (hex: string) => ctx.rimMat.color.set(hex),
    setCaliperColor: (hex: string) => ctx.caliperMat.color.set(hex),
    setBraking: (active: boolean) => {
      brakeActive = active;
      ctx.brakeMaterial.emissiveIntensity = active ? 4.4 : 1.15 + envDark * 0.9;
    },
    setNitroVisual: (active: boolean, time: number) => {
      for (let i = 0; i < ctx.nitroFlames.length; i++) {
        ctx.nitroFlames[i].visible = active;
        ctx.nitroCores[i].visible = active;
        if (active) {
          const p = 0.85 + Math.sin(time * 58 + i * 2.1) * 0.3;
          ctx.nitroFlames[i].scale.set(0.95, 0.95, p);
          ctx.nitroCores[i].scale.set(0.95, 0.95, p * 0.9);
        }
      }
    },
    setLighting: (nightFactor: number, tunnelFactor: number) => {
      envDark = Math.max(nightFactor, tunnelFactor);
      ctx.headlightMat.emissiveIntensity = 1.5 + envDark * 2.8;
      ctx.beamMat.opacity = 0.04 + envDark * 0.24;
      for (const b of ctx.headlightBeams) b.visible = envDark > 0.16;
      if (!brakeActive) ctx.brakeMaterial.emissiveIntensity = 1.15 + envDark * 0.9;
    },
    setDashboard: (rpmRatio: number, nitroActive: boolean, nightFactor: number) => {
      ctx.dashScreenMat.emissiveIntensity = 1.0 + nightFactor * 0.5 + (nitroActive ? 0.4 : 0);
      ctx.shiftLedMat.emissive.setHex(rpmRatio > 0.86 ? 0xff2a2a : 0x38bdf8);
      ctx.shiftLedMat.emissiveIntensity = rpmRatio > 0.86 ? 2.8 : 0.9 + rpmRatio * 0.8;
    },
    setDirtLevel: (level: number) => {
      ctx.dirtUniforms.uDirtLevel.value = THREE.MathUtils.clamp(level, 0, 1);
    },
    dispose: () => {
      ctx.textures.forEach((t) => t.dispose());
      const geos = new Set<THREE.BufferGeometry>();
      const mats = new Set<THREE.Material>();
      ctx.root.traverse((obj) => {
        if (obj instanceof THREE.Mesh) {
          if (!geos.has(obj.geometry)) {
            geos.add(obj.geometry);
            obj.geometry.dispose();
          }
          const list = Array.isArray(obj.material) ? obj.material : [obj.material];
          for (const m of list) {
            if (!mats.has(m)) {
              mats.add(m);
              m.dispose();
            }
          }
        }
      });
    },
  };
}

// ============================================================
// 1. TEMPEST 65 — Classic Blue 1965 GTO Muscle Coupe
// ============================================================
function buildGtoRig(car: CarDefinition, overrideColor: string | undefined, shadowTex: THREE.Texture, pbr?: VehiclePbrSet): CarRig {
  const ctx = createRigContext(car, overrideColor, pbr, {
    metalness: 0.78, roughness: 0.2, rimColor: 0xdbe3ec, glassOpacity: 0.36, dashLabel: 'GTO 65', dashAccent: '#f59e0b',
  });
  const woodMat = new THREE.MeshStandardMaterial({ color: 0x783f1c, roughness: 0.5 });

  // Long boxy hardtop profile
  const s = new THREE.Shape();
  s.moveTo(-2.45, 0.34);
  s.lineTo(-1.82, 0.34);
  s.lineTo(-1.72, 0.66);
  s.lineTo(-1.02, 0.66);
  s.lineTo(-0.92, 0.34);
  s.lineTo(1.06, 0.34);
  s.lineTo(1.16, 0.66);
  s.lineTo(1.86, 0.66);
  s.lineTo(1.96, 0.34);
  s.lineTo(2.42, 0.36);
  s.lineTo(2.48, 0.76);
  s.lineTo(2.38, 0.88);
  s.lineTo(0.84, 0.94);
  s.lineTo(-2.44, 0.92);
  s.closePath();

  const w = 1.72;
  const bodyGeo = new THREE.ExtrudeGeometry(s, { depth: w, bevelEnabled: true, bevelThickness: 0.09, bevelSize: 0.055, bevelSegments: 3 });
  bodyGeo.translate(0, 0, -w / 2);
  bodyGeo.rotateY(-Math.PI / 2);
  bodyGeo.computeVertexNormals();
  const body = new THREE.Mesh(bodyGeo, ctx.paintMaterial);
  body.castShadow = true;
  body.receiveShadow = true;
  ctx.bodyGroup.add(body);

  // Hood scoop
  const scoop = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.09, 0.68), ctx.paintMaterial);
  scoop.position.set(0, 0.98, 1.48);
  const scoopHole = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.06, 0.05), ctx.blackMat);
  scoopHole.position.set(0, 0.98, 1.82);
  ctx.bodyGroup.add(scoop, scoopHole);

  // Hardtop roofline + slim chrome-framed pillars
  const roof = new THREE.Mesh(new THREE.BoxGeometry(1.56, 0.075, 1.56), ctx.paintMaterial);
  roof.position.set(0, 1.38, -0.3);
  roof.castShadow = true;
  ctx.bodyGroup.add(roof);

  for (const side of [-1, 1]) {
    const px = side * 0.78;
    const aPil = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.6, 0.065), ctx.chromeMat);
    aPil.position.set(px, 1.15, 0.62);
    aPil.rotation.x = -0.6;
    const cPil = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.56, 0.34), ctx.paintMaterial);
    cPil.position.set(px, 1.14, -1.16);
    cPil.rotation.x = 0.5;
    const win = new THREE.Mesh(new THREE.PlaneGeometry(1.62, 0.42), ctx.glassMat);
    win.position.set(side * 0.79, 1.16, -0.26);
    win.rotation.y = side > 0 ? Math.PI / 2 : -Math.PI / 2;
    const trimBot = new THREE.Mesh(new THREE.BoxGeometry(0.025, 0.028, 1.86), ctx.chromeMat);
    trimBot.position.set(side * 0.84, 0.96, -0.26);
    const mirror = new THREE.Mesh(new THREE.SphereGeometry(0.065, 10, 8), ctx.chromeMat);
    mirror.position.set(side * 0.96, 0.99, 0.5);
    const handle = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.026, 0.14), ctx.chromeMat);
    handle.position.set(side * 0.94, 0.84, -0.18);
    ctx.bodyGroup.add(aPil, cPil, win, trimBot, mirror, handle);
  }
  const antenna = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.012, 0.68, 6), ctx.chromeMat);
  antenna.position.set(0.84, 1.24, 1.04);
  ctx.bodyGroup.add(antenna);

  const fGlass = new THREE.Mesh(new THREE.PlaneGeometry(1.48, 0.58), ctx.glassMat);
  fGlass.position.set(0, 1.16, 0.62);
  fGlass.rotation.x = -0.92;
  const rGlass = new THREE.Mesh(new THREE.PlaneGeometry(1.46, 0.54), ctx.glassMat);
  rGlass.position.set(0, 1.16, -1.18);
  rGlass.rotation.y = Math.PI;
  rGlass.rotation.x = 0.88;
  ctx.bodyGroup.add(fGlass, rGlass);

  // Signature stacked vertical quad headlights + split dual-port grille!
  for (const side of [-1, 1]) {
    const port = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.22, 0.08), ctx.blackMat);
    port.position.set(side * 0.34, 0.66, 2.48);
    const portFrame = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.26, 0.05), ctx.chromeMat);
    portFrame.position.set(side * 0.34, 0.66, 2.46);
    ctx.bodyGroup.add(portFrame, port);

    const pod = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.4, 0.14), ctx.chromeMat);
    pod.position.set(side * 0.78, 0.68, 2.44);
    ctx.bodyGroup.add(pod);
    for (const ly of [0.77, 0.59]) {
      const lamp = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.085, 0.06, 14).rotateX(Math.PI / 2), ctx.headlightMat);
      lamp.position.set(side * 0.78, ly, 2.5);
      ctx.bodyGroup.add(lamp);
    }
    const tl = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.12, 0.06), ctx.brakeMaterial);
    tl.position.set(side * 0.72, 0.72, -2.49);
    ctx.bodyGroup.add(tl);
  }
  const fBump = new THREE.Mesh(new THREE.BoxGeometry(1.94, 0.17, 0.2), ctx.chromeMat);
  fBump.position.set(0, 0.43, 2.5);
  const rBump = new THREE.Mesh(new THREE.BoxGeometry(1.92, 0.16, 0.18), ctx.chromeMat);
  rBump.position.set(0, 0.44, -2.5);
  ctx.bodyGroup.add(fBump, rBump);

  // Classic interior & wood steering wheel
  for (const sx of [-0.38, 0.38]) {
    const sb = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.46, 0.1), ctx.blackMat);
    sb.position.set(sx, 0.86, -0.06);
    const sc = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.1, 0.42), ctx.blackMat);
    sc.position.set(sx, 0.64, 0.14);
    ctx.bodyGroup.add(sb, sc);
  }
  const dash = new THREE.Mesh(new THREE.BoxGeometry(1.48, 0.22, 0.3), ctx.blackMat);
  dash.position.set(0, 0.9, 0.56);
  ctx.bodyGroup.add(dash);
  ctx.steeringWheel.position.set(-0.38, 0.96, 0.34);
  ctx.steeringWheel.add(new THREE.Mesh(new THREE.TorusGeometry(0.15, 0.02, 8, 18), woodMat));
  ctx.bodyGroup.add(ctx.steeringWheel);

  addHeadlightBeams(ctx, [-0.72, 0.72], 2.54);
  addNitroPair(ctx, [[-0.56, 0.34, -2.56], [0.56, 0.34, -2.56]]);

  const r = 0.36;
  const tg = makeTireGeo(r, 0.26, false);
  addWheel(ctx, 'FL', -0.84, r, 1.52, r, 0.26, true, 'hubcap', tg);
  addWheel(ctx, 'FR', 0.84, r, 1.52, r, 0.26, true, 'hubcap', tg);
  addWheel(ctx, 'RL', -0.84, r, -1.38, r, 0.26, false, 'hubcap', tg);
  addWheel(ctx, 'RR', 0.84, r, -1.38, r, 0.26, false, 'hubcap', tg);
  return finalizeRig(ctx, car, shadowTex, r, 2.9, 1.68);
}

// ============================================================
// 2. PHANTOM 67 — Gunmetal '67 Fastback Muscle
// ============================================================
function buildFastbackRig(car: CarDefinition, overrideColor: string | undefined, shadowTex: THREE.Texture, pbr?: VehiclePbrSet): CarRig {
  const ctx = createRigContext(car, overrideColor, pbr, {
    metalness: 0.85, roughness: 0.18, rimColor: 0x374151, glassOpacity: 0.42, dashLabel: 'GT-500', dashAccent: '#38bdf8',
  });

  const s = new THREE.Shape();
  s.moveTo(-2.3, 0.28);
  s.lineTo(-1.74, 0.28);
  s.lineTo(-1.62, 0.64);
  s.lineTo(-0.92, 0.64);
  s.lineTo(-0.82, 0.28);
  s.lineTo(1.02, 0.28);
  s.lineTo(1.12, 0.64);
  s.lineTo(1.82, 0.64);
  s.lineTo(1.94, 0.28);
  s.lineTo(2.34, 0.3);
  s.lineTo(2.4, 0.72);
  s.lineTo(2.26, 0.86);
  s.lineTo(0.76, 0.94);
  // Swooping iconic fastback roof to ducktail spoiler lip!
  s.lineTo(0.18, 1.32);
  s.lineTo(-0.62, 1.3);
  s.lineTo(-2.12, 0.96);
  s.lineTo(-2.32, 0.98);
  s.closePath();

  const w = 1.76;
  const bodyGeo = new THREE.ExtrudeGeometry(s, { depth: w, bevelEnabled: true, bevelThickness: 0.1, bevelSize: 0.06, bevelSegments: 3 });
  bodyGeo.translate(0, 0, -w / 2);
  bodyGeo.rotateY(-Math.PI / 2);
  bodyGeo.computeVertexNormals();
  const body = new THREE.Mesh(bodyGeo, ctx.paintMaterial);
  body.castShadow = true;
  body.receiveShadow = true;
  ctx.bodyGroup.add(body);

  // Bulged hood power dome + pins + splitter + honeycomb grille + fog lamps
  const hoodBulge = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.08, 1.18), ctx.paintMaterial);
  hoodBulge.position.set(0, 0.94, 1.44);
  hoodBulge.rotation.x = 0.05;
  ctx.bodyGroup.add(hoodBulge);
  for (const sx of [-0.52, 0.52]) {
    const pin = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.03, 8), ctx.chromeMat);
    pin.position.set(sx, 0.9, 2.04);
    ctx.bodyGroup.add(pin);
  }

  const grille = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.24, 0.08), ctx.blackMat);
  grille.position.set(0, 0.68, 2.4);
  const lowerGrille = new THREE.Mesh(new THREE.BoxGeometry(1.06, 0.16, 0.08), ctx.blackMat);
  lowerGrille.position.set(0, 0.42, 2.38);
  const splitter = new THREE.Mesh(new THREE.BoxGeometry(1.94, 0.045, 0.28), ctx.blackMat);
  splitter.position.set(0, 0.24, 2.38);
  ctx.bodyGroup.add(grille, lowerGrille, splitter);

  for (const side of [-1, 1]) {
    // Round halo headlights
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.018, 8, 16), ctx.chromeMat);
    ring.position.set(side * 0.74, 0.68, 2.41);
    const lens = new THREE.Mesh(new THREE.CircleGeometry(0.095, 16), ctx.headlightMat);
    lens.position.set(side * 0.74, 0.68, 2.42);
    // Lower intake brake duct
    const duct = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.12, 0.08), ctx.blackMat);
    duct.position.set(side * 0.68, 0.4, 2.39);
    // Side quarter scoop + C-pillar louver vents!
    const scoop = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.28, 0.48), ctx.blackMat);
    scoop.position.set(side * 0.93, 0.64, -0.68);
    const louver = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.22, 0.42), ctx.blackMat);
    louver.position.set(side * 0.88, 1.12, -0.92);
    const sideWin = new THREE.Mesh(new THREE.PlaneGeometry(0.95, 0.36), ctx.glassMat);
    sideWin.position.set(side * 0.88, 1.12, -0.02);
    sideWin.rotation.y = side > 0 ? Math.PI / 2 : -Math.PI / 2;
    // Sequential triple taillight bar
    const tl = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.13, 0.06), ctx.brakeMaterial);
    tl.position.set(side * 0.62, 0.74, -2.35);
    ctx.bodyGroup.add(ring, lens, duct, scoop, louver, sideWin, tl);
  }
  // Chrome fuel cap on rear quarter
  const fuelCap = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.065, 0.04, 14), ctx.chromeMat);
  fuelCap.rotation.z = Math.PI / 2;
  fuelCap.position.set(-0.92, 0.92, -1.62);
  ctx.bodyGroup.add(fuelCap);

  // Interior roll cage + steering wheel
  const rollBar = new THREE.Mesh(new THREE.TorusGeometry(0.62, 0.028, 6, 16, Math.PI), ctx.blackMat);
  rollBar.position.set(0, 0.72, -0.58);
  ctx.bodyGroup.add(rollBar);
  ctx.steeringWheel.position.set(-0.36, 0.92, 0.32);
  ctx.steeringWheel.add(new THREE.Mesh(new THREE.TorusGeometry(0.14, 0.02, 8, 18), ctx.blackMat));
  ctx.bodyGroup.add(ctx.steeringWheel);

  addHeadlightBeams(ctx, [-0.72, 0.72], 2.48);
  addNitroPair(ctx, [[-0.58, 0.3, -2.42], [0.58, 0.3, -2.42]]);

  const r = 0.36;
  const tg = makeTireGeo(r, 0.28, false);
  addWheel(ctx, 'FL', -0.86, r, 1.48, r, 0.28, true, 'spokes', tg);
  addWheel(ctx, 'FR', 0.86, r, 1.48, r, 0.28, true, 'spokes', tg);
  addWheel(ctx, 'RL', -0.86, r, -1.28, r, 0.28, false, 'spokes', tg);
  addWheel(ctx, 'RR', 0.86, r, -1.28, r, 0.28, false, 'spokes', tg);
  return finalizeRig(ctx, car, shadowTex, r, 2.76, 1.72);
}

// ============================================================
// 3. NOMAD CAMPER — 6-Wheel Vintage Mustard Motorhome RV
// ============================================================
function buildCamperRig(car: CarDefinition, overrideColor: string | undefined, shadowTex: THREE.Texture, pbr?: VehiclePbrSet): CarRig {
  const ctx = createRigContext(car, overrideColor, pbr, {
    metalness: 0.22, roughness: 0.42, clearcoat: 0.55, rimColor: 0x20242c, glassOpacity: 0.48, dashLabel: 'NOMAD RV', dashAccent: '#f59e0b', dirtHighY: 1.05,
  });
  const stripeTex = makeCamperStripeTex(overrideColor ?? car.defaultColor);
  ctx.textures.push(stripeTex);
  const creamMat = new THREE.MeshStandardMaterial({ color: 0xf3ead6, roughness: 0.42, metalness: 0.1 });

  // Streamlined aero motorhome body profile (long 6-wheel stance!)
  const s = new THREE.Shape();
  s.moveTo(-3.12, 0.48);
  // Tandem rear wheel cutouts
  s.lineTo(-2.36, 0.48);
  s.lineTo(-2.22, 0.82);
  s.lineTo(-0.74, 0.82);
  s.lineTo(-0.6, 0.48);
  // Long mid section
  s.lineTo(1.26, 0.48);
  // Front wheel cutout
  s.lineTo(1.38, 0.82);
  s.lineTo(2.14, 0.82);
  s.lineTo(2.26, 0.48);
  // Rounded motorhome nose
  s.lineTo(2.96, 0.5);
  s.lineTo(3.04, 1.02);
  s.quadraticCurveTo(3.02, 1.38, 2.72, 1.56);
  // Raked wrap-around windshield brow
  s.lineTo(2.18, 2.28);
  s.quadraticCurveTo(1.9, 2.48, 1.3, 2.5);
  // Long flat roof to tapered tail
  s.lineTo(-2.55, 2.44);
  s.quadraticCurveTo(-3.04, 2.38, -3.14, 1.75);
  s.lineTo(-3.16, 0.62);
  s.closePath();

  const w = 2.06;
  const bodyGeo = new THREE.ExtrudeGeometry(s, { depth: w, bevelEnabled: true, bevelThickness: 0.12, bevelSize: 0.08, bevelSegments: 4 });
  bodyGeo.translate(0, 0, -w / 2);
  bodyGeo.rotateY(-Math.PI / 2);
  bodyGeo.computeVertexNormals();
  const body = new THREE.Mesh(bodyGeo, ctx.paintMaterial);
  body.castShadow = true;
  body.receiveShadow = true;
  ctx.bodyGroup.add(body);

  // Cream retro side stripes + front nose chevron band
  for (const side of [-1, 1]) {
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.22, 5.7), creamMat);
    stripe.position.set(side * 1.15, 1.18, -0.1);
    const thinStripe = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.06, 5.7), creamMat);
    thinStripe.position.set(side * 1.15, 0.98, -0.1);
    const rubRail = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.075, 5.65), ctx.blackMat);
    rubRail.position.set(side * 1.16, 0.9, -0.1);
    const rocker = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.16, 1.82), ctx.chromeMat);
    rocker.position.set(side * 1.14, 0.54, 0.3);
    // Sliding passenger & rear bay tinted windows
    const winMid = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.68, 1.24), ctx.glassMat);
    winMid.position.set(side * 1.14, 1.72, 0.1);
    const winMidFrame = new THREE.Mesh(new THREE.BoxGeometry(0.025, 0.74, 1.3), ctx.blackMat);
    winMidFrame.position.set(side * 1.135, 1.72, 0.1);
    const winRear = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.68, 0.78), ctx.glassMat);
    winRear.position.set(side * 1.14, 1.72, -2.18);
    const winCab = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.66, 0.88), ctx.glassMat);
    winCab.position.set(side * 1.13, 1.76, 1.74);
    const vent = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.34, 0.5), ctx.chromeMat);
    vent.position.set(side * 1.145, 0.74, -0.18);
    const mirror = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.24, 0.09), ctx.chromeMat);
    mirror.position.set(side * 1.24, 1.62, 2.28);
    ctx.bodyGroup.add(stripe, thinStripe, rubRail, rocker, winMidFrame, winMid, winRear, winCab, vent, mirror);
  }
  const frontBand = new THREE.Mesh(new THREE.BoxGeometry(2.14, 0.2, 0.05), creamMat);
  frontBand.position.set(0, 1.22, 3.04);
  frontBand.rotation.x = -0.22;
  ctx.bodyGroup.add(frontBand);

  // Panoramic wrap-around windshield
  const fGlass = new THREE.Mesh(new THREE.PlaneGeometry(1.94, 0.96), ctx.glassMat);
  fGlass.position.set(0, 1.84, 2.52);
  fGlass.rotation.x = -0.62;
  ctx.bodyGroup.add(fGlass);

  // 5 amber roof clearance marker lights + aluminum roof rack + AC unit
  for (let i = 0; i < 5; i++) {
    const ml = new THREE.Mesh(new THREE.SphereGeometry(0.045, 8, 8), ctx.amberMat);
    ml.position.set(-0.68 + i * 0.34, 2.48, 2.04);
    ctx.bodyGroup.add(ml);
  }
  for (const side of [-1, 1]) {
    const rail = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 4.1, 8).rotateX(Math.PI / 2), ctx.chromeMat);
    rail.position.set(side * 0.84, 2.66, -0.68);
    ctx.bodyGroup.add(rail);
  }
  const acUnit = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.24, 0.96), creamMat);
  acUnit.position.set(0, 2.6, -1.9);
  ctx.bodyGroup.add(acUnit);

  // Classic GMC-style grille, round headlights, fog lamps & chrome bumper
  const grille = new THREE.Mesh(new THREE.BoxGeometry(1.36, 0.32, 0.1), ctx.blackMat);
  grille.position.set(0, 0.9, 3.05);
  const fBump = new THREE.Mesh(new THREE.BoxGeometry(2.22, 0.18, 0.24), ctx.chromeMat);
  fBump.position.set(0, 0.56, 3.1);
  const rBump = new THREE.Mesh(new THREE.BoxGeometry(2.18, 0.18, 0.2), ctx.chromeMat);
  rBump.position.set(0, 0.58, -3.22);
  ctx.bodyGroup.add(grille, fBump, rBump);

  for (const side of [-1, 1]) {
    const hl = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.06, 14).rotateX(Math.PI / 2), ctx.headlightMat);
    hl.position.set(side * 0.84, 0.9, 3.08);
    const fog = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.1, 0.06), ctx.headlightMat);
    fog.position.set(side * 0.52, 0.68, 3.16);
    const tl = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.12, 0.06), ctx.brakeMaterial);
    tl.position.set(side * 0.84, 0.92, -3.2);
    ctx.bodyGroup.add(hl, fog, tl);
  }

  addHeadlightBeams(ctx, [-0.82, 0.82], 3.16, 0.34);
  addNitroPair(ctx, [[-0.7, 0.44, -3.28], [0.7, 0.44, -3.28]], 1.2);

  // 6 wheels (1 front steering pair + 2 tandem rear spinning pairs!)
  const r = 0.42;
  const tg = makeTireGeo(r, 0.28, false);
  addWheel(ctx, 'FL', -1.04, r, 1.76, r, 0.28, true, 'star', tg);
  addWheel(ctx, 'FR', 1.04, r, 1.76, r, 0.28, true, 'star', tg);
  addWheel(ctx, 'ML', -1.04, r, -1.04, r, 0.28, false, 'star', tg);
  addWheel(ctx, 'MR', 1.04, r, -1.04, r, 0.28, false, 'star', tg);
  addWheel(ctx, 'RL', -1.04, r, -1.94, r, 0.28, false, 'star', tg);
  addWheel(ctx, 'RR', 1.04, r, -1.94, r, 0.28, false, 'star', tg);
  return finalizeRig(ctx, car, shadowTex, r, 3.7, 2.08);
}

// ============================================================
// 4. BOREAL 6X6 — Vintage Teal & Cream 6x6 Canvas Cargo Truck
// ============================================================
function buildTruck6x6Rig(car: CarDefinition, overrideColor: string | undefined, shadowTex: THREE.Texture, pbr?: VehiclePbrSet): CarRig {
  const ctx = createRigContext(car, overrideColor, pbr, {
    metalness: 0.25, roughness: 0.62, clearcoat: 0.15, rimColor: 0x262930, glassOpacity: 0.36, dashLabel: '6X6 HD', dashAccent: '#f59e0b', dirtLowY: 0.4, dirtHighY: 1.4,
  });
  const creamMat = new THREE.MeshStandardMaterial({ color: 0xe3dcc8, roughness: 0.65, metalness: 0.1 });
  const canvasMat = new THREE.MeshStandardMaterial({ color: 0x3b3d3e, roughness: 0.94, metalness: 0.04 });
  const woodMat = new THREE.MeshStandardMaterial({ color: 0x4b3a2e, roughness: 0.88, metalness: 0.04 });
  const steelMat = new THREE.MeshStandardMaterial({ color: 0x2d323a, roughness: 0.58, metalness: 0.6 });

  // Heavy ladder frame rails
  for (const sx of [-0.52, 0.52]) {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.24, 5.8), steelMat);
    rail.position.set(sx, 0.82, -0.05);
    ctx.bodyGroup.add(rail);
  }
  // Fuel tank + boarding steps
  const tank = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.38, 1.0), steelMat);
  tank.position.set(-0.92, 0.78, 0.26);
  const step = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.22, 0.72), steelMat);
  step.position.set(-0.96, 0.78, 1.02);
  ctx.bodyGroup.add(tank, step);

  // Upright vintage teal truck cab
  const cab = new THREE.Mesh(new THREE.BoxGeometry(1.94, 1.48, 1.42), ctx.paintMaterial);
  cab.position.set(0, 1.88, 1.04);
  cab.castShadow = true;
  cab.receiveShadow = true;
  const cabRoof = new THREE.Mesh(new THREE.BoxGeometry(1.86, 0.16, 1.32), ctx.paintMaterial);
  cabRoof.position.set(0, 2.66, 1.04);
  ctx.bodyGroup.add(cab, cabRoof);

  // Rounded hood with iconic cream front nose + 3-slot white grille
  const hood = new THREE.Mesh(new THREE.BoxGeometry(1.32, 0.82, 1.24), ctx.paintMaterial);
  hood.position.set(0, 1.54, 2.34);
  hood.castShadow = true;
  const noseCream = new THREE.Mesh(new THREE.BoxGeometry(1.34, 0.66, 0.86), creamMat);
  noseCream.position.set(0, 1.46, 2.58);
  ctx.bodyGroup.add(hood, noseCream);
  for (const gy of [1.62, 1.44, 1.26]) {
    const slot = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.08, 0.06), ctx.blackMat);
    slot.position.set(0, gy, 3.02);
    ctx.bodyGroup.add(slot);
  }
  const fBump = new THREE.Mesh(new THREE.BoxGeometry(2.14, 0.22, 0.26), creamMat);
  fBump.position.set(0, 0.96, 3.06);
  ctx.bodyGroup.add(fBump);

  // Wide boxy front fenders + caged round headlights + roof marker lights
  for (const side of [-1, 1]) {
    const fender = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.28, 1.28), ctx.paintMaterial);
    fender.position.set(side * 0.9, 1.3, 2.18);
    const hl = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.08, 12).rotateX(Math.PI / 2), ctx.headlightMat);
    hl.position.set(side * 0.86, 1.4, 2.86);
    const marker = new THREE.Mesh(new THREE.SphereGeometry(0.045, 8, 8), ctx.amberMat);
    marker.position.set(side * 0.56, 2.75, 1.58);
    const cabWin = new THREE.Mesh(new THREE.PlaneGeometry(0.92, 0.54), ctx.glassMat);
    cabWin.position.set(side * 0.98, 2.16, 1.04);
    cabWin.rotation.y = side > 0 ? Math.PI / 2 : -Math.PI / 2;
    const tl = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.14, 0.06), ctx.brakeMaterial);
    tl.position.set(side * 0.86, 0.96, -2.98);
    ctx.bodyGroup.add(fender, hl, marker, cabWin, tl);
  }
  const fGlass = new THREE.Mesh(new THREE.PlaneGeometry(1.64, 0.56), ctx.glassMat);
  fGlass.position.set(0, 2.16, 1.76);
  const stack = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 1.5, 10), steelMat);
  stack.position.set(-0.88, 2.48, 0.28);
  ctx.bodyGroup.add(fGlass, stack);

  // Spare tire tucked behind cab
  const spare = new THREE.Mesh(new THREE.CylinderGeometry(0.54, 0.54, 0.34, 18), ctx.rubberMat);
  spare.rotation.z = Math.PI / 2;
  spare.position.set(0, 1.66, 0.02);
  ctx.bodyGroup.add(spare);

  // Wooden slatted cargo bed
  const bedFloor = new THREE.Mesh(new THREE.BoxGeometry(2.14, 0.14, 2.82), woodMat);
  bedFloor.position.set(0, 1.24, -1.58);
  ctx.bodyGroup.add(bedFloor);
  for (const side of [-1, 1]) {
    const wall = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.58, 2.82), woodMat);
    wall.position.set(side * 1.02, 1.58, -1.58);
    ctx.bodyGroup.add(wall);
  }
  const tailWall = new THREE.Mesh(new THREE.BoxGeometry(2.14, 0.58, 0.1), woodMat);
  tailWall.position.set(0, 1.58, -2.96);
  ctx.bodyGroup.add(tailWall);

  // Iconic ribbed dark canvas cargo canopy tarp!
  const canopyBase = new THREE.Mesh(new THREE.CylinderGeometry(1.06, 1.06, 2.84, 16, 1, false, 0, Math.PI), canvasMat);
  canopyBase.rotation.z = Math.PI / 2;
  canopyBase.rotation.y = Math.PI / 2;
  canopyBase.scale.set(1.0, 0.85, 1.0);
  canopyBase.position.set(0, 1.98, -1.58);
  canopyBase.castShadow = true;
  ctx.bodyGroup.add(canopyBase);
  for (let i = 0; i < 4; i++) {
    const rib = new THREE.Mesh(new THREE.TorusGeometry(1.07, 0.045, 6, 18, Math.PI), canvasMat);
    rib.scale.set(1.0, 0.86, 1.0);
    rib.position.set(0, 1.98, -0.52 - i * 0.7);
    ctx.bodyGroup.add(rib);
  }

  addHeadlightBeams(ctx, [-0.84, 0.84], 2.96, 0.44);
  addNitroPair(ctx, [[-0.64, 0.72, -3.06], [0.64, 0.72, -3.06]], 1.35);

  // 6 huge chunky chevron off-road tires (1 front steering pair + 2 tandem rear pairs!)
  const r = 0.56;
  const tg = makeTireGeo(r, 0.4, true);
  addWheel(ctx, 'FL', -1.04, r, 2.18, r, 0.4, true, 'lug8', tg);
  addWheel(ctx, 'FR', 1.04, r, 2.18, r, 0.4, true, 'lug8', tg);
  addWheel(ctx, 'ML', -1.04, r, -0.96, r, 0.4, false, 'lug8', tg);
  addWheel(ctx, 'MR', 1.04, r, -0.96, r, 0.4, false, 'lug8', tg);
  addWheel(ctx, 'RL', -1.04, r, -2.18, r, 0.4, false, 'lug8', tg);
  addWheel(ctx, 'RR', 1.04, r, -2.18, r, 0.4, false, 'lug8', tg);
  return finalizeRig(ctx, car, shadowTex, r, 3.75, 2.08);
}

// ============================================================
// 5. SAKURA S800 — Bright Red 1960s Open-Top Roadster
// ============================================================
function buildRoadsterRig(car: CarDefinition, overrideColor: string | undefined, shadowTex: THREE.Texture, pbr?: VehiclePbrSet): CarRig {
  const ctx = createRigContext(car, overrideColor, pbr, {
    metalness: 0.65, roughness: 0.18, rimColor: 0xe2e8f0, glassOpacity: 0.3, dashLabel: 'S800', dashAccent: '#ef4444',
  });
  const woodMat = new THREE.MeshStandardMaterial({ color: 0x85461e, roughness: 0.48 });

  // Petite open-top convertible roadster profile
  const s = new THREE.Shape();
  s.moveTo(-1.86, 0.32);
  s.lineTo(-1.42, 0.32);
  s.lineTo(-1.32, 0.62);
  s.lineTo(-0.76, 0.62);
  s.lineTo(-0.68, 0.32);
  s.lineTo(0.84, 0.32);
  s.lineTo(0.92, 0.62);
  s.lineTo(1.5, 0.62);
  s.lineTo(1.58, 0.32);
  s.lineTo(1.86, 0.34);
  s.lineTo(1.9, 0.72);
  s.quadraticCurveTo(1.82, 0.84, 1.5, 0.88);
  s.lineTo(0.42, 0.9);
  s.lineTo(-0.72, 0.88);
  s.lineTo(-1.78, 0.86);
  s.lineTo(-1.9, 0.72);
  s.closePath();

  const w = 1.44;
  const bodyGeo = new THREE.ExtrudeGeometry(s, { depth: w, bevelEnabled: true, bevelThickness: 0.09, bevelSize: 0.06, bevelSegments: 4 });
  bodyGeo.translate(0, 0, -w / 2);
  bodyGeo.rotateY(-Math.PI / 2);
  bodyGeo.computeVertexNormals();
  const body = new THREE.Mesh(bodyGeo, ctx.paintMaterial);
  body.castShadow = true;
  body.receiveShadow = true;
  ctx.bodyGroup.add(body);

  // Subtle hood power bulge
  const bulge = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.06, 0.92), ctx.paintMaterial);
  bulge.position.set(0, 0.92, 1.12);
  ctx.bodyGroup.add(bulge);

  // Open cockpit dark recess + twin bucket seats + wood steering wheel
  const tub = new THREE.Mesh(new THREE.BoxGeometry(1.26, 0.24, 1.06), ctx.blackMat);
  tub.position.set(0, 0.78, -0.18);
  ctx.bodyGroup.add(tub);
  for (const sx of [-0.32, 0.32]) {
    const sb = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.42, 0.1), ctx.blackMat);
    sb.position.set(sx, 0.92, -0.44);
    sb.rotation.x = -0.2;
    ctx.bodyGroup.add(sb);
  }
  ctx.steeringWheel.position.set(0.32, 0.96, 0.2);
  ctx.steeringWheel.add(new THREE.Mesh(new THREE.TorusGeometry(0.14, 0.018, 8, 18), woodMat));
  ctx.bodyGroup.add(ctx.steeringWheel);

  // Chrome-framed raked open windshield (NO roof!)
  const wsGlass = new THREE.Mesh(new THREE.PlaneGeometry(1.32, 0.46), ctx.glassMat);
  wsGlass.position.set(0, 1.1, 0.38);
  wsGlass.rotation.x = -0.58;
  const wsTop = new THREE.Mesh(new THREE.BoxGeometry(1.36, 0.035, 0.035), ctx.chromeMat);
  wsTop.position.set(0, 1.29, 0.26);
  ctx.bodyGroup.add(wsGlass, wsTop);
  for (const side of [-1, 1]) {
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.48, 0.035), ctx.chromeMat);
    post.position.set(side * 0.67, 1.1, 0.38);
    post.rotation.x = -0.58;
    // Iconic vintage fender-mounted chrome bullet mirrors!
    const mStalk = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.14, 6), ctx.chromeMat);
    mStalk.position.set(side * 0.64, 0.96, 0.96);
    const mHead = new THREE.Mesh(new THREE.SphereGeometry(0.06, 12, 10), ctx.chromeMat);
    mHead.position.set(side * 0.64, 1.04, 0.95);
    // Chrome large round vintage headlights
    const bezel = new THREE.Mesh(new THREE.TorusGeometry(0.14, 0.025, 8, 16), ctx.chromeMat);
    bezel.position.set(side * 0.6, 0.68, 1.9);
    const lamp = new THREE.Mesh(new THREE.CircleGeometry(0.125, 16), ctx.headlightMat);
    lamp.position.set(side * 0.6, 0.68, 1.91);
    const sig = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.07, 0.05), ctx.amberMat);
    sig.position.set(side * 0.32, 0.54, 1.92);
    const tl = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.05, 12).rotateX(Math.PI / 2), ctx.brakeMaterial);
    tl.position.set(side * 0.58, 0.64, -1.91);
    const handle = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.024, 0.12), ctx.chromeMat);
    handle.position.set(side * 0.81, 0.8, -0.18);
    ctx.bodyGroup.add(post, mStalk, mHead, bezel, lamp, sig, tl, handle);
  }

  // Oval recessed grille + chrome crossbar + front/rear chrome bumperettes
  const grille = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.22, 0.08), ctx.blackMat);
  grille.position.set(0, 0.54, 1.88);
  const gBar = new THREE.Mesh(new THREE.BoxGeometry(0.88, 0.03, 0.09), ctx.chromeMat);
  gBar.position.set(0, 0.54, 1.9);
  const fBump = new THREE.Mesh(new THREE.BoxGeometry(1.56, 0.1, 0.12), ctx.chromeMat);
  fBump.position.set(0, 0.38, 1.95);
  const rBump = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.1, 0.12), ctx.chromeMat);
  rBump.position.set(0, 0.38, -1.95);
  ctx.bodyGroup.add(grille, gBar, fBump, rBump);

  addHeadlightBeams(ctx, [-0.58, 0.58], 1.96);
  addNitroPair(ctx, [[-0.42, 0.3, -1.98], [0.42, 0.3, -1.98]], 0.85);

  const r = 0.32;
  const tg = makeTireGeo(r, 0.22, false);
  addWheel(ctx, 'FL', -0.74, r, 1.21, r, 0.22, true, 'hubcap', tg);
  addWheel(ctx, 'FR', 0.74, r, 1.21, r, 0.22, true, 'hubcap', tg);
  addWheel(ctx, 'RL', -0.74, r, -1.08, r, 0.22, false, 'hubcap', tg);
  addWheel(ctx, 'RR', 0.74, r, -1.08, r, 0.22, false, 'hubcap', tg);
  return finalizeRig(ctx, car, shadowTex, r, 2.29, 1.48);
}

// ============================================================
// 6. IRONCLAD TAC — Armored Black Tactical Crew-Cab Pickup
// ============================================================
function buildTacticalRig(car: CarDefinition, overrideColor: string | undefined, shadowTex: THREE.Texture, pbr?: VehiclePbrSet): CarRig {
  const ctx = createRigContext(car, overrideColor, pbr, {
    metalness: 0.48, roughness: 0.42, clearcoat: 0.4, rimColor: 0x20242a, glassOpacity: 0.55, dashLabel: 'TAC OPS', dashAccent: '#ef4444', dirtLowY: 0.4, dirtHighY: 1.1,
  });
  const armorMat = new THREE.MeshStandardMaterial({ color: 0x262b33, roughness: 0.72, metalness: 0.65 });
  const gunmetalMat = new THREE.MeshStandardMaterial({ color: 0x3f4754, roughness: 0.5, metalness: 0.72 });

  // Lower lifted crew-cab pickup body
  const s = new THREE.Shape();
  s.moveTo(-2.55, 0.62);
  s.lineTo(-2.06, 0.62);
  s.lineTo(-1.92, 1.02);
  s.lineTo(-1.14, 1.02);
  s.lineTo(-1.0, 0.62);
  s.lineTo(1.12, 0.62);
  s.lineTo(1.26, 1.02);
  s.lineTo(2.08, 1.02);
  s.lineTo(2.2, 0.62);
  s.lineTo(2.5, 0.66);
  s.lineTo(2.56, 1.24);
  s.lineTo(2.4, 1.32);
  s.lineTo(1.1, 1.38);
  s.lineTo(-2.56, 1.34);
  s.closePath();

  const w = 1.94;
  const bodyGeo = new THREE.ExtrudeGeometry(s, { depth: w, bevelEnabled: true, bevelThickness: 0.08, bevelSize: 0.055, bevelSegments: 2 });
  bodyGeo.translate(0, 0, -w / 2);
  bodyGeo.rotateY(-Math.PI / 2);
  bodyGeo.computeVertexNormals();
  const body = new THREE.Mesh(bodyGeo, ctx.paintMaterial);
  body.castShadow = true;
  body.receiveShadow = true;
  ctx.bodyGroup.add(body);

  // Crew cab armored greenhouse + roof
  const cab = new THREE.Mesh(new THREE.BoxGeometry(1.94, 0.64, 1.92), ctx.paintMaterial);
  cab.position.set(0, 1.66, 0.1);
  cab.castShadow = true;
  ctx.bodyGroup.add(cab);

  // Signature armored steel louver grate across windshield!
  const wsPlate = new THREE.Mesh(new THREE.PlaneGeometry(1.78, 0.72), ctx.blackMat);
  wsPlate.position.set(0, 1.66, 1.12);
  wsPlate.rotation.x = -0.54;
  ctx.bodyGroup.add(wsPlate);
  for (let i = 0; i < 6; i++) {
    const slat = new THREE.Mesh(new THREE.BoxGeometry(1.82, 0.032, 0.03), gunmetalMat);
    slat.position.set(0, 1.44 + i * 0.085, 1.24 - i * 0.052);
    ctx.bodyGroup.add(slat);
  }

  // Riveted armored side door window plates with narrow horizontal viewports!
  for (const side of [-1, 1]) {
    for (const dz of [0.54, -0.36]) {
      const plate = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.46, 0.78), armorMat);
      plate.position.set(side * 0.99, 1.66, dz);
      const slit = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.07, 0.56), ctx.glassMat);
      slit.position.set(side * 0.995, 1.66, dz);
      ctx.bodyGroup.add(plate, slit);
    }
    // Wide bolted fender flares + heavy running board step
    for (const wz of [1.66, -1.52]) {
      const flare = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.09, 0.92), armorMat);
      flare.position.set(side * 1.06, 1.08, wz);
      ctx.bodyGroup.add(flare);
    }
    const board = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.09, 1.98), gunmetalMat);
    board.position.set(side * 1.08, 0.58, 0.08);
    // Angled rear bed roll-cage bar
    const cageBar = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.038, 1.56, 8), gunmetalMat);
    cageBar.rotation.x = 0.76;
    cageBar.position.set(side * 0.88, 1.66, -1.42);
    // Roof side tactical gear tube
    const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 1.52, 10).rotateX(Math.PI / 2), armorMat);
    tube.position.set(side * 0.8, 2.08, 0.02);
    // Twin fender-mounted circular tactical floodlights/mirrors!
    const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.62, 6).rotateX(Math.PI / 2), gunmetalMat);
    arm.position.set(side * 0.98, 1.44, 1.88);
    const pod = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.11, 0.07, 14).rotateX(Math.PI / 2), gunmetalMat);
    pod.position.set(side * 1.04, 1.52, 1.64);
    ctx.bodyGroup.add(board, cageBar, tube, arm, pod);
  }
  const meshBack = new THREE.Mesh(new THREE.BoxGeometry(1.72, 0.58, 0.06), ctx.blackMat);
  meshBack.position.set(0, 1.66, -0.92);
  ctx.bodyGroup.add(meshBack);

  // 5-light round chrome roof light bar!
  const bar = new THREE.Mesh(new THREE.BoxGeometry(1.26, 0.06, 0.14), gunmetalMat);
  bar.position.set(0, 2.04, 0.9);
  ctx.bodyGroup.add(bar);
  for (let i = 0; i < 5; i++) {
    const lx = -0.48 + i * 0.24;
    const h = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.075, 0.1, 12).rotateX(Math.PI / 2), ctx.chromeMat);
    h.position.set(lx, 2.13, 0.94);
    const l = new THREE.Mesh(new THREE.CircleGeometry(0.076, 12), ctx.headlightMat);
    l.position.set(lx, 2.13, 0.995);
    ctx.bodyGroup.add(h, l);
  }

  // Aggressive angled steel front ram/bull bar + projector headlights + taillights
  const ram = new THREE.Mesh(new THREE.BoxGeometry(1.86, 0.44, 0.26), armorMat);
  ram.position.set(0, 0.86, 2.66);
  ram.rotation.x = 0.24;
  ctx.bodyGroup.add(ram);
  for (const side of [-1, 1]) {
    const up = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.036, 0.72, 8), gunmetalMat);
    up.position.set(side * 0.56, 1.08, 2.68);
    up.rotation.x = 0.2;
    const hl = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.18, 0.08), ctx.headlightMat);
    hl.position.set(side * 0.78, 1.06, 2.54);
    const sig = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.06, 0.08), ctx.amberMat);
    sig.position.set(side * 0.78, 0.92, 2.54);
    const tl = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.34, 0.06), ctx.brakeMaterial);
    tl.position.set(side * 0.92, 1.04, -2.58);
    ctx.bodyGroup.add(up, hl, sig, tl);
  }

  addHeadlightBeams(ctx, [-0.76, 0.76], 2.64, 0.34);
  addNitroPair(ctx, [[-0.68, 0.5, -2.64], [0.68, 0.5, -2.64]], 1.15);

  const r = 0.46;
  const tg = makeTireGeo(r, 0.36, true);
  addWheel(ctx, 'FL', -0.96, r, 1.66, r, 0.36, true, 'offroad', tg);
  addWheel(ctx, 'FR', 0.96, r, 1.66, r, 0.36, true, 'offroad', tg);
  addWheel(ctx, 'RL', -0.96, r, -1.52, r, 0.36, false, 'offroad', tg);
  addWheel(ctx, 'RR', 0.96, r, -1.52, r, 0.36, false, 'offroad', tg);
  return finalizeRig(ctx, car, shadowTex, r, 3.18, 1.92);
}

export function buildFleetCarRig(
  car: CarDefinition,
  overrideColor: string | undefined,
  contactShadowTex: THREE.Texture,
  pbr?: VehiclePbrSet
): CarRig {
  switch (car.bodyStyle) {
    case 'gto':
      return buildGtoRig(car, overrideColor, contactShadowTex, pbr);
    case 'fastback':
      return buildFastbackRig(car, overrideColor, contactShadowTex, pbr);
    case 'camper':
      return buildCamperRig(car, overrideColor, contactShadowTex, pbr);
    case 'truck6x6':
      return buildTruck6x6Rig(car, overrideColor, contactShadowTex, pbr);
    case 'roadster':
      return buildRoadsterRig(car, overrideColor, contactShadowTex, pbr);
    case 'tactical':
    default:
      return buildTacticalRig(car, overrideColor, contactShadowTex, pbr);
  }
}
