import { getRotatedFootprint } from '../data/registries/BuildingRegistry';
import type { BuildingDefinition, BuildingFootprint, RotationDegrees } from '../data/types/building';
import { TileId, WallId } from '../data/types/world';
import type { Player } from '../player/Player';
import type { WorldManager } from '../world/WorldManager';

export const MAX_BUILDING_REACH_TILES = 7.5;

export interface PlacementValidationResult {
  valid: boolean;
  reason: string | null;
  footprint: BuildingFootprint;
  occupiedTiles: Array<{ tx: number; ty: number }>;
}

function isSupportSolidOrWall(world: WorldManager, tx: number, ty: number): boolean {
  return world.isSolidCollision(tx, ty);
}

function isFloorOrPlatformSupport(world: WorldManager, tx: number, ty: number): boolean {
  return world.isSolidCollision(tx, ty) || world.isOneWayPlatform(tx, ty);
}

/**
 * Evaluates full multi-tile placement rules:
 * bounds, cross-chunk terrain obstruction, existing placed objects, player hitbox overlap,
 * reach distance, and structural support requirements.
 */
export function validateBuildingPlacement(
  def: BuildingDefinition,
  anchorTx: number,
  anchorTy: number,
  rotation: RotationDegrees,
  world: WorldManager,
  player?: Player | null
): PlacementValidationResult {
  const footprint = getRotatedFootprint(def, rotation);
  const occupiedTiles: Array<{ tx: number; ty: number }> = [];

  for (let dy = 0; dy < footprint.height; dy++) {
    for (let dx = 0; dx < footprint.width; dx++) {
      occupiedTiles.push({ tx: anchorTx + dx, ty: anchorTy + dy });
    }
  }

  // 1. Bounds, solid/liquid terrain, and existing placed object overlaps
  for (const cell of occupiedTiles) {
    if (!world.inBounds(cell.tx, cell.ty)) {
      return {
        valid: false,
        reason: 'Outside world bounds.',
        footprint,
        occupiedTiles,
      };
    }

    const tile = world.getTileCollisionSafe(cell.tx, cell.ty);
    if (tile !== TileId.Air) {
      return {
        valid: false,
        reason: 'Blocked by existing terrain.',
        footprint,
        occupiedTiles,
      };
    }

    if (world.placedObjects.getObjectAtTile(cell.tx, cell.ty)) {
      return {
        valid: false,
        reason: 'Overlaps an existing structure.',
        footprint,
        occupiedTiles,
      };
    }
  }

  // In characterless mode (player omitted), require discovered sector rather than player reach limit
  if (!player) {
    const anyDiscovered = occupiedTiles.some((c) => world.fogOfWar.isDiscovered(c.tx, c.ty));
    if (!anyDiscovered) {
      return {
        valid: false,
        reason: 'Survey this sector before constructing.',
        footprint,
        occupiedTiles,
      };
    }
  } else {
    // Legacy reach/hitbox check retained strictly if a caller explicitly passes a player instance
    const tilePx = world.getConfig().tileSizePx;
    const chest = player.getChestPosition();
    const minX = anchorTx * tilePx;
    const minY = anchorTy * tilePx;
    const maxX = (anchorTx + footprint.width) * tilePx;
    const maxY = (anchorTy + footprint.height) * tilePx;
    const closestX = Math.max(minX, Math.min(maxX, chest.x));
    const closestY = Math.max(minY, Math.min(maxY, chest.y));
    const reachDist = Math.hypot(closestX - chest.x, closestY - chest.y);
    if (reachDist > MAX_BUILDING_REACH_TILES * tilePx) {
      return {
        valid: false,
        reason: 'Target location is out of build reach.',
        footprint,
        occupiedTiles,
      };
    }

    if (def.rules.blocksPlayerCollision) {
      const pHalfW = player.hitbox.widthPx * 0.5 - 1;
      const pLeft = player.position.x - pHalfW;
      const pRight = player.position.x + pHalfW;
      const pTop = player.position.y - player.hitbox.heightPx + 1;
      const pBottom = player.position.y - 1;
      if (pRight > minX && pLeft < maxX && pBottom > minY && pTop < maxY) {
        return {
          valid: false,
          reason: 'Step clear of solid placement footprint.',
          footprint,
          occupiedTiles,
        };
      }
    }
  }

  // 4. Support constraints
  const support = def.rules.support;
  if (support === 'any_open') {
    return { valid: true, reason: null, footprint, occupiedTiles };
  }

  if (support === 'ground') {
    const supportTy = anchorTy + footprint.height;
    for (let dx = 0; dx < footprint.width; dx++) {
      if (!isFloorOrPlatformSupport(world, anchorTx + dx, supportTy)) {
        return {
          valid: false,
          reason: `Requires solid floor or platform under all ${footprint.width} base tile(s).`,
          footprint,
          occupiedTiles,
        };
      }
    }
    return { valid: true, reason: null, footprint, occupiedTiles };
  }

  if (support === 'doorway') {
    const supportTy = anchorTy + footprint.height;
    for (let dx = 0; dx < footprint.width; dx++) {
      if (!isFloorOrPlatformSupport(world, anchorTx + dx, supportTy)) {
        return {
          valid: false,
          reason: 'Door requires solid floor below.',
          footprint,
          occupiedTiles,
        };
      }
    }
    const hasSideOrLintel =
      isSupportSolidOrWall(world, anchorTx - 1, anchorTy) ||
      isSupportSolidOrWall(world, anchorTx + footprint.width, anchorTy) ||
      isSupportSolidOrWall(world, anchorTx, anchorTy - 1) ||
      world.getWallCollisionSafe(anchorTx, anchorTy) !== WallId.None;

    if (!hasSideOrLintel) {
      return {
        valid: false,
        reason: 'Door requires side frame, lintel, or cavern backwall.',
        footprint,
        occupiedTiles,
      };
    }
    return { valid: true, reason: null, footprint, occupiedTiles };
  }

  if (support === 'bridge_gap') {
    let hasAnchor = false;
    for (let dy = 0; dy < footprint.height; dy++) {
      if (
        isFloorOrPlatformSupport(world, anchorTx - 1, anchorTy + dy) ||
        isFloorOrPlatformSupport(world, anchorTx + footprint.width, anchorTy + dy)
      ) {
        hasAnchor = true;
        break;
      }
    }
    if (!hasAnchor) {
      for (let dx = 0; dx < footprint.width; dx++) {
        if (
          isFloorOrPlatformSupport(world, anchorTx + dx, anchorTy + footprint.height) ||
          world.getWallCollisionSafe(anchorTx + dx, anchorTy) !== WallId.None
        ) {
          hasAnchor = true;
          break;
        }
      }
    }
    if (!hasAnchor) {
      return {
        valid: false,
        reason: 'Connect bridge/platform to rock wall, backwall, or existing platform.',
        footprint,
        occupiedTiles,
      };
    }
    return { valid: true, reason: null, footprint, occupiedTiles };
  }

  if (support === 'ceiling_or_wall') {
    let hasMount = false;
    for (let dx = 0; dx < footprint.width; dx++) {
      if (isSupportSolidOrWall(world, anchorTx + dx, anchorTy - 1)) {
        hasMount = true;
        break;
      }
    }
    if (!hasMount) {
      for (let dy = 0; dy < footprint.height; dy++) {
        if (
          isSupportSolidOrWall(world, anchorTx - 1, anchorTy + dy) ||
          isSupportSolidOrWall(world, anchorTx + footprint.width, anchorTy + dy)
        ) {
          hasMount = true;
          break;
        }
      }
    }
    if (!hasMount) {
      for (const cell of occupiedTiles) {
        if (world.getWallCollisionSafe(cell.tx, cell.ty) !== WallId.None) {
          hasMount = true;
          break;
        }
      }
    }
    if (!hasMount) {
      return {
        valid: false,
        reason: 'Mount on ceiling, side wall, or cavern backwall.',
        footprint,
        occupiedTiles,
      };
    }
    return { valid: true, reason: null, footprint, occupiedTiles };
  }

  // 'wall_or_ground'
  let hasSupport = false;
  for (const cell of occupiedTiles) {
    if (
      isFloorOrPlatformSupport(world, cell.tx, cell.ty + 1) ||
      isSupportSolidOrWall(world, cell.tx, cell.ty - 1) ||
      isSupportSolidOrWall(world, cell.tx - 1, cell.ty) ||
      isSupportSolidOrWall(world, cell.tx + 1, cell.ty) ||
      world.getWallCollisionSafe(cell.tx, cell.ty) !== WallId.None ||
      (def.rules.isClimbable &&
        (world.isClimbable(cell.tx, cell.ty - 1) || world.isClimbable(cell.tx, cell.ty + 1)))
    ) {
      hasSupport = true;
      break;
    }
  }

  if (!hasSupport) {
    return {
      valid: false,
      reason: def.rules.isClimbable
        ? 'Attach ladder to wall, backwall, floor, or adjacent ladder.'
        : 'Attach to solid floor, wall, or cavern backwall.',
      footprint,
      occupiedTiles,
    };
  }

  return { valid: true, reason: null, footprint, occupiedTiles };
}
