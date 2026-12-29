import { BiomeId, TileId, WallId, type WorldConfig } from '../../data/types/world';
import { fbm2D, hashFloat, worleyF1 } from './Noise';

export interface CaveSampleResult {
  carvedAir: boolean;
  isLargeCavern: boolean;
  cavernCellDist: number;
  ruinOverride?: { tile: TileId; wall: WallId };
}

export class CaveGenerator {
  sampleCaveAndRuins(
    config: WorldConfig,
    wx: number,
    wy: number,
    surfaceY: number,
    biome: BiomeId,
    depthRatio: number
  ): CaveSampleResult {
    if (wy < surfaceY || wy >= config.heightTiles - 5) {
      return { carvedAir: false, isLargeCavern: false, cavernCellDist: 1 };
    }

    const seed = config.seed;
    const density = Math.max(0.5, Math.min(1.5, config.generation.caveDensity));

    // Check modular Ancient Ruins chambers before natural cave carving
    if (biome === BiomeId.AncientRuins && wy > surfaceY + 14) {
      const ruinTile = this.sampleAncientRuinStructure(seed, wx, wy);
      if (ruinTile) {
        return {
          carvedAir: ruinTile.tile === TileId.Air,
          isLargeCavern: false,
          cavernCellDist: 1,
          ruinOverride: ruinTile,
        };
      }
    }

    // Domain warp coordinates for organic winding caves
    const warpX = fbm2D(seed, wx * 0.022, wy * 0.022, 2, 2, 0.5, 701) * 10;
    const warpY = fbm2D(seed, wx * 0.022, wy * 0.022, 2, 2, 0.5, 709) * 8;
    const cx = wx + warpX;
    const cy = wy + warpY;

    // 1. Branching winding tunnels (zero-band intersection of smooth 2D fBm)
    const tunnelA = Math.abs(fbm2D(seed, cx * 0.026, cy * 0.032, 3, 2, 0.5, 719));
    const tunnelB = Math.abs(fbm2D(seed, cx * 0.021 + 37, cy * 0.025 - 19, 3, 2, 0.5, 727));
    const tunnelBand = 0.088 * density;
    const isBranchTunnel = tunnelA < tunnelBand && tunnelB < 0.42;

    // Secondary narrow lateral passages
    const subTunnel = Math.abs(fbm2D(seed, cx * 0.038, cy * 0.044, 2, 2, 0.5, 733));
    const isNarrowPassage = subTunnel < 0.048 * density && depthRatio > 0.05;

    // 2. Vertical shafts & deep chasms (anisotropic X-compressed noise)
    const shaftBand = Math.abs(fbm2D(seed, cx * 0.052, cy * 0.009, 2, 2, 0.5, 743));
    const shaftMask = fbm2D(seed, wx * 0.012, wy * 0.01, 2, 2, 0.5, 751);
    const isVerticalShaft = shaftBand < 0.046 * density && shaftMask > 0.14;

    // 3. Large natural caverns & chambers (Worley cellular vaults + modulation)
    const cellDist = worleyF1(seed, cx * 0.021, cy * 0.028, 0.82, 761);
    const cavernNoise = fbm2D(seed, wx * 0.014, wy * 0.016, 2, 2, 0.5, 769);
    const cavernThreshold = (0.31 + Math.max(0, cavernNoise) * 0.16) * Math.sqrt(density);
    const isLargeCavern = cellDist < cavernThreshold && wy > surfaceY + 7;

    // 4. Isolated cozy mineral pockets
    const pocket = fbm2D(seed, wx * 0.055, wy * 0.055, 2, 2, 0.5, 787);
    const isIsolatedPocket = pocket > 0.57 && wy > surfaceY + 10;

    // Surface entrance suppression so the surface doesn't look Swiss-cheesed everywhere
    let carved = isBranchTunnel || isNarrowPassage || isVerticalShaft || isLargeCavern || isIsolatedPocket;
    if (wy - surfaceY <= 6) {
      const entranceGate = fbm2D(seed, wx * 0.024, 0, 2, 2, 0.5, 797);
      carved = carved && entranceGate > 0.24 && (isBranchTunnel || isVerticalShaft);
    }

    return {
      carvedAir: carved,
      isLargeCavern,
      cavernCellDist: cellDist,
    };
  }

  /**
   * Deterministic modular ruin layout evaluated on a 48x32 tile structural grid.
   * Aligns across chunk seams seamlessly.
   */
  private sampleAncientRuinStructure(
    seed: number,
    wx: number,
    wy: number
  ): { tile: TileId; wall: WallId } | undefined {
    const cellW = 48;
    const cellH = 28;
    const gx = Math.floor(wx / cellW);
    const gy = Math.floor(wy / cellH);

    // ~45% of grid cells in AncientRuins pockets contain a structured ruin vault
    if (hashFloat(seed, gx, gy, 811) > 0.48) {
      return undefined;
    }

    const lx = ((wx % cellW) + cellW) % cellW;
    const ly = ((wy % cellH) + cellH) % cellH;

    const roomW = 24 + Math.floor(hashFloat(seed, gx, gy, 821) * 14);
    const roomH = 12 + Math.floor(hashFloat(seed, gx, gy, 823) * 8);
    const ox = Math.floor((cellW - roomW) * 0.5);
    const oy = Math.floor((cellH - roomH) * 0.5);

    const rx = lx - ox;
    const ry = ly - oy;
    if (rx < 0 || ry < 0 || rx >= roomW || ry >= roomH) {
      return undefined;
    }

    const isOuterWall = rx === 0 || rx === roomW - 1 || ry === 0 || ry === roomH - 1;
    const isMidFloor = ry === Math.floor(roomH * 0.5) && rx > 3 && rx < roomW - 4;
    const hasDoorwayGap = Math.abs(ry - (roomH - 3)) <= 1 || Math.abs(ry - Math.floor(roomH * 0.25)) <= 1;

    if (isOuterWall) {
      if ((rx === 0 || rx === roomW - 1) && hasDoorwayGap) {
        return { tile: TileId.Air, wall: WallId.RuinWall };
      }
      // Subtle weathered breach
      if (hashFloat(seed, wx, wy, 829) > 0.88) {
        return { tile: TileId.Air, wall: WallId.RuinWall };
      }
      return { tile: TileId.RuinBrick, wall: WallId.RuinWall };
    }

    if (isMidFloor && rx % 5 !== 0) {
      return { tile: TileId.RuinBrick, wall: WallId.RuinWall };
    }

    // Carved decorative pillars
    if ((rx === 5 || rx === roomW - 6 || rx === Math.floor(roomW * 0.5)) && ry > 1 && ry < roomH - 1) {
      return { tile: TileId.AncientStone, wall: WallId.RuinWall };
    }

    return { tile: TileId.Air, wall: WallId.RuinWall };
  }
}
