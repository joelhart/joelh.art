export interface Vec2 {
  x: number;
  y: number;
}

export interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export type ViewportProfile = 'desktop' | 'mobile-portrait' | 'mobile-landscape';

export interface PlatformDimensions {
  width: number;
  height: number;
  dpr: number;
  hasTouch: boolean;
  profile: ViewportProfile;
}

export type GameStateId = 'BOOT' | 'PRELOAD' | 'MAIN_MENU' | 'WORLD_EXPLORE' | 'ERROR';

export interface OpResult<T = void> {
  ok: boolean;
  data?: T;
  error?: string;
}
