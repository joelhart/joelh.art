import { NODE_DEFS } from '../data/resources';
import { clamp, fbm2D, hashCoords } from './rng';
import {
  CHUNK_SIZE,
  type BiomeId,
  type ChunkData,
  type Landmark,
  type NodeKind,
  type ResourceNode,
  type TerrainId,
  type TileData,
} from './types';

export function chunkKey(cx: number, cy: number): string {
  return `${cx},${cy}`;
}

export const CAVE_CENTER_TX = 1000;
export const CAVE_CENTER_TY = 0;
export const CAVE_RADIUS = 24;
export const SURFACE_BOUND = 96;

export function isCaveCoord(tx: number, ty: number): boolean {
  return Math.abs(tx - CAVE_CENTER_TX) <= 36 && Math.abs(ty - CAVE_CENTER_TY) <= 36;
}

export function isInsideSurfaceBounds(tx: number, ty: number): boolean {
  return Math.abs(tx) <= SURFACE_BOUND && Math.abs(ty) <= SURFACE_BOUND;
}

export function tileToChunk(tx: number, ty: number): { cx: number; cy: number; lx: number; ly: number } {
  const cx = Math.floor(tx / CHUNK_SIZE);
  const cy = Math.floor(ty / CHUNK_SIZE);
  const lx = ((tx % CHUNK_SIZE) + CHUNK_SIZE) % CHUNK_SIZE;
  const ly = ((ty % CHUNK_SIZE) + CHUNK_SIZE) % CHUNK_SIZE;
  return { cx, cy, lx, ly };
}

export class WorldGenerator {
  readonly seed: number;
  readonly seedString: string;
  private readonly riverPhase: number;
  private readonly riverFreq: number;

  constructor(seed: number, seedString: string) {
    this.seed = seed;
    this.seedString = seedString;
    this.riverPhase = (hashCoords(11, 29, seed) - 0.5) * 6;
    this.riverFreq = 0.065 + hashCoords(7, 19, seed) * 0.03;
  }

  // Believable winding downhill stream flowing north-west to south-east past the starting clearing
  private riverCenterX(ty: number): number {
    const base = 7.5;
    const meander = Math.sin(ty * this.riverFreq + this.riverPhase) * 3.8
      + Math.sin(ty * 0.021 - this.riverPhase * 0.7) * 5.2;
    return base + meander;
  }

  // Secondary tributary joining further out
  private tributaryDist(tx: number, ty: number): number {
    if (ty > -14) return 999;
    const cx = -18 + Math.sin(ty * 0.05 + this.riverPhase) * 4.5 + (ty + 14) * 0.18;
    return Math.abs(tx - cx);
  }

  sampleTile(tx: number, ty: number): TileData {
    // Dedicated subterranean cavern biome centered at (CAVE_CENTER_TX, CAVE_CENTER_TY)
    if (isCaveCoord(tx, ty)) {
      const lx = tx - CAVE_CENTER_TX;
      const ly = ty - CAVE_CENTER_TY;
      const dist = Math.hypot(lx, ly);
      const wallNoise = fbm2D(lx * 0.14 + 40, ly * 0.14 - 20, this.seed + 888, 3);
      const poolNoise = fbm2D(lx * 0.16 - 50, ly * 0.16 + 70, this.seed + 999, 2);
      const variant = Math.floor(hashCoords(tx + 99, ty - 77, this.seed + 999) * 4);
      const nearLadder = dist < 4.5;
      const isOuterWall = dist > CAVE_RADIUS - 3.5 + (wallNoise - 0.5) * 9;
      const isPillar = !nearLadder && dist > 6 && wallNoise > 0.72;
      const isPool = !nearLadder && !isOuterWall && !isPillar && poolNoise > 0.72 && dist > 7;
      if (isOuterWall || isPillar) {
        return { terrain: 'cave_wall', biome: 'caves', elevation: 0.9, moisture: 0.4, variant, walkable: false };
      }
      if (isPool) {
        return { terrain: 'cave_water', biome: 'caves', elevation: 0.1, moisture: 1.0, variant, walkable: false };
      }
      return { terrain: 'cave_floor', biome: 'caves', elevation: 0.25, moisture: 0.5, variant, walkable: true };
    }

    if (!isInsideSurfaceBounds(tx, ty)) {
      const variant = Math.floor(hashCoords(tx + 99, ty - 77, this.seed + 999) * 4);
      const rimDist = Math.max(Math.abs(tx) - SURFACE_BOUND, Math.abs(ty) - SURFACE_BOUND);
      return {
        terrain: rimDist >= 2 || variant % 2 === 0 ? 'snow_stone' : 'alpine_stone',
        biome: 'alpine',
        elevation: 1,
        moisture: 0.35,
        variant,
        walkable: false,
      };
    }

    const distOrigin = Math.hypot(tx, ty);
    const eNoise = fbm2D(tx * 0.038 + 100, ty * 0.038 - 40, this.seed, 4);
    const mNoise = fbm2D(tx * 0.046 - 75, ty * 0.046 + 130, this.seed + 777, 3);
    const detail = hashCoords(tx, ty, this.seed + 31);

    // Sculpt the starting valley into a gentle basin ringed by pine ridges
    const valleyPull = clamp(1 - distOrigin / 22, 0, 1);
    let elevation = clamp(eNoise * 0.92 + Math.max(0, (distOrigin - 18) * 0.0085) - valleyPull * 0.22, 0, 1);
    let moisture = clamp(mNoise * 0.95 + valleyPull * 0.12, 0, 1);

    // Carve main river valley downhill
    const rDist = Math.abs(tx - this.riverCenterX(ty));
    const tDist = this.tributaryDist(tx, ty);
    const riverDist = Math.min(rDist, tDist);
    const riverHalfWidth = 1.65 + fbm2D(tx * 0.12, ty * 0.12, this.seed + 511, 2) * 0.75;

    if (riverDist < riverHalfWidth + 3.2) {
      const pull = clamp(1 - riverDist / (riverHalfWidth + 3.2), 0, 1);
      elevation -= pull * 0.22;
      moisture = clamp(moisture + pull * 0.45, 0, 1);
    }

    // Determine biome
    let biome: BiomeId = 'pine_forest';
    if (riverDist < riverHalfWidth + 2.6 && elevation < 0.62) {
      biome = 'river_valley';
    } else if (distOrigin < 9.5) {
      biome = 'meadow';
    } else if (elevation > 0.71) {
      biome = 'alpine';
    } else if (elevation > 0.56 || (moisture < 0.37 && elevation > 0.45)) {
      biome = 'rocky_foothills';
    } else if (moisture > 0.52) {
      biome = 'pine_forest';
    } else {
      biome = 'meadow';
    }

    // Keep player spawn tile dry & walkable
    const nearSpawn = distOrigin < 3.4;
    const isNaturalFord = Math.abs(ty) >= 11 && (((ty % 26) + 26) % 26 === 13 || ((ty % 26) + 26) % 26 === 14);
    let terrain: TerrainId = 'grass';
    let walkable = true;

    if (!nearSpawn && !isNaturalFord && riverDist < riverHalfWidth - 0.55) {
      terrain = 'water_deep';
      walkable = false;
    } else if (!nearSpawn && !isNaturalFord && riverDist < riverHalfWidth) {
      terrain = 'water_shallow';
      walkable = false;
    } else if (riverDist < riverHalfWidth + 0.95 && !nearSpawn) {
      terrain = isNaturalFord && riverDist < riverHalfWidth ? 'rocky' : detail > 0.55 ? 'clay_shore' : 'sand';
    } else if (biome === 'alpine') {
      terrain = elevation > 0.81 ? 'snow_stone' : 'alpine_stone';
    } else if (biome === 'rocky_foothills') {
      terrain = elevation > 0.63 ? 'alpine_stone' : 'rocky';
    } else if (biome === 'pine_forest') {
      terrain = detail > 0.35 ? 'pine_floor' : 'grass';
    } else if (biome === 'river_valley') {
      terrain = detail > 0.7 ? 'sand' : 'grass';
    } else {
      // Natural valley clearing with subtle wildflowers and beaten dirt path toward cabin
      const onPath = Math.abs(ty - (-2 - tx * 0.25)) < 0.85 && tx > -7 && tx < 5;
      if (onPath) {
        terrain = 'dirt';
      } else {
        terrain = detail > 0.8 ? 'meadow_flower' : 'grass';
      }
    }

    const variant = Math.floor(hashCoords(tx + 99, ty - 77, this.seed + 999) * 4);
    return {
      terrain,
      biome,
      elevation: clamp(elevation, 0, 1),
      moisture,
      variant,
      walkable,
    };
  }

  generateChunk(cx: number, cy: number): ChunkData {
    const tiles: TileData[] = new Array(CHUNK_SIZE * CHUNK_SIZE);
    const nodes: ResourceNode[] = [];
    const landmarks: Landmark[] = [];
    const fog = new Uint8Array(CHUNK_SIZE * CHUNK_SIZE);

    const startTx = cx * CHUNK_SIZE;
    const startTy = cy * CHUNK_SIZE;

    for (let ly = 0; ly < CHUNK_SIZE; ly++) {
      for (let lx = 0; lx < CHUNK_SIZE; lx++) {
        const tx = startTx + lx;
        const ty = startTy + ly;
        tiles[ly * CHUNK_SIZE + lx] = this.sampleTile(tx, ty);
      }
    }

    // Place recognizable landmarks
    // 1. Abandoned wooden cabin in the starting valley (always in chunk -1, -1 or nearby clearing)
    const cabinTx = -5;
    const cabinTy = -4;
    if (
      cabinTx >= startTx && cabinTx < startTx + CHUNK_SIZE &&
      cabinTy >= startTy && cabinTy < startTy + CHUNK_SIZE
    ) {
      landmarks.push({
        id: 'landmark-start-cabin',
        kind: 'abandoned_cabin',
        name: 'Abandoned Timber Cabin',
        tx: cabinTx,
        ty: cabinTy,
        width: 3,
        height: 2,
        discovered: false,
        description: 'A weathered cedar cabin left by an old Sawtooth prospector. Could shelter a workbench someday.',
      });
    }

    // 2. Old mining site further into Rocky Foothills / Alpine
    const mineOffset = Math.floor((hashCoords(3, 5, this.seed) - 0.5) * 14);
    const mineTx = -22 + mineOffset;
    const mineTy = 19 + Math.floor((hashCoords(8, 2, this.seed) - 0.5) * 10);
    if (
      mineTx >= startTx && mineTx < startTx + CHUNK_SIZE &&
      mineTy >= startTy && mineTy < startTy + CHUNK_SIZE
    ) {
      landmarks.push({
        id: 'landmark-old-mine',
        kind: 'old_mine',
        name: 'Collapsed Mine Entrance',
        tx: mineTx,
        ty: mineTy,
        width: 2,
        height: 2,
        discovered: false,
        description: 'Rotting timbers frame a dark seam in the granite. Rich copper and iron lie nearby.',
      });
    }

    // 3. Granite Cave Entrance reachable from the starting valley (NW foothills ridge)
    const caveEntryTx = -10;
    const caveEntryTy = -9;
    if (
      caveEntryTx >= startTx && caveEntryTx < startTx + CHUNK_SIZE &&
      caveEntryTy >= startTy && caveEntryTy < startTy + CHUNK_SIZE
    ) {
      landmarks.push({
        id: 'landmark-cave-entrance',
        kind: 'cave_entrance',
        name: 'Sawtooth Cavern Entrance',
        tx: caveEntryTx,
        ty: caveEntryTy,
        width: 2,
        height: 2,
        discovered: false,
        description: 'A cool draft rises from a deep granite tunnel. Tap to descend into the Underground Caves.',
      });
    }

    // 4. Exit ladder inside the Underground Caves
    const exitTx = CAVE_CENTER_TX;
    const exitTy = CAVE_CENTER_TY - 1;
    if (
      exitTx >= startTx && exitTx < startTx + CHUNK_SIZE &&
      exitTy >= startTy && exitTy < startTy + CHUNK_SIZE
    ) {
      landmarks.push({
        id: 'landmark-cave-exit',
        kind: 'cave_exit',
        name: 'Surface Rope Ladder',
        tx: exitTx,
        ty: exitTy,
        width: 1,
        height: 1,
        discovered: true,
        description: 'Climbs straight back up to the mountain valley daylight.',
      });
    }

    // Clear footprints for landmarks inside this chunk (keep cabin clear even across boundary)
    const occupied = new Set<string>();
    const reserve = (tx: number, ty: number) => occupied.add(`${tx},${ty}`);
    for (let y = cabinTy - 1; y <= cabinTy + 2; y++) {
      for (let x = cabinTx - 1; x <= cabinTx + 3; x++) {
        reserve(x, y);
      }
    }
    for (let y = caveEntryTy - 1; y <= caveEntryTy + 2; y++) {
      for (let x = caveEntryTx - 1; x <= caveEntryTx + 2; x++) {
        reserve(x, y);
      }
    }
    for (let y = exitTy - 1; y <= exitTy + 2; y++) {
      for (let x = exitTx - 1; x <= exitTx + 1; x++) {
        reserve(x, y);
      }
    }
    // Keep immediate player spawn clearing open
    for (let y = -2; y <= 2; y++) {
      for (let x = -2; x <= 2; x++) {
        reserve(x, y);
      }
    }

    // Curated starter resources right around the valley clearing so first 30 seconds feel awesome!
    const starterPlacements: Array<[number, number, NodeKind]> = [
      [-3, 2, 'berry_bush'],
      [2, 2, 'herb_patch'],
      [-2, -3, 'flower_clump'],
      [3, -2, 'pine_tree'],
      [-4, 3, 'pine_tree'],
      [1, 4, 'pine_tree'],
      [4, 3, 'stone_boulder'],
      [-6, 1, 'stone_boulder'],
      [3, -5, 'copper_vein'],
      [-1, 3, 'dead_pine'],
      [-7, -1, 'resin_stump'],
      [2, 5, 'fiber_reeds'],
      [-1, 6, 'clay_bank'],
      [4, 6, 'sand_patch'],
      [-3, 5, 'copper_vein'],
    ];

    for (let i = 0; i < starterPlacements.length; i++) {
      const [sx, sy, kind] = starterPlacements[i];
      if (sx < startTx || sx >= startTx + CHUNK_SIZE || sy < startTy || sy >= startTy + CHUNK_SIZE) {
        continue;
      }
      const tile = tiles[(sy - startTy) * CHUNK_SIZE + (sx - startTx)];
      if (!tile.walkable) continue;
      const def = NODE_DEFS[kind];
      nodes.push({
        id: `n-${sx}-${sy}`,
        kind,
        tx: sx,
        ty: sy,
        charges: def.maxCharges,
        maxCharges: def.maxCharges,
        depletedAt: null,
        variant: Math.floor(hashCoords(sx, sy, this.seed + 41) * 3),
      });
      reserve(sx, sy);
    }

    // Procedural biome-appropriate resource placement
    for (let ly = 0; ly < CHUNK_SIZE; ly++) {
      for (let lx = 0; lx < CHUNK_SIZE; lx++) {
        const tx = startTx + lx;
        const ty = startTy + ly;
        const key = `${tx},${ty}`;
        if (occupied.has(key)) continue;

        const tile = tiles[ly * CHUNK_SIZE + lx];
        if (!tile.walkable) continue;

        // Avoid blocking dirt path
        if (tile.terrain === 'dirt') continue;

        const r = hashCoords(tx, ty, this.seed + 2029);
        const cluster = fbm2D(tx * 0.16, ty * 0.16, this.seed + 313, 2);
        let kind: NodeKind | null = null;

        if (tile.biome === 'pine_forest') {
          if (r < 0.19 + cluster * 0.12) kind = 'pine_tree';
          else if (r > 0.965) kind = 'resin_stump';
          else if (r > 0.94) kind = 'dead_pine';
          else if (r > 0.915) kind = 'berry_bush';
          else if (r > 0.895) kind = 'herb_patch';
          else if (r > 0.882) kind = 'stone_boulder';
        } else if (tile.biome === 'meadow') {
          if (r < 0.055) kind = 'pine_tree';
          else if (r < 0.095) kind = 'berry_bush';
          else if (r < 0.125) kind = 'herb_patch';
          else if (r < 0.16) kind = 'flower_clump';
          else if (r > 0.975) kind = 'stone_boulder';
        } else if (tile.biome === 'river_valley') {
          if (tile.terrain === 'clay_shore' && r < 0.24) kind = 'clay_bank';
          else if (tile.terrain === 'sand' && r < 0.22) kind = 'sand_patch';
          else if (r > 0.86) kind = 'fiber_reeds';
          else if (r < 0.06) kind = 'pine_tree';
          else if (r > 0.79 && r <= 0.83) kind = 'herb_patch';
        } else if (tile.biome === 'rocky_foothills') {
          if (r < 0.13) kind = 'stone_boulder';
          else if (r < 0.168) kind = 'copper_vein';
          else if (r < 0.196) kind = 'iron_vein';
          else if (r > 0.955) kind = 'pine_tree';
        } else if (tile.biome === 'alpine') {
          if (r < 0.105) kind = 'stone_boulder';
          else if (r < 0.132) kind = 'iron_vein';
          else if (r < 0.154) kind = 'silver_outcrop';
          else if (r < 0.172) kind = 'quartz_cluster';
          else if (r < 0.184) kind = 'crystal_spire';
        } else if (tile.biome === 'caves') {
          if (r < 0.06) kind = 'stone_boulder';
          else if (r < 0.095) kind = 'copper_vein';
          else if (r < 0.135) kind = 'iron_vein';
          else if (r < 0.175) kind = 'silver_outcrop';
          else if (r < 0.215) kind = 'quartz_cluster';
          else if (r < 0.245) kind = 'crystal_spire';
        }

        if (kind) {
          const def = NODE_DEFS[kind];
          nodes.push({
            id: `n-${tx}-${ty}`,
            kind,
            tx,
            ty,
            charges: def.maxCharges,
            maxCharges: def.maxCharges,
            depletedAt: null,
            variant: Math.floor(hashCoords(tx + 7, ty + 13, this.seed + 88) * 3),
          });
        }
      }
    }

    return { cx, cy, tiles, nodes, landmarks, fog };
  }
}
