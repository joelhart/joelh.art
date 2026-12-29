export interface ParallaxStrataLayerSpec {
  depthFactor: number;
  baseYRatio: number;
  amplitude: number;
  frequency: number;
  colorHex: number;
  includePillarSilhouettes: boolean;
}

export const TITLE_PARALLAX_LAYERS: ReadonlyArray<ParallaxStrataLayerSpec> = [
  {
    depthFactor: 0.12,
    baseYRatio: 0.44,
    amplitude: 34,
    frequency: 0.005,
    colorHex: 0x111722,
    includePillarSilhouettes: false,
  },
  {
    depthFactor: 0.28,
    baseYRatio: 0.62,
    amplitude: 28,
    frequency: 0.009,
    colorHex: 0x161e2b,
    includePillarSilhouettes: true,
  },
  {
    depthFactor: 0.52,
    baseYRatio: 0.8,
    amplitude: 18,
    frequency: 0.015,
    colorHex: 0x1c2535,
    includePillarSilhouettes: false,
  },
];
