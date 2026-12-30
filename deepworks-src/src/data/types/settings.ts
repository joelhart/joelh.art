export type RendererPreference = 'auto' | 'webgl' | 'canvas';
export type TouchControlsMode = 'auto' | 'always' | 'off';
export type TouchLayoutPreset = 'split' | 'compact' | 'left-handed';

export interface UserSettings {
  rendererPreference: RendererPreference;
  defaultZoom: number;
  masterVolume: number;
  musicVolume: number;
  sfxVolume: number;
  ambientVolume: number;
  muted: boolean;
  touchControlsMode: TouchControlsMode;
  touchLayoutPreset: TouchLayoutPreset;
  reducedMotion: boolean;
  showDiagnosticsOverlay: boolean;
  developerToolsEnabled: boolean;
  unlimitedResourcesUnlocked: boolean;
  unlimitedResourcesEnabled: boolean;
}

export const DEFAULT_USER_SETTINGS: UserSettings = {
  rendererPreference: 'auto',
  defaultZoom: 2,
  masterVolume: 0.7,
  musicVolume: 0.45,
  sfxVolume: 0.85,
  ambientVolume: 0.5,
  muted: false,
  touchControlsMode: 'auto',
  touchLayoutPreset: 'split',
  reducedMotion: false,
  showDiagnosticsOverlay: false,
  developerToolsEnabled: false,
  unlimitedResourcesUnlocked: false,
  unlimitedResourcesEnabled: false,
};
