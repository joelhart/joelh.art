import type {
  DiscoveryKind,
  DiscoveryLandmark,
  SerializedDiscoveryState,
} from '../data/types/exploration';
import type { WorldConfig } from '../data/types/world';

function hashSeed(seed: number, index: number): number {
  let h = (seed ^ Math.imul(index + 1, 0x9e3779b1)) >>> 0;
  h = Math.imul(h ^ (h >>> 16), 0x85ebca6b) >>> 0;
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35) >>> 0;
  return (h ^ (h >>> 16)) >>> 0;
}

interface LandmarkTemplate {
  kind: DiscoveryKind;
  name: string;
  depthMin: number;
  depthMax: number;
  radiusTiles: number;
  atmosphericOnly: boolean;
  requiresSignalDetector?: boolean;
  accentHex: string;
  summary: string;
  detailNote: string;
}

const LANDMARK_TEMPLATES: LandmarkTemplate[] = [
  {
    kind: 'underground_lake',
    name: 'Still Aquifer Basin',
    depthMin: 0.14,
    depthMax: 0.28,
    radiusTiles: 12,
    atmosphericOnly: false,
    accentHex: '#38bdf8',
    summary: 'Calm subterranean basin fed by seepage fractures.',
    detailNote: 'Suitable source for fluid pumps and cooling intake lines.',
  },
  {
    kind: 'large_cavern',
    name: 'Echoing Limestone Vault',
    depthMin: 0.18,
    depthMax: 0.34,
    radiusTiles: 16,
    atmosphericOnly: true,
    accentHex: '#94a3b8',
    summary: 'Broad natural dome carved by ancient groundwater.',
    detailNote: 'Atmospheric formation — quiet drafts carry mineral dust along the upper ledges.',
  },
  {
    kind: 'crystal_formation',
    name: 'Lumina Prism Cluster',
    depthMin: 0.32,
    depthMax: 0.52,
    radiusTiles: 10,
    atmosphericOnly: false,
    accentHex: '#67e8f9',
    summary: 'Bioluminescent crystal spires resonating softly inside shale.',
    detailNote: 'Natural light illuminates nearby tunnels. Rare shards can be excavated.',
  },
  {
    kind: 'giant_fungal_grove',
    name: 'Amber Spore Terrace',
    depthMin: 0.28,
    depthMax: 0.46,
    radiusTiles: 14,
    atmosphericOnly: true,
    accentHex: '#a78bfa',
    summary: 'Overgrown shelf of tall subterranean fungi releasing slow spores.',
    detailNote: 'Purely ecological discovery — spore wisps drift calmly around the cap canopy.',
  },
  {
    kind: 'abandoned_facility',
    name: 'Collapsed Bore Station 4',
    depthMin: 0.24,
    depthMax: 0.44,
    radiusTiles: 11,
    atmosphericOnly: false,
    accentHex: '#f59e0b',
    summary: 'Rusted timber framing and silent survey stanchions from an earlier expedition.',
    detailNote: 'Left behind before the main shaft sealed. No structural hazard detected.',
  },
  {
    kind: 'frozen_pocket',
    name: 'Hoarfrost Permafrost Shelf',
    depthMin: 0.45,
    depthMax: 0.65,
    radiusTiles: 13,
    atmosphericOnly: true,
    accentHex: '#bae6fd',
    summary: 'Cold mineral-rich air pocket lined with crystalline frost veins.',
    detailNote: 'Atmospheric region — condensation freezes instantaneously against dark slate.',
  },
  {
    kind: 'unusual_formation',
    name: 'Basalt Organ Columns',
    depthMin: 0.42,
    depthMax: 0.72,
    radiusTiles: 11,
    atmosphericOnly: true,
    accentHex: '#cbd5e1',
    summary: 'Hexagonal cooling spires arranged in vertical acoustic rows.',
    detailNote: 'No resource yield beyond standard stone — documented for geological survey log.',
  },
  {
    kind: 'lava_chamber',
    name: 'Thermal Magma Vent',
    depthMin: 0.68,
    depthMax: 0.88,
    radiusTiles: 14,
    atmosphericOnly: false,
    accentHex: '#f97316',
    summary: 'High-heat cavern opening above molten rock currents.',
    detailNote: 'Environmental Sensors mark elevated heat zones across surrounding strata.',
  },
  {
    kind: 'ancient_ruin',
    name: 'Sub-Strata Monolith Chamber',
    depthMin: 0.56,
    depthMax: 0.84,
    radiusTiles: 12,
    atmosphericOnly: false,
    requiresSignalDetector: true,
    accentHex: '#c084fc',
    summary: 'Geometric masonry chamber emitting a low repeating harmonic pulse.',
    detailNote: 'Requires Ancient Signal Detector to resolve fully from surface scans.',
  },
];

/**
 * Deterministic environmental discovery registry.
 * Tracks atmospheric landmarks, ruins, aquifers, and natural formations seeded from world seed.
 */
export class DiscoveryManager {
  private landmarks: DiscoveryLandmark[] = [];

  clear(): void {
    this.landmarks = [];
  }

  generateForWorld(config: WorldConfig, outpostTx: number, outpostFloorTy: number): void {
    this.landmarks = [
      {
        id: 'lm_outpost',
        kind: 'outpost_base',
        name: 'Abandoned Mining Outpost',
        tx: outpostTx,
        ty: outpostFloorTy - 2,
        radiusTiles: 14,
        discovered: true,
        inspected: true,
        atmosphericOnly: false,
        accentHex: '#f59e0b',
        summary: 'Primary surface-linked operations shelter with leftover equipment.',
        detailNote: 'Includes shelter storage, expedition bench, damaged coal generator, and starter mining drill.',
      },
    ];

    const halfSpread = Math.max(80, Math.floor(config.widthTiles * 0.42));
    LANDMARK_TEMPLATES.forEach((tpl, idx) => {
      const h1 = hashSeed(config.seed, idx * 3 + 1);
      const h2 = hashSeed(config.seed, idx * 3 + 2);
      const offsetNorm = (h1 % 1000) / 1000; // 0..1
      let dx = Math.round((offsetNorm * 2 - 1) * halfSpread);
      if (Math.abs(dx) < 36) {
        dx = dx >= 0 ? 42 + (h1 % 32) : -42 - (h1 % 32);
      }
      const tx = Math.max(24, Math.min(config.widthTiles - 24, outpostTx + dx));
      const depthFrac = tpl.depthMin + ((h2 % 1000) / 1000) * (tpl.depthMax - tpl.depthMin);
      const ty = Math.max(
        outpostFloorTy + 18,
        Math.min(config.heightTiles - 28, Math.floor(config.heightTiles * depthFrac))
      );

      this.landmarks.push({
        id: `lm_${tpl.kind}_${idx}`,
        kind: tpl.kind,
        name: tpl.name,
        tx,
        ty,
        radiusTiles: tpl.radiusTiles,
        discovered: false,
        inspected: false,
        atmosphericOnly: tpl.atmosphericOnly,
        requiresSignalDetector: tpl.requiresSignalDetector,
        accentHex: tpl.accentHex,
        summary: tpl.summary,
        detailNote: tpl.detailNote,
      });
    });
  }

  getAll(): ReadonlyArray<DiscoveryLandmark> {
    return this.landmarks;
  }

  getDiscovered(): DiscoveryLandmark[] {
    return this.landmarks.filter((lm) => lm.discovered);
  }

  getLandmarkById(id: string): DiscoveryLandmark | null {
    return this.landmarks.find((lm) => lm.id === id) ?? null;
  }

  findLandmarkAtTile(tx: number, ty: number, onlyDiscovered = true): DiscoveryLandmark | null {
    let best: DiscoveryLandmark | null = null;
    let bestDist = Infinity;
    for (const lm of this.landmarks) {
      if (onlyDiscovered && !lm.discovered) continue;
      const dist = Math.hypot(lm.tx - tx, lm.ty - ty);
      if (dist <= Math.max(4, Math.min(8, lm.radiusTiles * 0.65)) && dist < bestDist) {
        best = lm;
        bestDist = dist;
      }
    }
    return best;
  }

  /**
   * Checks whether a scan pulse reveals any landmarks inside its radius.
   */
  revealInScan(
    centerTx: number,
    centerTy: number,
    radiusTiles: number,
    hasSignalDetector: boolean
  ): DiscoveryLandmark[] {
    const newlyFound: DiscoveryLandmark[] = [];
    for (const lm of this.landmarks) {
      if (lm.discovered) continue;
      if (lm.requiresSignalDetector && !hasSignalDetector) continue;
      const dist = Math.hypot(lm.tx - centerTx, lm.ty - centerTy);
      if (dist <= radiusTiles + lm.radiusTiles * 0.45) {
        lm.discovered = true;
        newlyFound.push(lm);
      }
    }
    return newlyFound;
  }

  /**
   * Reveals non-signal landmarks naturally if their center is already discovered in fog of war.
   */
  syncWithFog(isTileDiscovered: (tx: number, ty: number) => boolean, hasSignalDetector: boolean): DiscoveryLandmark[] {
    const newlyFound: DiscoveryLandmark[] = [];
    for (const lm of this.landmarks) {
      if (lm.discovered) continue;
      if (lm.requiresSignalDetector && !hasSignalDetector) continue;
      if (isTileDiscovered(lm.tx, lm.ty)) {
        lm.discovered = true;
        newlyFound.push(lm);
      }
    }
    return newlyFound;
  }

  markInspected(id: string): boolean {
    const lm = this.getLandmarkById(id);
    if (!lm || !lm.discovered) return false;
    lm.inspected = true;
    return true;
  }

  serialize(): SerializedDiscoveryState[] {
    return this.landmarks.map((lm) => ({
      id: lm.id,
      discovered: lm.discovered,
      inspected: lm.inspected,
    }));
  }

  hydrate(states?: ReadonlyArray<SerializedDiscoveryState> | null): void {
    if (!Array.isArray(states)) return;
    const byId = new Map(states.map((s) => [s.id, s]));
    for (const lm of this.landmarks) {
      const saved = byId.get(lm.id);
      if (saved) {
        lm.discovered = lm.kind === 'outpost_base' ? true : Boolean(saved.discovered);
        lm.inspected = Boolean(saved.inspected);
      }
    }
  }
}
