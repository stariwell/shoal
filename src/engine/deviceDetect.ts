/**
 * Mobile & Touch Browser Auto-Detection Engine
 *
 * Reliably detects mobile phone & compact touch browsers across portrait and landscape
 * orientations (viewport width, mobile User-Agent, and coarse-pointer touch heuristics)
 * so Shoal automatically switches to the Photoshop-Mobile Touch Workspace while still
 * allowing desktop override at any time.
 */

export interface DeviceEnvSnapshot {
  userAgent: string;
  width: number;
  height: number;
  coarsePointer: boolean;
  maxTouchPoints: number;
}

const MOBILE_PHONE_UA_RE =
  /Android.*Mobile|iPhone|iPod|Windows Phone|BlackBerry|IEMobile|Opera Mini|webOS|Mobile Safari/i;
const TABLET_UA_RE = /iPad|Android(?!.*Mobile)|Tablet|PlayBook|Silk/i;

export type TouchDeviceFormFactor = 'phone' | 'tablet' | 'desktop';

export function detectTouchDeviceMode(env: DeviceEnvSnapshot): TouchDeviceFormFactor {
  const width = Math.max(0, env.width);
  const height = Math.max(0, env.height);
  const minDim = Math.min(width, height);

  // 1. Smartphones (portrait or rotated landscape)
  if (MOBILE_PHONE_UA_RE.test(env.userAgent)) {
    return 'phone';
  }
  if (width > 0 && width < 640) {
    return 'phone';
  }

  // 2. Tablets (iPad, Android Tablet, iPadOS Safari reporting desktop UA with coarse touch pointer)
  if (TABLET_UA_RE.test(env.userAgent) && width <= 1366) {
    return 'tablet';
  }
  if (env.coarsePointer && env.maxTouchPoints > 0 && width <= 1366) {
    return minDim < 520 ? 'phone' : 'tablet';
  }
  // Responsive narrow tablet / split-screen breakpoint
  if (width > 0 && width < 1024) {
    return width < 768 ? 'phone' : 'tablet';
  }

  return 'desktop';
}

export function detectMobileBrowser(env: DeviceEnvSnapshot): boolean {
  return detectTouchDeviceMode(env) !== 'desktop';
}

export function readBrowserDeviceEnv(): DeviceEnvSnapshot {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') {
    return {
      userAgent: '',
      width: 1440,
      height: 900,
      coarsePointer: false,
      maxTouchPoints: 0,
    };
  }
  const coarsePointer =
    typeof window.matchMedia === 'function'
      ? window.matchMedia('(pointer: coarse)').matches
      : false;
  return {
    userAgent: navigator.userAgent || '',
    width: window.innerWidth,
    height: window.innerHeight,
    coarsePointer,
    maxTouchPoints: navigator.maxTouchPoints || 0,
  };
}
