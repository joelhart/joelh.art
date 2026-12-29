import { BiomeId, type WorldConfig } from '../../data/types/world';
import { fbm2D } from './Noise';

export interface EnvironmentalSample {
  biome: BiomeId;
  temperature: number; // -1 (glacial) .. +1 (volcanic)
  moisture: number;    // -1 (arid) .. +1 (flooded)
  resonance: number;   // -1 .. +1 (crystal anomaly)
  depthRatio: number;  // 0 (surface) .. 1 (mantle)
}

export class BiomeGenerator {
  sampleEnvironment(config: WorldConfig, wx: number, wy: number, surfaceY: number): EnvironmentalSample {
    const seed = config.seed;
    const totalDepth = Math.max(1, config.heightTiles - surfaceY);
    const depthRatio = Math.max(0, Math.min(1, (wy - surfaceY) / totalDepth));

    // Domain warp so biome borders weave organically instead of forming grid boxes
    const warpX = fbm2D(seed, wx * 0.008, wy * 0.008, 2, 2, 0.5, 101) * 26;
    const warpY = fbm2D(seed, wx * 0.008, wy * 0.008, 2, 2, 0.5, 202) * 18;
    const sx = wx + warpX;
    const sy = wy + warpY;

    const rawTemp = fbm2D(seed, sx * 0.0055, sy * 0.007, 3, 2, 0.5, 303);
    const rawMoist = fbm2D(seed, sx * 0.006, sy * 0.0075, 3, 2, 0.5, 404);
    const resonance = fbm2D(seed, sx * 0.0075, sy * 0.0085, 3, 2, 0.5, 505);
    const ruinSignal = fbm2D(seed, sx * 0.011, sy * 0.012, 2, 2, 0.5, 606);

    // Geothermal gradient warms with depth, while preserving cold & hot pockets
    const temperature = Math.max(-1, Math.min(1, rawTemp * 0.85 + (depthRatio - 0.45) * 0.72));
    const moisture = rawMoist;

    let biome = BiomeId.UpperCaverns;

    if (depthRatio >= 0.76) {
      if (temperature > 0.34) {
        biome = BiomeId.MagmaChambers;
      } else if (resonance > 0.42) {
        biome = BiomeId.CrystalCaverns;
      } else if (ruinSignal > 0.48) {
        biome = BiomeId.AncientRuins;
      } else {
        biome = BiomeId.TheAbyss;
      }
    } else if (depthRatio >= 0.14) {
      // Mid-strata: overlapping organic biome pockets influenced by environment
      if (ruinSignal > 0.46 && depthRatio > 0.22) {
        biome = BiomeId.AncientRuins;
      } else if (temperature > 0.36 && depthRatio > 0.42) {
        biome = BiomeId.MagmaChambers;
      } else if (temperature < -0.32 && depthRatio < 0.65) {
        biome = BiomeId.FrozenHollows;
      } else if (resonance > 0.30 && depthRatio > 0.26) {
        biome = BiomeId.CrystalCaverns;
      } else if (moisture > 0.34 && depthRatio < 0.68) {
        biome = BiomeId.FloodedDepths;
      } else if (moisture > 0.05 && temperature > -0.15 && depthRatio > 0.16 && depthRatio < 0.62) {
        biome = BiomeId.FungalDepths;
      } else {
        biome = BiomeId.UpperCaverns;
      }
    } else {
      // Near-surface zone: mostly Upper Caverns with occasional cold hollows or wet aquifers
      if (temperature < -0.45 && depthRatio > 0.06) {
        biome = BiomeId.FrozenHollows;
      } else if (moisture > 0.48 && depthRatio > 0.08) {
        biome = BiomeId.FloodedDepths;
      } else {
        biome = BiomeId.UpperCaverns;
      }
    }

    return { biome, temperature, moisture, resonance, depthRatio };
  }
}
