export type RendererPreference = 'auto' | 'webgl' | 'canvas';
export type TouchControlsMode = 'auto' | 'always' | 'off';
export type TouchLayoutPreset = 'split' | 'compact' | 'left-handed';

export interface UserSettings {
  rendererPreference: RendererPreference;
  defaultZoom: number;
  masterVolume: number;
  muted: boolean;
  touchControlsMode: TouchControlsMode;
  touchLayoutPreset: TouchLayoutPreset;
  reducedMotion: boolean;
  showDiagnosticsOverlay: boolean;
  developerToolsEnabled: boolean;
}

export const DEFAULT_USER_SETTINGS: UserSettings = {
  rendererPreference: 'auto',
  defaultZoom: 2,
  masterVolume: 0.7,
  muted: false,
  touchControlsMode: 'auto',
  touchLayoutPreset: 'split',
  reducedMotion: false,
  showDiagnosticsOverlay: false,
  developerToolsEnabled: false,
};
