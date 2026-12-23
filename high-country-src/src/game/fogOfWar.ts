import { tileToChunk } from './worldGen';
import { CHUNK_SIZE, type ChunkData } from './types';

export const PLAYER_VISION_RADIUS = 7.5; // tiles

export class FogOfWar {
  private lastVisible: Array<{ chunk: ChunkData; idx: number }> = [];

  /**
   * Demotes previously visible tiles back to explored (1), then illuminates tiles within radius.
   */
  update(
    playerTx: number,
    playerTy: number,
    radius: number,
    getChunk: (cx: number, cy: number) => ChunkData | undefined,
    extraLights: Array<{ tx: number; ty: number; radius: number }> = []
  ): boolean {
    // Demote previous live-visible tiles to explored
    for (let i = 0; i < this.lastVisible.length; i++) {
      const entry = this.lastVisible[i];
      if (entry.chunk.fog[entry.idx] === 2) {
        entry.chunk.fog[entry.idx] = 1;
      }
    }
    this.lastVisible.length = 0;

    let discoveredAny = false;
    const revealCircle = (cxTile: number, cyTile: number, r: number) => {
      const rCeil = Math.ceil(r);
      const rSq = r * r;
      for (let dy = -rCeil; dy <= rCeil; dy++) {
        for (let dx = -rCeil; dx <= rCeil; dx++) {
          if (dx * dx + dy * dy > rSq) continue;
          const tx = cxTile + dx;
          const ty = cyTile + dy;
          const { cx, cy, lx, ly } = tileToChunk(tx, ty);
          const chunk = getChunk(cx, cy);
          if (!chunk) continue;
          const idx = ly * CHUNK_SIZE + lx;
          if (chunk.fog[idx] === 0) {
            discoveredAny = true;
          }
          if (chunk.fog[idx] !== 2) {
            chunk.fog[idx] = 2;
            this.lastVisible.push({ chunk, idx });
          }
        }
      }
    };

    revealCircle(playerTx, playerTy, radius);
    for (let i = 0; i < extraLights.length; i++) {
      revealCircle(extraLights[i].tx, extraLights[i].ty, extraLights[i].radius);
    }
    return discoveredAny;
  }

  static getState(chunk: ChunkData, lx: number, ly: number): number {
    return chunk.fog[ly * CHUNK_SIZE + lx];
  }
}
