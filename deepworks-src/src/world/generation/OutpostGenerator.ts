import { TileId, WallId, type WorldConfig } from '../../data/types/world';

export interface OutpostAnchor {
  anchorTx: number;
  floorTy: number;
  beaconTx: number;
  beaconTy: number;
}

export interface OutpostSample {
  tile: TileId;
  wall: WallId;
}

/**
 * Generates a deterministic Abandoned Mining Outpost shelter in the Upper Caverns
 * with:
 * - A flat, safe starting chamber & respawn beacon pad
 * - A stepped surface shaft leading to open air on the left
 * - A descending mine corridor leading into the procedural cave network on the right
 * - Exposed starter seams of Coal, Copper, and Iron along the shaft walls
 */
export class OutpostGenerator {
  getAnchor(config: WorldConfig, surfaceAtAnchor: number): OutpostAnchor {
    const anchorTx = Math.floor(config.widthTiles * 0.5);
    const floorTy = Math.min(config.heightTiles - 32, surfaceAtAnchor + 11);
    return {
      anchorTx,
      floorTy,
      beaconTx: anchorTx - 3,
      beaconTy: floorTy,
    };
  }

  sampleTile(
    config: WorldConfig,
    surfaceAtAnchor: number,
    wx: number,
    wy: number
  ): OutpostSample | undefined {
    const { anchorTx, floorTy } = this.getAnchor(config, surfaceAtAnchor);
    const dx = wx - anchorTx;
    const dy = wy - floorTy; // dy = 0 is the solid floor tile row; negative is upward

    // Quick bounding box rejection
    if (dx < -24 || dx > 28 || wy < surfaceAtAnchor - 4 || dy > 16) {
      return undefined;
    }

    // 1. Main Outpost Shelter (dx: -11..11, dy: -8..1)
    if (dx >= -11 && dx <= 11 && dy >= -8 && dy <= 1) {
      // Solid floor + sub-foundation
      if (dy === 0) {
        return {
          tile: Math.abs(dx) <= 9 ? TileId.RuinBrick : TileId.Stone,
          wall: WallId.RuinWall,
        };
      }
      if (dy === 1) {
        return {
          tile: Math.abs(dx) <= 9 ? TileId.AncientStone : TileId.Stone,
          wall: WallId.RuinWall,
        };
      }
      // Roof beam + glowing corner lanterns
      if (dy === -8 && dx >= -9 && dx <= 9) {
        const isLantern = dx === -7 || dx === 0 || dx === 7;
        return {
          tile: isLantern ? TileId.AncientStone : TileId.RuinBrick,
          wall: WallId.RuinWall,
        };
      }
      // Decorative support pillars flanking beacon
      if ((dx === -8 || dx === 8) && dy >= -7 && dy <= -5) {
        return { tile: TileId.WoodRoot, wall: WallId.RuinWall };
      }
      // Interior open room
      if (dy >= -7 && dy <= -1) {
        return { tile: TileId.Air, wall: WallId.RuinWall };
      }
    }

    // 2. Stepped Surface Access Shaft on the left (dx: -22..-10) climbing to surface
    if (dx >= -22 && dx <= -10) {
      const climbSteps = Math.max(0, -dx - 10); // 0..12
      const corridorFloorDy = -Math.floor(climbSteps * 0.9);
      if (dy >= corridorFloorDy - 4 && dy < corridorFloorDy) {
        return { tile: TileId.Air, wall: wy >= surfaceAtAnchor ? WallId.DirtWall : WallId.None };
      }
      if (dy === corridorFloorDy && wy >= surfaceAtAnchor - 1) {
        return {
          tile: climbSteps % 3 === 0 ? TileId.WoodRoot : TileId.Stone,
          wall: WallId.DirtWall,
        };
      }
    }

    // 3. Descending Mine Shaft & Starter Resources on the right (dx: 10..27, dy: -6..15)
    if (dx >= 10 && dx <= 27 && dy >= -6 && dy <= 15) {
      const stepDown = dx - 10; // 0..17
      const tunnelFloorDy = Math.floor(stepDown * 0.75); // descends 0..12 tiles

      if (dy >= tunnelFloorDy - 5 && dy < tunnelFloorDy) {
        // Timber arch every 6 tiles for visual outpost identity
        if (dy === tunnelFloorDy - 5 && stepDown > 1 && stepDown % 6 === 0) {
          return { tile: TileId.WoodRoot, wall: WallId.StoneWall };
        }
        return { tile: TileId.Air, wall: WallId.StoneWall };
      }

      // Stepped tunnel floor
      if (dy === tunnelFloorDy) {
        return {
          tile: stepDown % 4 === 0 ? TileId.WoodRoot : TileId.Stone,
          wall: WallId.StoneWall,
        };
      }

      // Exposed starter ore clusters along tunnel ceiling & floor lip so player has immediate targets
      if (dy === tunnelFloorDy + 1 && stepDown >= 2 && stepDown <= 5) {
        return { tile: TileId.CoalOre, wall: WallId.StoneWall };
      }
      if (dy === tunnelFloorDy + 1 && stepDown >= 7 && stepDown <= 10) {
        return { tile: TileId.CopperOre, wall: WallId.StoneWall };
      }
      if (dy === tunnelFloorDy - 6 && stepDown >= 4 && stepDown <= 6) {
        return { tile: TileId.CopperOre, wall: WallId.StoneWall };
      }
      if (dy === tunnelFloorDy + 1 && stepDown >= 12 && stepDown <= 15) {
        return { tile: TileId.IronOre, wall: WallId.StoneWall };
      }
    }

    return undefined;
  }
}
