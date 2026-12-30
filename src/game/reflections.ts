import * as THREE from 'three';
import { ReflectionQuality } from './types';

export interface ReflectionUniforms {
  uReflectionMap: { value: THREE.Texture | null };
  uReflectionMatrix: { value: THREE.Matrix4 };
  uPuddleMask: { value: THREE.Texture };
  uTime: { value: number };
  uReflectEnabled: { value: number }; // 0..1 intensity scalar
  uPlanarEnabled: { value: number };  // 0 or 1
  uBlurRadius: { value: number };
  uSsrStrength: { value: number };
  uOutputSrgb: { value: number }; // 1.0 direct screen, 0.0 HDR EffectComposer
  uWeatherWetness: { value: number }; // 0.0 dry sunny .. 1.0 heavy rain/storm
}

function createPuddleMaskTexture(size = 256): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  // Damp base wetness (dark grey ~ 0.22 = subtly glossy wet asphalt)
  ctx.fillStyle = '#383838';
  ctx.fillRect(0, 0, size, size);

  let seed = 4321;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  // Broad damp patches (blurry reflections)
  for (let i = 0; i < 42; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const rx = 20 + rand() * 52;
    const ry = 26 + rand() * 68;
    const g = ctx.createRadialGradient(x, y, 2, x, y, Math.max(rx, ry));
    g.addColorStop(0, 'rgba(145, 145, 145, 0.55)');
    g.addColorStop(1, 'rgba(56, 56, 56, 0.0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.ellipse(x, y, rx, ry, rand() * 0.5, 0, Math.PI * 2);
    ctx.fill();
  }

  // Deep sharp puddles pooled naturally along lane ruts & roadside edges
  const puddles: [number, number, number, number][] = [
    [size * 0.24, size * 0.22, size * 0.14, size * 0.2],
    [size * 0.74, size * 0.42, size * 0.16, size * 0.22],
    [size * 0.3, size * 0.72, size * 0.17, size * 0.19],
    [size * 0.68, size * 0.85, size * 0.13, size * 0.18],
    [size * 0.5, size * 0.52, size * 0.12, size * 0.16],
    [size * 0.16, size * 0.5, size * 0.1, size * 0.15],
  ];
  for (const [px, py, rx, ry] of puddles) {
    const rad = Math.max(rx, ry);
    const g = ctx.createRadialGradient(px, py, rad * 0.12, px, py, rad);
    g.addColorStop(0, 'rgba(255, 255, 255, 0.98)');
    g.addColorStop(0.55, 'rgba(235, 235, 235, 0.85)');
    g.addColorStop(0.82, 'rgba(140, 140, 140, 0.45)');
    g.addColorStop(1, 'rgba(60, 60, 60, 0.0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.ellipse(px, py, rx, ry, (rand() - 0.5) * 0.4, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.NoColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.generateMipmaps = true;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Extends the road's MeshStandardMaterial with:
 * - Procedural puddle mask (sharp mirror puddles vs blurry damp asphalt)
 * - Projective planar reflection camera sampling (multi-tap roughness blur!)
 * - Schlick Fresnel viewing-angle reflection intensity
 * - Animated wind ripples inside puddles
 * - Subtle screen-space specular sheen streaks along wet lanes
 */
export function applyWetAsphaltReflectionShader(
  mat: THREE.MeshStandardMaterial,
  uniforms: ReflectionUniforms
): void {
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uReflectionMap = uniforms.uReflectionMap;
    shader.uniforms.uReflectionMatrix = uniforms.uReflectionMatrix;
    shader.uniforms.uPuddleMask = uniforms.uPuddleMask;
    shader.uniforms.uTime = uniforms.uTime;
    shader.uniforms.uReflectEnabled = uniforms.uReflectEnabled;
    shader.uniforms.uPlanarEnabled = uniforms.uPlanarEnabled;
    shader.uniforms.uBlurRadius = uniforms.uBlurRadius;
    shader.uniforms.uSsrStrength = uniforms.uSsrStrength;
    shader.uniforms.uOutputSrgb = uniforms.uOutputSrgb;
    shader.uniforms.uWeatherWetness = uniforms.uWeatherWetness;

    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform mat4 uReflectionMatrix;
        varying vec4 vReflectUv;
        varying vec3 vWetWorldPos;
        varying vec2 vWetRoadUv;`
      )
      .replace(
        '#include <worldpos_vertex>',
        `#include <worldpos_vertex>
        vec4 wetWp = modelMatrix * vec4(transformed, 1.0);
        vWetWorldPos = wetWp.xyz;
        vWetRoadUv = uv;
        vReflectUv = uReflectionMatrix * wetWp;`
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform sampler2D uReflectionMap;
        uniform sampler2D uPuddleMask;
        uniform float uTime;
        uniform float uReflectEnabled;
        uniform float uPlanarEnabled;
        uniform float uBlurRadius;
        uniform float uSsrStrength;
        uniform float uOutputSrgb;
        uniform float uWeatherWetness;
        varying vec4 vReflectUv;
        varying vec3 vWetWorldPos;
        varying vec2 vWetRoadUv;`
      )
      .replace(
        '#include <roughnessmap_fragment>',
        `#include <roughnessmap_fragment>
        float wetMaskR = texture2D(uPuddleMask, vec2(vWetRoadUv.x, vWetRoadUv.y * 0.45)).r;
        float weatherGainR = clamp(uWeatherWetness, 0.18, 1.0);
        float puddleMaskR = smoothstep(mix(0.76, 0.42, uWeatherWetness), mix(0.96, 0.72, uWeatherWetness), wetMaskR);
        float dampMaskR = smoothstep(mix(0.55, 0.08, uWeatherWetness), mix(0.82, 0.48, uWeatherWetness), wetMaskR);
        // Smooth puddles to sharp mirror roughness (0.04) and damp asphalt to ~0.28..0.44
        float targetWetRough = mix(0.44, 0.04, puddleMaskR);
        roughnessFactor = mix(roughnessFactor, targetWetRough, clamp(dampMaskR * uReflectEnabled * weatherGainR, 0.0, 1.0));`
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        float wetMaskC = texture2D(uPuddleMask, vec2(vWetRoadUv.x, vWetRoadUv.y * 0.45)).r;
        float dampDark = smoothstep(mix(0.56, 0.1, uWeatherWetness), 0.82, wetMaskC) * uReflectEnabled * clamp(uWeatherWetness, 0.15, 1.0);
        // Physically-based darkening when asphalt pores fill with water
        diffuseColor.rgb *= mix(1.0, 0.56, dampDark);`
      )
      .replace(
        '#include <dithering_fragment>',
        `if (uReflectEnabled > 0.01) {
          float wetMask = texture2D(uPuddleMask, vec2(vWetRoadUv.x, vWetRoadUv.y * 0.45)).r;
          float weatherGain = clamp(uWeatherWetness, 0.22, 1.0);
          float puddleAmt = smoothstep(mix(0.76, 0.42, uWeatherWetness), mix(0.96, 0.72, uWeatherWetness), wetMask);
          float dampAmt = smoothstep(mix(0.55, 0.08, uWeatherWetness), mix(0.82, 0.5, uWeatherWetness), wetMask);

          vec3 viewDirW = normalize(cameraPosition - vWetWorldPos);
          // Micro wind & raindrop ripples inside deep puddles
          float ripSpeed = mix(1.8, 5.2, uWeatherWetness);
          float ripAmp = mix(0.01, 0.026, uWeatherWetness);
          float ripX = sin(vWetWorldPos.x * 3.1 + uTime * ripSpeed) * cos(vWetWorldPos.z * 2.7 - uTime * (ripSpeed * 0.8));
          float ripZ = cos(vWetWorldPos.x * 2.5 - uTime * (ripSpeed * 0.9)) * sin(vWetWorldPos.z * 3.3 + uTime * (ripSpeed * 1.1));
          vec3 N = normalize(vec3(ripX * ripAmp * puddleAmt, 1.0, ripZ * ripAmp * puddleAmt));
          float NdotV = max(dot(N, viewDirW), 0.0);

          // Schlick Fresnel viewing-angle falloff (strong mirror sheen at grazing angles!)
          float fresnel = 0.04 + 0.96 * pow(1.0 - NdotV, 3.6);

          vec3 refCol = vec3(0.0);
          if (uPlanarEnabled > 0.5 && vReflectUv.w > 0.05) {
            vec2 baseUv = vReflectUv.xy / vReflectUv.w;
            baseUv += vec2(ripX, ripZ) * 0.0045 * puddleAmt;
            baseUv = clamp(baseUv, 0.003, 0.997);

            // Sharp single-sample mirror inside puddles, multi-tap blurred reflection on wet asphalt!
            vec3 sharpTap = texture2D(uReflectionMap, baseUv).rgb;
            float blur = uBlurRadius * (1.0 - puddleAmt * 0.92);
            vec3 blurTap = (
              sharpTap * 0.28 +
              texture2D(uReflectionMap, clamp(baseUv + vec2( blur,  blur * 0.6), 0.003, 0.997)).rgb * 0.18 +
              texture2D(uReflectionMap, clamp(baseUv + vec2(-blur,  blur * 0.6), 0.003, 0.997)).rgb * 0.18 +
              texture2D(uReflectionMap, clamp(baseUv + vec2( blur * 0.7, -blur), 0.003, 0.997)).rgb * 0.18 +
              texture2D(uReflectionMap, clamp(baseUv + vec2(-blur * 0.7, -blur), 0.003, 0.997)).rgb * 0.18
            );
            refCol = mix(blurTap, sharpTap, puddleAmt);
          } else {
            // Fallback sky-gradient reflection for low/mobile tier
            float skyT = clamp(reflect(-viewDirW, N).y, 0.0, 1.0);
            refCol = mix(vec3(0.58, 0.68, 0.78), vec3(0.18, 0.34, 0.56), skyT);
          }

          // Match linear HDR EffectComposer buffer (uOutputSrgb=0) or direct sRGB screen (uOutputSrgb=1)
          vec3 refOut = mix(
            clamp(refCol, 0.0, 2.8),
            pow(clamp(refCol, 0.0, 1.0), vec3(0.4545)),
            uOutputSrgb
          );

          // Subtle SSR-style elongated specular highlight streak on damp road
          float laneGlow = pow(max(0.0, 1.0 - abs(fract(vWetRoadUv.x * 2.0) - 0.5) * 2.2), 3.0);
          vec3 ssrTint = vec3(0.75, 0.88, 1.0) * laneGlow * pow(1.0 - NdotV, 2.5) * 0.14 * uSsrStrength;

          float mixStrength = clamp((puddleAmt * 0.88 + dampAmt * 0.36) * fresnel * uReflectEnabled * weatherGain, 0.0, 0.86);
          gl_FragColor.rgb = mix(gl_FragColor.rgb, refOut + ssrTint, mixStrength);
        }
        #include <dithering_fragment>`
      );
  };
  mat.customProgramCacheKey = () => 'apex_wet_asphalt_v3';
  mat.needsUpdate = true;
}

/**
 * Builds a realistic planar-reflective alpine water surface (river / reservoir beneath bridges)
 */
export function createWaterSurfaceMaterial(
  uniforms: ReflectionUniforms,
  shallowHex = 0x1c4e63,
  deepHex = 0x0b2533
): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uReflectionMap: uniforms.uReflectionMap,
      uReflectionMatrix: uniforms.uReflectionMatrix,
      uTime: uniforms.uTime,
      uReflectEnabled: uniforms.uReflectEnabled,
      uPlanarEnabled: uniforms.uPlanarEnabled,
      uOutputSrgb: uniforms.uOutputSrgb,
      uShallowColor: { value: new THREE.Color(shallowHex) },
      uDeepColor: { value: new THREE.Color(deepHex) },
    },
    vertexShader: `
      uniform mat4 uReflectionMatrix;
      varying vec4 vReflectUv;
      varying vec3 vWorldPos;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        vReflectUv = uReflectionMatrix * wp;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform sampler2D uReflectionMap;
      uniform float uTime;
      uniform float uReflectEnabled;
      uniform float uPlanarEnabled;
      uniform float uOutputSrgb;
      uniform vec3 uShallowColor;
      uniform vec3 uDeepColor;
      varying vec4 vReflectUv;
      varying vec3 vWorldPos;
      void main() {
        vec3 V = normalize(cameraPosition - vWorldPos);
        float w1 = sin(vWorldPos.x * 0.19 + uTime * 1.45) * cos(vWorldPos.z * 0.16 + uTime * 1.15);
        float w2 = cos(vWorldPos.x * 0.37 - uTime * 1.9) * sin(vWorldPos.z * 0.31 - uTime * 1.6);
        vec3 N = normalize(vec3((w1 + w2 * 0.5) * 0.08, 1.0, (w2 - w1 * 0.5) * 0.08));
        float fresnel = 0.06 + 0.94 * pow(1.0 - max(dot(N, V), 0.0), 3.2);

        vec3 baseWater = mix(uDeepColor, uShallowColor, clamp(0.45 + w1 * 0.25, 0.0, 1.0));
        vec3 refCol = vec3(0.42, 0.62, 0.78);
        if (uPlanarEnabled > 0.5 && vReflectUv.w > 0.05) {
          vec2 uv = vReflectUv.xy / vReflectUv.w;
          uv += N.xz * 0.14;
          uv = clamp(uv, 0.004, 0.996);
          vec3 raw = texture2D(uReflectionMap, uv).rgb;
          refCol = mix(clamp(raw, 0.0, 2.5), pow(clamp(raw, 0.0, 1.0), vec3(0.4545)), uOutputSrgb);
        }
        float mixAmt = clamp(fresnel * (0.4 + uReflectEnabled * 0.58), 0.0, 0.92);
        vec3 col = mix(baseWater, refCol, mixAmt);
        gl_FragColor = vec4(col, 0.9);
      }
    `,
    transparent: true,
    depthWrite: true,
  });
}

const _biasMatrix = new THREE.Matrix4().set(
  0.5, 0.0, 0.0, 0.5,
  0.0, 0.5, 0.0, 0.5,
  0.0, 0.0, 0.5, 0.5,
  0.0, 0.0, 0.0, 1.0
);
const _camDir = new THREE.Vector3();
const _target = new THREE.Vector3();
const _up = new THREE.Vector3();
const _reflectClipPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);

export class ReflectionSystem {
  public readonly uniforms: ReflectionUniforms;
  private quality: ReflectionQuality;
  private readonly isSoftwareGl: boolean;
  private planarTarget: THREE.WebGLRenderTarget | null = null;
  private readonly mirrorCam = new THREE.PerspectiveCamera();

  private cubeTarget: THREE.WebGLCubeRenderTarget | null = null;
  private cubeCam: THREE.CubeCamera | null = null;
  private activePmrem: THREE.WebGLRenderTarget | null = null;
  private readonly pmrem: THREE.PMREMGenerator;
  private fallbackEnv: THREE.Texture;

  private probeTimer = 0;
  private planarFrameSkip = 0;
  private readonly probeVisBuf: boolean[] = [];
  private readonly planarVisBuf: boolean[] = [];

  constructor(
    renderer: THREE.WebGLRenderer,
    fallbackEnv: THREE.Texture,
    initialQuality: ReflectionQuality,
    isSoftwareGl: boolean
  ) {
    this.isSoftwareGl = isSoftwareGl;
    this.quality = initialQuality;
    this.fallbackEnv = fallbackEnv;
    this.pmrem = new THREE.PMREMGenerator(renderer);

    this.uniforms = {
      uReflectionMap: { value: null },
      uReflectionMatrix: { value: new THREE.Matrix4() },
      uPuddleMask: { value: createPuddleMaskTexture(256) },
      uTime: { value: 0 },
      uReflectEnabled: { value: 1.0 },
      uPlanarEnabled: { value: 0.0 },
      uBlurRadius: { value: 0.009 },
      uSsrStrength: { value: 1.0 },
      uOutputSrgb: { value: isSoftwareGl ? 1.0 : 0.0 },
      uWeatherWetness: { value: 0.25 },
    };

    this.configureQuality(initialQuality);
  }

  public setFallbackEnvironment(tex: THREE.Texture): void {
    this.fallbackEnv = tex;
  }

  public invalidateProbe(): void {
    this.probeTimer = 0;
  }

  public configureQuality(quality: ReflectionQuality): void {
    this.quality = quality;

    // Dispose existing render targets cleanly
    this.planarTarget?.dispose();
    this.planarTarget = null;
    this.cubeTarget?.dispose();
    this.cubeTarget = null;
    this.cubeCam = null;

    if (quality === 'off') {
      this.uniforms.uReflectEnabled.value = 0.0;
      this.uniforms.uPlanarEnabled.value = 0.0;
      this.uniforms.uReflectionMap.value = null;
      this.uniforms.uSsrStrength.value = 0.0;
      return;
    }

    if (quality === 'low') {
      this.uniforms.uReflectEnabled.value = 0.72;
      this.uniforms.uPlanarEnabled.value = 0.0;
      this.uniforms.uReflectionMap.value = null;
      this.uniforms.uSsrStrength.value = 0.55;
      this.uniforms.uBlurRadius.value = 0.012;
      this.allocateCubeProbe(this.isSoftwareGl ? 64 : 128);
      return;
    }

    // Medium or High: Planar Mirror Target + CubeCamera Probe + Wet Blur SSR
    const isHigh = quality === 'high';
    const planarRes = this.isSoftwareGl
      ? isHigh ? 256 : 160
      : isHigh ? 512 : 256;

    this.planarTarget = new THREE.WebGLRenderTarget(planarRes, planarRes, {
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      format: THREE.RGBAFormat,
      type: this.isSoftwareGl ? THREE.UnsignedByteType : THREE.HalfFloatType,
      depthBuffer: true,
    });
    this.uniforms.uReflectionMap.value = this.planarTarget.texture;
    this.uniforms.uReflectEnabled.value = isHigh ? 1.0 : 0.88;
    this.uniforms.uPlanarEnabled.value = 1.0;
    this.uniforms.uBlurRadius.value = isHigh ? 0.0095 : 0.012;
    this.uniforms.uSsrStrength.value = isHigh ? 1.15 : 0.8;

    this.allocateCubeProbe(this.isSoftwareGl ? 64 : isHigh ? 256 : 128);
    this.probeTimer = 0; // force immediate capture on next frame
  }

  private allocateCubeProbe(size: number): void {
    this.cubeTarget = new THREE.WebGLCubeRenderTarget(size, {
      type: THREE.HalfFloatType,
      generateMipmaps: true,
      minFilter: THREE.LinearMipmapLinearFilter,
    });
    this.cubeCam = new THREE.CubeCamera(0.8, 950, this.cubeTarget);
  }

  /**
   * Captures mirrored planar reflection + throttled CubeCamera car-body probe.
   * Zero allocations per frame!
   */
  public renderReflections(
    renderer: THREE.WebGLRenderer,
    scene: THREE.Scene,
    mainCam: THREE.PerspectiveCamera,
    planeY: number,
    probeOrigin: THREE.Vector3 | null,
    hideDuringProbe: THREE.Object3D[],
    hideDuringPlanar: THREE.Object3D[],
    elapsedTime: number,
    dt: number
  ): void {
    this.uniforms.uTime.value = elapsedTime;

    if (this.quality === 'off') {
      scene.environment = this.fallbackEnv;
      return;
    }

    // 1. Real-time CubeCamera Reflection Probe (reflected onto car bodies, chrome & glass)
    if (this.cubeCam && this.cubeTarget && probeOrigin) {
      this.probeTimer -= dt;
      const probeInterval = this.isSoftwareGl
        ? 2.0
        : this.quality === 'high'
        ? 0.25
        : this.quality === 'medium'
        ? 0.65
        : 1.5;

      if (this.probeTimer <= 0) {
        this.probeTimer = probeInterval;
        const pLen = hideDuringProbe.length;
        for (let i = 0; i < pLen; i++) {
          this.probeVisBuf[i] = hideDuringProbe[i].visible;
          hideDuringProbe[i].visible = false;
        }

        const prevTarget = renderer.getRenderTarget();
        const prevShadow = renderer.shadowMap.autoUpdate;
        renderer.shadowMap.autoUpdate = false;

        this.cubeCam.position.set(probeOrigin.x, probeOrigin.y + 1.4, probeOrigin.z);
        this.cubeCam.update(renderer, scene);

        // Convert cube render target through PMREM for physically accurate rough-to-mirror car reflections
        const nextPmrem = this.pmrem.fromCubemap(this.cubeTarget.texture);
        this.activePmrem?.dispose();
        this.activePmrem = nextPmrem;
        scene.environment = nextPmrem.texture;

        renderer.shadowMap.autoUpdate = prevShadow;
        renderer.setRenderTarget(prevTarget);
        for (let i = 0; i < pLen; i++) {
          hideDuringProbe[i].visible = this.probeVisBuf[i];
        }
      }
    }

    // 2. Mirrored Planar Reflection Camera (puddles, wet asphalt & ravine water)
    if (this.planarTarget && (this.quality === 'medium' || this.quality === 'high')) {
      // On medium/software, update planar target every other frame for smooth mobile FPS
      const shouldRenderPlanar =
        this.quality === 'high' && !this.isSoftwareGl
          ? true
          : (this.planarFrameSkip++ % 2 === 0);

      if (shouldRenderPlanar && mainCam.position.y > planeY + 0.08) {
        mainCam.getWorldDirection(_camDir);
        _target.copy(mainCam.position).add(_camDir);

        // Reflect camera position and target across horizontal plane y = planeY
        this.mirrorCam.fov = mainCam.fov;
        this.mirrorCam.aspect = mainCam.aspect;
        this.mirrorCam.near = mainCam.near;
        this.mirrorCam.far = mainCam.far;
        this.mirrorCam.position.set(
          mainCam.position.x,
          2 * planeY - mainCam.position.y,
          mainCam.position.z
        );
        _target.y = 2 * planeY - _target.y;
        _up.copy(mainCam.up);
        _up.y = -_up.y;
        this.mirrorCam.up.copy(_up);
        this.mirrorCam.lookAt(_target);
        this.mirrorCam.updateMatrixWorld();
        this.mirrorCam.updateProjectionMatrix();

        // Update projective UV matrix for wet road & water shaders
        this.uniforms.uReflectionMatrix.value
          .copy(_biasMatrix)
          .multiply(this.mirrorCam.projectionMatrix)
          .multiply(this.mirrorCam.matrixWorldInverse);

        // Hide reflective road/water planes while capturing reflection to avoid recursion/artifacts
        const rLen = hideDuringPlanar.length;
        for (let i = 0; i < rLen; i++) {
          this.planarVisBuf[i] = hideDuringPlanar[i].visible;
          hideDuringPlanar[i].visible = false;
        }

        const prevTarget = renderer.getRenderTarget();
        const prevClip = renderer.clippingPlanes;
        const prevShadow = renderer.shadowMap.autoUpdate;
        _reflectClipPlane.constant = -planeY + 0.05;
        renderer.clippingPlanes = [_reflectClipPlane];
        renderer.shadowMap.autoUpdate = false;

        renderer.setRenderTarget(this.planarTarget);
        renderer.clear();
        renderer.render(scene, this.mirrorCam);

        renderer.clippingPlanes = prevClip;
        renderer.shadowMap.autoUpdate = prevShadow;
        renderer.setRenderTarget(prevTarget);
        for (let i = 0; i < rLen; i++) {
          hideDuringPlanar[i].visible = this.planarVisBuf[i];
        }
      }
    }
  }

  public dispose(): void {
    this.planarTarget?.dispose();
    this.cubeTarget?.dispose();
    this.activePmrem?.dispose();
    this.pmrem.dispose();
    this.uniforms.uPuddleMask.value.dispose();
  }
}
