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

export function detectMobileBrowser(env: DeviceEnvSnapshot): boolean {
  const width = Math.max(0, env.width);
  const height = Math.max(0, env.height);
  const minDim = Math.min(width, height);

  // 1. Narrow mobile viewport (< 768px) always activates mobile touch studio
  if (width > 0 && width < 768) {
    return true;
  }

  // 2. Mobile smartphone browser UA (even rotated to landscape, e.g. 844×390 or 932×430)
  if (MOBILE_PHONE_UA_RE.test(env.userAgent)) {
    return true;
  }

  // 3. Touch tablet browsers (iPad / Android tablet) in compact portrait or narrow split-screen
  if (TABLET_UA_RE.test(env.userAgent) && width < 960) {
    return true;
  }

  // 4. Coarse-pointer touch-first browsers (e.g. modern iPadOS Safari reporting desktop UA)
  if (env.coarsePointer && env.maxTouchPoints > 0 && (width < 900 || minDim < 520)) {
    return true;
  }

  return false;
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
