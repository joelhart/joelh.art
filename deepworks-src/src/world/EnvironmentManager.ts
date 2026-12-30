import type {
  EnvironmentalHazardKind,
  HazardAlert,
  HazardCell,
  SensorTriggerConfig,
  SerializedEnvironmentState,
  SerializedHazardCell,
} from '../data/types/environment';
import { BiomeId, TileId } from '../data/types/world';
import type { WorldManager } from './WorldManager';

export interface EnvironmentSummary {
  trackedCells: number;
  activeAlerts: number;
  criticalAlerts: number;
  maxGasPpm: number;
  maxSporeDensity: number;
  maxTemperatureC: number;
  maxWaterDepth: number;
  maxStructuralStress: number;
  defensiveCount: number;
  sensorCount: number;
  doorCount: number;
  relayCount: number;
}

/**
 * Phase 10 Cellular Environmental Hazard & Defensive Infrastructure Manager.
 * Operates an independent cellular simulation tracking:
 * - Toxic gas accumulation & diffusion in enclosed/deep caverns
 * - Fungal spore spread along open Fungal Depths airspaces
 * - Ambient thermal zones (volcanic heat / cryogenic cold)
 * - Cavern floodwater pooling & fluid displacement into Drainage Pumps
 * - Ceiling structural stress & collapse risk over wide unsupported excavations
 * - Sensor automation (auto-door seals, pump starts, fan boosts, power relay trips)
 */
export class EnvironmentManager {
  private readonly cells = new Map<string, HazardCell>();
  private readonly alerts: HazardAlert[] = [];
  private readonly sensorConfigs = new Map<string, SensorTriggerConfig>();
  private readonly boostedFans = new Map<string, number>(); // objectId -> remaining seconds
  private readonly boostedPumps = new Map<string, number>(); // objectId -> remaining seconds
  private simTimerSec = 0;
  private scanTimerSec = 0;
  private nextAlertId = 1;

  clear(): void {
    this.cells.clear();
    this.alerts.length = 0;
    this.sensorConfigs.clear();
    this.boostedFans.clear();
    this.boostedPumps.clear();
    this.simTimerSec = 0;
    this.scanTimerSec = 0;
    this.nextAlertId = 1;
  }

  private cellKey(tx: number, ty: number): string {
    return `${tx},${ty}`;
  }

  getCell(tx: number, ty: number): HazardCell | null {
    return this.cells.get(this.cellKey(tx, ty)) ?? null;
  }

  getOrCreateCell(tx: number, ty: number, world: WorldManager): HazardCell {
    const key = this.cellKey(tx, ty);
    const existing = this.cells.get(key);
    if (existing) return existing;

    const biome = world.getBiome(tx, ty);
    const depthRatio = ty / Math.max(1, world.getConfig().heightTiles);

    let baseTemp = 20;
    let baseGas = 0;
    let baseSpore = 0;
    let baseWater = 0;

    if (biome === BiomeId.MagmaChambers) {
      baseTemp = 92 + Math.floor(depthRatio * 38);
      baseGas = 135;
    } else if (biome === BiomeId.FungalDepths) {
      baseTemp = 24;
      baseSpore = 0.36;
      baseGas = 75;
    } else if (biome === BiomeId.FloodedDepths) {
      baseTemp = 15;
      baseWater = world.getTile(tx, ty) === TileId.Water ? 0.65 : 0.08;
    } else if (biome === BiomeId.FrozenHollows) {
      baseTemp = -14;
    } else if (biome === BiomeId.TheAbyss) {
      baseTemp = 6;
      baseGas = 165;
    } else if (depthRatio > 0.6) {
      baseTemp = 38;
      baseGas = 90;
    }

    const cell: HazardCell = {
      tx,
      ty,
      gasPpm: baseGas,
      sporeDensity: baseSpore,
      temperatureC: baseTemp,
      waterDepth: baseWater,
      structuralStress: 0,
    };
    this.cells.set(key, cell);
    return cell;
  }

  getAllCells(): HazardCell[] {
    return Array.from(this.cells.values());
  }

  getAlerts(): ReadonlyArray<HazardAlert> {
    return this.alerts;
  }

  getUnacknowledgedAlertCount(): number {
    let n = 0;
    for (const a of this.alerts) {
      if (!a.acknowledged) n++;
    }
    return n;
  }

  dismissAlert(id: string): void {
    const a = this.alerts.find((al) => al.id === id);
    if (a) a.acknowledged = true;
  }

  clearAllAlerts(): void {
    this.alerts.length = 0;
  }

  getSensorConfig(sensorId: string): SensorTriggerConfig {
    const existing = this.sensorConfigs.get(sensorId);
    if (existing) return existing;
    const def: SensorTriggerConfig = {
      sensorType: 'gas',
      threshold: 150,
      operator: '>',
      targetAction: 'close_doors',
      active: true,
    };
    this.sensorConfigs.set(sensorId, def);
    return def;
  }

  setSensorConfig(sensorId: string, cfg: Partial<SensorTriggerConfig>): void {
    const cur = this.getSensorConfig(sensorId);
    Object.assign(cur, cfg);
  }

  getSummary(world: WorldManager): EnvironmentSummary {
    let maxGasPpm = 0;
    let maxSporeDensity = 0;
    let maxTemperatureC = 20;
    let maxWaterDepth = 0;
    let maxStructuralStress = 0;

    for (const c of this.cells.values()) {
      if (c.gasPpm > maxGasPpm) maxGasPpm = c.gasPpm;
      if (c.sporeDensity > maxSporeDensity) maxSporeDensity = c.sporeDensity;
      if (c.temperatureC > maxTemperatureC) maxTemperatureC = c.temperatureC;
      if (c.waterDepth > maxWaterDepth) maxWaterDepth = c.waterDepth;
      if (c.structuralStress > maxStructuralStress) maxStructuralStress = c.structuralStress;
    }

    let activeAlerts = 0;
    let criticalAlerts = 0;
    for (const a of this.alerts) {
      if (!a.acknowledged) {
        activeAlerts++;
        if (a.severity === 'critical') criticalAlerts++;
      }
    }

    let defensiveCount = 0;
    let sensorCount = 0;
    let doorCount = 0;
    let relayCount = 0;
    const defenseIds = new Set([
      'reinforced_wall',
      'sealed_door',
      'ventilation_fan',
      'air_scrubber',
      'drainage_pump',
      'acoustic_deterrent',
      'hazard_sensor',
      'emergency_relay',
    ]);
    for (const obj of world.placedObjects.getAllObjects()) {
      if (defenseIds.has(obj.buildingId)) {
        defensiveCount++;
        if (obj.buildingId === 'hazard_sensor') sensorCount++;
        else if (obj.buildingId === 'sealed_door') doorCount++;
        else if (obj.buildingId === 'emergency_relay') relayCount++;
      }
    }

    return {
      trackedCells: this.cells.size,
      activeAlerts,
      criticalAlerts,
      maxGasPpm: Math.round(maxGasPpm),
      maxSporeDensity: Math.round(maxSporeDensity * 100) / 100,
      maxTemperatureC: Math.round(maxTemperatureC),
      maxWaterDepth: Math.round(maxWaterDepth * 100) / 100,
      maxStructuralStress: Math.round(maxStructuralStress * 100) / 100,
      defensiveCount,
      sensorCount,
      doorCount,
      relayCount,
    };
  }

  addAlert(
    kind: EnvironmentalHazardKind,
    tx: number,
    ty: number,
    message: string,
    severity: 'warning' | 'critical'
  ): void {
    const duplicate = this.alerts.find(
      (a) =>
        a.kind === kind &&
        Math.abs(a.tx - tx) < 6 &&
        Math.abs(a.ty - ty) < 6 &&
        Date.now() - a.timestamp < 15000
    );
    if (duplicate) return;

    this.alerts.unshift({
      id: `alert_${this.nextAlertId++}`,
      kind,
      tx,
      ty,
      message,
      severity,
      timestamp: Date.now(),
      acknowledged: false,
    });
    if (this.alerts.length > 25) {
      this.alerts.pop();
    }
  }

  /**
   * Called whenever a solid block is excavated so newly exposed pockets
   * respond dynamically (aquifer flooding, volcanic heat, spore release, stress check).
   */
  onTileExcavated(tx: number, ty: number, tileId: TileId, world: WorldManager): void {
    const cell = this.getOrCreateCell(tx, ty, world);
    const biome = world.getBiome(tx, ty);

    // Check if excavation breached adjacent Water or Lava
    const neighbors: Array<[number, number]> = [
      [tx - 1, ty],
      [tx + 1, ty],
      [tx, ty - 1],
      [tx, ty + 1],
    ];
    for (const [nx, ny] of neighbors) {
      if (!world.inBounds(nx, ny)) continue;
      const nt = world.getTile(nx, ny);
      if (nt === TileId.Water) {
        this.addWaterFlooding(tx, ty, 0.55);
        this.addAlert('flooding', tx, ty, 'Aquifer breached — cavern flooding detected!', 'warning');
      } else if (nt === TileId.Lava) {
        cell.temperatureC = Math.max(cell.temperatureC, 118);
        cell.gasPpm = Math.max(cell.gasPpm, 220);
        this.addAlert('extreme_temperature', tx, ty, 'Magma pocket exposed — extreme thermal surge!', 'critical');
      }
    }

    if (tileId === TileId.FungalCap || tileId === TileId.FungalStem || biome === BiomeId.FungalDepths) {
      cell.sporeDensity = Math.min(1, cell.sporeDensity + 0.28);
      if (cell.sporeDensity > 0.45) {
        this.addAlert('fungal_spores', tx, ty, 'Fungal spore plume released during excavation', 'warning');
      }
    }

    if (biome === BiomeId.MagmaChambers) {
      cell.temperatureC = Math.max(cell.temperatureC, 96);
    } else if (biome === BiomeId.TheAbyss) {
      cell.gasPpm = Math.max(cell.gasPpm, 180);
    }
  }

  /**
   * Main simulation step running at fixed interval (every 0.25s) across active caverns.
   */
  step(dtSeconds: number, world: WorldManager, focusWorldX?: number, focusWorldY?: number): void {
    this.simTimerSec += dtSeconds;
    this.scanTimerSec += dtSeconds;

    // Periodically seed ambient environmental cells near discovered camera focus & machines
    if (this.scanTimerSec >= 1.5) {
      this.scanTimerSec = 0;
      const tilePx = world.getConfig().tileSizePx;
      if (typeof focusWorldX === 'number' && typeof focusWorldY === 'number') {
        const cx = Math.floor(focusWorldX / tilePx);
        const cy = Math.floor(focusWorldY / tilePx);
        this.sampleAmbientAround(cx, cy, world);
      }
      for (const m of world.machineManager.getAllMachines()) {
        this.getOrCreateCell(m.tx, m.ty, world);
      }
    }

    if (this.simTimerSec < 0.25) return;
    const dt = this.simTimerSec;
    this.simTimerSec = 0;

    // Decay temporary sensor boosts
    for (const [id, rem] of this.boostedFans.entries()) {
      if (rem - dt <= 0) this.boostedFans.delete(id);
      else this.boostedFans.set(id, rem - dt);
    }
    for (const [id, rem] of this.boostedPumps.entries()) {
      if (rem - dt <= 0) this.boostedPumps.delete(id);
      else this.boostedPumps.set(id, rem - dt);
    }

    const placedObjects = world.placedObjects.getAllObjects();

    const reinforcedWalls = new Set<string>();
    const scrubbers: Array<{ tx: number; ty: number }> = [];
    const fans: Array<{ id: string; tx: number; ty: number }> = [];
    const drainagePumps: Array<{ id: string; tx: number; ty: number }> = [];
    const sensors: Array<{ id: string; tx: number; ty: number }> = [];
    const emergencyRelays: Array<{ id: string; tx: number; ty: number }> = [];

    for (const obj of placedObjects) {
      const k = this.cellKey(obj.tx, obj.ty);
      if (obj.buildingId === 'reinforced_wall') {
        reinforcedWalls.add(k);
      } else if (obj.buildingId === 'air_scrubber') {
        scrubbers.push({ tx: obj.tx, ty: obj.ty });
      } else if (obj.buildingId === 'ventilation_fan') {
        fans.push({ id: obj.id, tx: obj.tx, ty: obj.ty });
      } else if (obj.buildingId === 'drainage_pump') {
        drainagePumps.push({ id: obj.id, tx: obj.tx, ty: obj.ty });
      } else if (obj.buildingId === 'hazard_sensor') {
        sensors.push({ id: obj.id, tx: obj.tx, ty: obj.ty });
      } else if (obj.buildingId === 'emergency_relay') {
        emergencyRelays.push({ id: obj.id, tx: obj.tx, ty: obj.ty });
      }
    }

    // 1. Active drainage pumps vacuum floodwater and inject water into connected fluid pipes
    for (const pump of drainagePumps) {
      const boost = this.boostedPumps.has(pump.id) ? 2.2 : 1.0;
      for (let dx = -2; dx <= 3; dx++) {
        for (let dy = -2; dy <= 3; dy++) {
          const cell = this.getCell(pump.tx + dx, pump.ty + dy);
          if (cell && cell.waterDepth > 0.02) {
            const drained = Math.min(cell.waterDepth, 0.42 * boost * dt);
            cell.waterDepth = Math.max(0, cell.waterDepth - drained);
            world.fluids.injectAdjacentFluid(pump.tx, pump.ty, 1, 1, 'water', drained * 15);
          }
        }
      }
    }

    // 2. Chemical air scrubbers clear toxic gas & fungal spores in 4-tile radius
    for (const sc of scrubbers) {
      const r = 4;
      for (let dx = -r; dx <= r; dx++) {
        for (let dy = -r; dy <= r; dy++) {
          const cell = this.getCell(sc.tx + dx, sc.ty + dy);
          if (cell) {
            cell.gasPpm = Math.max(0, cell.gasPpm - 95 * dt);
            cell.sporeDensity = Math.max(0, cell.sporeDensity - 0.28 * dt);
          }
        }
      }
    }

    // 3. Ventilation fans flush gas/spores and cool heated pockets
    for (const fan of fans) {
      const boost = this.boostedFans.has(fan.id) ? 2.0 : 1.0;
      const r = boost > 1 ? 4 : 3;
      for (let dx = -r; dx <= r; dx++) {
        for (let dy = -r; dy <= r; dy++) {
          const cell = this.getCell(fan.tx + dx, fan.ty + dy);
          if (cell) {
            cell.gasPpm = Math.max(0, cell.gasPpm - 65 * boost * dt);
            cell.sporeDensity = Math.max(0, cell.sporeDensity - 0.16 * boost * dt);
            if (cell.temperatureC > 24) {
              cell.temperatureC = Math.max(24, cell.temperatureC - 9 * boost * dt);
            } else if (cell.temperatureC < 16) {
              cell.temperatureC = Math.min(16, cell.temperatureC + 6 * boost * dt);
            }
          }
        }
      }
    }

    // 4. Update cellular hazards & evaluate structural stress
    const worldHeight = Math.max(1, world.getConfig().heightTiles);
    for (const cell of this.cells.values()) {
      if (cell.electricalHazardSec && cell.electricalHazardSec > 0) {
        cell.electricalHazardSec = Math.max(0, cell.electricalHazardSec - dt);
      }

      // Gentle gas buildup in deep unventilated air pockets
      if (cell.ty > worldHeight * 0.5 && cell.gasPpm < 300 && world.getTile(cell.tx, cell.ty) === TileId.Air) {
        cell.gasPpm += 2.2 * dt;
      }

      // Structural stress over wide unsupported open ceilings
      if (world.getTile(cell.tx, cell.ty) === TileId.Air && world.getTile(cell.tx, cell.ty - 1) === TileId.Air) {
        let unsupportedCeilingSpan = 0;
        for (let x = cell.tx - 4; x <= cell.tx + 4; x++) {
          if (world.inBounds(x, cell.ty - 1) && world.getTile(x, cell.ty - 1) === TileId.Air) {
            unsupportedCeilingSpan++;
          }
        }
        let isReinforced = false;
        for (let rx = cell.tx - 3; rx <= cell.tx + 3; rx++) {
          for (let ry = cell.ty - 3; ry <= cell.ty + 3; ry++) {
            if (reinforcedWalls.has(this.cellKey(rx, ry))) {
              isReinforced = true;
              break;
            }
          }
          if (isReinforced) break;
        }
        // Only flag stress when there is rock overhang above that could collapse
        const hasOverburden = cell.ty > worldHeight * 0.25 && unsupportedCeilingSpan >= 7;
        cell.structuralStress =
          isReinforced || !hasOverburden
            ? 0
            : Math.min(1, 0.45 + (unsupportedCeilingSpan - 7) * 0.22);
      } else {
        cell.structuralStress = 0;
      }

      // Generate deduplicated alerts for severe conditions
      if (cell.gasPpm > 260) {
        this.addAlert(
          'toxic_gas',
          cell.tx,
          cell.ty,
          `Toxic gas concentration high (${Math.round(cell.gasPpm)} PPM)`,
          cell.gasPpm > 500 ? 'critical' : 'warning'
        );
      }
      if (cell.sporeDensity > 0.55) {
        this.addAlert(
          'fungal_spores',
          cell.tx,
          cell.ty,
          `Dense fungal spores detected (${Math.round(cell.sporeDensity * 100)}%)`,
          'warning'
        );
      }
      if (cell.waterDepth > 0.35) {
        this.addAlert(
          'flooding',
          cell.tx,
          cell.ty,
          `Cavern flooding detected (${Math.round(cell.waterDepth * 100)}% depth)`,
          cell.waterDepth > 0.7 ? 'critical' : 'warning'
        );
      }
      if (cell.temperatureC > 85) {
        this.addAlert(
          'extreme_temperature',
          cell.tx,
          cell.ty,
          `Extreme heat warning (${Math.round(cell.temperatureC)}°C)`,
          cell.temperatureC > 110 ? 'critical' : 'warning'
        );
      }
      if (cell.structuralStress > 0.8) {
        this.addAlert(
          'structural_stress',
          cell.tx,
          cell.ty,
          'Unstable roof formation — reinforce with walls',
          'critical'
        );
      }
    }

    // 5. Automated sensor evaluation
    const tilePx = world.getConfig().tileSizePx;
    for (const sensor of sensors) {
      const cfg = this.getSensorConfig(sensor.id);
      if (!cfg.active) continue;

      const cell = this.getOrCreateCell(sensor.tx, sensor.ty, world);
      let value = 0;
      if (cfg.sensorType === 'gas') value = cell.gasPpm;
      else if (cfg.sensorType === 'temperature') value = cell.temperatureC;
      else if (cfg.sensorType === 'water') value = cell.waterDepth * 100;
      else if (cfg.sensorType === 'creature') {
        const sx = sensor.tx * tilePx + 8;
        const sy = sensor.ty * tilePx + 8;
        const nearby = world.creatureManager
          .getAll()
          .filter((c) => Math.hypot(c.x - sx, c.y - sy) <= 10 * tilePx).length;
        value = nearby;
      }

      const triggered = cfg.operator === '>' ? value > cfg.threshold : value < cfg.threshold;
      if (triggered) {
        cfg.lastTriggeredSec = Date.now() / 1000;
        this.executeAutomationAction(cfg.targetAction, sensor.tx, sensor.ty, world, drainagePumps, fans, emergencyRelays);
      }
    }

    // 6. Impact on active machinery (flooding short-circuit & overheating slowdown)
    for (const m of world.machineManager.getAllMachines()) {
      const cell = this.getCell(m.tx, m.ty);
      if (!cell) {
        m.environmentFlooded = false;
        m.temperatureEfficiencyPenalty = 1.0;
        continue;
      }

      if (cell.waterDepth > 0.25) {
        cell.electricalHazardSec = 2.0;
        m.environmentFlooded = true;
      } else {
        m.environmentFlooded = false;
      }

      if (cell.temperatureC > 85) {
        m.temperatureEfficiencyPenalty = Math.max(0.3, 1 - (cell.temperatureC - 85) / 50);
      } else {
        m.temperatureEfficiencyPenalty = 1.0;
      }
    }
  }

  private sampleAmbientAround(cx: number, cy: number, world: WorldManager): void {
    // Keep cell map bounded for smooth frame times
    if (this.cells.size > 420) return;
    for (let i = 0; i < 6; i++) {
      const tx = cx + Math.floor((Math.random() - 0.5) * 36);
      const ty = cy + Math.floor((Math.random() - 0.5) * 24);
      if (!world.inBounds(tx, ty)) continue;
      if (!world.fogOfWar.isDiscovered(tx, ty)) continue;
      if (world.getTile(tx, ty) !== TileId.Air) continue;
      const biome = world.getBiome(tx, ty);
      const deep = ty > world.getConfig().heightTiles * 0.5;
      if (
        deep ||
        biome === BiomeId.FungalDepths ||
        biome === BiomeId.MagmaChambers ||
        biome === BiomeId.FloodedDepths ||
        biome === BiomeId.FrozenHollows ||
        biome === BiomeId.TheAbyss
      ) {
        this.getOrCreateCell(tx, ty, world);
      }
    }
  }

  private executeAutomationAction(
    action: SensorTriggerConfig['targetAction'],
    stx: number,
    sty: number,
    world: WorldManager,
    drainagePumps: Array<{ id: string; tx: number; ty: number }>,
    fans: Array<{ id: string; tx: number; ty: number }>,
    emergencyRelays: Array<{ id: string; tx: number; ty: number }>
  ): void {
    const radius = 16;
    if (action === 'close_doors' || action === 'open_doors') {
      const shouldOpen = action === 'open_doors';
      for (const obj of world.placedObjects.getAllObjects()) {
        if (obj.buildingId === 'sealed_door' && Math.abs(obj.tx - stx) <= radius && Math.abs(obj.ty - sty) <= radius) {
          if (Boolean(obj.state.open) !== shouldOpen) {
            obj.state.open = shouldOpen;
            this.addAlert(
              'flooding',
              obj.tx,
              obj.ty,
              `Sealed Bulkhead ${shouldOpen ? 'opened' : 'sealed'} by sensor automation`,
              'warning'
            );
          }
        }
      }
    } else if (action === 'start_pumps') {
      for (const pump of drainagePumps) {
        if (Math.abs(pump.tx - stx) <= radius && Math.abs(pump.ty - sty) <= radius) {
          this.boostedPumps.set(pump.id, 6.0);
        }
      }
    } else if (action === 'boost_fans') {
      for (const fan of fans) {
        if (Math.abs(fan.tx - stx) <= radius && Math.abs(fan.ty - sty) <= radius) {
          this.boostedFans.set(fan.id, 6.0);
        }
      }
    } else if (action === 'trip_relay') {
      for (const relay of emergencyRelays) {
        if (Math.abs(relay.tx - stx) <= radius && Math.abs(relay.ty - sty) <= radius) {
          const obj = world.placedObjects.getObjectById(relay.id);
          if (obj && obj.state.active !== false) {
            obj.state.active = false;
            this.addAlert(
              'electrical_hazard',
              relay.tx,
              relay.ty,
              'Emergency Power Relay tripped by hazard sensor',
              'critical'
            );
          }
        }
      }
    }
  }

  /**
   * Spawns an environmental water pocket (e.g. from excavating into an aquifer lake).
   */
  addWaterFlooding(tx: number, ty: number, depth: number): void {
    for (let dx = -2; dx <= 2; dx++) {
      for (let dy = 0; dy <= 2; dy++) {
        const k = this.cellKey(tx + dx, ty + dy);
        let c = this.cells.get(k);
        if (!c) {
          c = {
            tx: tx + dx,
            ty: ty + dy,
            gasPpm: 0,
            sporeDensity: 0,
            temperatureC: 18,
            waterDepth: 0,
            structuralStress: 0,
          };
          this.cells.set(k, c);
        }
        c.waterDepth = Math.min(1.0, c.waterDepth + depth * (1 - Math.abs(dx) * 0.2));
      }
    }
  }

  serialize(): SerializedEnvironmentState {
    const serializedCells: SerializedHazardCell[] = [];
    for (const c of this.cells.values()) {
      if (
        c.gasPpm > 10 ||
        c.sporeDensity > 0.05 ||
        c.waterDepth > 0.02 ||
        c.structuralStress > 0.1 ||
        Math.abs(c.temperatureC - 20) > 2
      ) {
        serializedCells.push([
          c.tx,
          c.ty,
          Math.round(c.gasPpm),
          Math.round(c.sporeDensity * 100) / 100,
          Math.round(c.temperatureC),
          Math.round(c.waterDepth * 100) / 100,
          Math.round(c.structuralStress * 100) / 100,
        ]);
      }
    }
    return {
      cells: serializedCells,
      alerts: this.alerts.slice(0, 20),
    };
  }

  hydrate(state: SerializedEnvironmentState | null | undefined): void {
    this.clear();
    if (!state) return;

    if (Array.isArray(state.alerts)) {
      for (const a of state.alerts) {
        if (a && typeof a.id === 'string') {
          this.alerts.push(a);
          const num = parseInt(a.id.replace('alert_', ''), 10);
          if (Number.isFinite(num) && num >= this.nextAlertId) {
            this.nextAlertId = num + 1;
          }
        }
      }
    }

    if (Array.isArray(state.cells)) {
      for (const [tx, ty, gas, spore, temp, water, stress] of state.cells) {
        this.cells.set(this.cellKey(tx, ty), {
          tx,
          ty,
          gasPpm: gas,
          sporeDensity: spore,
          temperatureC: temp,
          waterDepth: water,
          structuralStress: stress,
        });
      }
    }
  }
}
