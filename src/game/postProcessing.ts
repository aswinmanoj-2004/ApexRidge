import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { BloomQuality, GraphicsQuality } from './types';

export interface ColorGradingProfile {
  shadowTint: [number, number, number];
  highlightTint: [number, number, number];
  splitStrength: number;
  whiteBalance: [number, number, number];
  gradeExposure: number;
  contrast: number;
  saturation: number;
  vignette: number;
  grain: number;
}

export const COLOR_PROFILES: Record<'day' | 'sunset' | 'night' | 'rain' | 'storm' | 'fog', ColorGradingProfile> = {
  day: {
    shadowTint: [-0.025, 0.005, 0.045],
    highlightTint: [0.035, 0.02, -0.018],
    splitStrength: 0.42,
    whiteBalance: [1.01, 1.0, 0.99],
    gradeExposure: 1.01,
    contrast: 1.06,
    saturation: 1.07,
    vignette: 0.16,
    grain: 0.012,
  },
  sunset: {
    shadowTint: [-0.032, -0.01, 0.055],
    highlightTint: [0.068, 0.032, -0.028],
    splitStrength: 0.62,
    whiteBalance: [1.05, 0.99, 0.93],
    gradeExposure: 1.02,
    contrast: 1.12,
    saturation: 1.13,
    vignette: 0.24,
    grain: 0.018,
  },
  night: {
    shadowTint: [-0.038, 0.008, 0.062],
    highlightTint: [0.052, 0.026, -0.018],
    splitStrength: 0.68,
    whiteBalance: [0.96, 0.99, 1.05],
    gradeExposure: 1.03,
    contrast: 1.14,
    saturation: 1.09,
    vignette: 0.28,
    grain: 0.022,
  },
  rain: {
    shadowTint: [-0.042, 0.015, 0.058],
    highlightTint: [0.012, 0.02, 0.032],
    splitStrength: 0.58,
    whiteBalance: [0.94, 0.99, 1.04],
    gradeExposure: 1.0,
    contrast: 1.09,
    saturation: 0.91,
    vignette: 0.3,
    grain: 0.025,
  },
  storm: {
    shadowTint: [-0.055, 0.01, 0.072],
    highlightTint: [0.005, 0.018, 0.048],
    splitStrength: 0.68,
    whiteBalance: [0.91, 0.96, 1.07],
    gradeExposure: 0.98,
    contrast: 1.16,
    saturation: 0.84,
    vignette: 0.36,
    grain: 0.03,
  },
  fog: {
    shadowTint: [-0.02, 0.01, 0.038],
    highlightTint: [0.022, 0.028, 0.036],
    splitStrength: 0.4,
    whiteBalance: [0.96, 1.0, 1.03],
    gradeExposure: 1.02,
    contrast: 0.96,
    saturation: 0.82,
    vignette: 0.22,
    grain: 0.022,
  },
};

/**
 * Single fused cinematic colour-grading pass running after ACES OutputPass:
 * - Subtle white balance
 * - Cool shadows / warm highlights split-toning
 * - Fine exposure trim, mid-grey contrast & Rec.709 saturation
 * - Subtle elliptical vignette & animated film grain
 */
const CinematicGradeShader = {
  uniforms: {
    tDiffuse: { value: null },
    uShadowTint: { value: new THREE.Vector3(-0.03, 0.008, 0.055) },
    uHighlightTint: { value: new THREE.Vector3(0.05, 0.025, -0.018) },
    uSplitStrength: { value: 0.65 },
    uWhiteBalance: { value: new THREE.Vector3(0.96, 0.99, 1.05) },
    uGradeExposure: { value: 1.02 },
    uContrast: { value: 1.12 },
    uSaturation: { value: 1.08 },
    uVignette: { value: 0.26 },
    uGrain: { value: 0.02 },
    uTime: { value: 0.0 },
  },
  vertexShader: `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: `
    uniform sampler2D tDiffuse;
    uniform vec3 uShadowTint;
    uniform vec3 uHighlightTint;
    uniform float uSplitStrength;
    uniform vec3 uWhiteBalance;
    uniform float uGradeExposure;
    uniform float uContrast;
    uniform float uSaturation;
    uniform float uVignette;
    uniform float uGrain;
    uniform float uTime;
    varying vec2 vUv;

    float filmHash(vec2 p) {
      vec3 p3 = fract(vec3(p.xyx) * 0.1031);
      p3 += dot(p3, p3.yzx + 33.33);
      return fract((p3.x + p3.y) * p3.z);
    }

    void main() {
      vec4 texel = texture2D(tDiffuse, vUv);
      vec3 col = texel.rgb;

      // 1. White balance & gentle exposure trim
      col *= uWhiteBalance * uGradeExposure;

      // 2. Perceptual luminance & split toning (cool shadows, warm highlights)
      float luma = dot(col, vec3(0.2126, 0.7152, 0.0722));
      float shadowMask = 1.0 - smoothstep(0.0, 0.56, luma);
      float highlightMask = smoothstep(0.42, 1.0, luma);
      col += uShadowTint * shadowMask * uSplitStrength;
      col += uHighlightTint * highlightMask * uSplitStrength;

      // 3. Filmic contrast around mid-grey & luma-preserving saturation
      col = mix(vec3(0.5), col, uContrast);
      float gradedLuma = dot(col, vec3(0.2126, 0.7152, 0.0722));
      col = mix(vec3(gradedLuma), col, uSaturation);

      // 4. Subtle elliptical vignette preserving clear central road readability
      vec2 centered = vUv * 2.0 - 1.0;
      centered.x *= 0.88;
      float vig = smoothstep(0.52, 1.48, dot(centered, centered));
      col *= 1.0 - vig * uVignette;

      // 5. Subtle animated film grain to break sky/fog banding without muddying details
      if (uGrain > 0.001) {
        float g = filmHash(vUv * 512.0 + fract(uTime * 13.7) * 97.0) - 0.5;
        col += g * uGrain;
      }

      gl_FragColor = vec4(clamp(col, 0.0, 1.0), texel.a);
    }
  `,
};

/**
 * HDR Post-Processing Pipeline:
 * - HalfFloatType offscreen target preserves >1.0 emissive HDR luminance
 * - UnrealBloomPass extracts strictly bright emissive lights (threshold >= 1.0)
 * - OutputPass applies ACESFilmicToneMapping + sRGB encoding
 * - CinematicGradeShader applies split-toning, white balance, contrast, saturation, vignette & film grain
 * - Disabled automatically on low graphics settings or software WebGL
 */
export class PostProcessPipeline {
  private readonly renderer: THREE.WebGLRenderer;
  private readonly composer: EffectComposer;
  private readonly renderTarget: THREE.WebGLRenderTarget;
  private readonly bloomPass: UnrealBloomPass;
  private readonly outputPass: OutputPass;
  private readonly gradePass: ShaderPass;
  private bloomQuality: BloomQuality;
  private graphicsQuality: GraphicsQuality;
  private readonly isSoftwareGl: boolean;

  constructor(
    renderer: THREE.WebGLRenderer,
    scene: THREE.Scene,
    camera: THREE.Camera,
    initialBloom: BloomQuality,
    initialGraphics: GraphicsQuality,
    isSoftwareGl: boolean
  ) {
    this.renderer = renderer;
    this.bloomQuality = initialBloom;
    this.graphicsQuality = initialGraphics;
    this.isSoftwareGl = isSoftwareGl;

    const size = new THREE.Vector2();
    renderer.getDrawingBufferSize(size);
    const w = Math.max(1, size.x);
    const h = Math.max(1, size.y);

    this.renderTarget = new THREE.WebGLRenderTarget(w, h, {
      type: THREE.HalfFloatType,
      format: THREE.RGBAFormat,
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      depthBuffer: true,
      samples: isSoftwareGl || initialGraphics === 'low' || initialGraphics === 'medium' ? 0 : 2,
    });

    this.composer = new EffectComposer(renderer, this.renderTarget);
    this.composer.addPass(new RenderPass(scene, camera));

    const bloomScale =
      initialGraphics === 'ultra' ? 0.72 : initialBloom === 'high' && initialGraphics === 'high' ? 0.58 : 0.38;
    this.bloomPass = new UnrealBloomPass(
      new THREE.Vector2(
        Math.max(1, Math.floor(w * bloomScale)),
        Math.max(1, Math.floor(h * bloomScale))
      ),
      0.58,
      0.38,
      1.08
    );
    this.composer.addPass(this.bloomPass);

    this.outputPass = new OutputPass();
    this.composer.addPass(this.outputPass);

    this.gradePass = new ShaderPass(CinematicGradeShader);
    this.composer.addPass(this.gradePass);

    this.syncPassStates();
  }

  public get isActive(): boolean {
    return !this.isSoftwareGl && this.graphicsQuality !== 'low';
  }

  private syncPassStates(): void {
    this.bloomPass.enabled = this.isActive && this.bloomQuality !== 'off';
    this.gradePass.enabled = this.isActive;
  }

  public setQuality(bloomQuality: BloomQuality, graphicsQuality: GraphicsQuality): void {
    this.bloomQuality = bloomQuality;
    this.graphicsQuality = graphicsQuality;
    this.syncPassStates();

    const size = new THREE.Vector2();
    this.renderer.getDrawingBufferSize(size);
    const bloomScale =
      graphicsQuality === 'ultra'
        ? 0.72
        : graphicsQuality === 'high' && bloomQuality === 'high'
        ? 0.58
        : 0.38;
    this.bloomPass.resolution.set(
      Math.max(1, Math.floor(size.x * bloomScale)),
      Math.max(1, Math.floor(size.y * bloomScale))
    );
  }

  public updateBloomParams(strength: number, radius: number, threshold: number): void {
    if (this.bloomQuality === 'low' || this.graphicsQuality === 'medium') {
      this.bloomPass.strength = strength * 0.65;
      this.bloomPass.radius = radius * 0.85;
      this.bloomPass.threshold = Math.max(threshold, 1.12);
    } else {
      this.bloomPass.strength = strength;
      this.bloomPass.radius = radius;
      this.bloomPass.threshold = threshold;
    }
  }

  public updateColorGrading(profile: ColorGradingProfile, time: number): void {
    const u = this.gradePass.uniforms;
    u.uShadowTint.value.set(profile.shadowTint[0], profile.shadowTint[1], profile.shadowTint[2]);
    u.uHighlightTint.value.set(
      profile.highlightTint[0],
      profile.highlightTint[1],
      profile.highlightTint[2]
    );
    u.uSplitStrength.value = profile.splitStrength;
    u.uWhiteBalance.value.set(
      profile.whiteBalance[0],
      profile.whiteBalance[1],
      profile.whiteBalance[2]
    );
    u.uGradeExposure.value = profile.gradeExposure;
    u.uContrast.value = profile.contrast;
    u.uSaturation.value = profile.saturation;
    u.uVignette.value = profile.vignette;
    // Skip grain on medium mobile tier for crisp performance
    u.uGrain.value =
      this.graphicsQuality === 'high' || this.graphicsQuality === 'ultra'
        ? profile.grain
        : profile.grain * 0.4;
    u.uTime.value = time;
  }

  public resize(width: number, height: number, pixelRatio: number): void {
    this.composer.setPixelRatio(pixelRatio);
    this.composer.setSize(width, height);
    const bloomScale =
      this.graphicsQuality === 'ultra'
        ? 0.72
        : this.graphicsQuality === 'high' && this.bloomQuality === 'high'
        ? 0.58
        : 0.38;
    this.bloomPass.resolution.set(
      Math.max(1, Math.floor(width * pixelRatio * bloomScale)),
      Math.max(1, Math.floor(height * pixelRatio * bloomScale))
    );
  }

  public render(scene: THREE.Scene, camera: THREE.Camera): void {
    if (this.isActive) {
      this.composer.render();
    } else {
      this.renderer.render(scene, camera);
    }
  }

  public dispose(): void {
    this.bloomPass.dispose();
    this.outputPass.dispose();
    this.gradePass.dispose();
    this.renderTarget.dispose();
    this.composer.dispose();
  }
}
