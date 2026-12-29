import type { PlatformDimensions, ViewportProfile } from '../data/types/common';

export function detectHasTouch(): boolean {
  if (typeof window === 'undefined') return false;
  const coarse = window.matchMedia?.('(pointer: coarse)').matches ?? false;
  const touchPoints = typeof navigator !== 'undefined' ? navigator.maxTouchPoints > 0 : false;
  return coarse || touchPoints || 'ontouchstart' in window;
}

export function classifyViewportProfile(width: number, height: number, hasTouch: boolean): ViewportProfile {
  const isPortrait = height > width;
  const shortestSide = Math.min(width, height);
  const compactViewport = width <= 920 || shortestSide <= 540;

  if (compactViewport || (hasTouch && width <= 1024)) {
    return isPortrait ? 'mobile-portrait' : 'mobile-landscape';
  }
  return 'desktop';
}

export function readPlatformDimensions(): PlatformDimensions {
  const width = Math.max(1, window.innerWidth || document.documentElement.clientWidth || 1280);
  const height = Math.max(1, window.innerHeight || document.documentElement.clientHeight || 720);
  const dpr = Math.min(3, Math.max(1, window.devicePixelRatio || 1));
  const hasTouch = detectHasTouch();
  const profile = classifyViewportProfile(width, height, hasTouch);
  return { width, height, dpr, hasTouch, profile };
}
