import * as THREE from 'three';
import { CarDefinition } from './types';
import { VehiclePbrSet } from './textures';
import type { CarRig } from './carBuilder';

function createSuvDashTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 96;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#090b10';
  ctx.fillRect(0, 0, c.width, c.height);
  ctx.strokeStyle = '#334155';
  ctx.lineWidth = 4;
  ctx.strokeRect(4, 4, c.width - 8, c.height - 8);

  const drawDial = (cx: number, cy: number, r: number, color: string, endAng: number) => {
    ctx.strokeStyle = '#1e293b';
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.arc(cx, cy, r, Math.PI * 0.78, Math.PI * 2.22);
    ctx.stroke();
    ctx.strokeStyle = color;
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.arc(cx, cy, r, Math.PI * 0.78, endAng);
    ctx.stroke();
  };

  drawDial(64, 54, 28, '#f59e0b', Math.PI * 1.9);
  drawDial(192, 54, 28, '#ef4444', Math.PI * 2.02);

  ctx.fillStyle = '#141923';
  ctx.fillRect(102, 22, 52, 52);
  ctx.strokeStyle = '#f59e0b';
  ctx.lineWidth = 2;
  ctx.strokeRect(102, 22, 52, 52);
  ctx.fillStyle = '#fef3c7';
  ctx.font = 'bold 16px monospace';
  ctx.textAlign = 'center';
  ctx.fillText('4x4', 128, 44);
  ctx.fillStyle = '#f59e0b';
  ctx.font = 'bold 12px monospace';
  ctx.fillText('AWD', 128, 63);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function createSuvBeamTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  const g = ctx.createLinearGradient(0, 128, 0, 0);
  g.addColorStop(0, 'rgba(255, 248, 225, 0.52)');
  g.addColorStop(0.28, 'rgba(240, 232, 205, 0.22)');
  g.addColorStop(1, 'rgba(220, 220, 210, 0.0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 128);

  const mask = ctx.createLinearGradient(0, 0, 64, 0);
  mask.addColorStop(0, 'rgba(0,0,0,0.88)');
  mask.addColorStop(0.22, 'rgba(0,0,0,0)');
  mask.addColorStop(0.78, 'rgba(0,0,0,0)');
  mask.addColorStop(1, 'rgba(0,0,0,0.88)');
  ctx.globalCompositeOperation = 'destination-out';
  ctx.fillStyle = mask;
  ctx.fillRect(0, 0, 64, 128);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function createOffroadRotorTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  const grad = ctx.createRadialGradient(64, 64, 14, 64, 64, 60);
  grad.addColorStop(0, '#1e2430');
  grad.addColorStop(0.36, '#334155');
  grad.addColorStop(0.4, '#94a3b8');
  grad.addColorStop(0.84, '#cbd5e1');
  grad.addColorStop(1, '#334155');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);
  ctx.strokeStyle = 'rgba(15,23,42,0.3)';
  ctx.lineWidth = 2;
  for (let r = 30; r < 54; r += 6) {
    ctx.beginPath();
    ctx.arc(64, 64, r, 0, Math.PI * 2);
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function createPlateTexture(text: string): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 40;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#111827';
  ctx.fillRect(0, 0, 128, 40);
  ctx.strokeStyle = '#cbd5e1';
  ctx.lineWidth = 3;
  ctx.strokeRect(3, 3, 122, 34);
  ctx.fillStyle = '#f8fafc';
  ctx.font = 'bold 18px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, 64, 21);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Chunky deep-sidewall all-terrain tire profile via LatheGeometry.
 */
function createOffroadTireGeometry(radius: number, width: number): THREE.BufferGeometry {
  const hw = width / 2;
  const rimR = radius * 0.54;
  const shoulderR = radius * 0.96;
  const pts: THREE.Vector2[] = [
    new THREE.Vector2(rimR, -hw * 0.72),
    new THREE.Vector2(rimR + 0.04, -hw * 0.96),
    new THREE.Vector2(radius * 0.76, -hw * 1.04),
    new THREE.Vector2(shoulderR, -hw * 0.94),
    new THREE.Vector2(radius, -hw * 0.74),
    new THREE.Vector2(radius, -hw * 0.28),
    new THREE.Vector2(radius * 0.985, 0),
    new THREE.Vector2(radius, hw * 0.28),
    new THREE.Vector2(radius, hw * 0.74),
    new THREE.Vector2(shoulderR, hw * 0.94),
    new THREE.Vector2(radius * 0.76, hw * 1.04),
    new THREE.Vector2(rimR + 0.04, hw * 0.96),
    new THREE.Vector2(rimR, hw * 0.72),
  ];
  const geo = new THREE.LatheGeometry(pts, 28);
  geo.rotateZ(Math.PI / 2);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds the 3D side profile of a boxy 1990s 5-door lifted SUV with sculpted hood,
 * angled A-pillar, flat roof, vertical tailgate, and generous wheel arch cutouts.
 */
function createSuvLowerBodyShape(): THREE.Shape {
  // X = +Z forward, Y = height above ground
  const s = new THREE.Shape();
  s.moveTo(-2.14, 0.58);
  // Rear arch cutout
  s.lineTo(-1.88, 0.58);
  s.lineTo(-1.74, 0.98);
  s.lineTo(-0.96, 0.98);
  s.lineTo(-0.82, 0.58);
  // Rocker panel between wheels
  s.lineTo(0.88, 0.58);
  // Front arch cutout
  s.lineTo(1.02, 0.98);
  s.lineTo(1.86, 0.98);
  s.lineTo(1.98, 0.62);
  // Front nose vertical face
  s.lineTo(2.14, 0.66);
  s.lineTo(2.18, 1.08);
  // Subtle rounded hood nose edge
  s.quadraticCurveTo(2.16, 1.18, 2.02, 1.21);
  // Flat classic 4x4 hood rising subtly toward cowl
  s.lineTo(0.88, 1.28);
  // Beltline all the way back to tailgate
  s.lineTo(-2.06, 1.29);
  // Vertical rear tailgate edge
  s.lineTo(-2.18, 1.25);
  s.lineTo(-2.19, 0.66);
  s.closePath();
  return s;
}

export function buildSuvRig(
  car: CarDefinition,
  overrideColor: string | undefined,
  contactShadowTex: THREE.Texture,
  pbr?: VehiclePbrSet
): CarRig {
  const root = new THREE.Group();
  root.name = `suv_${car.id}`;
  const wheelRadius = 0.44;
  const wheelWidth = 0.34;
  const frontZ = 1.44;
  const rearZ = -1.35;
  const trackHalf = 0.88;
  const bodyW = 1.82;
  const halfBW = bodyW / 2;

  root.userData = {
    gltfExportable: true,
    rapierCollider: {
      type: 'cuboid',
      halfExtents: [car.width / 2, car.height / 2, car.length / 2],
      mass: car.stats.mass,
      wheelRadius,
      wheelbase: frontZ - rearZ,
      trackWidth: trackHalf * 2,
    },
  };

  const bodyGroup = new THREE.Group();
  bodyGroup.name = 'body_group';
  root.add(bodyGroup);

  // Dynamic dirt / mud shader uniform
  const dirtUniforms = {
    uDirtLevel: { value: 0.08 },
    uDirtColor: { value: new THREE.Color(0x5a432d) },
    uDirtMask: { value: pbr?.dirtMaskMap ?? null },
  };

  // 1. Glossy Metallic Clearcoat Crimson Paint (customizable!)
  const paintMaterial = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(overrideColor ?? car.defaultColor),
    metalness: 0.72,
    roughness: 0.22,
    clearcoat: 1.0,
    clearcoatRoughness: 0.06,
    clearcoatNormalMap: pbr?.flakeNormalMap ?? null,
    clearcoatNormalScale: new THREE.Vector2(0.07, 0.07),
    envMapIntensity: 1.5,
  });

  if (pbr?.dirtMaskMap) {
    paintMaterial.onBeforeCompile = (shader) => {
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
          float hM = 1.0 - smoothstep(0.55, 1.25, vCarLocalPos.y);
          float rB = smoothstep(0.5, -2.1, vCarLocalPos.z) * 0.35;
          float sp = texture2D(uDirtMask, vec2(vCarLocalPos.z * 0.45, vCarLocalPos.y * 1.1)).r;
          float md = clamp(sp * (hM + rB) * uDirtLevel * 2.2, 0.0, 0.88);
          diffuseColor.rgb = mix(diffuseColor.rgb, uDirtColor, md);`
        )
        .replace(
          '#include <roughnessmap_fragment>',
          `#include <roughnessmap_fragment>
          float rH = 1.0 - smoothstep(0.55, 1.25, vCarLocalPos.y);
          float rM = texture2D(uDirtMask, vec2(vCarLocalPos.z * 0.45, vCarLocalPos.y * 1.1)).r;
          roughnessFactor = mix(roughnessFactor, 0.94, clamp(rM * rH * uDirtLevel * 2.2, 0.0, 0.88));`
        );
    };
  }

  // 2. Bright Chrome (bumpers, window trim, grille surround, fender flares, handles, light housings)
  const chromeMat = new THREE.MeshPhysicalMaterial({
    color: pbr ? 0xf8fafc : 0xe5e7eb,
    map: pbr?.brushedMetalMap ?? null,
    normalMap: pbr?.brushedMetalNormalMap ?? null,
    normalScale: new THREE.Vector2(0.12, 0.12),
    metalness: 1.0,
    roughness: 0.08,
    envMapIntensity: 1.75,
  });

  // 3. Matte-Black Powder-Coated Steel (bull bar, roof rack, rails, mirrors, mud flaps)
  const blackSteelMat = new THREE.MeshStandardMaterial({
    color: 0x15181e,
    roughness: 0.62,
    metalness: 0.45,
  });

  // 4. Heavy Dark Rubber / Mud Flaps / Fender Liners
  const rubberMat = new THREE.MeshStandardMaterial({
    color: 0x121418,
    roughness: 0.92,
    metalness: 0.04,
  });

  // 5. All-Terrain Tire Material
  const tireMat = new THREE.MeshStandardMaterial({
    color: pbr ? 0xffffff : 0x14161b,
    map: pbr?.tireMap ?? null,
    normalMap: pbr?.tireNormalMap ?? null,
    normalScale: new THREE.Vector2(1.25, 1.25),
    roughnessMap: pbr?.tireRoughnessMap ?? null,
    roughness: pbr ? 1.0 : 0.9,
    metalness: 0.03,
  });

  // 6. Deep-Dish 6-Lug Alloy/Steel Rim (customizable via setRimColor!)
  const rimMat = new THREE.MeshPhysicalMaterial({
    color: 0x3b4250,
    map: pbr?.brushedMetalMap ?? null,
    normalMap: pbr?.brushedMetalNormalMap ?? null,
    normalScale: new THREE.Vector2(0.28, 0.28),
    metalness: 0.92,
    roughness: 0.22,
    envMapIntensity: 1.6,
  });

  // 7. Brake Rotor & Customizable Caliper
  const rotorTex = createOffroadRotorTexture();
  const rotorMat = new THREE.MeshStandardMaterial({
    map: rotorTex,
    metalness: 0.86,
    roughness: 0.28,
  });
  const caliperMat = new THREE.MeshPhysicalMaterial({
    color: 0xdc2626,
    metalness: 0.42,
    roughness: 0.26,
    clearcoat: 0.85,
  });

  // 8. Red Shock Absorbers & Classic Red Cloth Seats (matching reference interior!)
  const shockRedMat = new THREE.MeshStandardMaterial({
    color: 0xdc2626,
    roughness: 0.36,
    metalness: 0.35,
  });
  const redSeatMat = new THREE.MeshStandardMaterial({
    color: 0x991b1b,
    roughness: 0.84,
    metalness: 0.04,
  });
  const darkInteriorMat = new THREE.MeshStandardMaterial({
    color: 0x16191f,
    roughness: 0.88,
    metalness: 0.08,
  });

  // 9. Clear Tinted Automotive Glass (lets red interior show clearly!)
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0x9bb2c9,
    metalness: 0.08,
    roughness: 0.04,
    ior: 1.52,
    reflectivity: 1.0,
    clearcoat: 1.0,
    clearcoatRoughness: 0.02,
    transparent: true,
    opacity: 0.38,
    depthWrite: false,
    envMapIntensity: 1.6,
    side: THREE.DoubleSide,
  });

  // 10. Emissive Lighting (Headlights, Roof Floodlights, Turn Signals, Taillights)
  const headlightMat = new THREE.MeshStandardMaterial({
    color: 0xfefce8,
    emissive: 0xfff8dc,
    emissiveIntensity: 3.0,
    roughness: 0.1,
    metalness: 0.15,
    toneMapped: false,
  });
  const rallyLightMat = new THREE.MeshStandardMaterial({
    color: 0xfefce8,
    emissive: 0xfff3c4,
    emissiveIntensity: 2.2,
    roughness: 0.08,
    metalness: 0.2,
    toneMapped: false,
  });
  const amberMat = new THREE.MeshStandardMaterial({
    color: 0xd97706,
    emissive: 0xf59e0b,
    emissiveIntensity: 1.1,
    roughness: 0.18,
    toneMapped: false,
  });
  const brakeMaterial = new THREE.MeshStandardMaterial({
    color: 0x991b1b,
    emissive: 0xff2222,
    emissiveIntensity: 1.45,
    roughness: 0.16,
    toneMapped: false,
  });

  const beamTex = createSuvBeamTexture();
  const beamMat = new THREE.MeshBasicMaterial({
    map: beamTex,
    color: 0xfff3cf,
    transparent: true,
    opacity: 0.2,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });

  // === A. LOWER BODY SHELL (EXTRUDED WITH BEVELS) ===
  const lowerShape = createSuvLowerBodyShape();
  const lowerW = bodyW - 0.14;
  const lowerGeo = new THREE.ExtrudeGeometry(lowerShape, {
    depth: lowerW,
    bevelEnabled: true,
    bevelThickness: 0.075,
    bevelSize: 0.055,
    bevelSegments: 3,
    curveSegments: 8,
  });
  lowerGeo.translate(0, 0, -lowerW / 2);
  lowerGeo.rotateY(-Math.PI / 2);
  lowerGeo.computeVertexNormals();
  const lowerBody = new THREE.Mesh(lowerGeo, paintMaterial);
  lowerBody.name = 'suv_lower_body';
  lowerBody.castShadow = true;
  lowerBody.receiveShadow = true;
  bodyGroup.add(lowerBody);

  // Sculpted raised center hood bulge
  const hoodBulge = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.06, 1.14), paintMaterial);
  hoodBulge.position.set(0, 1.255, 1.44);
  hoodBulge.rotation.x = 0.06;
  hoodBulge.castShadow = true;
  bodyGroup.add(hoodBulge);

  // Windshield cowl & wipers
  const cowl = new THREE.Mesh(new THREE.BoxGeometry(1.74, 0.05, 0.18), blackSteelMat);
  cowl.position.set(0, 1.31, 0.84);
  bodyGroup.add(cowl);
  for (const wx of [-0.36, 0.28]) {
    const wiper = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.02, 0.03), blackSteelMat);
    wiper.position.set(wx, 1.35, 0.82);
    wiper.rotation.z = 0.08;
    bodyGroup.add(wiper);
  }

  // Dark inner wheel well liners so you never see through the body
  const linerGeo = new THREE.BoxGeometry(0.32, 0.42, 0.92);
  for (const side of [-1, 1]) {
    for (const wz of [frontZ, rearZ]) {
      const liner = new THREE.Mesh(linerGeo, rubberMat);
      liner.position.set(side * (halfBW - 0.16), 0.82, wz);
      bodyGroup.add(liner);
    }
  }

  // === B. UPPER GREENHOUSE (ROOF, PILLARS, CHROME-TRIMMED WINDOWS) ===
  const roof = new THREE.Mesh(new THREE.BoxGeometry(bodyW - 0.12, 0.09, 2.52), paintMaterial);
  roof.name = 'suv_roof';
  roof.position.set(0, 1.88, -0.78);
  roof.castShadow = true;
  roof.receiveShadow = true;
  bodyGroup.add(roof);

  // Roof beveled crown
  const roofCap = new THREE.Mesh(new THREE.BoxGeometry(bodyW - 0.26, 0.04, 2.38), paintMaterial);
  roofCap.position.set(0, 1.935, -0.78);
  bodyGroup.add(roofCap);

  // Side pillars (A-pillar slanted, B & C upright, D wide tailgate pillar)
  const addPillar = (
    x: number,
    y1: number,
    z1: number,
    y2: number,
    z2: number,
    thickZ: number,
    mat: THREE.Material
  ) => {
    const dy = y2 - y1;
    const dz = z2 - z1;
    const len = Math.hypot(dy, dz);
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(0.085, len, thickZ), mat);
    mesh.position.set(x, (y1 + y2) / 2, (z1 + z2) / 2);
    mesh.rotation.x = Math.atan2(dz, dy);
    mesh.castShadow = true;
    bodyGroup.add(mesh);
  };

  for (const side of [-1, 1]) {
    const px = side * (halfBW - 0.065);
    // A-pillar (painted red)
    addPillar(px, 1.28, 0.86, 1.89, 0.44, 0.09, paintMaterial);
    // B-pillar (between front & rear door)
    addPillar(px, 1.28, -0.06, 1.88, -0.08, 0.085, paintMaterial);
    // C-pillar (between rear door & cargo window)
    addPillar(px, 1.28, -0.84, 1.88, -0.86, 0.095, paintMaterial);
    // D-pillar (wide sloped tailgate corner pillar)
    addPillar(px, 1.27, -2.08, 1.88, -1.96, 0.22, paintMaterial);

    // Chrome window beltline & upper frame moldings (signature 90s SUV look!)
    const beltTrim = new THREE.Mesh(new THREE.BoxGeometry(0.025, 0.03, 2.86), chromeMat);
    beltTrim.position.set(side * (halfBW - 0.015), 1.31, -0.58);
    bodyGroup.add(beltTrim);

    const upperTrim = new THREE.Mesh(new THREE.BoxGeometry(0.025, 0.028, 2.42), chromeMat);
    upperTrim.position.set(side * (halfBW - 0.02), 1.835, -0.78);
    bodyGroup.add(upperTrim);

    // Vertical chrome window dividers
    for (const wz of [-0.04, -0.1, -0.81, -0.89, -1.96]) {
      const vTrim = new THREE.Mesh(new THREE.BoxGeometry(0.026, 0.52, 0.025), chromeMat);
      vTrim.position.set(side * (halfBW - 0.018), 1.57, wz);
      bodyGroup.add(vTrim);
    }

    // Clear Tinted Side Windows (front door, rear door, long cargo quarter glass)
    const sideGlassGeo = new THREE.PlaneGeometry(2.68, 0.54);
    const sideGlass = new THREE.Mesh(sideGlassGeo, glassMat);
    sideGlass.position.set(side * (halfBW - 0.04), 1.58, -0.68);
    sideGlass.rotation.y = side > 0 ? Math.PI / 2 : -Math.PI / 2;
    sideGlass.renderOrder = 2;
    bodyGroup.add(sideGlass);
  }

  // Windshield (sloped clear glass with chrome gasket trim)
  const windshield = new THREE.Mesh(new THREE.PlaneGeometry(1.62, 0.96), glassMat);
  windshield.position.set(0, 1.585, 0.65);
  windshield.rotation.x = -0.92;
  windshield.renderOrder = 2;
  bodyGroup.add(windshield);

  // Rear tailgate window
  const rearGlass = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 0.54), glassMat);
  rearGlass.position.set(0, 1.58, -2.06);
  rearGlass.rotation.y = Math.PI;
  rearGlass.rotation.x = 0.14;
  rearGlass.renderOrder = 2;
  bodyGroup.add(rearGlass);

  // === C. CHROME TRIM, FENDER FLARES, ROCKER STEPS, HANDLES, MIRRORS, MUD FLAPS ===
  for (const side of [-1, 1]) {
    // Chrome lower rocker side step bar
    const stepRail = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.09, 1.72), chromeMat);
    stepRail.position.set(side * (halfBW + 0.02), 0.56, 0.03);
    stepRail.castShadow = true;
    bodyGroup.add(stepRail);

    // Chrome upper door crease stripe
    const crease = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.022, 3.9), chromeMat);
    crease.position.set(side * (halfBW + 0.008), 1.15, -0.02);
    bodyGroup.add(crease);

    // Chrome door handles (front & rear doors!)
    for (const hz of [0.1, -0.7]) {
      const handleBase = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.065, 0.15), chromeMat);
      handleBase.position.set(side * (halfBW + 0.014), 1.11, hz);
      const handleBar = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.028, 0.11), blackSteelMat);
      handleBar.position.set(side * (halfBW + 0.025), 1.11, hz);
      bodyGroup.add(handleBase, handleBar);
    }

    // Matte-black square 4x4 side mirrors
    const mirrorArm = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.06, 0.08), blackSteelMat);
    mirrorArm.position.set(side * (halfBW + 0.04), 1.32, 0.68);
    const mirrorHousing = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.18, 0.12), blackSteelMat);
    mirrorHousing.position.set(side * (halfBW + 0.16), 1.36, 0.66);
    mirrorHousing.castShadow = true;
    bodyGroup.add(mirrorArm, mirrorHousing);

    // Chrome wheel arch fender flare trim (front & rear)
    for (const wz of [frontZ, rearZ]) {
      const archTop = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.055, 0.82), chromeMat);
      archTop.position.set(side * (halfBW + 0.015), 1.0, wz);
      const archF = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.44, 0.06), chromeMat);
      archF.position.set(side * (halfBW + 0.015), 0.79, wz + 0.44);
      archF.rotation.x = -0.28;
      const archR = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.44, 0.06), chromeMat);
      archR.position.set(side * (halfBW + 0.015), 0.79, wz - 0.44);
      archR.rotation.x = 0.28;
      bodyGroup.add(archTop, archF, archR);
    }

    // Black rubber mud flaps behind rear wheels (& smaller behind front)
    const rearFlap = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.36, 0.035), rubberMat);
    rearFlap.position.set(side * (halfBW - 0.04), 0.46, rearZ - 0.5);
    const frontFlap = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.26, 0.03), rubberMat);
    frontFlap.position.set(side * (halfBW - 0.04), 0.48, frontZ - 0.5);
    bodyGroup.add(rearFlap, frontFlap);
  }

  // === D. FRONT GRILLE, HEADLIGHTS, CHROME BUMPER, BULL BAR & AUXILIARY FOG LAMPS ===
  // Recessed black grille cavity
  const grilleRecess = new THREE.Mesh(new THREE.BoxGeometry(1.06, 0.28, 0.08), blackSteelMat);
  grilleRecess.position.set(0, 0.99, 2.18);
  bodyGroup.add(grilleRecess);

  // Chrome grille surround frame + horizontal slats
  const grilleTop = new THREE.Mesh(new THREE.BoxGeometry(1.12, 0.035, 0.09), chromeMat);
  grilleTop.position.set(0, 1.125, 2.19);
  const grilleBot = new THREE.Mesh(new THREE.BoxGeometry(1.12, 0.035, 0.09), chromeMat);
  grilleBot.position.set(0, 0.855, 2.19);
  const grilleMid = new THREE.Mesh(new THREE.BoxGeometry(1.06, 0.03, 0.095), chromeMat);
  grilleMid.position.set(0, 0.99, 2.195);
  bodyGroup.add(grilleTop, grilleBot, grilleMid);

  // Rectangular glass headlights + amber corner signal lights
  const headlightBeams: THREE.Mesh[] = [];
  for (const side of [-1, 1]) {
    const hlHousing = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.21, 0.09), chromeMat);
    hlHousing.position.set(side * 0.72, 1.0, 2.175);
    const hlLens = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.16, 0.06), headlightMat);
    hlLens.position.set(side * 0.72, 1.0, 2.21);
    const cornerSignal = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.18, 0.09), amberMat);
    cornerSignal.position.set(side * 0.9, 1.0, 2.155);
    bodyGroup.add(hlHousing, hlLens, cornerSignal);

    // Volumetric headlight beam cone
    const beam = new THREE.Mesh(new THREE.PlaneGeometry(1.25, 7.6), beamMat);
    beam.rotation.x = -Math.PI / 2;
    beam.position.set(side * 0.7, 0.36, 5.9);
    bodyGroup.add(beam);
    headlightBeams.push(beam);
  }

  // Heavy Chrome Front Bumper + dark lower valance + front plate
  const frontBumper = new THREE.Mesh(new THREE.BoxGeometry(1.98, 0.24, 0.28), chromeMat);
  frontBumper.name = 'front_bumper_chrome';
  frontBumper.position.set(0, 0.67, 2.24);
  frontBumper.castShadow = true;
  bodyGroup.add(frontBumper);

  const frontValance = new THREE.Mesh(new THREE.BoxGeometry(1.88, 0.14, 0.22), blackSteelMat);
  frontValance.position.set(0, 0.52, 2.2);
  bodyGroup.add(frontValance);

  const plateTex = createPlateTexture('TRAIL 4X4');
  const plateMat = new THREE.MeshStandardMaterial({ map: plateTex, roughness: 0.4, metalness: 0.1 });
  const frontPlate = new THREE.Mesh(new THREE.PlaneGeometry(0.46, 0.14), plateMat);
  frontPlate.position.set(0, 0.67, 2.385);
  bodyGroup.add(frontPlate);

  // Tubular Matte-Black Steel Bull Bar / Brush Guard
  const bullBar = new THREE.Group();
  bullBar.name = 'bull_bar';
  const tubeGeoVert = new THREE.CylinderGeometry(0.036, 0.036, 0.66, 10);
  const crossTop = new THREE.Mesh(new THREE.CylinderGeometry(0.034, 0.034, 1.06, 10), blackSteelMat);
  crossTop.rotation.z = Math.PI / 2;
  crossTop.position.set(0, 1.18, 2.39);
  const crossMid = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 1.94, 10), blackSteelMat);
  crossMid.rotation.z = Math.PI / 2;
  crossMid.position.set(0, 0.9, 2.41);
  const crossBot = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 1.04, 10), blackSteelMat);
  crossBot.rotation.z = Math.PI / 2;
  crossBot.position.set(0, 0.46, 2.36);
  bullBar.add(crossTop, crossMid, crossBot);

  for (const side of [-1, 1]) {
    const upright = new THREE.Mesh(tubeGeoVert, blackSteelMat);
    upright.position.set(side * 0.52, 0.82, 2.4);
    upright.rotation.x = 0.08;
    const outerLoop = new THREE.Mesh(
      new THREE.CylinderGeometry(0.028, 0.028, 0.44, 10),
      blackSteelMat
    );
    outerLoop.position.set(side * 0.96, 1.0, 2.34);
    const wingTop = new THREE.Mesh(
      new THREE.CylinderGeometry(0.026, 0.026, 0.48, 8),
      blackSteelMat
    );
    wingTop.rotation.z = Math.PI / 2;
    wingTop.position.set(side * 0.74, 1.12, 2.37);
    const sideReturn = new THREE.Mesh(
      new THREE.CylinderGeometry(0.026, 0.026, 0.22, 8),
      blackSteelMat
    );
    sideReturn.rotation.x = Math.PI / 2;
    sideReturn.position.set(side * 0.96, 1.08, 2.24);
    bullBar.add(upright, outerLoop, wingTop, sideReturn);
  }

  // Two Round Chrome Auxiliary Fog Lamps inside the bull bar!
  const lampHousingGeo = new THREE.CylinderGeometry(0.115, 0.095, 0.1, 16);
  lampHousingGeo.rotateX(Math.PI / 2);
  const lampLensGeo = new THREE.CircleGeometry(0.098, 16);
  for (const lx of [-0.26, 0.26]) {
    const housing = new THREE.Mesh(lampHousingGeo, chromeMat);
    housing.position.set(lx, 1.0, 2.36);
    const lens = new THREE.Mesh(lampLensGeo, rallyLightMat);
    lens.position.set(lx, 1.0, 2.415);
    bullBar.add(housing, lens);
  }
  bodyGroup.add(bullBar);

  // === E. EXPEDITION ROOF RACK + 5 ROUND RALLY FLOODLIGHTS ===
  const roofRack = new THREE.Group();
  roofRack.name = 'expedition_roof_rack';
  const rackY = 2.02;
  const rackLen = 2.1;
  const rackW = 1.44;

  // Factory rails & mounting feet
  for (const side of [-1, 1]) {
    const fRail = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.04, 2.3), blackSteelMat);
    fRail.position.set(side * (rackW / 2 - 0.02), 1.94, -0.82);
    roofRack.add(fRail);
    for (const fz of [0.05, -0.82, -1.68]) {
      const foot = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.09, 0.08), chromeMat);
      foot.position.set(side * (rackW / 2 - 0.02), 1.98, fz);
      roofRack.add(foot);
    }
  }

  // Upper & lower tubular basket perimeter rails
  const rackRailGeoZ = new THREE.CylinderGeometry(0.024, 0.024, rackLen, 8);
  rackRailGeoZ.rotateX(Math.PI / 2);
  const rackRailGeoX = new THREE.CylinderGeometry(0.024, 0.024, rackW, 8);
  rackRailGeoX.rotateZ(Math.PI / 2);

  for (const levelY of [rackY, rackY + 0.14]) {
    for (const side of [-1, 1]) {
      const railZ = new THREE.Mesh(rackRailGeoZ, blackSteelMat);
      railZ.position.set(side * rackW * 0.5, levelY, -0.82);
      roofRack.add(railZ);
    }
    for (const rz of [-0.82 + rackLen / 2, -0.82 - rackLen / 2]) {
      const railX = new THREE.Mesh(rackRailGeoX, blackSteelMat);
      railX.position.set(0, levelY, rz);
      roofRack.add(railX);
    }
  }
  // Vertical basket stanchions & floor cross slats
  for (const side of [-1, 1]) {
    for (const sz of [0.22, -0.3, -0.82, -1.34, -1.86]) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.14, 6), blackSteelMat);
      post.position.set(side * rackW * 0.5, rackY + 0.07, sz);
      roofRack.add(post);
    }
  }
  for (let i = 0; i < 6; i++) {
    const slat = new THREE.Mesh(new THREE.BoxGeometry(rackW, 0.022, 0.04), blackSteelMat);
    slat.position.set(0, rackY, 0.08 - i * 0.36);
    roofRack.add(slat);
  }

  // 5 Iconic Round Chrome Rally Floodlights mounted on the front brow of the roof rack!
  const roofLampGeo = new THREE.CylinderGeometry(0.095, 0.075, 0.1, 14);
  roofLampGeo.rotateX(Math.PI / 2);
  const roofLensGeo = new THREE.CircleGeometry(0.082, 14);
  for (let i = 0; i < 5; i++) {
    const lx = -0.5 + i * 0.25;
    const housing = new THREE.Mesh(roofLampGeo, chromeMat);
    housing.position.set(lx, rackY + 0.08, 0.32);
    const lens = new THREE.Mesh(roofLensGeo, rallyLightMat);
    lens.position.set(lx, rackY + 0.08, 0.375);
    roofRack.add(housing, lens);
  }
  bodyGroup.add(roofRack);

  // === F. REAR BUMPER, TAILLIGHTS, SWING-OUT SPARE TIRE & EXHAUST/NITRO ===
  const rearBumper = new THREE.Mesh(new THREE.BoxGeometry(1.94, 0.22, 0.24), chromeMat);
  rearBumper.position.set(0, 0.67, -2.24);
  rearBumper.castShadow = true;
  bodyGroup.add(rearBumper);

  for (const side of [-1, 1]) {
    const endCap = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.23, 0.3), blackSteelMat);
    endCap.position.set(side * 0.94, 0.67, -2.2);
    // Vertical rectangular taillights flanking the tailgate
    const tlFrame = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.38, 0.08), blackSteelMat);
    tlFrame.position.set(side * 0.84, 1.02, -2.19);
    const tlRed = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.25, 0.05), brakeMaterial);
    tlRed.position.set(side * 0.84, 1.08, -2.22);
    const tlAmber = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.09, 0.05), amberMat);
    tlAmber.position.set(side * 0.84, 0.9, -2.22);
    bodyGroup.add(endCap, tlFrame, tlRed, tlAmber);
  }

  // Rear tailgate spare wheel & cover carrier
  const spareGroup = new THREE.Group();
  spareGroup.name = 'rear_spare_wheel';
  spareGroup.position.set(0, 1.08, -2.35);
  const spareTire = new THREE.Mesh(
    new THREE.CylinderGeometry(0.4, 0.4, 0.28, 22),
    rubberMat
  );
  spareTire.rotation.x = Math.PI / 2;
  spareTire.castShadow = true;
  const spareRim = new THREE.Mesh(
    new THREE.CylinderGeometry(0.24, 0.24, 0.3, 14),
    chromeMat
  );
  spareRim.rotation.x = Math.PI / 2;
  spareGroup.add(spareTire, spareRim);
  bodyGroup.add(spareGroup);

  // Rear exhaust tailpipe & nitro flame cones
  const exhaustPipe = new THREE.Mesh(
    new THREE.CylinderGeometry(0.05, 0.05, 0.36, 10),
    chromeMat
  );
  exhaustPipe.rotation.x = Math.PI / 2 - 0.16;
  exhaustPipe.position.set(0.62, 0.48, -2.32);
  bodyGroup.add(exhaustPipe);

  const nitroFlames: THREE.Mesh[] = [];
  const nitroCores: THREE.Mesh[] = [];
  const flameOuterMat = new THREE.MeshBasicMaterial({
    color: 0x38bdf8,
    transparent: true,
    opacity: 0.86,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const flameCoreMat = new THREE.MeshBasicMaterial({
    color: 0xe0f2fe,
    transparent: true,
    opacity: 0.96,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const outerGeo = new THREE.ConeGeometry(0.11, 1.05, 10);
  outerGeo.rotateX(-Math.PI / 2);
  outerGeo.translate(0, 0, -0.52);
  const coreGeo = new THREE.ConeGeometry(0.06, 0.65, 8);
  coreGeo.rotateX(-Math.PI / 2);
  coreGeo.translate(0, 0, -0.32);
  for (const ex of [-0.62, 0.62]) {
    const f = new THREE.Mesh(outerGeo, flameOuterMat);
    f.position.set(ex, 0.48, -2.48);
    f.visible = false;
    const c = new THREE.Mesh(coreGeo, flameCoreMat);
    c.position.set(ex, 0.48, -2.48);
    c.visible = false;
    bodyGroup.add(f, c);
    nitroFlames.push(f);
    nitroCores.push(c);
  }

  // === G. VISIBLE RED INTERIOR (FRONT & REAR SEATS, DASH, STEERING WHEEL) ===
  const interior = new THREE.Group();
  interior.name = 'suv_interior';
  const frontSeatBackGeo = new THREE.BoxGeometry(0.46, 0.56, 0.14);
  const headrestGeo = new THREE.BoxGeometry(0.24, 0.18, 0.12);
  const seatCushionGeo = new THREE.BoxGeometry(0.46, 0.12, 0.44);
  for (const side of [-1, 1]) {
    // Front red bucket seat
    const fBack = new THREE.Mesh(frontSeatBackGeo, redSeatMat);
    fBack.position.set(side * 0.42, 1.24, -0.02);
    fBack.rotation.x = -0.14;
    const fHead = new THREE.Mesh(headrestGeo, redSeatMat);
    fHead.position.set(side * 0.42, 1.6, -0.08);
    const fCush = new THREE.Mesh(seatCushionGeo, redSeatMat);
    fCush.position.set(side * 0.42, 0.96, 0.22);
    interior.add(fBack, fHead, fCush);

    // Rear red bench seat
    const rBack = new THREE.Mesh(frontSeatBackGeo, redSeatMat);
    rBack.position.set(side * 0.42, 1.24, -0.82);
    rBack.rotation.x = -0.1;
    const rHead = new THREE.Mesh(headrestGeo, redSeatMat);
    rHead.position.set(side * 0.42, 1.58, -0.86);
    const rCush = new THREE.Mesh(seatCushionGeo, redSeatMat);
    rCush.position.set(side * 0.42, 0.96, -0.58);
    interior.add(rBack, rHead, rCush);
  }

  const dashBoard = new THREE.Mesh(new THREE.BoxGeometry(1.56, 0.24, 0.36), darkInteriorMat);
  dashBoard.position.set(0, 1.18, 0.66);
  interior.add(dashBoard);

  const dashTex = createSuvDashTexture();
  const dashScreenMat = new THREE.MeshStandardMaterial({
    map: dashTex,
    emissiveMap: dashTex,
    emissive: 0xffffff,
    emissiveIntensity: 1.2,
    roughness: 0.25,
    toneMapped: false,
  });
  const dashCluster = new THREE.Mesh(new THREE.PlaneGeometry(0.38, 0.14), dashScreenMat);
  dashCluster.position.set(-0.4, 1.21, 0.47);
  dashCluster.rotation.y = Math.PI;
  dashCluster.rotation.x = 0.2;
  interior.add(dashCluster);

  const steeringWheel = new THREE.Group();
  steeringWheel.name = 'steering_wheel';
  steeringWheel.position.set(-0.4, 1.24, 0.38);
  const rimTorus = new THREE.Mesh(new THREE.TorusGeometry(0.15, 0.022, 8, 18), darkInteriorMat);
  const spoke = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.03, 0.02), chromeMat);
  const shiftLedMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    emissive: 0xf59e0b,
    emissiveIntensity: 1.1,
    roughness: 0.2,
    toneMapped: false,
  });
  const shiftLed = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.015, 0.02), shiftLedMat);
  shiftLed.position.set(0, 0.145, -0.01);
  steeringWheel.add(rimTorus, spoke, shiftLed);
  interior.add(steeringWheel);
  bodyGroup.add(interior);

  // === H. LIFTED 4X4 UNDERCARRIAGE (FRAME RAILS, AXLES, DIFF & RED SHOCKS) ===
  const chassisFrame = new THREE.Group();
  chassisFrame.name = 'undercarriage_4x4';
  for (const side of [-1, 1]) {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.14, 3.8), blackSteelMat);
    rail.position.set(side * 0.42, 0.48, 0.0);
    chassisFrame.add(rail);
  }
  // Solid rear axle + diff pumpkin + front crossmember
  const rearAxle = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 1.72, 10), blackSteelMat);
  rearAxle.rotation.z = Math.PI / 2;
  rearAxle.position.set(0, wheelRadius, rearZ);
  const rearDiff = new THREE.Mesh(new THREE.SphereGeometry(0.14, 12, 10), blackSteelMat);
  rearDiff.position.set(0, wheelRadius, rearZ);
  const frontAxle = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 1.66, 10), blackSteelMat);
  frontAxle.rotation.z = Math.PI / 2;
  frontAxle.position.set(0, wheelRadius + 0.02, frontZ);
  chassisFrame.add(rearAxle, rearDiff, frontAxle);

  // Visible red off-road shock absorbers / coilovers peeking inside the wheel arches!
  const shockGeo = new THREE.CylinderGeometry(0.048, 0.048, 0.48, 10);
  for (const side of [-1, 1]) {
    for (const wz of [frontZ - 0.04, rearZ + 0.04]) {
      const shock = new THREE.Mesh(shockGeo, shockRedMat);
      shock.position.set(side * 0.66, 0.72, wz);
      shock.rotation.z = side * 0.12;
      chassisFrame.add(shock);
    }
  }
  bodyGroup.add(chassisFrame);

  // === I. FOUR TALL CHUNKY OFF-ROAD WHEELS (6-LUG DEEP-DISH RIMS) ===
  const tireGeo = createOffroadTireGeometry(wheelRadius, wheelWidth);
  const barrelGeo = new THREE.CylinderGeometry(wheelRadius * 0.56, wheelRadius * 0.56, wheelWidth * 0.84, 18, 1, true);
  barrelGeo.rotateZ(Math.PI / 2);
  const lipGeo = new THREE.TorusGeometry(wheelRadius * 0.56, 0.022, 8, 22);
  lipGeo.rotateY(Math.PI / 2);
  const faceGeo = new THREE.CylinderGeometry(wheelRadius * 0.52, wheelRadius * 0.52, 0.06, 18);
  faceGeo.rotateZ(Math.PI / 2);
  const hubCapGeo = new THREE.CylinderGeometry(wheelRadius * 0.18, wheelRadius * 0.2, 0.16, 12);
  hubCapGeo.rotateZ(Math.PI / 2);
  const lugGeo = new THREE.CylinderGeometry(0.026, 0.026, 0.06, 8);
  lugGeo.rotateZ(Math.PI / 2);
  const rotorGeo = new THREE.CylinderGeometry(wheelRadius * 0.46, wheelRadius * 0.46, 0.045, 16);
  rotorGeo.rotateZ(Math.PI / 2);
  const caliperGeo = new THREE.BoxGeometry(0.14, 0.18, 0.12);

  const wheelCoords: [string, number, number, boolean][] = [
    ['FL', -trackHalf, frontZ, true],
    ['FR', trackHalf, frontZ, true],
    ['RL', -trackHalf, rearZ, false],
    ['RR', trackHalf, rearZ, false],
  ];

  const wheelPivots: THREE.Group[] = [];
  const wheelMeshes: THREE.Group[] = [];

  for (const [label, wx, wz, isFront] of wheelCoords) {
    const outSign = wx < 0 ? -1 : 1;
    const pivot = new THREE.Group();
    pivot.name = `wheel_pivot_${label}`;
    pivot.position.set(wx, wheelRadius, wz);

    const spinGroup = new THREE.Group();
    spinGroup.name = `wheel_${label}`;

    const tire = new THREE.Mesh(tireGeo, tireMat);
    tire.castShadow = true;
    tire.receiveShadow = true;
    spinGroup.add(tire);

    const barrel = new THREE.Mesh(barrelGeo, chromeMat);
    const outerLip = new THREE.Mesh(lipGeo, chromeMat);
    outerLip.position.x = outSign * (wheelWidth * 0.41);
    const rimFace = new THREE.Mesh(faceGeo, rimMat);
    rimFace.position.x = outSign * (wheelWidth * 0.12);
    const hubCap = new THREE.Mesh(hubCapGeo, chromeMat);
    hubCap.position.x = outSign * (wheelWidth * 0.24);
    const rotor = new THREE.Mesh(rotorGeo, rotorMat);
    rotor.position.x = -outSign * 0.08;
    spinGroup.add(barrel, outerLip, rimFace, hubCap, rotor);

    // 6-lug nuts + radial cooling holes around steel modular face
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const lug = new THREE.Mesh(lugGeo, chromeMat);
      lug.position.set(outSign * (wheelWidth * 0.22), Math.cos(a) * 0.11, Math.sin(a) * 0.11);
      const hole = new THREE.Mesh(lugGeo, rubberMat);
      hole.scale.set(0.8, 1.35, 1.35);
      hole.position.set(outSign * (wheelWidth * 0.18), Math.cos(a + 0.52) * 0.18, Math.sin(a + 0.52) * 0.18);
      spinGroup.add(lug, hole);
    }

    const caliper = new THREE.Mesh(caliperGeo, caliperMat);
    caliper.name = `caliper_${label}`;
    caliper.position.set(-outSign * 0.04, 0.08, -0.15);

    pivot.add(spinGroup, caliper);
    root.add(pivot);
    wheelMeshes.push(spinGroup);
    if (isFront) wheelPivots.push(pivot);
  }

  // Contact shadow grounded flush at y = 0.03
  const shadowPlane = new THREE.Mesh(
    new THREE.PlaneGeometry(car.width * 1.48, car.length * 1.24),
    new THREE.MeshBasicMaterial({
      map: contactShadowTex,
      transparent: true,
      opacity: 0.62,
      depthWrite: false,
    })
  );
  shadowPlane.rotation.x = -Math.PI / 2;
  shadowPlane.position.y = 0.03;
  shadowPlane.name = 'contact_shadow';
  root.add(shadowPlane);

  let brakeLightActive = false;
  let envDarkness = 1.0;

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
      brakeLightActive = active;
      brakeMaterial.emissiveIntensity = active ? 4.4 : 1.1 + envDarkness * 0.85;
    },
    setNitroVisual: (active: boolean, time: number) => {
      for (let i = 0; i < nitroFlames.length; i++) {
        nitroFlames[i].visible = active;
        nitroCores[i].visible = active;
        if (active) {
          const pulse = 0.85 + Math.sin(time * 58 + i * 2.1) * 0.32;
          nitroFlames[i].scale.set(0.95, 0.95, pulse);
          nitroCores[i].scale.set(0.95, 0.95, pulse * 0.92);
        }
      }
    },
    setLighting: (nightFactor: number, tunnelFactor: number) => {
      envDarkness = Math.max(nightFactor, tunnelFactor);
      headlightMat.emissiveIntensity = 1.4 + envDarkness * 2.8;
      rallyLightMat.emissiveIntensity = 0.6 + envDarkness * 3.4;
      beamMat.opacity = 0.04 + envDarkness * 0.28;
      for (const b of headlightBeams) b.visible = envDarkness > 0.16;
      if (!brakeLightActive) {
        brakeMaterial.emissiveIntensity = 1.1 + envDarkness * 0.85;
      }
    },
    setDashboard: (rpmRatio: number, nitroActive: boolean, nightFactor: number) => {
      dashScreenMat.emissiveIntensity = 1.0 + nightFactor * 0.6 + (nitroActive ? 0.45 : 0);
      if (rpmRatio > 0.86) {
        shiftLedMat.emissive.setHex(0xff2a2a);
        shiftLedMat.emissiveIntensity = 3.0;
      } else {
        shiftLedMat.emissive.setHex(0xf59e0b);
        shiftLedMat.emissiveIntensity = 0.9 + rpmRatio * 0.8;
      }
    },
    setDirtLevel: (level: number) => {
      dirtUniforms.uDirtLevel.value = THREE.MathUtils.clamp(level, 0, 1);
    },
    dispose: () => {
      dashTex.dispose();
      beamTex.dispose();
      rotorTex.dispose();
      plateTex.dispose();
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
