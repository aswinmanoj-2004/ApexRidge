import * as THREE from 'three';
import { CarDefinition } from './types';
import { VehiclePbrSet } from './textures';
import type { CarRig } from './carBuilder';

function makeBeamTex(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  const g = ctx.createLinearGradient(0, 128, 0, 0);
  g.addColorStop(0, 'rgba(235, 245, 255, 0.56)');
  g.addColorStop(0.3, 'rgba(225, 240, 255, 0.22)');
  g.addColorStop(1, 'rgba(225, 240, 255, 0.0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 128);
  const m = ctx.createLinearGradient(0, 0, 64, 0);
  m.addColorStop(0, 'rgba(0,0,0,0.9)');
  m.addColorStop(0.24, 'rgba(0,0,0,0)');
  m.addColorStop(0.76, 'rgba(0,0,0,0)');
  m.addColorStop(1, 'rgba(0,0,0,0.9)');
  ctx.globalCompositeOperation = 'destination-out';
  ctx.fillStyle = m;
  ctx.fillRect(0, 0, 64, 128);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function makeGt3DashTex(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 96;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#07090e';
  ctx.fillRect(0, 0, 256, 96);
  ctx.strokeStyle = '#1f2937';
  ctx.lineWidth = 4;
  ctx.strokeRect(4, 4, 248, 88);

  // Center analog-digital tachometer ring
  ctx.strokeStyle = '#1e293b';
  ctx.lineWidth = 7;
  ctx.beginPath();
  ctx.arc(128, 56, 30, Math.PI * 0.78, Math.PI * 2.22);
  ctx.stroke();
  ctx.strokeStyle = '#f97316';
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.arc(128, 56, 30, Math.PI * 0.78, Math.PI * 1.98);
  ctx.stroke();
  ctx.strokeStyle = '#ef4444';
  ctx.beginPath();
  ctx.arc(128, 56, 30, Math.PI * 1.98, Math.PI * 2.22);
  ctx.stroke();

  ctx.fillStyle = '#f8fafc';
  ctx.font = 'bold 18px monospace';
  ctx.textAlign = 'center';
  ctx.fillText('GT3', 128, 58);

  // Side telemetry bars
  ctx.fillStyle = '#38bdf8';
  ctx.fillRect(22, 26, 46, 8);
  ctx.fillStyle = '#22c55e';
  ctx.fillRect(22, 44, 38, 8);
  ctx.fillStyle = '#f97316';
  ctx.fillRect(22, 62, 52, 8);

  ctx.fillStyle = '#94a3b8';
  ctx.font = 'bold 11px monospace';
  ctx.fillText('MAP 1', 212, 34);
  ctx.fillText('TC 2', 212, 52);
  ctx.fillText('ABS 3', 212, 70);

  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function makeCarbonTex(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 64;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#14161b';
  ctx.fillRect(0, 0, 64, 64);
  for (let y = 0; y < 64; y += 8) {
    for (let x = 0; x < 64; x += 8) {
      const alt = ((x + y) / 8) % 2 === 0;
      ctx.fillStyle = alt ? '#1f232b' : '#101217';
      ctx.fillRect(x, y, 4, 4);
      ctx.fillStyle = alt ? '#101217' : '#1c2028';
      ctx.fillRect(x + 4, y + 4, 4, 4);
    }
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = THREE.RepeatWrapping;
  t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(6, 6);
  return t;
}

function attachDirtShader(
  mat: THREE.MeshPhysicalMaterial,
  pbr: VehiclePbrSet | undefined,
  dirtUniforms: { uDirtLevel: { value: number }; uDirtColor: { value: THREE.Color }; uDirtMask: { value: THREE.Texture | null } }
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
        float hM = 1.0 - smoothstep(0.16, 0.72, vCarLocalPos.y);
        float sp = texture2D(uDirtMask, vec2(vCarLocalPos.z * 0.44, vCarLocalPos.y * 1.2)).r;
        diffuseColor.rgb = mix(diffuseColor.rgb, uDirtColor, clamp(sp * hM * uDirtLevel * 1.75, 0.0, 0.78));`
      )
      .replace(
        '#include <roughnessmap_fragment>',
        `#include <roughnessmap_fragment>
        float rH = 1.0 - smoothstep(0.16, 0.72, vCarLocalPos.y);
        float rS = texture2D(uDirtMask, vec2(vCarLocalPos.z * 0.44, vCarLocalPos.y * 1.2)).r;
        roughnessFactor = mix(roughnessFactor, 0.92, clamp(rS * rH * uDirtLevel * 1.75, 0.0, 0.78));`
      );
  };
}

function makeTireGeo(radius: number, width: number): THREE.BufferGeometry {
  const hw = width / 2;
  const rimR = radius * 0.68;
  const sh = radius * 0.975;
  const pts = [
    new THREE.Vector2(rimR, -hw * 0.8),
    new THREE.Vector2(rimR + 0.02, -hw * 0.98),
    new THREE.Vector2(radius * 0.83, -hw * 1.02),
    new THREE.Vector2(sh, -hw * 0.94),
    new THREE.Vector2(radius, -hw * 0.78),
    new THREE.Vector2(radius, -hw * 0.2),
    new THREE.Vector2(radius * 0.992, 0),
    new THREE.Vector2(radius, hw * 0.2),
    new THREE.Vector2(radius, hw * 0.78),
    new THREE.Vector2(sh, hw * 0.94),
    new THREE.Vector2(radius * 0.83, hw * 1.02),
    new THREE.Vector2(rimR + 0.02, hw * 0.98),
    new THREE.Vector2(rimR, hw * 0.8),
  ];
  const geo = new THREE.LatheGeometry(pts, 28);
  geo.rotateZ(Math.PI / 2);
  geo.computeVertexNormals();
  return geo;
}

export function buildGt3Rig(
  car: CarDefinition,
  overrideColor: string | undefined,
  contactShadowTex: THREE.Texture,
  pbr?: VehiclePbrSet
): CarRig {
  const root = new THREE.Group();
  root.name = `vehicle_${car.id}`;
  const bodyGroup = new THREE.Group();
  bodyGroup.name = 'body_group';
  root.add(bodyGroup);

  const dirtUniforms = {
    uDirtLevel: { value: 0.03 },
    uDirtColor: { value: new THREE.Color(0x524132) },
    uDirtMask: { value: pbr?.dirtMaskMap ?? null },
  };

  // Materials
  const paintMaterial = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(overrideColor ?? car.defaultColor),
    metalness: 0.34,
    roughness: 0.16,
    clearcoat: 1.0,
    clearcoatRoughness: 0.045,
    clearcoatNormalMap: pbr?.flakeNormalMap ?? null,
    clearcoatNormalScale: new THREE.Vector2(0.05, 0.05),
    envMapIntensity: 1.65,
  });
  attachDirtShader(paintMaterial, pbr, dirtUniforms);

  const carbonTex = makeCarbonTex();
  const carbonMat = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    map: carbonTex,
    roughness: 0.36,
    metalness: 0.38,
    clearcoat: 0.7,
    clearcoatRoughness: 0.18,
    envMapIntensity: 1.25,
  });

  const satinBlackMat = new THREE.MeshStandardMaterial({
    color: 0x111318,
    roughness: 0.48,
    metalness: 0.32,
  });

  const matteBlackMat = new THREE.MeshStandardMaterial({
    color: 0x0e1014,
    roughness: 0.76,
    metalness: 0.15,
  });

  const stripeMat = new THREE.MeshPhysicalMaterial({
    color: 0x12141a,
    roughness: 0.38,
    metalness: 0.25,
    clearcoat: 0.55,
    clearcoatRoughness: 0.2,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });

  const chromeMat = new THREE.MeshPhysicalMaterial({
    color: 0xe2e8f0,
    metalness: 0.96,
    roughness: 0.14,
    envMapIntensity: 1.7,
  });

  const cageMat = new THREE.MeshPhysicalMaterial({
    color: 0xd1d5db,
    metalness: 0.88,
    roughness: 0.22,
  });

  const towRedMat = new THREE.MeshStandardMaterial({
    color: 0xef4444,
    roughness: 0.55,
    metalness: 0.1,
  });

  const tireMat = new THREE.MeshStandardMaterial({
    color: pbr ? 0xffffff : 0x14161b,
    map: pbr?.tireMap ?? null,
    normalMap: pbr?.tireNormalMap ?? null,
    normalScale: new THREE.Vector2(1.05, 1.05),
    roughnessMap: pbr?.tireRoughnessMap ?? null,
    roughness: pbr ? 1.0 : 0.88,
    metalness: 0.03,
  });

  const rimMat = new THREE.MeshPhysicalMaterial({
    color: 0x18181b,
    map: pbr?.brushedMetalMap ?? null,
    metalness: 0.86,
    roughness: 0.28,
    envMapIntensity: 1.35,
  });

  const rotorMat = new THREE.MeshPhysicalMaterial({
    color: 0x94a3b8,
    metalness: 0.9,
    roughness: 0.36,
  });

  const caliperMat = new THREE.MeshPhysicalMaterial({
    color: 0xdc2626,
    metalness: 0.45,
    roughness: 0.24,
    clearcoat: 0.9,
  });

  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0x8ea4bc,
    metalness: 0.08,
    roughness: 0.04,
    ior: 1.52,
    clearcoat: 1.0,
    transparent: true,
    opacity: 0.38,
    depthWrite: false,
    side: THREE.DoubleSide,
    envMapIntensity: 1.75,
  });

  const headlightMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    emissive: 0xeef6ff,
    emissiveIntensity: 3.2,
    roughness: 0.06,
    toneMapped: false,
  });

  const drlMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    emissive: 0xf8fafc,
    emissiveIntensity: 2.6,
    roughness: 0.1,
    toneMapped: false,
  });

  const brakeMaterial = new THREE.MeshStandardMaterial({
    color: 0x991b1b,
    emissive: 0xff2222,
    emissiveIntensity: 1.7,
    roughness: 0.14,
    toneMapped: false,
  });

  const beamTex = makeBeamTex();
  const beamMat = new THREE.MeshBasicMaterial({
    map: beamTex,
    color: 0xeef6ff,
    transparent: true,
    opacity: 0.24,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });

  const dashTex = makeGt3DashTex();
  const dashScreenMat = new THREE.MeshStandardMaterial({
    map: dashTex,
    emissiveMap: dashTex,
    emissive: 0xffffff,
    emissiveIntensity: 1.25,
    roughness: 0.22,
    toneMapped: false,
  });

  const shiftLedMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    emissive: 0xf97316,
    emissiveIntensity: 1.1,
    toneMapped: false,
  });

  const textures: THREE.Texture[] = [beamTex, dashTex, carbonTex];

  // ==========================================================
  // 1. PRIMARY SCULPTED LOWER BODY (Classic 911 GT3 silhouette)
  // ==========================================================
  const lowerShape = new THREE.Shape();
  lowerShape.moveTo(-2.14, 0.2);
  // Rear wheel arch cutout
  lowerShape.lineTo(-1.66, 0.2);
  lowerShape.quadraticCurveTo(-1.64, 0.68, -1.24, 0.68);
  lowerShape.quadraticCurveTo(-0.84, 0.68, -0.82, 0.2);
  // Low door rocker
  lowerShape.lineTo(0.84, 0.2);
  // Front wheel arch cutout
  lowerShape.quadraticCurveTo(0.86, 0.66, 1.26, 0.66);
  lowerShape.quadraticCurveTo(1.66, 0.66, 1.68, 0.2);
  // Front bumper chin
  lowerShape.lineTo(2.14, 0.19);
  lowerShape.quadraticCurveTo(2.24, 0.24, 2.22, 0.44);
  // Sloping front trunk hood
  lowerShape.quadraticCurveTo(2.1, 0.62, 1.72, 0.72);
  lowerShape.quadraticCurveTo(1.16, 0.84, 0.78, 0.88);
  // Door beltline sweeping slightly upward into muscular rear haunch
  lowerShape.lineTo(-0.46, 0.89);
  lowerShape.quadraticCurveTo(-1.05, 0.99, -1.62, 0.94);
  // Integrated orange ducktail spoiler lip!
  lowerShape.lineTo(-2.06, 0.96);
  lowerShape.lineTo(-2.12, 1.04);
  lowerShape.lineTo(-2.2, 0.98);
  lowerShape.quadraticCurveTo(-2.28, 0.76, -2.26, 0.46);
  lowerShape.lineTo(-2.14, 0.2);
  lowerShape.closePath();

  const lowerWidth = 1.64;
  const lowerGeo = new THREE.ExtrudeGeometry(lowerShape, {
    depth: lowerWidth,
    bevelEnabled: true,
    bevelThickness: 0.14,
    bevelSize: 0.06,
    bevelSegments: 4,
    curveSegments: 16,
  });
  lowerGeo.translate(0, 0, -lowerWidth / 2);
  lowerGeo.rotateY(-Math.PI / 2);
  lowerGeo.computeVertexNormals();
  const lowerMesh = new THREE.Mesh(lowerGeo, paintMaterial);
  lowerMesh.castShadow = true;
  lowerMesh.receiveShadow = true;
  bodyGroup.add(lowerMesh);

  // ==========================================================
  // 2. TEARDROP COUPE ROOF / GREENHOUSE (Tapered narrower width)
  // ==========================================================
  const cabinShape = new THREE.Shape();
  cabinShape.moveTo(-1.82, 0.86);
  cabinShape.lineTo(0.76, 0.84);
  // Steep raked windshield
  cabinShape.quadraticCurveTo(0.46, 1.12, 0.16, 1.25);
  // Arched iconic 911 teardrop roofline sweeping back smoothly to decklid
  cabinShape.quadraticCurveTo(-0.32, 1.31, -0.78, 1.19);
  cabinShape.quadraticCurveTo(-1.32, 1.04, -1.82, 0.9);
  cabinShape.closePath();

  const cabinW = 1.26;
  const cabinGeo = new THREE.ExtrudeGeometry(cabinShape, {
    depth: cabinW,
    bevelEnabled: true,
    bevelThickness: 0.11,
    bevelSize: 0.045,
    bevelSegments: 4,
    curveSegments: 16,
  });
  cabinGeo.translate(0, 0, -cabinW / 2);
  cabinGeo.rotateY(-Math.PI / 2);
  cabinGeo.computeVertexNormals();
  const cabinMesh = new THREE.Mesh(cabinGeo, paintMaterial);
  cabinMesh.castShadow = true;
  cabinMesh.receiveShadow = true;
  bodyGroup.add(cabinMesh);

  // Recessed dark interior tub behind glass
  const interiorTub = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.42, 1.48), matteBlackMat);
  interiorTub.position.set(0, 0.84, -0.2);
  bodyGroup.add(interiorTub);

  // Wide flared rear haunches & front fenders (gives the unmistakable widebody GT3 stance!)
  for (const side of [-1, 1]) {
    // Rear wide haunch arch
    const rearArchShape = new THREE.Shape();
    rearArchShape.moveTo(-1.74, 0.24);
    rearArchShape.quadraticCurveTo(-1.72, 0.72, -1.24, 0.72);
    rearArchShape.quadraticCurveTo(-0.76, 0.72, -0.74, 0.24);
    rearArchShape.lineTo(-0.62, 0.26);
    rearArchShape.quadraticCurveTo(-0.68, 0.92, -1.24, 0.96);
    rearArchShape.quadraticCurveTo(-1.8, 0.92, -1.86, 0.26);
    rearArchShape.closePath();

    const rArchGeo = new THREE.ExtrudeGeometry(rearArchShape, {
      depth: 0.14,
      bevelEnabled: true,
      bevelThickness: 0.055,
      bevelSize: 0.03,
      bevelSegments: 3,
      curveSegments: 14,
    });
    rArchGeo.rotateY(-Math.PI / 2);
    rArchGeo.computeVertexNormals();
    const rArch = new THREE.Mesh(rArchGeo, paintMaterial);
    rArch.position.set(side > 0 ? 1.03 : -0.89, 0, 0);
    rArch.castShadow = true;
    rArch.receiveShadow = true;
    bodyGroup.add(rArch);

    // Front flared fender arch
    const frontArchShape = new THREE.Shape();
    frontArchShape.moveTo(0.76, 0.22);
    frontArchShape.quadraticCurveTo(0.78, 0.7, 1.26, 0.7);
    frontArchShape.quadraticCurveTo(1.74, 0.7, 1.76, 0.22);
    frontArchShape.lineTo(1.88, 0.24);
    frontArchShape.quadraticCurveTo(1.82, 0.84, 1.26, 0.89);
    frontArchShape.quadraticCurveTo(0.7, 0.84, 0.64, 0.24);
    frontArchShape.closePath();

    const fArchGeo = new THREE.ExtrudeGeometry(frontArchShape, {
      depth: 0.11,
      bevelEnabled: true,
      bevelThickness: 0.05,
      bevelSize: 0.03,
      bevelSegments: 3,
      curveSegments: 14,
    });
    fArchGeo.rotateY(-Math.PI / 2);
    fArchGeo.computeVertexNormals();
    const fArch = new THREE.Mesh(fArchGeo, paintMaterial);
    fArch.position.set(side > 0 ? 1.0 : -0.89, 0, 0);
    fArch.castShadow = true;
    fArch.receiveShadow = true;
    bodyGroup.add(fArch);

    // Raised bulbous headlight fender tunnel (signature 911 crest!)
    const crestGeo = new THREE.CylinderGeometry(0.18, 0.22, 0.82, 16);
    crestGeo.rotateX(Math.PI / 2);
    crestGeo.scale(1.0, 0.68, 1.0);
    const crest = new THREE.Mesh(crestGeo, paintMaterial);
    crest.position.set(side * 0.68, 0.77, 1.52);
    crest.rotation.x = 0.22;
    crest.castShadow = true;
    bodyGroup.add(crest);
  }

  // Dark wheel well inner liners so you never see through the car
  for (const [wx, wz] of [[-0.84, 1.26], [0.84, 1.26], [-0.86, -1.24], [0.86, -1.24]]) {
    const well = new THREE.Mesh(
      new THREE.CylinderGeometry(0.39, 0.39, 0.34, 16).rotateZ(Math.PI / 2),
      matteBlackMat
    );
    well.position.set(wx, 0.38, wz);
    bodyGroup.add(well);
  }

  // ==========================================================
  // 3. SIGNATURE SINGLE BLACK CENTER RACING STRIPE
  // ==========================================================
  const hoodStripe = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.016, 1.32), stripeMat);
  hoodStripe.position.set(0, 0.76, 1.44);
  hoodStripe.rotation.x = 0.23;
  bodyGroup.add(hoodStripe);

  const roofStripe = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.018, 0.98), stripeMat);
  roofStripe.position.set(0, 1.325, -0.34);
  roofStripe.rotation.x = -0.05;
  bodyGroup.add(roofStripe);

  const deckStripe = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.016, 0.74), stripeMat);
  deckStripe.position.set(0, 1.14, -1.24);
  deckStripe.rotation.x = -0.34;
  bodyGroup.add(deckStripe);

  // Subtle roof quick-pin dots on roof edge
  for (const sx of [-0.24, 0.24]) {
    for (const sz of [-0.08, -0.58]) {
      const rivet = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.014, 8), satinBlackMat);
      rivet.position.set(sx, 1.325, sz);
      bodyGroup.add(rivet);
    }
  }

  // ==========================================================
  // 4. HOOD DUAL CARBON EXTRACTOR VENTS (GT3 Nostrils!)
  // ==========================================================
  for (const side of [-1, 1]) {
    const ventBezel = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.025, 0.34), carbonMat);
    ventBezel.position.set(side * 0.26, 0.74, 1.66);
    ventBezel.rotation.x = 0.26;
    ventBezel.rotation.y = side * -0.14;
    bodyGroup.add(ventBezel);

    // Recessed vent dark pocket + angled louver
    const ventHole = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.028, 0.24), matteBlackMat);
    ventHole.position.set(side * 0.26, 0.742, 1.66);
    ventHole.rotation.x = 0.26;
    ventHole.rotation.y = side * -0.14;
    bodyGroup.add(ventHole);

    // Side bonnet aero latch/vent tab
    const tab = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.018, 0.08), satinBlackMat);
    tab.position.set(side * 0.42, 0.75, 1.56);
    tab.rotation.x = 0.24;
    bodyGroup.add(tab);
  }
  // Upper hood recessed duct behind stripe
  const upperHoodDuct = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.022, 0.24), matteBlackMat);
  upperHoodDuct.position.set(0, 0.855, 1.18);
  upperHoodDuct.rotation.x = 0.16;
  bodyGroup.add(upperHoodDuct);

  // ==========================================================
  // 5. FRONT FASCIA, SPLITTER, DRL STRIPS, TOW STRAP & HEADLIGHTS
  // ==========================================================
  const centerIntake = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.26, 0.14), matteBlackMat);
  centerIntake.position.set(0, 0.34, 2.18);
  bodyGroup.add(centerIntake);

  const chinSplitter = new THREE.Mesh(new THREE.BoxGeometry(1.94, 0.045, 0.34), carbonMat);
  chinSplitter.position.set(0, 0.18, 2.18);
  chinSplitter.castShadow = true;
  bodyGroup.add(chinSplitter);

  const orangeLowerLip = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.03, 0.12), paintMaterial);
  orangeLowerLip.position.set(0, 0.21, 2.24);
  bodyGroup.add(orangeLowerLip);

  // Red motorsport front tow strap poking out left bumper!
  const towStrap = new THREE.Mesh(new THREE.TorusGeometry(0.045, 0.012, 6, 12), towRedMat);
  towStrap.rotation.x = Math.PI / 2;
  towStrap.rotation.z = 0.22;
  towStrap.position.set(-0.56, 0.45, 2.28);
  bodyGroup.add(towStrap);

  // Vertical intake strakes + DRL LED bars + iconic oval tilted headlights
  for (const side of [-1, 1]) {
    const cornerIntake = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.24, 0.12), matteBlackMat);
    cornerIntake.position.set(side * 0.72, 0.33, 2.16);
    cornerIntake.rotation.y = side * -0.18;
    const strake = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.24, 0.14), satinBlackMat);
    strake.position.set(side * 0.56, 0.33, 2.2);
    // Crisp horizontal white LED DRL strip
    const drl = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.032, 0.05), drlMat);
    drl.position.set(side * 0.68, 0.48, 2.18);
    drl.rotation.y = side * -0.22;
    bodyGroup.add(cornerIntake, strake, drl);

    // Signature tilted oval GT3 frog-eye headlight!
    const hlGroup = new THREE.Group();
    hlGroup.position.set(side * 0.69, 0.69, 1.84);
    hlGroup.rotation.x = -0.58;
    hlGroup.rotation.y = side * 0.26;
    hlGroup.rotation.z = side * -0.16;

    const hlHousing = new THREE.Mesh(
      new THREE.CylinderGeometry(0.145, 0.155, 0.08, 20).scale(0.84, 1, 1.24),
      satinBlackMat
    );
    hlHousing.rotation.x = Math.PI / 2;
    hlGroup.add(hlHousing);

    // Main center projector
    const proj = new THREE.Mesh(new THREE.CircleGeometry(0.048, 16), headlightMat);
    proj.position.set(0, 0.025, 0.046);
    hlGroup.add(proj);

    // 4-point signature motorsport LED matrix dots
    for (const [dx, dy] of [[-0.06, 0.06], [0.06, 0.06], [-0.055, -0.055], [0.055, -0.055]]) {
      const dot = new THREE.Mesh(new THREE.CircleGeometry(0.017, 10), drlMat);
      dot.position.set(dx, dy, 0.047);
      hlGroup.add(dot);
    }

    // Clear polycarbonate outer headlight lens
    const hlLens = new THREE.Mesh(
      new THREE.SphereGeometry(0.145, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.48).scale(0.84, 0.34, 1.24),
      glassMat
    );
    hlLens.rotation.x = Math.PI / 2;
    hlLens.position.z = 0.018;
    hlGroup.add(hlLens);

    bodyGroup.add(hlGroup);
  }

  // ==========================================================
  // 6. WINDSHIELD, SUN VISOR, WIPER, SIDE WINDOWS & VENTS
  // ==========================================================
  const wsGlass = new THREE.Mesh(new THREE.PlaneGeometry(1.26, 0.66), glassMat);
  wsGlass.position.set(0, 1.07, 0.56);
  wsGlass.rotation.x = -0.92;
  bodyGroup.add(wsGlass);

  // Iconic wide black motorsport windshield sun-strip banner!
  const sunBanner = new THREE.Mesh(new THREE.PlaneGeometry(1.26, 0.16), matteBlackMat);
  sunBanner.position.set(0, 1.21, 0.38);
  sunBanner.rotation.x = -0.92;
  bodyGroup.add(sunBanner);

  // Single center-parked GT3 race windshield wiper!
  const wiper = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.52, 0.024), satinBlackMat);
  wiper.position.set(0.04, 1.05, 0.61);
  wiper.rotation.x = -0.92;
  wiper.rotation.z = -0.26;
  bodyGroup.add(wiper);

  // Rear fastback glass window
  const rGlass = new THREE.Mesh(new THREE.PlaneGeometry(1.18, 0.62), glassMat);
  rGlass.position.set(0, 1.15, -1.06);
  rGlass.rotation.y = Math.PI;
  rGlass.rotation.x = 1.06;
  bodyGroup.add(rGlass);

  // Side skirts, door handles, aero mirrors, quarter intake scoops, & louvered C-pillar vents
  for (const side of [-1, 1]) {
    // Satin-black side skirt aero blade
    const skirt = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.06, 1.62), carbonMat);
    skirt.position.set(side * 0.9, 0.21, 0.02);
    bodyGroup.add(skirt);

    // Side door glass (clear tinted so the roll cage shows!)
    const sGlass = new THREE.Mesh(new THREE.PlaneGeometry(0.96, 0.34), glassMat);
    sGlass.position.set(side * 0.74, 1.07, -0.06);
    sGlass.rotation.y = side > 0 ? Math.PI / 2 : -Math.PI / 2;
    sGlass.rotation.x = side * 0.22;
    bodyGroup.add(sGlass);

    // Gloss black door mirror on sleek blade stalk
    const mStalk = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.032, 0.055), satinBlackMat);
    mStalk.position.set(side * 0.85, 0.92, 0.36);
    mStalk.rotation.z = side * 0.25;
    const mCap = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.085, 0.11), satinBlackMat);
    mCap.position.set(side * 0.95, 0.96, 0.34);
    bodyGroup.add(mStalk, mCap);

    // Flush body-colored door handle
    const handle = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.035, 0.17), paintMaterial);
    handle.position.set(side * 0.935, 0.77, -0.34);
    const handlePocket = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.048, 0.19), matteBlackMat);
    handlePocket.position.set(side * 0.924, 0.77, -0.34);
    bodyGroup.add(handlePocket, handle);

    // Sculpted triangular black rear-quarter side intake scoop!
    const scoopOuter = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.29, 0.22), satinBlackMat);
    scoopOuter.position.set(side * 0.94, 0.76, -0.78);
    scoopOuter.rotation.x = 0.24;
    scoopOuter.rotation.y = side * 0.14;
    const scoopCore = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.24, 0.16), matteBlackMat);
    scoopCore.position.set(side * 0.96, 0.76, -0.77);
    scoopCore.rotation.x = 0.24;
    bodyGroup.add(scoopOuter, scoopCore);

    // Iconic black louvered rear-quarter C-pillar intake plate (6 angled slats!)
    const qPlate = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.25, 0.56), matteBlackMat);
    qPlate.position.set(side * 0.76, 1.07, -0.84);
    qPlate.rotation.z = side * -0.18;
    qPlate.rotation.x = 0.16;
    bodyGroup.add(qPlate);

    for (let i = 0; i < 6; i++) {
      const slat = new THREE.Mesh(new THREE.BoxGeometry(0.068, 0.16 - i * 0.014, 0.022), paintMaterial);
      slat.position.set(side * 0.765, 1.07 - i * 0.01, -0.66 - i * 0.068);
      slat.rotation.x = 0.34;
      slat.rotation.z = side * -0.18;
      bodyGroup.add(slat);
    }
    // Small circular latch/fuel pin forward of louvered quarter plate
    const qPin = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.04, 10).rotateZ(Math.PI / 2), satinBlackMat);
    qPin.position.set(side * 0.79, 1.04, -0.52);
    bodyGroup.add(qPin);
  }

  // ==========================================================
  // 7. MASSIVE SWAN-NECK GT3 REAR WING
  // ==========================================================
  for (const side of [-1, 1]) {
    // Angled curved swan-neck upright rising from rear decklid and arching OVER the wing!
    const neckShape = new THREE.Shape();
    neckShape.moveTo(-1.72, 0.96);
    neckShape.lineTo(-1.88, 0.96);
    neckShape.lineTo(-2.14, 1.38);
    neckShape.quadraticCurveTo(-2.16, 1.47, -2.02, 1.47);
    neckShape.lineTo(-1.92, 1.43);
    neckShape.lineTo(-1.72, 0.96);
    neckShape.closePath();

    const neckGeo = new THREE.ExtrudeGeometry(neckShape, {
      depth: 0.055,
      bevelEnabled: true,
      bevelThickness: 0.012,
      bevelSize: 0.01,
      bevelSegments: 2,
    });
    neckGeo.translate(0, 0, -0.0275);
    neckGeo.rotateY(-Math.PI / 2);
    neckGeo.computeVertexNormals();
    const neck = new THREE.Mesh(neckGeo, satinBlackMat);
    neck.position.set(side * 0.44, 0, 0);
    neck.castShadow = true;
    bodyGroup.add(neck);
  }

  // Wide sweeping carbon-black airfoil wing blade
  const wingGeo = new THREE.BoxGeometry(2.04, 0.055, 0.36);
  const wing = new THREE.Mesh(wingGeo, carbonMat);
  wing.position.set(0, 1.4, -2.18);
  wing.rotation.x = 0.14;
  wing.castShadow = true;
  wing.receiveShadow = true;
  bodyGroup.add(wing);

  // Wing aggressive swept angular endplates
  for (const side of [-1, 1]) {
    const epShape = new THREE.Shape();
    epShape.moveTo(-2.42, 1.29);
    epShape.lineTo(-1.96, 1.33);
    epShape.lineTo(-1.92, 1.47);
    epShape.lineTo(-2.38, 1.48);
    epShape.closePath();
    const epGeo = new THREE.ExtrudeGeometry(epShape, {
      depth: 0.028,
      bevelEnabled: true,
      bevelThickness: 0.008,
      bevelSize: 0.008,
      bevelSegments: 2,
    });
    epGeo.translate(0, 0, -0.014);
    epGeo.rotateY(-Math.PI / 2);
    epGeo.computeVertexNormals();
    const ep = new THREE.Mesh(epGeo, carbonMat);
    ep.position.set(side * 1.03, 0, 0);
    ep.castShadow = true;
    bodyGroup.add(ep);
  }

  // ==========================================================
  // 8. FULL-WIDTH LED TAILLIGHT BAR, DIFFUSER & EXHAUSTS
  // ==========================================================
  const tailPanel = new THREE.Mesh(new THREE.BoxGeometry(1.78, 0.13, 0.08), satinBlackMat);
  tailPanel.position.set(0, 0.78, -2.23);
  bodyGroup.add(tailPanel);

  const tailBar = new THREE.Mesh(new THREE.BoxGeometry(1.68, 0.044, 0.05), brakeMaterial);
  tailBar.position.set(0, 0.78, -2.265);
  bodyGroup.add(tailBar);

  for (const side of [-1, 1]) {
    const cornerTail = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.075, 0.12), brakeMaterial);
    cornerTail.position.set(side * 0.78, 0.78, -2.2);
    cornerTail.rotation.y = side * 0.25;
    bodyGroup.add(cornerTail);
  }

  // Rear diffuser + vertical aero fins
  const diffuser = new THREE.Mesh(new THREE.BoxGeometry(1.86, 0.28, 0.24), carbonMat);
  diffuser.position.set(0, 0.3, -2.14);
  bodyGroup.add(diffuser);
  for (const fx of [-0.66, -0.34, 0.34, 0.66]) {
    const fin = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.22, 0.28), satinBlackMat);
    fin.position.set(fx, 0.27, -2.18);
    bodyGroup.add(fin);
  }

  // Dual center-exit motorsport exhausts
  for (const ex of [-0.14, 0.14]) {
    const pipe = new THREE.Mesh(
      new THREE.CylinderGeometry(0.058, 0.062, 0.24, 14).rotateX(Math.PI / 2),
      chromeMat
    );
    pipe.position.set(ex, 0.29, -2.25);
    const inner = new THREE.Mesh(
      new THREE.CylinderGeometry(0.046, 0.046, 0.08, 12).rotateX(Math.PI / 2),
      matteBlackMat
    );
    inner.position.set(ex, 0.29, -2.35);
    bodyGroup.add(pipe, inner);
  }

  // ==========================================================
  // 9. VISIBLE RACE INTERIOR: SILVER ROLL CAGE, BUCKETS & DASH
  // ==========================================================
  // Silver roll cage main hoop
  const mainHoop = new THREE.Mesh(
    new THREE.TorusGeometry(0.5, 0.025, 8, 18, Math.PI),
    cageMat
  );
  mainHoop.position.set(0, 0.72, -0.44);
  mainHoop.scale.set(1.06, 1.0, 1.0);
  bodyGroup.add(mainHoop);

  // Diagonal & rear cage braces visible through side windows!
  for (const side of [-1, 1]) {
    const rearBrace = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.82, 8), cageMat);
    rearBrace.position.set(side * 0.42, 0.94, -0.82);
    rearBrace.rotation.x = 1.08;
    bodyGroup.add(rearBrace);
  }
  const crossBrace = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 1.04, 8).rotateZ(Math.PI / 2), cageMat);
  crossBrace.position.set(0, 0.88, -0.45);
  bodyGroup.add(crossBrace);

  // Carbon bucket race seats
  for (const sx of [-0.34, 0.34]) {
    const seatBack = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.54, 0.09), matteBlackMat);
    seatBack.position.set(sx, 0.84, -0.14);
    seatBack.rotation.x = -0.18;
    const headrest = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.18, 0.12), matteBlackMat);
    headrest.position.set(sx, 1.12, -0.2);
    const bolsterL = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.32, 0.14), satinBlackMat);
    bolsterL.position.set(sx - 0.18, 0.82, -0.09);
    const bolsterR = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.32, 0.14), satinBlackMat);
    bolsterR.position.set(sx + 0.18, 0.82, -0.09);
    bodyGroup.add(seatBack, headrest, bolsterL, bolsterR);
  }

  // Dashboard + illuminated digital cluster + shift LED bar
  const dash = new THREE.Mesh(new THREE.BoxGeometry(1.24, 0.22, 0.34), matteBlackMat);
  dash.position.set(0, 0.88, 0.48);
  const dashScreen = new THREE.Mesh(new THREE.PlaneGeometry(0.32, 0.12), dashScreenMat);
  dashScreen.position.set(-0.34, 0.94, 0.31);
  dashScreen.rotation.y = Math.PI;
  const shiftLed = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.018, 0.018), shiftLedMat);
  shiftLed.position.set(-0.34, 1.0, 0.31);
  bodyGroup.add(dash, dashScreen, shiftLed);

  const steeringWheel = new THREE.Group();
  steeringWheel.name = 'steering_wheel';
  steeringWheel.position.set(-0.34, 0.92, 0.24);
  steeringWheel.add(new THREE.Mesh(new THREE.TorusGeometry(0.13, 0.018, 8, 18), satinBlackMat));
  const swMarker = new THREE.Mesh(new THREE.BoxGeometry(0.025, 0.036, 0.03), paintMaterial);
  swMarker.position.set(0, 0.13, 0);
  steeringWheel.add(swMarker);
  bodyGroup.add(steeringWheel);

  // ==========================================================
  // 10. HEADLIGHT BEAMS & DUAL CENTER NITRO FLAMES
  // ==========================================================
  const headlightBeams: THREE.Mesh[] = [];
  for (const bx of [-0.66, 0.66]) {
    const beam = new THREE.Mesh(new THREE.PlaneGeometry(1.18, 8.2), beamMat);
    beam.rotation.x = -Math.PI / 2;
    beam.position.set(bx, 0.22, 2.2 + 3.9);
    bodyGroup.add(beam);
    headlightBeams.push(beam);
  }

  const nitroFlames: THREE.Mesh[] = [];
  const nitroCores: THREE.Mesh[] = [];
  const outerMat = new THREE.MeshBasicMaterial({
    color: 0x38bdf8,
    transparent: true,
    opacity: 0.88,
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
  const outerGeo = new THREE.ConeGeometry(0.1, 1.18, 10);
  outerGeo.rotateX(-Math.PI / 2);
  outerGeo.translate(0, 0, -0.58);
  const coreGeo = new THREE.ConeGeometry(0.052, 0.72, 8);
  coreGeo.rotateX(-Math.PI / 2);
  coreGeo.translate(0, 0, -0.34);

  for (const ex of [-0.14, 0.14]) {
    const f = new THREE.Mesh(outerGeo, outerMat);
    f.position.set(ex, 0.29, -2.36);
    f.visible = false;
    const c = new THREE.Mesh(coreGeo, coreMat);
    c.position.set(ex, 0.29, -2.36);
    c.visible = false;
    bodyGroup.add(f, c);
    nitroFlames.push(f);
    nitroCores.push(c);
  }

  // ==========================================================
  // 11. FORGED 10-SPOKE Y-SPLIT CENTER-LOCK RACING WHEELS
  // ==========================================================
  const wheelPivots: THREE.Group[] = [];
  const wheelMeshes: THREE.Group[] = [];

  const frontR = 0.35;
  const rearR = 0.365;
  const frontW = 0.28;
  const rearW = 0.33;
  const frontTireGeo = makeTireGeo(frontR, frontW);
  const rearTireGeo = makeTireGeo(rearR, rearW);

  const wheelSpecs = [
    { label: 'FL', x: -0.85, y: frontR, z: 1.26, r: frontR, w: frontW, steer: true, geo: frontTireGeo },
    { label: 'FR', x: 0.85, y: frontR, z: 1.26, r: frontR, w: frontW, steer: true, geo: frontTireGeo },
    { label: 'RL', x: -0.88, y: rearR, z: -1.24, r: rearR, w: rearW, steer: false, geo: rearTireGeo },
    { label: 'RR', x: 0.88, y: rearR, z: -1.24, r: rearR, w: rearW, steer: false, geo: rearTireGeo },
  ];

  for (const ws of wheelSpecs) {
    const out = ws.x < 0 ? -1 : 1;
    const pivot = new THREE.Group();
    pivot.name = `wheel_pivot_${ws.label}`;
    pivot.position.set(ws.x, ws.y, ws.z);

    const spin = new THREE.Group();
    spin.name = `wheel_${ws.label}`;
    const tire = new THREE.Mesh(ws.geo, tireMat);
    tire.castShadow = true;
    tire.receiveShadow = true;
    spin.add(tire);

    const rimR = ws.r * 0.7;
    const barrel = new THREE.Mesh(
      new THREE.CylinderGeometry(rimR, rimR, ws.w * 0.88, 22, 1, true).rotateZ(Math.PI / 2),
      rimMat
    );
    const outerLip = new THREE.Mesh(
      new THREE.TorusGeometry(rimR, 0.015, 6, 26).rotateY(Math.PI / 2),
      rimMat
    );
    outerLip.position.x = out * ws.w * 0.42;
    spin.add(barrel, outerLip);

    // 5 pairs of Y-split racing spokes (10 sleek concave spokes!)
    const spokeGeo = new THREE.BoxGeometry(0.036, rimR * 0.92, 0.022);
    for (let i = 0; i < 5; i++) {
      const baseA = (i / 5) * Math.PI * 2;
      for (const offset of [-0.14, 0.14]) {
        const a = baseA + offset;
        const sp = new THREE.Mesh(spokeGeo, rimMat);
        sp.position.set(
          out * ws.w * 0.25,
          Math.cos(baseA + offset * 0.65) * rimR * 0.47,
          Math.sin(baseA + offset * 0.65) * rimR * 0.47
        );
        sp.rotation.x = -a;
        sp.rotation.z = out * -0.1; // subtle concave dish!
        spin.add(sp);
      }
    }

    // Center-lock motorsport hub & red lock nut
    const hub = new THREE.Mesh(
      new THREE.CylinderGeometry(rimR * 0.24, rimR * 0.26, ws.w * 0.66, 12).rotateZ(Math.PI / 2),
      rimMat
    );
    const lockNut = new THREE.Mesh(
      new THREE.CylinderGeometry(rimR * 0.12, rimR * 0.12, 0.08, 6).rotateZ(Math.PI / 2),
      satinBlackMat
    );
    lockNut.position.x = out * ws.w * 0.34;
    spin.add(hub, lockNut);

    // Cross-drilled brake rotor inside wheel
    const rotor = new THREE.Mesh(
      new THREE.CylinderGeometry(rimR * 0.72, rimR * 0.72, 0.038, 18).rotateZ(Math.PI / 2),
      rotorMat
    );
    rotor.position.x = out * -0.02;
    spin.add(rotor);

    // Fixed 6-piston brake caliper (does not spin with wheel!)
    const caliper = new THREE.Mesh(new THREE.BoxGeometry(0.11, ws.r * 0.42, ws.r * 0.24), caliperMat);
    caliper.name = `caliper_${ws.label}`;
    caliper.position.set(out * -0.01, 0.05, -ws.r * 0.36);

    pivot.add(spin, caliper);
    root.add(pivot);
    wheelMeshes.push(spin);
    if (ws.steer) wheelPivots.push(pivot);
  }

  // Contact shadow grounding plane
  const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(car.width * 1.48, car.length * 1.24),
    new THREE.MeshBasicMaterial({
      map: contactShadowTex,
      transparent: true,
      opacity: 0.62,
      depthWrite: false,
    })
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.028;
  shadow.name = 'contact_shadow';
  root.add(shadow);

  root.userData = {
    gltfExportable: true,
    rapierCollider: {
      type: 'cuboid',
      halfExtents: [car.width / 2, car.height / 2, car.length / 2],
      mass: car.stats.mass,
      wheelRadius: frontR,
      wheelbase: 2.5,
      trackWidth: 1.81,
    },
  };

  let brakeActive = false;
  let envDark = 1.0;

  return {
    root,
    bodyGroup,
    paintMaterial,
    headlightMaterial: headlightMat,
    brakeMaterial,
    headlightBeams,
    wheelPivots,
    wheelMeshes,
    nitroFlames,
    nitroCores,
    steeringWheel,
    setPaintColor: (hex: string) => paintMaterial.color.set(hex),
    setRimColor: (hex: string) => rimMat.color.set(hex),
    setCaliperColor: (hex: string) => caliperMat.color.set(hex),
    setBraking: (active: boolean) => {
      brakeActive = active;
      brakeMaterial.emissiveIntensity = active ? 4.8 : 1.2 + envDark * 1.05;
    },
    setNitroVisual: (active: boolean, time: number) => {
      for (let i = 0; i < nitroFlames.length; i++) {
        nitroFlames[i].visible = active;
        nitroCores[i].visible = active;
        if (active) {
          const p = 0.88 + Math.sin(time * 62 + i * 2.4) * 0.32;
          nitroFlames[i].scale.set(0.95, 0.95, p);
          nitroCores[i].scale.set(0.95, 0.95, p * 0.9);
        }
      }
    },
    setLighting: (nightFactor: number, tunnelFactor: number) => {
      envDark = Math.max(nightFactor, tunnelFactor);
      headlightMat.emissiveIntensity = 1.7 + envDark * 2.9;
      drlMat.emissiveIntensity = 1.6 + envDark * 1.6;
      beamMat.opacity = 0.05 + envDark * 0.26;
      for (const b of headlightBeams) b.visible = envDark > 0.14;
      if (!brakeActive) brakeMaterial.emissiveIntensity = 1.2 + envDark * 1.05;
    },
    setDashboard: (rpmRatio: number, nitroActive: boolean, nightFactor: number) => {
      dashScreenMat.emissiveIntensity = 1.05 + nightFactor * 0.55 + (nitroActive ? 0.4 : 0);
      shiftLedMat.emissive.setHex(rpmRatio > 0.86 ? 0xff2a2a : 0xf97316);
      shiftLedMat.emissiveIntensity = rpmRatio > 0.86 ? 3.0 : 0.9 + rpmRatio * 0.9;
    },
    setDirtLevel: (level: number) => {
      dirtUniforms.uDirtLevel.value = THREE.MathUtils.clamp(level, 0, 1);
    },
    dispose: () => {
      textures.forEach((t) => t.dispose());
      const geos = new Set<THREE.BufferGeometry>();
      const mats = new Set<THREE.Material>();
      root.traverse((obj) => {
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
