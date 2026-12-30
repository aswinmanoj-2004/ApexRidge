import * as THREE from 'three';
import {
  BloomQuality,
  GraphicsQuality,
  ReflectionQuality,
  TargetFpsMode,
} from './types';

export interface QualityPreset {
  pixelRatioCap: number;
  shadowsEnabled: boolean;
  shadowMapSize: number;
  cameraFar: number;
  hudIntervalSec: number;
  defaultReflections: ReflectionQuality;
  defaultBloom: BloomQuality;
}

export const QUALITY_PRESETS: Record<GraphicsQuality, QualityPreset> = {
  low: {
    pixelRatioCap: 0.85,
    shadowsEnabled: false,
    shadowMapSize: 0,
    cameraFar: 680,
    hudIntervalSec: 0.083, // ~12Hz to save mobile CPU
    defaultReflections: 'off',
    defaultBloom: 'off',
  },
  medium: {
    pixelRatioCap: 1.1,
    shadowsEnabled: false,
    shadowMapSize: 0,
    cameraFar: 920,
    hudIntervalSec: 0.066, // ~15Hz
    defaultReflections: 'low',
    defaultBloom: 'low',
  },
  high: {
    pixelRatioCap: 1.5,
    shadowsEnabled: true,
    shadowMapSize: 1024,
    cameraFar: 1200,
    hudIntervalSec: 0.05, // ~20Hz
    defaultReflections: 'medium',
    defaultBloom: 'high',
  },
  ultra: {
    pixelRatioCap: 2.0,
    shadowsEnabled: true,
    shadowMapSize: 2048,
    cameraFar: 1450,
    hudIntervalSec: 0.05, // ~20Hz
    defaultReflections: 'high',
    defaultBloom: 'high',
  },
};

export interface CompressedTextureSupport {
  astc: boolean;
  etc2: boolean;
  s3tc: boolean;
  bptc: boolean;
  preferredFormat: 'astc' | 'etc2' | 'bptc' | 's3tc' | 'rgba';
}

export interface HardwareProfile {
  isMobile: boolean;
  isIos: boolean;
  isAndroid: boolean;
  recommendedQuality: GraphicsQuality;
  recommendedFps: TargetFpsMode;
  compression: CompressedTextureSupport;
}

export function detectCompressedTextureSupport(
  renderer: THREE.WebGLRenderer
): CompressedTextureSupport {
  const gl = renderer.getContext();
  const astc = Boolean(gl.getExtension('WEBGL_compressed_texture_astc'));
  const etc2 = Boolean(gl.getExtension('WEBGL_compressed_texture_etc'));
  const s3tc = Boolean(gl.getExtension('WEBGL_compressed_texture_s3tc'));
  const bptc = Boolean(gl.getExtension('EXT_texture_compression_bptc'));

  let preferredFormat: CompressedTextureSupport['preferredFormat'] = 'rgba';
  if (astc) preferredFormat = 'astc';
  else if (etc2) preferredFormat = 'etc2';
  else if (bptc) preferredFormat = 'bptc';
  else if (s3tc) preferredFormat = 's3tc';

  return { astc, etc2, s3tc, bptc, preferredFormat };
}

export function detectHardwareProfile(
  renderer: THREE.WebGLRenderer,
  isSoftwareGl: boolean
): HardwareProfile {
  const ua = typeof navigator !== 'undefined' ? navigator.userAgent : '';
  const isIos = /iPhone|iPad|iPod/i.test(ua);
  const isAndroid = /Android/i.test(ua);
  const isMobile =
    isIos ||
    isAndroid ||
    /Mobile|Tablet/i.test(ua) ||
    (typeof window !== 'undefined' && Math.min(window.innerWidth, window.innerHeight) < 640);

  const compression = detectCompressedTextureSupport(renderer);

  if (isSoftwareGl) {
    return {
      isMobile,
      isIos,
      isAndroid,
      recommendedQuality: 'high', // identical content; render cost handled by isSoftwareGl guards
      recommendedFps: 60,
      compression,
    };
  }

  const nav = navigator as Navigator & { deviceMemory?: number };
  const mem = nav.deviceMemory ?? (isMobile ? 4 : 8);
  const cores = navigator.hardwareConcurrency ?? (isMobile ? 4 : 8);

  const gl = renderer.getContext();
  const ext = gl.getExtension('WEBGL_debug_renderer_info');
  const gpu = String(gl.getParameter(ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER));

  const lowEndGpu = /Mali-4|Mali-T|Adreno\s*[234]|Adreno\s*50[0-9]|Adreno\s*610|PowerVR\s*GE|SGX/i.test(
    gpu
  );
  const highEndGpu = /RTX|GTX\s*1[06]|RX\s*[567]|Apple\s*M[1-9]|Apple\s*GPU|Adreno\s*(?:7|8)|Immortalis/i.test(
    gpu
  );

  let recommendedQuality: GraphicsQuality = 'high';
  let recommendedFps: TargetFpsMode = 60;

  if (isMobile) {
    if (lowEndGpu || mem <= 2 || cores <= 4) {
      recommendedQuality = 'low';
      recommendedFps = 30;
    } else if (mem <= 4 && !highEndGpu) {
      recommendedQuality = 'medium';
      recommendedFps = 60;
    } else if (highEndGpu || isIos) {
      recommendedQuality = 'high';
      recommendedFps = 60;
    } else {
      recommendedQuality = 'medium';
      recommendedFps = 60;
    }
  } else {
    if (highEndGpu && mem >= 8) {
      recommendedQuality = 'ultra';
    } else if (lowEndGpu || mem <= 4) {
      recommendedQuality = 'medium';
    } else {
      recommendedQuality = 'high';
    }
  }

  return {
    isMobile,
    isIos,
    isAndroid,
    recommendedQuality,
    recommendedFps,
    compression,
  };
}

/**
 * Zero-allocation adaptive resolution scaler.
 * Monitors smoothed frame times and subtly adjusts DPR multiplier (0.7..1.0)
 * to preserve responsive 30 FPS / 60 FPS gameplay during intense scenes.
 */
export class AdaptiveResolutionScaler {
  private scale = 1.0;
  private smoothedMs = 16.7;
  private sampleTimer = 0;
  private readonly minScale = 0.7;

  public reset(): void {
    this.scale = 1.0;
    this.smoothedMs = 16.7;
    this.sampleTimer = 0;
  }

  public get currentScale(): number {
    return this.scale;
  }

  /**
   * Returns a new scale if it changed meaningfully (> 0.04), otherwise null.
   */
  public recordFrame(rawDtSec: number, targetFps: TargetFpsMode): number | null {
    const ms = Math.min(Math.max(rawDtSec * 1000, 4), 120);
    this.smoothedMs = this.smoothedMs * 0.92 + ms * 0.08;
    this.sampleTimer += rawDtSec;

    if (this.sampleTimer < 1.25) return null;
    this.sampleTimer = 0;

    const budgetMs = targetFps === 30 ? 33.3 : 16.7;
    const prev = this.scale;

    if (this.smoothedMs > budgetMs * 1.22 && this.scale > this.minScale) {
      this.scale = Math.max(this.minScale, this.scale - 0.1);
    } else if (this.smoothedMs < budgetMs * 0.88 && this.scale < 1.0) {
      this.scale = Math.min(1.0, this.scale + 0.05);
    }

    return Math.abs(this.scale - prev) >= 0.04 ? this.scale : null;
  }
}
