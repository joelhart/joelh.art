import { getTileDef } from '../data/tiles';
import { CHUNK_SIZE, TileId, WallId } from '../types/world';
import { WorldManager } from './WorldManager';

const MAX_LIGHT = 15;

export class LightingEngine {
  /**
   * Computes skylight + BFS emissive block lighting across a bounded active tile window
   * centered around the camera / loaded chunks. Writes values (0..15) into chunk.light.
   */
  public recomputeRegion(
    world: WorldManager,
    centerTileX: number,
    centerTileY: number,
    skyLightLevel: number,
  ): void {
    const radiusX = 64;
    const radiusY = 48;

    const minX = Math.max(0, centerTileX - radiusX);
    const maxX = Math.min(world.widthTiles - 1, centerTileX + radiusX);
    const minY = Math.max(0, centerTileY - radiusY);
    const maxY = Math.min(world.heightTiles - 1, centerTileY + radiusY);

    const width = maxX - minX + 1;
    const height = maxY - minY + 1;
    if (width <= 0 || height <= 0) return;

    const grid = new Uint8Array(width * height);
    const queueX = new Int32Array(width * height * 2);
    const queueY = new Int32Array(width * height * 2);
    let qHead = 0;
    let qTail = 0;

    const clampedSky = Math.max(3, Math.min(MAX_LIGHT, Math.round(skyLightLevel)));

    // 1. Seed top-down sky light & emissive blocks
    for (let tx = minX; tx <= maxX; tx++) {
      const surfaceY = world.getSurfaceY(tx);
      for (let ty = minY; ty <= maxY; ty++) {
        const tile = world.getTile(tx, ty);
        const wall = world.getWall(tx, ty);
        const def = getTileDef(tile);
        const gx = tx - minX;
        const gy = ty - minY;
        const gIdx = gy * width + gx;

        let seedLight = 0;

        // Open sky above surface without background walls receives direct ambient sky light
        if (tile === TileId.Air && wall === WallId.None && ty <= surfaceY + 1) {
          seedLight = clampedSky;
        } else if (ty < surfaceY && !def.blocksLight && wall === WallId.None) {
          seedLight = Math.max(seedLight, clampedSky);
        }

        if (def.lightEmission > seedLight) {
          seedLight = def.lightEmission;
        }

        if (seedLight > 0) {
          grid[gIdx] = seedLight;
          queueX[qTail] = tx;
          queueY[qTail] = ty;
          qTail++;
        }
      }
    }

    // 2. Fast 4-neighbor BFS flood fill
    const dirs = [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ];

    while (qHead < qTail) {
      const tx = queueX[qHead];
      const ty = queueY[qHead];
      qHead++;

      const gx = tx - minX;
      const gy = ty - minY;
      const currentLight = grid[gy * width + gx];
      if (currentLight <= 1) continue;

      for (let d = 0; d < 4; d++) {
        const nx = tx + dirs[d][0];
        const ny = ty + dirs[d][1];
        if (nx < minX || nx > maxX || ny < minY || ny > maxY) continue;

        const tile = world.getTile(nx, ny);
        const def = getTileDef(tile);
        const attenuation = def.blocksLight ? 3 : 1;
        const nextLight = currentLight - attenuation;
        if (nextLight <= 0) continue;

        const nIdx = (ny - minY) * width + (nx - minX);
        if (nextLight > grid[nIdx]) {
          grid[nIdx] = nextLight;
          if (qTail < queueX.length) {
            queueX[qTail] = nx;
            queueY[qTail] = ny;
            qTail++;
          }
        }
      }
    }

    // 3. Flush into loaded chunks and flag render updates if light changed
    const minCx = Math.floor(minX / CHUNK_SIZE);
    const maxCx = Math.floor(maxX / CHUNK_SIZE);
    const minCy = Math.floor(minY / CHUNK_SIZE);
    const maxCy = Math.floor(maxY / CHUNK_SIZE);

    for (let cy = minCy; cy <= maxCy; cy++) {
      for (let cx = minCx; cx <= maxCx; cx++) {
        const chunk = world.getChunkIfLoaded(cx, cy);
        if (!chunk) continue;

        const startX = cx * CHUNK_SIZE;
        const startY = cy * CHUNK_SIZE;
        let changed = false;

        for (let ly = 0; ly < CHUNK_SIZE; ly++) {
          const ty = startY + ly;
          if (ty < minY || ty > maxY) continue;
          const gy = ty - minY;

          for (let lx = 0; lx < CHUNK_SIZE; lx++) {
            const tx = startX + lx;
            if (tx < minX || tx > maxX) continue;
            const gx = tx - minX;
            const cIdx = ly * CHUNK_SIZE + lx;
            const newVal = grid[gy * width + gx];
            if (chunk.light[cIdx] !== newVal) {
              chunk.light[cIdx] = newVal;
              changed = true;
            }
          }
        }

        chunk.dirtyLight = false;
        if (changed) {
          chunk.dirtyRender = true;
        }
      }
    }
  }
}
