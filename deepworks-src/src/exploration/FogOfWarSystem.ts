import type { FogVisibility, SerializedFogState } from '../data/types/exploration';

export const FOG_CELL_SIZE_TILES = 4;

/**
 * Persistent coarse-grid Fog of War covering the entire underground world.
 * Each 32x32 chunk maps to an 8x8 grid of 4x4-tile sectors:
 * - 0 = unexplored (heavily shrouded)
 * - 1 = discovered (mapped silhouette visible, dimmed/blue-slate tinted)
 * - 2 = surveyed (active clear visibility from outpost, scanner, excavation, or lit machines)
 *
 * Compactly serialized as a string of digits ('0'|'1'|'2') per modified chunk.
 */
export class FogOfWarSystem {
  private readonly chunkGrids = new Map<string, Uint8Array>();
  private readonly cellSizeTiles: number;
  private chunkSizeTiles: number;
  private cellsPerChunkSide: number;
  private version = 1;

  constructor(chunkSizeTiles = 32, cellSizeTiles = FOG_CELL_SIZE_TILES) {
    this.chunkSizeTiles = chunkSizeTiles;
    this.cellSizeTiles = cellSizeTiles;
    this.cellsPerChunkSide = Math.max(1, Math.floor(chunkSizeTiles / cellSizeTiles));
  }

  configure(chunkSizeTiles: number): void {
    this.chunkSizeTiles = chunkSizeTiles;
    this.cellsPerChunkSide = Math.max(1, Math.floor(chunkSizeTiles / this.cellSizeTiles));
    this.chunkGrids.clear();
    this.version++;
  }

  clear(): void {
    this.chunkGrids.clear();
    this.version++;
  }

  getVersion(): number {
    return this.version;
  }

  getCellSizeTiles(): number {
    return this.cellSizeTiles;
  }

  getCellsPerChunkSide(): number {
    return this.cellsPerChunkSide;
  }

  getVisibilityAtTile(tx: number, ty: number): FogVisibility {
    const cx = Math.floor(tx / this.chunkSizeTiles);
    const cy = Math.floor(ty / this.chunkSizeTiles);
    const grid = this.chunkGrids.get(`${cx},${cy}`);
    if (!grid) return 0;
    const lx = Math.floor((tx - cx * this.chunkSizeTiles) / this.cellSizeTiles);
    const ly = Math.floor((ty - cy * this.chunkSizeTiles) / this.cellSizeTiles);
    if (lx < 0 || ly < 0 || lx >= this.cellsPerChunkSide || ly >= this.cellsPerChunkSide) return 0;
    return grid[ly * this.cellsPerChunkSide + lx] as FogVisibility;
  }

  isDiscovered(tx: number, ty: number): boolean {
    return this.getVisibilityAtTile(tx, ty) >= 1;
  }

  isSurveyed(tx: number, ty: number): boolean {
    return this.getVisibilityAtTile(tx, ty) === 2;
  }

  getChunkGrid(cx: number, cy: number): Uint8Array | undefined {
    return this.chunkGrids.get(`${cx},${cy}`);
  }

  hasAnyRevealedInChunk(cx: number, cy: number): boolean {
    return this.chunkGrids.has(`${cx},${cy}`);
  }

  /**
   * Reveals a circular region centered at world tile (centerTx, centerTy).
   * Inner radius becomes 'surveyed' (2); outer ring up to discoveredRadiusTiles becomes 'discovered' (1).
   */
  revealCircle(
    centerTx: number,
    centerTy: number,
    surveyedRadiusTiles: number,
    discoveredRadiusTiles: number,
    worldWidthTiles: number,
    worldHeightTiles: number
  ): number {
    const outerR = Math.max(surveyedRadiusTiles, discoveredRadiusTiles);
    const minTx = Math.max(0, Math.floor(centerTx - outerR));
    const maxTx = Math.min(worldWidthTiles - 1, Math.ceil(centerTx + outerR));
    const minTy = Math.max(0, Math.floor(centerTy - outerR));
    const maxTy = Math.min(worldHeightTiles - 1, Math.ceil(centerTy + outerR));

    const minCellX = Math.floor(minTx / this.cellSizeTiles);
    const maxCellX = Math.floor(maxTx / this.cellSizeTiles);
    const minCellY = Math.floor(minTy / this.cellSizeTiles);
    const maxCellY = Math.floor(maxTy / this.cellSizeTiles);

    const sR2 = surveyedRadiusTiles * surveyedRadiusTiles;
    const dR2 = outerR * outerR;
    let newlyRevealed = 0;

    for (let cyCell = minCellY; cyCell <= maxCellY; cyCell++) {
      const worldCellY = (cyCell + 0.5) * this.cellSizeTiles;
      const dy = worldCellY - centerTy;
      for (let cxCell = minCellX; cxCell <= maxCellX; cxCell++) {
        const worldCellX = (cxCell + 0.5) * this.cellSizeTiles;
        const dx = worldCellX - centerTx;
        const dist2 = dx * dx + dy * dy;
        if (dist2 > dR2) continue;

        const targetState: FogVisibility = dist2 <= sR2 ? 2 : 1;
        if (this.setCellState(cxCell, cyCell, targetState)) {
          newlyRevealed++;
        }
      }
    }

    if (newlyRevealed > 0) {
      this.version++;
    }
    return newlyRevealed;
  }

  /**
   * Reveals a horizontal band of open sky/surface tiles above or near the outpost shaft.
   */
  revealSurfaceBand(minTx: number, maxTx: number, surfaceTyAtX: (tx: number) => number, depthTiles = 4): void {
    let changed = 0;
    const startX = Math.max(0, Math.floor(minTx / this.cellSizeTiles)) * this.cellSizeTiles;
    for (let tx = startX; tx <= maxTx; tx += this.cellSizeTiles) {
      const surf = surfaceTyAtX(tx);
      for (let ty = Math.max(0, surf - 10); ty <= surf + depthTiles; ty += this.cellSizeTiles) {
        const cxCell = Math.floor(tx / this.cellSizeTiles);
        const cyCell = Math.floor(ty / this.cellSizeTiles);
        if (this.setCellState(cxCell, cyCell, ty <= surf + 1 ? 2 : 1)) {
          changed++;
        }
      }
    }
    if (changed > 0) this.version++;
  }

  /**
   * Promotes an entire chunk to at least `state` (used when migrating older saves' discoveredChunks).
   */
  revealChunkAtLeast(cx: number, cy: number, state: FogVisibility = 1): void {
    const key = `${cx},${cy}`;
    let grid = this.chunkGrids.get(key);
    if (!grid) {
      grid = new Uint8Array(this.cellsPerChunkSide * this.cellsPerChunkSide);
      this.chunkGrids.set(key, grid);
    }
    let changed = false;
    for (let i = 0; i < grid.length; i++) {
      if (grid[i] < state) {
        grid[i] = state;
        changed = true;
      }
    }
    if (changed) this.version++;
  }

  countDiscoveredCells(): number {
    let total = 0;
    for (const grid of this.chunkGrids.values()) {
      for (let i = 0; i < grid.length; i++) {
        if (grid[i] >= 1) total++;
      }
    }
    return total;
  }

  countSurveyedCells(): number {
    let total = 0;
    for (const grid of this.chunkGrids.values()) {
      for (let i = 0; i < grid.length; i++) {
        if (grid[i] === 2) total++;
      }
    }
    return total;
  }

  private setCellState(globalCellX: number, globalCellY: number, state: FogVisibility): boolean {
    const cx = Math.floor(globalCellX / this.cellsPerChunkSide);
    const cy = Math.floor(globalCellY / this.cellsPerChunkSide);
    const lx = globalCellX - cx * this.cellsPerChunkSide;
    const ly = globalCellY - cy * this.cellsPerChunkSide;
    const key = `${cx},${cy}`;
    let grid = this.chunkGrids.get(key);
    if (!grid) {
      if (state === 0) return false;
      grid = new Uint8Array(this.cellsPerChunkSide * this.cellsPerChunkSide);
      this.chunkGrids.set(key, grid);
    }
    const idx = ly * this.cellsPerChunkSide + lx;
    if (grid[idx] >= state) return false;
    grid[idx] = state;
    return true;
  }

  serialize(): SerializedFogState {
    const chunks: Record<string, string> = {};
    for (const [key, grid] of this.chunkGrids.entries()) {
      let s = '';
      let anyNonZero = false;
      for (let i = 0; i < grid.length; i++) {
        const v = grid[i];
        if (v > 0) anyNonZero = true;
        s += v === 2 ? '2' : v === 1 ? '1' : '0';
      }
      if (anyNonZero) {
        chunks[key] = s;
      }
    }
    return {
      cellSizeTiles: this.cellSizeTiles,
      chunks,
    };
  }

  hydrate(data?: SerializedFogState | null): void {
    this.chunkGrids.clear();
    if (!data || typeof data !== 'object' || !data.chunks) {
      this.version++;
      return;
    }
    const len = this.cellsPerChunkSide * this.cellsPerChunkSide;
    for (const [key, str] of Object.entries(data.chunks)) {
      if (typeof str !== 'string' || str.length === 0) continue;
      const grid = new Uint8Array(len);
      const count = Math.min(len, str.length);
      let any = false;
      for (let i = 0; i < count; i++) {
        const ch = str.charCodeAt(i);
        const val = ch === 50 ? 2 : ch === 49 ? 1 : 0;
        grid[i] = val;
        if (val > 0) any = true;
      }
      if (any) {
        this.chunkGrids.set(key, grid);
      }
    }
    this.version++;
  }
}
