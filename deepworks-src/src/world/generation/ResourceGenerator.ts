import {
  RESOURCE_DEPOSIT_RULES,
  type ResourceDepositRule,
} from '../../data/registries/ResourceRegistry';
import { BiomeId, TileId, type WorldConfig } from '../../data/types/world';
import { fbm2D, hashFloat } from './Noise';

export class ResourceGenerator {
  /**
   * Evaluates connected multi-chunk ore & crystal veins around (wx, wy).
   * Queries deterministic neighboring world-space lattice cells so veins naturally span chunk borders.
   */
  sampleOreAt(
    config: WorldConfig,
    wx: number,
    wy: number,
    currentTile: TileId,
    biome: BiomeId,
    depthRatio: number
  ): TileId {
    if (currentTile === TileId.Air || currentTile === TileId.Bedrock) {
      return currentTile;
    }

    const richness = Math.max(0.4, Math.min(2, config.generation.resourceRichness));
    const seed = config.seed;

    for (let rIdx = 0; rIdx < RESOURCE_DEPOSIT_RULES.length; rIdx++) {
      const rule = RESOURCE_DEPOSIT_RULES[rIdx];
      if (depthRatio < rule.minDepthRatio || depthRatio > rule.maxDepthRatio) {
        continue;
      }
      if (!rule.hostRocks.includes(currentTile)) {
        continue;
      }
      if (rule.preferredBiomes !== 'any' && !rule.preferredBiomes.includes(biome)) {
        // Allow very small off-biome occurrences only for common ores, never biome-signature crystals
        if (rule.rarity === 'rare') continue;
        if (hashFloat(seed, wx, wy, 900 + rIdx) > 0.2) continue;
      }

      if (this.matchesConnectedVein(seed, wx, wy, rule, rIdx, richness)) {
        return rule.tileId;
      }
    }

    return currentTile;
  }

  private matchesConnectedVein(
    seed: number,
    wx: number,
    wy: number,
    rule: ResourceDepositRule,
    saltOffset: number,
    richness: number
  ): boolean {
    const cellSize = rule.cellSizeTiles;
    const baseCx = Math.floor(wx / cellSize);
    const baseCy = Math.floor(wy / cellSize);
    const salt = 1200 + saltOffset * 53;

    // Slight domain warp makes veins look like fractured mineral seams instead of smooth ovals
    const jx = fbm2D(seed, wx * 0.14, wy * 0.14, 2, 2, 0.5, salt + 3) * 1.45;
    const jy = fbm2D(seed, wx * 0.14, wy * 0.14, 2, 2, 0.5, salt + 7) * 1.45;
    const sampleX = wx + jx;
    const sampleY = wy + jy;

    const effectiveChance = Math.min(0.95, rule.spawnChance * richness);

    for (let oy = -1; oy <= 1; oy++) {
      for (let ox = -1; ox <= 1; ox++) {
        const cx = baseCx + ox;
        const cy = baseCy + oy;
        const spawnRoll = hashFloat(seed, cx, cy, salt + 11);
        if (spawnRoll > effectiveChance) continue;

        const centerX = (cx + 0.15 + hashFloat(seed, cx, cy, salt + 17) * 0.7) * cellSize;
        const centerY = (cy + 0.15 + hashFloat(seed, cx, cy, salt + 23) * 0.7) * cellSize;

        // Tilted anisotropic vein axis
        const angle = hashFloat(seed, cx, cy, salt + 31) * Math.PI;
        const cosA = Math.cos(angle);
        const sinA = Math.sin(angle);
        const dx = sampleX - centerX;
        const dy = sampleY - centerY;

        const rx = dx * cosA + dy * sinA;
        const ry = -dx * sinA + dy * cosA;
        const radius = rule.veinRadiusTiles * (0.75 + hashFloat(seed, cx, cy, salt + 37) * 0.55);
        const normDist = Math.hypot(rx / rule.elongation, ry);

        if (normDist <= radius) {
          return true;
        }
      }
    }

    return false;
  }
}
