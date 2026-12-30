import type {
  CreatureBehaviorState,
  CreatureFamilyId,
  CreatureSpecimenData,
  Phase10Creature,
  SerializedCreatureState,
} from '../data/types/environment';
import { BiomeId, TileId } from '../data/types/world';
import type { WorldManager } from './WorldManager';

export const CREATURE_SPECIMENS: Record<CreatureFamilyId, CreatureSpecimenData> = {
  glow_mite: {
    id: 'glow_mite',
    name: 'Glow Mite',
    scientificName: 'Lucicorpus pumila',
    description: 'Small harmless bioluminescent flyer that feeds on mineral dust and micro-lichens in upper caverns.',
    threatLevel: 'docile',
    habitat: 'Upper Caverns & Outpost Shafts',
    traits: ['Bioluminescent', 'Airborne', 'Docile'],
    colorHex: '#fef08a',
    glowHex: '#fbbf24',
    speed: 13,
    flies: true,
    swims: false,
    drops: [{ itemId: 'lumina_crystal', min: 1, max: 1, chance: 0.3 }],
  },
  cavern_crawler: {
    id: 'cavern_crawler',
    name: 'Cavern Crawler',
    scientificName: 'Scaphis tenebris',
    description: 'Skittish insectoid scavenger with hardened chitin carapace that scurries along cavern floors. Flees bright lamps.',
    threatLevel: 'passive',
    habitat: 'Limestone Beds & Mines',
    traits: ['Light-Averse', 'Chitin Armor', 'Floor Scavenger'],
    colorHex: '#64748b',
    glowHex: '#38bdf8',
    speed: 18,
    flies: false,
    swims: false,
    drops: [{ itemId: 'chitin_plate', min: 1, max: 2, chance: 0.85 }],
  },
  fungal_strider: {
    id: 'fungal_strider',
    name: 'Fungal Strider',
    scientificName: 'Mycomantis velox',
    description: 'Spindly fungal organism symbiotic with deep mushroom groves. Releases spore clouds into connected caverns.',
    threatLevel: 'passive',
    habitat: 'Fungal Depths',
    traits: ['Spore Emitter', 'Symbiotic', 'High Agility'],
    colorHex: '#c084fc',
    glowHex: '#a855f7',
    speed: 14,
    flies: false,
    swims: false,
    drops: [{ itemId: 'biolum_spore', min: 1, max: 3, chance: 0.9 }],
  },
  aquatic_glider: {
    id: 'aquatic_glider',
    name: 'Aquatic Glider',
    scientificName: 'Necton abyssus',
    description: 'Graceful undulating swimmer inhabiting flooded aquifer basins and subterranean lakes.',
    threatLevel: 'docile',
    habitat: 'Subterranean Lakes & Flooded Basins',
    traits: ['Aquatic Swimmer', 'Bio-Membrane', 'Gentle'],
    colorHex: '#38bdf8',
    glowHex: '#0284c7',
    speed: 16,
    flies: false,
    swims: true,
    drops: [{ itemId: 'hydro_membrane', min: 1, max: 2, chance: 0.85 }],
  },
  territorial_stalker: {
    id: 'territorial_stalker',
    name: 'Territorial Stalker',
    scientificName: 'Titanomandibula ferox',
    description: 'Armored apex predator with serrated mandibles. Defends deep nests, hunts smaller crawlers, and is provoked by noisy machines.',
    threatLevel: 'territorial',
    habitat: 'Deep Caverns & Matriarch Nests',
    traits: ['Territorial', 'Noise-Attracted', 'Preys on Crawlers', 'Repelled by Acoustic Beacons'],
    colorHex: '#e11d48',
    glowHex: '#fb7185',
    speed: 21,
    flies: false,
    swims: false,
    drops: [{ itemId: 'chitin_plate', min: 2, max: 4, chance: 1.0 }],
  },
  magma_mite: {
    id: 'magma_mite',
    name: 'Magma Mite',
    scientificName: 'Pyrosoma vulcanus',
    description: 'Igneous extremophile with molten capillary veins that feeds on intense geothermal radiation and basalt heat.',
    threatLevel: 'passive',
    habitat: 'Magma Chambers & Hydrothermal Vents',
    traits: ['Heat-Immune', 'Thermal Absorber', 'Airborne Flier'],
    colorHex: '#f97316',
    glowHex: '#ea580c',
    speed: 12,
    flies: true,
    swims: false,
    drops: [{ itemId: 'thermo_core', min: 1, max: 1, chance: 0.8 }],
  },
  abyssal_drifter: {
    id: 'abyssal_drifter',
    name: 'Abyssal Drifter',
    scientificName: 'Aetheria vorago',
    description: 'Majestic bioluminescent leviathan undulating slowly across the pitch-black abyssal depths.',
    threatLevel: 'docile',
    habitat: 'The Deep Abyss',
    traits: ['Abyssal Fauna', 'Slow Glide', 'Grand Silhouette'],
    colorHex: '#06b6d4',
    glowHex: '#22d3ee',
    speed: 9,
    flies: true,
    swims: false,
    drops: [{ itemId: 'lumina_crystal', min: 2, max: 4, chance: 1.0 }],
  },
  ancient_warden: {
    id: 'ancient_warden',
    name: 'Ancient Sentinel',
    scientificName: 'Custos antiquus',
    description: 'Mechanical defense construct guarding subterranean ruins. Emits archaic sensor beacons and guards relic technology.',
    threatLevel: 'guardian',
    habitat: 'Ancient Guardian Chambers',
    traits: ['Mechanical Construct', 'Vigilant Guardian', 'Relic Core'],
    colorHex: '#14b8a6',
    glowHex: '#5eead4',
    speed: 11,
    flies: true,
    swims: false,
    drops: [{ itemId: 'ancient_core_fragment', min: 1, max: 2, chance: 1.0 }],
  },
};

/**
 * Phase 10 Living Underground Ecosystem Engine.
 * Simulates multiple creature families with natural behaviors:
 * wandering, light avoidance, machine noise attraction, predator/prey hunting,
 * acoustic deterrent avoidance, and specimen surveying.
 */
export class CreatureManager {
  private readonly creatures: Phase10Creature[] = [];
  private readonly scannedSpecies = new Set<CreatureFamilyId>();
  private nextId = 1;
  private spawnCooldownSec = 0;
  private readonly maxCreatures = 32;

  clear(): void {
    this.creatures.length = 0;
    this.scannedSpecies.clear();
    this.nextId = 1;
    this.spawnCooldownSec = 0;
  }

  getAll(): ReadonlyArray<Phase10Creature> {
    return this.creatures;
  }

  getScannedSpecies(): ReadonlySet<CreatureFamilyId> {
    return this.scannedSpecies;
  }

  isSpeciesScanned(family: CreatureFamilyId): boolean {
    return this.scannedSpecies.has(family);
  }

  recordScan(family: CreatureFamilyId): boolean {
    if (this.scannedSpecies.has(family)) return false;
    this.scannedSpecies.add(family);
    for (const c of this.creatures) {
      if (c.family === family) c.scanned = true;
    }
    return true;
  }

  findCreatureNear(worldX: number, worldY: number, radiusPx = 18): Phase10Creature | null {
    let best: Phase10Creature | null = null;
    let bestDistSq = radiusPx * radiusPx;
    for (const c of this.creatures) {
      const dx = c.x - worldX;
      const dy = c.y - worldY;
      const dSq = dx * dx + dy * dy;
      if (dSq <= bestDistSq) {
        bestDistSq = dSq;
        best = c;
      }
    }
    return best;
  }

  scanCreature(id: number): { creature: Phase10Creature; newlyDiscovered: boolean } | null {
    const c = this.creatures.find((cr) => cr.id === id);
    if (!c) return null;
    const newlyDiscovered = this.recordScan(c.family);
    c.scanned = true;
    return { creature: c, newlyDiscovered };
  }

  getThreatCount(): number {
    let n = 0;
    for (const c of this.creatures) {
      const lvl = CREATURE_SPECIMENS[c.family].threatLevel;
      if (lvl === 'territorial' || lvl === 'predatory' || lvl === 'guardian') n++;
    }
    return n;
  }

  seedNearOutpost(world: WorldManager): void {
    const anchor = world.getOutpostAnchor();
    const tilePx = world.getConfig().tileSizePx;
    const initialFauna: Array<[number, number, CreatureFamilyId]> = [
      [anchor.anchorTx + 12, anchor.floorTy - 2, 'glow_mite'],
      [anchor.anchorTx + 18, anchor.floorTy + 1, 'glow_mite'],
      [anchor.anchorTx - 8, anchor.floorTy - 2, 'cavern_crawler'],
      [anchor.anchorTx - 14, anchor.floorTy - 4, 'fungal_strider'],
    ];

    for (const [tx, ty, family] of initialFauna) {
      if (!world.inBounds(tx, ty)) continue;
      this.spawnCreature(family, tx * tilePx + 8, ty * tilePx + 8, tx, ty);
    }
  }

  spawnCreature(
    family: CreatureFamilyId,
    x: number,
    y: number,
    homeTx: number,
    homeTy: number,
    isAlpha = false
  ): Phase10Creature {
    const spec = CREATURE_SPECIMENS[family];
    const c: Phase10Creature = {
      id: this.nextId++,
      family,
      x,
      y,
      vx: (Math.random() < 0.5 ? -1 : 1) * spec.speed * (0.4 + Math.random() * 0.4),
      vy: 0,
      facing: Math.random() < 0.5 ? -1 : 1,
      state: 'wandering',
      health: isAlpha ? 200 : 50,
      maxHealth: isAlpha ? 200 : 50,
      colorHex: spec.colorHex,
      glowHex: spec.glowHex,
      wanderTimer: 1.5 + Math.random() * 2.5,
      bobPhase: Math.random() * Math.PI * 2,
      homeTx,
      homeTy,
      isAlpha,
      scanned: this.scannedSpecies.has(family),
    };
    this.creatures.push(c);
    return c;
  }

  step(dtSeconds: number, world: WorldManager, focusWorldX: number, focusWorldY: number): void {
    if (dtSeconds <= 0) return;
    const dt = Math.min(0.05, dtSeconds);
    const tilePx = world.getConfig().tileSizePx;

    // Periodic ambient population check
    this.spawnCooldownSec -= dt;
    if (this.spawnCooldownSec <= 0 && this.creatures.length < this.maxCreatures) {
      this.spawnCooldownSec = 2.0;
      this.trySpawnEcosystemCreature(world, focusWorldX, focusWorldY);
    }

    // Identify active acoustic deterrent beacons, lamps, and noisy machinery once per step
    const placed = world.placedObjects.getAllObjects();
    const deterrents: Array<{ x: number; y: number; radiusSq: number }> = [];
    const noisyMachines: Array<{ x: number; y: number }> = [];
    const lamps: Array<{ x: number; y: number }> = [];

    for (const obj of placed) {
      if (obj.buildingId === 'acoustic_deterrent') {
        const r = 12 * tilePx;
        deterrents.push({
          x: obj.tx * tilePx + 8,
          y: obj.ty * tilePx + 16,
          radiusSq: r * r,
        });
      } else if (obj.buildingId === 'torch' || obj.buildingId === 'cage_lamp') {
        lamps.push({
          x: obj.tx * tilePx + 8,
          y: obj.ty * tilePx + 8,
        });
      } else if (
        obj.buildingId === 'mining_drill' ||
        obj.buildingId === 'ore_crusher' ||
        obj.buildingId === 'drill_rig' ||
        obj.buildingId === 'industrial_assembler'
      ) {
        if (obj.state.active !== false) {
          noisyMachines.push({
            x: obj.tx * tilePx + 16,
            y: obj.ty * tilePx + 16,
          });
        }
      }
    }

    const activeRangeSq = 720 * 720;

    for (let i = this.creatures.length - 1; i >= 0; i--) {
      const c = this.creatures[i];
      const distFocusDx = c.x - focusWorldX;
      const distFocusDy = c.y - focusWorldY;
      // Skip simulation updates for creatures far outside active camera area
      if (distFocusDx * distFocusDx + distFocusDy * distFocusDy > activeRangeSq) {
        continue;
      }

      const spec = CREATURE_SPECIMENS[c.family];
      c.bobPhase += dt * 3.0;
      c.wanderTimer -= dt;

      const tx = Math.floor(c.x / tilePx);
      const ty = Math.floor(c.y / tilePx);

      // Check Acoustic Deterrents
      let repelledBy: { x: number; y: number } | null = null;
      for (const d of deterrents) {
        const dx = c.x - d.x;
        const dy = c.y - d.y;
        if (dx * dx + dy * dy < d.radiusSq) {
          repelledBy = d;
          break;
        }
      }

      if (repelledBy) {
        c.state = 'repelled';
        const pushX = Math.sign(c.x - repelledBy.x) || 1;
        c.vx = pushX * spec.speed * 1.4;
        c.vy = spec.flies ? Math.sign(c.y - repelledBy.y) * spec.speed * 0.8 : 0;
        c.facing = c.vx >= 0 ? 1 : -1;
      } else if (c.family === 'territorial_stalker' && noisyMachines.length > 0 && Math.random() < 0.2) {
        // Territorial stalker attracted to nearest noisy machine within 240px
        let nearestMachine: { x: number; y: number } | null = null;
        let bestAbs = 240;
        for (const m of noisyMachines) {
          const adx = Math.abs(m.x - c.x);
          if (adx < bestAbs) {
            bestAbs = adx;
            nearestMachine = m;
          }
        }
        if (nearestMachine) {
          c.state = 'investigating_noise';
          c.vx = Math.sign(nearestMachine.x - c.x) * spec.speed * 1.1;
          c.facing = c.vx >= 0 ? 1 : -1;
        }
      } else if (c.family === 'territorial_stalker' && (c.state === 'wandering' || c.state === 'idle')) {
        // Predator stalks nearby cavern crawlers
        let prey: Phase10Creature | null = null;
        for (let j = 0; j < this.creatures.length; j++) {
          const other = this.creatures[j];
          if (other.family === 'cavern_crawler' && Math.abs(other.x - c.x) < 160 && Math.abs(other.y - c.y) < 60) {
            prey = other;
            break;
          }
        }
        if (prey) {
          c.state = 'stalking_prey';
          c.targetId = prey.id;
          c.vx = Math.sign(prey.x - c.x) * spec.speed * 1.25;
          c.facing = c.vx >= 0 ? 1 : -1;
        }
      } else if (c.family === 'cavern_crawler' && c.state !== 'fleeing_light' && lamps.length > 0) {
        // Scavengers flee bright torches/lights using pre-filtered lamp array
        for (const lamp of lamps) {
          if (Math.abs(lamp.x - c.x) < 80 && Math.abs(lamp.y - c.y) < 60) {
            c.state = 'fleeing_light';
            c.vx = -Math.sign(lamp.x - c.x || 1) * spec.speed * 1.2;
            c.facing = c.vx >= 0 ? 1 : -1;
            c.wanderTimer = 2.0;
            break;
          }
        }
      }

      // Default wandering timer
      if (c.wanderTimer <= 0) {
        c.wanderTimer = 2.0 + Math.random() * 3.0;
        c.state = 'wandering';
        const dir = Math.random() < 0.5 ? -1 : 1;
        c.facing = dir;
        const homePullX = c.homeTx * tilePx - c.x;
        const bias = Math.abs(homePullX) > 200 ? Math.sign(homePullX) : dir;
        c.vx = bias * spec.speed * (0.5 + Math.random() * 0.5);
        c.vy = spec.flies || spec.swims ? (Math.random() - 0.5) * spec.speed * 0.7 : 0;
      }

      // Movement & Obstacle collision
      const nextX = c.x + c.vx * dt;
      const nextY = c.y + c.vy * dt + (spec.flies ? Math.sin(c.bobPhase) * 4 * dt : 0);
      const ntx = Math.floor(nextX / tilePx);
      const nty = Math.floor(nextY / tilePx);

      if (!world.inBounds(ntx, nty)) {
        c.vx = -c.vx;
        c.facing = c.vx >= 0 ? 1 : -1;
        continue;
      }

      const tile = world.getTile(ntx, nty);
      const blocked = tile !== TileId.Air || world.placedObjects.isSolidAt(ntx, nty);

      if (blocked) {
        c.vx = -c.vx;
        c.vy = spec.flies || spec.swims ? -c.vy : 0;
        c.facing = c.vx >= 0 ? 1 : -1;
      } else {
        c.x = nextX;
        c.y = nextY;
        if (!spec.flies && !spec.swims) {
          // Ground-based fauna stick gently to cavern floors
          const below = world.getTile(ntx, nty + 1);
          if (below === TileId.Air && !world.placedObjects.isSolidAt(ntx, nty + 1)) {
            c.y += 20 * dt;
          }
        }
      }
    }
  }

  private trySpawnEcosystemCreature(world: WorldManager, focusX: number, focusY: number): void {
    const tilePx = world.getConfig().tileSizePx;
    const baseTx = Math.floor(focusX / tilePx);
    const baseTy = Math.floor(focusY / tilePx);
    const tx = baseTx + Math.floor((Math.random() - 0.5) * 44);
    const ty = baseTy + Math.floor((Math.random() - 0.5) * 32);

    if (!world.inBounds(tx, ty)) return;
    if (!world.fogOfWar.isDiscovered(tx, ty)) return;
    if (world.getTile(tx, ty) !== TileId.Air) return;

    const biome = world.getBiome(tx, ty);
    let family: CreatureFamilyId = 'glow_mite';

    if (biome === BiomeId.TheAbyss) {
      family = Math.random() < 0.6 ? 'abyssal_drifter' : 'territorial_stalker';
    } else if (biome === BiomeId.MagmaChambers) {
      family = 'magma_mite';
    } else if (biome === BiomeId.FungalDepths) {
      family = Math.random() < 0.7 ? 'fungal_strider' : 'cavern_crawler';
    } else if (biome === BiomeId.CrystalCaverns) {
      family = Math.random() < 0.5 ? 'glow_mite' : 'cavern_crawler';
    } else if (ty > world.getConfig().heightTiles * 0.45) {
      family = Math.random() < 0.5 ? 'territorial_stalker' : 'cavern_crawler';
    } else {
      family = Math.random() < 0.6 ? 'glow_mite' : 'cavern_crawler';
    }

    this.spawnCreature(family, tx * tilePx + 8, ty * tilePx + 8, tx, ty);
  }

  serialize(): SerializedCreatureState {
    return {
      creatures: this.creatures.map((c) => ({
        id: c.id,
        family: c.family,
        x: Math.round(c.x),
        y: Math.round(c.y),
        hp: c.health,
        scanned: c.scanned,
        homeTx: c.homeTx,
        homeTy: c.homeTy,
        isAlpha: c.isAlpha,
      })),
      scannedSpecies: Array.from(this.scannedSpecies),
    };
  }

  hydrate(state: SerializedCreatureState | null | undefined): void {
    this.clear();
    if (!state) return;

    if (Array.isArray(state.scannedSpecies)) {
      for (const s of state.scannedSpecies) {
        if (s in CREATURE_SPECIMENS) {
          this.scannedSpecies.add(s);
        }
      }
    }

    if (Array.isArray(state.creatures)) {
      for (const c of state.creatures) {
        if (!c || !(c.family in CREATURE_SPECIMENS)) continue;
        const spec = CREATURE_SPECIMENS[c.family];
        this.creatures.push({
          id: c.id ?? this.nextId++,
          family: c.family,
          x: c.x,
          y: c.y,
          vx: spec.speed * 0.5,
          vy: 0,
          facing: 1,
          state: 'wandering',
          health: c.hp ?? 50,
          maxHealth: c.isAlpha ? 200 : 50,
          colorHex: spec.colorHex,
          glowHex: spec.glowHex,
          wanderTimer: 2.0,
          bobPhase: Math.random() * Math.PI,
          homeTx: c.homeTx ?? Math.floor(c.x / 16),
          homeTy: c.homeTy ?? Math.floor(c.y / 16),
          isAlpha: c.isAlpha,
          scanned: c.scanned || this.scannedSpecies.has(c.family),
        });
        if (c.id >= this.nextId) {
          this.nextId = c.id + 1;
        }
      }
    }
  }
}
