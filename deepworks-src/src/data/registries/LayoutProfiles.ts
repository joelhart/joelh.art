import type { ViewportProfile } from '../types/common';

export interface LayoutProfileConfig {
  profile: ViewportProfile;
  menuArrangement: 'left-column' | 'bottom-stack' | 'two-column-compact';
  hudScale: number;
  touchControlSizePx: number;
  touchBottomMarginPx: number;
  touchSideMarginPx: number;
  minButtonHeightPx: number;
  defaultCameraZoom: number;
  maxModalWidthPx: number;
}

export const LAYOUT_PROFILES: Record<ViewportProfile, LayoutProfileConfig> = {
  desktop: {
    profile: 'desktop',
    menuArrangement: 'left-column',
    hudScale: 1,
    touchControlSizePx: 48,
    touchBottomMarginPx: 20,
    touchSideMarginPx: 24,
    minButtonHeightPx: 42,
    defaultCameraZoom: 2,
    maxModalWidthPx: 540,
  },
  'mobile-portrait': {
    profile: 'mobile-portrait',
    menuArrangement: 'bottom-stack',
    hudScale: 0.94,
    touchControlSizePx: 52,
    touchBottomMarginPx: 18,
    touchSideMarginPx: 14,
    minButtonHeightPx: 46,
    defaultCameraZoom: 2.5,
    maxModalWidthPx: 440,
  },
  'mobile-landscape': {
    profile: 'mobile-landscape',
    menuArrangement: 'two-column-compact',
    hudScale: 0.9,
    touchControlSizePx: 46,
    touchBottomMarginPx: 12,
    touchSideMarginPx: 16,
    minButtonHeightPx: 44,
    defaultCameraZoom: 2,
    maxModalWidthPx: 620,
  },
};

export function getLayoutProfile(profile: ViewportProfile): LayoutProfileConfig {
  return LAYOUT_PROFILES[profile];
}
