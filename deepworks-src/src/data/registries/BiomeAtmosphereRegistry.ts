export interface StrataAtmospherePreset {
  id: string;
  label: string;
  skyTopHex: number;
  skyBottomHex: number;
  farSilhouetteHex: number;
  midSilhouetteHex: number;
  nearSilhouetteHex: number;
  ambientGlowHex: number;
  emberColorHex: number;
}

export const SUBTERRANEAN_PRESETS: ReadonlyArray<StrataAtmospherePreset> = [
  {
    id: 'upper_workings',
    label: 'Upper Workings',
    skyTopHex: 0x0b0f17,
    skyBottomHex: 0x161f2c,
    farSilhouetteHex: 0x121923,
    midSilhouetteHex: 0x18212e,
    nearSilhouetteHex: 0x1e2736,
    ambientGlowHex: 0xe59524,
    emberColorHex: 0xf4b252,
  },
  {
    id: 'basalt_foundry',
    label: 'Basalt Foundry',
    skyTopHex: 0x0a0d13,
    skyBottomHex: 0x1c1922,
    farSilhouetteHex: 0x14151d,
    midSilhouetteHex: 0x1c1c26,
    nearSilhouetteHex: 0x24232f,
    ambientGlowHex: 0xd97724,
    emberColorHex: 0xf59e0b,
  },
];

export function getDefaultAtmosphere(): StrataAtmospherePreset {
  return SUBTERRANEAN_PRESETS[0];
}
