import { getRotatedFootprint } from '../data/registries/BuildingRegistry';
import { getItemDef } from '../data/registries/ItemRegistry';
import {
  getFuelDef,
  getMachineDef,
  getMachineRecipeDef,
  getRecipesForMachineType,
  isValidFuelItem,
} from '../data/registries/MachineRegistry';
import { getUpgradeModuleSpec } from '../data/registries/ResearchRegistry';
import type { RotationDegrees } from '../data/types/building';
import { getFluidDef, type FluidId } from '../data/types/fluids';
import type {
  MachineDefinition,
  MachineRecipeDefinition,
  MachineSettings,
  MachineState,
  MachineStats,
  MachineType,
  MachineUpgradeSlotState,
  SerializedMachineState,
} from '../data/types/machines';
import type { PowerPriority } from '../data/types/power';
import { TileId } from '../data/types/world';
import { InventoryContainer } from '../inventory/InventoryContainer';
import type { ResourceDepositManager } from '../world/ResourceDepositManager';
import type { WorldManager } from '../world/WorldManager';

const DRILL_CYCLE_SEC = 2.6;
const PUMP_CYCLE_SEC = 2.4;
const WATER_PIPE_RATE_PER_SEC = 10;
const OIL_PIPE_RATE_PER_SEC = 7;

export const MACHINE_STATE_LABELS: Record<MachineState, string> = {
  idle: 'Idle',
  working: 'Working',
  waiting_for_input: 'Waiting Input',
  output_full: 'Output Full',
  missing_power: 'Missing Power',
  disabled: 'Disabled',
  blocked: 'Blocked',
  damaged: 'Damaged',
};

export interface MachineInsertResult {
  added: number;
  remainder: number;
  reason?: string;
}

export class MachineInstance {
  readonly id: string;
  readonly machineType: MachineType;
  readonly buildingId: string;
  tx: number;
  ty: number;
  rotation: RotationDegrees;

  readonly def: MachineDefinition;
  readonly inputInventory: InventoryContainer;
  readonly outputInventory: InventoryContainer;
  readonly fuelInventory: InventoryContainer;
  readonly upgradeSlots: Array<MachineUpgradeSlotState | null>;

  enabled = true;
  selectedRecipeId: string | null = null;
  progressSec = 0;
  currentCycleDurationSec = 1;
  fuelRemainingSec = 0;
  fuelMaxSec = 0;
  activeFuelItemId: string | null = null;

  state: MachineState = 'idle';
  diagnostic = 'Ready';
  settings: MachineSettings;
  stats: MachineStats = {
    itemsProduced: 0,
    itemsConsumed: 0,
    activeTimeSec: 0,
    idleTimeSec: 0,
  };

  // Cached environmental & utility info for crisp UI display without redundant scans
  cachedDrillTargetName: string | null = null;
  cachedDrillRemaining = 0;
  cachedWaterTileCount = 0;
  cachedPowerSatisfaction = 1;
  cachedOilSiteValid = false;
  temperatureEfficiencyPenalty = 1.0;
  environmentFlooded = false;

  constructor(
    id: string,
    machineType: MachineType,
    tx: number,
    ty: number,
    rotation: RotationDegrees = 0
  ) {
    this.id = id;
    this.machineType = machineType;
    this.def = getMachineDef(machineType);
    this.buildingId = this.def.buildingId;
    this.tx = Math.floor(tx);
    this.ty = Math.floor(ty);
    this.rotation = rotation;

    this.inputInventory = new InventoryContainer(Math.max(1, this.def.inputSlots));
    this.outputInventory = new InventoryContainer(Math.max(1, this.def.outputSlots));
    this.fuelInventory = new InventoryContainer(1);
    this.upgradeSlots = new Array<MachineUpgradeSlotState | null>(this.def.upgradeSlots).fill(null);
    this.settings = { ...this.def.defaultSettings };

    if (this.def.supportedRecipeIds.length > 0) {
      this.selectedRecipeId = this.def.supportedRecipeIds[0];
    }

    if (this.def.placeholderLocked) {
      this.state = 'missing_power';
      this.diagnostic = this.def.placeholderLockReason ?? 'Locked · Future Phase';
    } else if (this.def.extractionMode === 'ore_drill') {
      this.currentCycleDurationSec = DRILL_CYCLE_SEC;
    } else if (this.def.extractionMode === 'water_pump' || this.def.extractionMode === 'water_pipe') {
      this.currentCycleDurationSec = PUMP_CYCLE_SEC;
    } else if (this.def.extractionMode === 'oil_pipe') {
      this.currentCycleDurationSec = PUMP_CYCLE_SEC;
    } else {
      const r = this.getSelectedRecipe();
      this.currentCycleDurationSec = r?.processTimeSec ?? 2.5;
    }
  }

  getFootprint(): { width: number; height: number } {
    const swap = this.rotation === 90 || this.rotation === 270;
    return {
      width: swap ? this.def.footprint.height : this.def.footprint.width,
      height: swap ? this.def.footprint.width : this.def.footprint.height,
    };
  }

  getAvailableRecipes(): MachineRecipeDefinition[] {
    return getRecipesForMachineType(this.machineType);
  }

  getSelectedRecipe(): MachineRecipeDefinition | null {
    if (!this.selectedRecipeId) return null;
    const r = getMachineRecipeDef(this.selectedRecipeId);
    return r && r.machineType === this.machineType ? r : null;
  }

  setRecipe(recipeId: string): boolean {
    if (this.def.supportedRecipeIds.length === 0) return false;
    if (!this.def.supportedRecipeIds.includes(recipeId)) return false;
    if (this.selectedRecipeId === recipeId) return true;
    // Switching recipe resets cycle progress while preserving items already in inputInventory
    this.selectedRecipeId = recipeId;
    this.progressSec = 0;
    const r = this.getSelectedRecipe();
    this.currentCycleDurationSec = r?.processTimeSec ?? 2.5;
    return true;
  }

  setEnabled(enabled: boolean): void {
    this.enabled = enabled;
    if (!enabled) {
      this.state = 'disabled';
      this.diagnostic = 'Machine paused by operator';
    }
  }

  setSpeedSetting(speed: number): void {
    if (speed === 0.5 || speed === 1 || speed === 1.5) {
      this.settings.speedSetting = speed;
    }
  }

  setExtractionTargetMode(mode: 'nearest' | 'rich_first'): void {
    this.settings.extractionTargetMode = mode;
  }

  setPowerPriority(priority: PowerPriority): void {
    this.settings.powerPriority = priority;
  }

  setDisableOnLowPower(disable: boolean): void {
    this.settings.disableOnLowPower = disable;
  }

  setRunOnlyWhenInputAbove(threshold: number): void {
    this.settings.runOnlyWhenInputAbove = Math.max(0, Math.floor(threshold));
  }

  setStopWhenOutputFull(stop: boolean): void {
    this.settings.stopWhenOutputFull = stop;
  }

  setTargetStockLimit(limit: number): void {
    this.settings.targetStockLimit = Math.max(0, Math.floor(limit));
  }

  getUpgradeModuleEffects(): {
    speedMult: number;
    efficiencyMult: number;
    powerDemandMult: number;
    thermalShield: number;
  } {
    let speedBonus = 0;
    let effBonus = 0;
    let pwrDelta = 0;
    let thermalShield = 0;
    for (const slot of this.upgradeSlots) {
      if (!slot) continue;
      const spec = getUpgradeModuleSpec(slot.itemId);
      if (!spec) continue;
      speedBonus += spec.speedBonus;
      effBonus += spec.efficiencyBonus;
      pwrDelta += spec.powerDemandDelta;
      thermalShield = Math.max(thermalShield, spec.thermalShield);
    }
    return {
      speedMult: Math.max(0.5, 1 + speedBonus),
      efficiencyMult: Math.max(0.5, 1 + effBonus),
      powerDemandMult: Math.max(0.35, 1 + pwrDelta),
      thermalShield: Math.min(1, thermalShield),
    };
  }

  installUpgradeModule(slotIndex: number, itemId: string, source: InventoryContainer): boolean {
    if (slotIndex < 0 || slotIndex >= this.upgradeSlots.length) return false;
    if (!getUpgradeModuleSpec(itemId)) return false;
    if (source.countItem(itemId) < 1) return false;
    const existing = this.upgradeSlots[slotIndex];
    if (existing) {
      if (!source.canAddItem(existing.itemId, 1)) return false;
      source.addItem(existing.itemId, 1);
    }
    source.removeItem(itemId, 1);
    this.upgradeSlots[slotIndex] = { itemId };
    return true;
  }

  removeUpgradeModule(slotIndex: number, target: InventoryContainer): boolean {
    if (slotIndex < 0 || slotIndex >= this.upgradeSlots.length) return false;
    const existing = this.upgradeSlots[slotIndex];
    if (!existing) return false;
    const added = target.addItem(existing.itemId, 1);
    if (added.added < 1) return false;
    this.upgradeSlots[slotIndex] = null;
    return true;
  }

  getPowerDemandWatts(): number {
    const recipe = this.getSelectedRecipe();
    const base = recipe?.powerDemandWatts ?? this.def.powerRequirementWatts;
    return base * this.getUpgradeModuleEffects().powerDemandMult;
  }

  getThroughputPerMin(): number {
    const totalActive = this.stats.activeTimeSec;
    if (totalActive <= 0.5) return 0;
    return (this.stats.itemsProduced / totalActive) * 60;
  }

  getProgressRatio(): number {
    if (this.currentCycleDurationSec <= 0) return 0;
    return Math.max(0, Math.min(1, this.progressSec / this.currentCycleDurationSec));
  }

  getFuelRatio(): number {
    if (this.fuelMaxSec <= 0) return 0;
    return Math.max(0, Math.min(1, this.fuelRemainingSec / this.fuelMaxSec));
  }

  hasAnyStoredItems(): boolean {
    return (
      (this.def.inputSlots > 0 && this.inputInventory.hasAnyItems()) ||
      (this.def.outputSlots > 0 && this.outputInventory.hasAnyItems()) ||
      (this.def.hasFuelSlot && this.fuelInventory.hasAnyItems())
    );
  }

  insertFuel(itemId: string, quantity: number): MachineInsertResult {
    if (!this.def.hasFuelSlot) {
      return { added: 0, remainder: quantity, reason: 'This machine does not accept solid fuel.' };
    }
    if (!isValidFuelItem(itemId)) {
      return { added: 0, remainder: quantity, reason: 'Only Coal or Subterranean Timber can fuel this machine.' };
    }
    const res = this.fuelInventory.addItem(itemId, quantity);
    return {
      ...res,
      reason: res.added === 0 ? 'Fuel slot is full.' : undefined,
    };
  }

  insertInput(itemId: string, quantity: number): MachineInsertResult {
    if (this.def.inputSlots <= 0) {
      return { added: 0, remainder: quantity, reason: 'This machine has no material input slots.' };
    }
    const res = this.inputInventory.addItem(itemId, quantity);
    return {
      ...res,
      reason: res.added === 0 ? 'Input inventory is full.' : undefined,
    };
  }

  extractOutput(slotIndex: number, target: InventoryContainer, quantity?: number): number {
    const stack = this.outputInventory.getSlot(slotIndex);
    if (!stack) return 0;
    const takeQty = typeof quantity === 'number' ? Math.min(stack.quantity, Math.max(1, Math.floor(quantity))) : stack.quantity;
    const added = target.addItem(stack.itemId, takeQty);
    if (added.added > 0) {
      this.outputInventory.removeFromSlot(slotIndex, added.added);
    }
    return added.added;
  }

  collectAllOutputs(target: InventoryContainer): number {
    let totalMoved = 0;
    for (let i = 0; i < this.outputInventory.getCapacity(); i++) {
      const s = this.outputInventory.getSlot(i);
      if (!s) continue;
      totalMoved += this.extractOutput(i, target);
    }
    return totalMoved;
  }

  private getActiveHeatMultiplier(): number {
    if (!this.activeFuelItemId) return 1;
    const fuelDef = getFuelDef(this.activeFuelItemId);
    return fuelDef ? fuelDef.heatMultiplier : 1;
  }

  private ensureFuelLoaded(): boolean {
    if (!this.def.hasFuelSlot) return true;
    if (this.fuelRemainingSec > 0.0001) return true;

    const stack = this.fuelInventory.getSlot(0);
    if (!stack) {
      this.fuelRemainingSec = 0;
      this.fuelMaxSec = 0;
      this.activeFuelItemId = null;
      return false;
    }

    const fuelDef = getFuelDef(stack.itemId);
    if (!fuelDef) return false;

    const consumed = this.fuelInventory.removeFromSlot(0, 1);
    if (!consumed) return false;

    this.activeFuelItemId = fuelDef.itemId;
    this.fuelMaxSec = fuelDef.burnTimeSec;
    this.fuelRemainingSec = fuelDef.burnTimeSec;
    return true;
  }

  private consumeFuelTick(dtSeconds: number, speedMult: number): void {
    if (!this.def.hasFuelSlot) return;
    const burnRate = Math.max(0.4, speedMult);
    this.fuelRemainingSec = Math.max(0, this.fuelRemainingSec - dtSeconds * burnRate);
    if (this.fuelRemainingSec <= 0.0001) {
      this.fuelRemainingSec = 0;
    }
  }

  /**
   * Advances simulation by `dtSeconds`. Returns `true` if `state === 'working'` changed
   * so visual sprite swaps only fire on actual state transitions.
   */
  step(
    dtSeconds: number,
    world: WorldManager,
    depositManager: ResourceDepositManager,
    events?: { onProduced?: (itemId: string, qty: number) => void; onConsumed?: (itemId: string, qty: number) => void }
  ): boolean {
    const prevWorking = this.state === 'working';

    if (this.def.placeholderLocked) {
      this.state = 'missing_power';
      this.diagnostic = this.def.placeholderLockReason ?? 'Locked · Future Phase';
      this.stats.idleTimeSec += dtSeconds;
      return prevWorking !== false;
    }

    if (!this.enabled) {
      this.state = 'disabled';
      this.diagnostic = 'Machine paused by operator';
      this.stats.idleTimeSec += dtSeconds;
      return prevWorking !== false;
    }

    const modFx = this.getUpgradeModuleEffects();
    const resFx = world.research.getModifiers();
    const isDrill = this.def.extractionMode === 'ore_drill';
    const researchSpeedMult = isDrill
      ? resFx.machineSpeedMult * resFx.drillSpeedMult
      : resFx.machineSpeedMult;
    const speedMult = this.def.baseSpeedMultiplier * this.settings.speedSetting * modFx.speedMult * researchSpeedMult;
    const reqWatts = this.getPowerDemandWatts() * resFx.powerDemandMult;
    let powerMult = 1;
    if (reqWatts > 0) {
      const sat = world.power.getSatisfactionForObject(this.id);
      this.cachedPowerSatisfaction = sat;
      if (sat <= 0.01) {
        this.state = 'missing_power';
        this.diagnostic = `Insufficient power (0% · needs ${Math.round(reqWatts * this.settings.speedSetting)}W)`;
        this.stats.idleTimeSec += dtSeconds;
        return prevWorking !== false;
      }
      if (sat < 0.99 && this.settings.disableOnLowPower) {
        this.state = 'missing_power';
        this.diagnostic = `Auto-stopped on low power (${Math.round(sat * 100)}%)`;
        this.stats.idleTimeSec += dtSeconds;
        return prevWorking !== false;
      }
      powerMult = sat;
    } else {
      this.cachedPowerSatisfaction = 1;
    }

    if (this.environmentFlooded) {
      this.state = 'blocked';
      this.diagnostic = 'Submerged in floodwater — install a Drainage Pump';
      this.stats.idleTimeSec += dtSeconds;
      return prevWorking !== false;
    }

    const rawPenalty = Math.max(0.25, Math.min(1, this.temperatureEfficiencyPenalty));
    const effectiveShield = Math.min(1, modFx.thermalShield + resFx.hazardMitigationBonus * 0.4);
    const envMult = rawPenalty + (1 - rawPenalty) * effectiveShield;
    const effectiveSpeed = speedMult * powerMult * envMult;

    if (this.def.extractionMode === 'ore_drill') {
      this.stepOreDrill(dtSeconds, world, depositManager, effectiveSpeed, events);
    } else if (this.def.extractionMode === 'water_pump') {
      this.stepWaterPump(dtSeconds, world, depositManager, effectiveSpeed, events);
    } else if (this.def.extractionMode === 'water_pipe') {
      this.stepWaterPipeExtractor(dtSeconds, world, depositManager, effectiveSpeed);
    } else if (this.def.extractionMode === 'oil_pipe') {
      this.stepOilPipeExtractor(dtSeconds, world, effectiveSpeed);
    } else {
      this.stepRecipeProcessor(dtSeconds, world, effectiveSpeed, events);
    }

    if (envMult < 0.99 && this.state === 'working') {
      this.diagnostic = `${this.diagnostic} · Overheating (${Math.round(envMult * 100)}%)`;
    }

    const nowWorking = this.state === 'working';
    return prevWorking !== nowWorking;
  }

  private stepWaterPipeExtractor(
    dtSeconds: number,
    world: WorldManager,
    depositManager: ResourceDepositManager,
    effectiveMult: number
  ): void {
    const fp = this.getFootprint();
    const check = depositManager.findNearbyWaterSource(world, this.tx, this.ty, fp);
    this.cachedWaterTileCount = check.waterTileCount;
    this.currentCycleDurationSec = 1;
    if (!check.ok) {
      this.state = 'blocked';
      this.diagnostic = 'No nearby water source (place within 2 tiles of Water)';
      this.stats.idleTimeSec += dtSeconds;
      return;
    }
    const wrong = world.fluids.hasWrongAdjacentFluid(this.tx, this.ty, fp.width, fp.height, 'water');
    const amount = WATER_PIPE_RATE_PER_SEC * effectiveMult * dtSeconds;
    const injected = world.fluids.injectAdjacentFluid(this.tx, this.ty, fp.width, fp.height, 'water', amount);
    if (injected <= 0.0001) {
      this.state = 'output_full';
      this.diagnostic = wrong
        ? `Wrong fluid in adjacent pipe (${getFluidDef(wrong).name})`
        : 'Output pipe full or disconnected';
      this.stats.idleTimeSec += dtSeconds;
      return;
    }
    this.state = 'working';
    this.diagnostic = `Extracting Water (${(injected / dtSeconds).toFixed(1)}/s)${this.cachedPowerSatisfaction < 0.99 ? ` · ${Math.round(this.cachedPowerSatisfaction * 100)}% Power` : ''}`;
    this.stats.activeTimeSec += dtSeconds;
    this.progressSec = (this.progressSec + dtSeconds * effectiveMult) % 1;
  }

  private isValidOilSite(world: WorldManager): boolean {
    const cfg = world.getConfig();
    if (this.ty >= Math.floor(cfg.heightTiles * 0.25)) return true;
    const fp = this.getFootprint();
    for (let y = this.ty - 2; y <= this.ty + fp.height + 2; y++) {
      for (let x = this.tx - 2; x <= this.tx + fp.width + 2; x++) {
        if (!world.inBounds(x, y)) continue;
        const t = world.getTile(x, y);
        if (t === TileId.CoalOre || t === TileId.Basalt || t === TileId.Obsidian) return true;
      }
    }
    return false;
  }

  private stepOilPipeExtractor(
    dtSeconds: number,
    world: WorldManager,
    effectiveMult: number
  ): void {
    const fp = this.getFootprint();
    const okSite = this.isValidOilSite(world);
    this.cachedOilSiteValid = okSite;
    this.currentCycleDurationSec = 1;
    if (!okSite) {
      this.state = 'blocked';
      this.diagnostic = 'Place deeper underground or near Coal/Basalt strata';
      this.stats.idleTimeSec += dtSeconds;
      return;
    }
    const wrong = world.fluids.hasWrongAdjacentFluid(this.tx, this.ty, fp.width, fp.height, 'crude_oil');
    const amount = OIL_PIPE_RATE_PER_SEC * effectiveMult * dtSeconds;
    const injected = world.fluids.injectAdjacentFluid(this.tx, this.ty, fp.width, fp.height, 'crude_oil', amount);
    if (injected <= 0.0001) {
      this.state = 'output_full';
      this.diagnostic = wrong
        ? `Wrong fluid in adjacent pipe (${getFluidDef(wrong).name})`
        : 'Crude Oil output pipe full or disconnected';
      this.stats.idleTimeSec += dtSeconds;
      return;
    }
    this.state = 'working';
    this.diagnostic = `Pumping Crude Oil (${(injected / dtSeconds).toFixed(1)}/s)${this.cachedPowerSatisfaction < 0.99 ? ` · ${Math.round(this.cachedPowerSatisfaction * 100)}% Power` : ''}`;
    this.stats.activeTimeSec += dtSeconds;
    this.progressSec = (this.progressSec + dtSeconds * effectiveMult) % 1;
  }

  private stepOreDrill(
    dtSeconds: number,
    world: WorldManager,
    depositManager: ResourceDepositManager,
    speedMult: number,
    events?: { onProduced?: (itemId: string, qty: number) => void }
  ): void {
    const fp = this.getFootprint();
    const target = depositManager.findAndClaimDrillTarget(
      world,
      this.id,
      this.tx,
      this.ty,
      fp,
      this.rotation,
      this.settings.extractionTargetMode
    );

    if (!target) {
      this.cachedDrillTargetName = null;
      this.cachedDrillRemaining = 0;
      this.progressSec = 0;
      this.state = 'blocked';
      this.diagnostic = 'Resource deposit depleted';
      this.stats.idleTimeSec += dtSeconds;
      return;
    }

    this.cachedDrillTargetName = target.itemName;
    this.cachedDrillRemaining = target.remainingUnits;
    this.currentCycleDurationSec = DRILL_CYCLE_SEC;

    if (!this.outputInventory.canAddItem(target.itemId, 1)) {
      this.state = 'output_full';
      this.diagnostic = 'Output inventory full';
      this.stats.idleTimeSec += dtSeconds;
      return;
    }

    if (!this.ensureFuelLoaded()) {
      this.state = 'waiting_for_input';
      this.diagnostic = 'Insufficient fuel — insert Coal or Timber';
      this.stats.idleTimeSec += dtSeconds;
      return;
    }

    this.state = 'working';
    this.diagnostic = `Extracting ${target.itemName} (${target.remainingUnits} left)`;
    this.stats.activeTimeSec += dtSeconds;

    const rate = speedMult * this.getActiveHeatMultiplier();
    this.progressSec += dtSeconds * rate;
    this.consumeFuelTick(dtSeconds, speedMult);

    if (this.progressSec >= DRILL_CYCLE_SEC) {
      const ext = depositManager.extractOneFromDrill(
        world,
        this.id,
        this.tx,
        this.ty,
        fp,
        this.rotation,
        this.settings.extractionTargetMode
      );
      if (ext.ok && ext.itemId) {
        this.outputInventory.addItem(ext.itemId, 1);
        this.stats.itemsProduced += 1;
        events?.onProduced?.(ext.itemId, 1);
        this.cachedDrillRemaining = ext.remainingAfter ?? 0;
        this.progressSec = Math.max(0, this.progressSec - DRILL_CYCLE_SEC);
        if (ext.depleted) {
          this.progressSec = 0;
        }
      } else {
        this.progressSec = 0;
        this.state = 'blocked';
        this.diagnostic = ext.reason ?? 'Resource deposit depleted';
      }
    }
  }

  private stepWaterPump(
    dtSeconds: number,
    world: WorldManager,
    depositManager: ResourceDepositManager,
    speedMult: number,
    events?: { onProduced?: (itemId: string, qty: number) => void }
  ): void {
    const fp = this.getFootprint();
    const check = depositManager.findNearbyWaterSource(world, this.tx, this.ty, fp);
    this.cachedWaterTileCount = check.waterTileCount;
    this.currentCycleDurationSec = PUMP_CYCLE_SEC;

    if (!check.ok) {
      this.progressSec = 0;
      this.state = 'blocked';
      this.diagnostic = 'No nearby water source (place within 2 tiles of Water)';
      this.stats.idleTimeSec += dtSeconds;
      return;
    }

    if (!this.outputInventory.canAddItem('water_canister', 1)) {
      this.state = 'output_full';
      this.diagnostic = 'Output inventory full';
      this.stats.idleTimeSec += dtSeconds;
      return;
    }

    if (!this.ensureFuelLoaded()) {
      this.state = 'waiting_for_input';
      this.diagnostic = 'Insufficient fuel — insert Coal or Timber';
      this.stats.idleTimeSec += dtSeconds;
      return;
    }

    this.state = 'working';
    this.diagnostic = `Pumping Water (${check.waterTileCount} nearby tiles)`;
    this.stats.activeTimeSec += dtSeconds;

    const rate = speedMult * this.getActiveHeatMultiplier();
    this.progressSec += dtSeconds * rate;
    this.consumeFuelTick(dtSeconds, speedMult);

    if (this.progressSec >= PUMP_CYCLE_SEC) {
      this.outputInventory.addItem('water_canister', 1);
      this.stats.itemsProduced += 1;
      events?.onProduced?.('water_canister', 1);
      this.progressSec = Math.max(0, this.progressSec - PUMP_CYCLE_SEC);
    }
  }

  private stepRecipeProcessor(
    dtSeconds: number,
    world: WorldManager,
    speedMult: number,
    events?: { onProduced?: (itemId: string, qty: number) => void; onConsumed?: (itemId: string, qty: number) => void }
  ): void {
    const recipe = this.getSelectedRecipe();
    if (!recipe) {
      this.state = 'idle';
      this.diagnostic = 'Select a production recipe';
      this.progressSec = 0;
      this.stats.idleTimeSec += dtSeconds;
      return;
    }

    this.currentCycleDurationSec = recipe.processTimeSec;
    const fp = this.getFootprint();

    // Automation: target stock limit on primary output
    const stockLimit = this.settings.targetStockLimit ?? 0;
    if (stockLimit > 0 && recipe.outputs.length > 0) {
      const primary = recipe.outputs[0];
      if (this.outputInventory.countItem(primary.itemId) >= stockLimit) {
        this.state = 'output_full';
        this.diagnostic = `Target stock reached (${this.outputInventory.countItem(primary.itemId)}/${stockLimit})`;
        this.stats.idleTimeSec += dtSeconds;
        return;
      }
    }

    // Automation: runOnlyWhenInputAbove minimum threshold
    const minIn = this.settings.runOnlyWhenInputAbove ?? 0;
    const missing: string[] = [];
    for (const ing of recipe.inputs) {
      const need = Math.max(ing.quantity, minIn);
      if (this.inputInventory.countItem(ing.itemId) < need) {
        missing.push(
          minIn > ing.quantity
            ? `${getItemDef(ing.itemId).name} (≥${minIn})`
            : getItemDef(ing.itemId).name
        );
      }
    }
    if (missing.length > 0) {
      this.state = 'waiting_for_input';
      this.diagnostic = `Waiting for ${missing.join(', ')}`;
      this.stats.idleTimeSec += dtSeconds;
      return;
    }

    // Check fluid inputs (if any) without consuming until atomic completion
    if (recipe.fluidInputs && recipe.fluidInputs.length > 0) {
      for (const fi of recipe.fluidInputs) {
        const avail = world.fluids.getAdjacentFluidAmount(this.tx, this.ty, fp.width, fp.height, fi.fluidId);
        if (avail < fi.amount) {
          const wrong = world.fluids.hasWrongAdjacentFluid(this.tx, this.ty, fp.width, fp.height, fi.fluidId);
          this.state = 'waiting_for_input';
          this.diagnostic = wrong
            ? `Wrong fluid in pipe (${getFluidDef(wrong).name}, need ${getFluidDef(fi.fluidId).name})`
            : `Need ${fi.amount} ${getFluidDef(fi.fluidId).name} (${avail.toFixed(1)} in pipes)`;
          this.stats.idleTimeSec += dtSeconds;
          return;
        }
      }
    }

    if ((this.settings.stopWhenOutputFull ?? true) && recipe.outputs.length > 0) {
      if (!this.outputInventory.canAddBatch(recipe.outputs)) {
        this.state = 'output_full';
        this.diagnostic = 'Output inventory full';
        this.stats.idleTimeSec += dtSeconds;
        return;
      }
    }

    // Check fluid output room (strict: NEVER discard byproducts like chemical_fluid!)
    if (recipe.fluidOutputs && recipe.fluidOutputs.length > 0) {
      for (const fo of recipe.fluidOutputs) {
        const room = world.fluids.getAdjacentFluidRoom(this.tx, this.ty, fp.width, fp.height, fo.fluidId);
        if (room < fo.amount) {
          this.state = 'output_full';
          this.diagnostic = `${getFluidDef(fo.fluidId).name} output pipe full/missing`;
          this.stats.idleTimeSec += dtSeconds;
          return;
        }
      }
    }

    if (recipe.requiresFuel !== false && this.def.hasFuelSlot) {
      if (!this.ensureFuelLoaded()) {
        this.state = 'waiting_for_input';
        this.diagnostic = 'Insufficient fuel — insert Coal or Timber';
        this.stats.idleTimeSec += dtSeconds;
        return;
      }
    }

    this.state = 'working';
    const pwrNote =
      this.getPowerDemandWatts() > 0 && this.cachedPowerSatisfaction < 0.99
        ? ` (${Math.round(this.cachedPowerSatisfaction * 100)}% power)`
        : '';
    this.diagnostic = `Processing ${recipe.name}${pwrNote}`;
    this.stats.activeTimeSec += dtSeconds;

    const rate = speedMult * this.getActiveHeatMultiplier();
    this.progressSec += dtSeconds * rate;
    if (recipe.requiresFuel !== false && this.def.hasFuelSlot) {
      this.consumeFuelTick(dtSeconds, speedMult);
    }

    if (this.progressSec >= recipe.processTimeSec) {
      // Atomic re-check & consume only at cycle completion
      const stillHasInputs = recipe.inputs.every(
        (ing) => this.inputInventory.countItem(ing.itemId) >= ing.quantity
      );
      const stillHasFluids = (recipe.fluidInputs ?? []).every(
        (fi) => world.fluids.getAdjacentFluidAmount(this.tx, this.ty, fp.width, fp.height, fi.fluidId) >= fi.amount
      );
      const stillHasOutputRoom =
        recipe.outputs.length === 0 || this.outputInventory.canAddBatch(recipe.outputs);
      const stillHasFluidRoom = (recipe.fluidOutputs ?? []).every(
        (fo) => world.fluids.getAdjacentFluidRoom(this.tx, this.ty, fp.width, fp.height, fo.fluidId) >= fo.amount
      );
      if (stillHasInputs && stillHasFluids && stillHasOutputRoom && stillHasFluidRoom) {
        for (const ing of recipe.inputs) {
          this.inputInventory.removeItem(ing.itemId, ing.quantity);
          this.stats.itemsConsumed += ing.quantity;
          events?.onConsumed?.(ing.itemId, ing.quantity);
        }
        for (const fi of recipe.fluidInputs ?? []) {
          world.fluids.consumeAdjacentFluid(this.tx, this.ty, fp.width, fp.height, fi.fluidId, fi.amount);
        }
        for (const out of recipe.outputs) {
          this.outputInventory.addItem(out.itemId, out.quantity);
          this.stats.itemsProduced += out.quantity;
          events?.onProduced?.(out.itemId, out.quantity);
        }
        for (const fo of recipe.fluidOutputs ?? []) {
          world.fluids.injectAdjacentFluid(this.tx, this.ty, fp.width, fp.height, fo.fluidId, fo.amount);
        }
        this.progressSec = Math.max(0, this.progressSec - recipe.processTimeSec);
      } else {
        this.progressSec = 0;
      }
    }
  }

  serialize(): SerializedMachineState {
    return {
      id: this.id,
      machineType: this.machineType,
      buildingId: this.buildingId,
      tx: this.tx,
      ty: this.ty,
      rotation: this.rotation,
      enabled: this.enabled,
      selectedRecipeId: this.selectedRecipeId,
      progressSec: this.progressSec,
      fuelRemainingSec: this.fuelRemainingSec,
      fuelMaxSec: this.fuelMaxSec,
      activeFuelItemId: this.activeFuelItemId,
      inputInventory: this.inputInventory.serialize(),
      outputInventory: this.outputInventory.serialize(),
      fuelInventory: this.fuelInventory.serialize(),
      upgradeSlots: this.upgradeSlots.map((u) => (u ? { ...u } : null)),
      settings: { ...this.settings },
      stats: { ...this.stats },
    };
  }

  hydrate(data: Partial<SerializedMachineState>): void {
    if (typeof data.enabled === 'boolean') this.enabled = data.enabled;
    if (typeof data.selectedRecipeId === 'string' && this.def.supportedRecipeIds.includes(data.selectedRecipeId)) {
      this.selectedRecipeId = data.selectedRecipeId;
      const r = this.getSelectedRecipe();
      if (r) this.currentCycleDurationSec = r.processTimeSec;
    }
    if (typeof data.progressSec === 'number' && Number.isFinite(data.progressSec)) {
      this.progressSec = Math.max(0, data.progressSec);
    }
    if (typeof data.fuelRemainingSec === 'number' && Number.isFinite(data.fuelRemainingSec)) {
      this.fuelRemainingSec = Math.max(0, data.fuelRemainingSec);
    }
    if (typeof data.fuelMaxSec === 'number' && Number.isFinite(data.fuelMaxSec)) {
      this.fuelMaxSec = Math.max(0, data.fuelMaxSec);
    }
    if (typeof data.activeFuelItemId === 'string' || data.activeFuelItemId === null) {
      this.activeFuelItemId = data.activeFuelItemId ?? null;
    }
    if (data.inputInventory && this.def.inputSlots > 0) {
      this.inputInventory.hydrate(data.inputInventory);
      this.inputInventory.setCapacity(this.def.inputSlots);
    }
    if (data.outputInventory && this.def.outputSlots > 0) {
      this.outputInventory.hydrate(data.outputInventory);
      this.outputInventory.setCapacity(this.def.outputSlots);
    }
    if (data.fuelInventory && this.def.hasFuelSlot) {
      this.fuelInventory.hydrate(data.fuelInventory);
      this.fuelInventory.setCapacity(1);
    }
    if (Array.isArray(data.upgradeSlots)) {
      for (let i = 0; i < this.upgradeSlots.length; i++) {
        const entry = data.upgradeSlots[i];
        this.upgradeSlots[i] =
          entry && typeof entry.itemId === 'string' ? { itemId: entry.itemId } : null;
      }
    }
    if (data.settings) {
      if (
        data.settings.speedSetting === 0.5 ||
        data.settings.speedSetting === 1 ||
        data.settings.speedSetting === 1.5
      ) {
        this.settings.speedSetting = data.settings.speedSetting;
      }
      if (
        data.settings.extractionTargetMode === 'nearest' ||
        data.settings.extractionTargetMode === 'rich_first'
      ) {
        this.settings.extractionTargetMode = data.settings.extractionTargetMode;
      }
      if (
        data.settings.powerPriority === 'low' ||
        data.settings.powerPriority === 'normal' ||
        data.settings.powerPriority === 'high' ||
        data.settings.powerPriority === 'critical'
      ) {
        this.settings.powerPriority = data.settings.powerPriority;
      }
      if (typeof data.settings.disableOnLowPower === 'boolean') {
        this.settings.disableOnLowPower = data.settings.disableOnLowPower;
      }
      if (typeof data.settings.runOnlyWhenInputAbove === 'number') {
        this.settings.runOnlyWhenInputAbove = Math.max(0, Math.floor(data.settings.runOnlyWhenInputAbove));
      }
      if (typeof data.settings.stopWhenOutputFull === 'boolean') {
        this.settings.stopWhenOutputFull = data.settings.stopWhenOutputFull;
      }
      if (typeof data.settings.targetStockLimit === 'number') {
        this.settings.targetStockLimit = Math.max(0, Math.floor(data.settings.targetStockLimit));
      }
    }
    if (data.stats) {
      this.stats = {
        itemsProduced: Math.max(0, Number(data.stats.itemsProduced) || 0),
        itemsConsumed: Math.max(0, Number(data.stats.itemsConsumed) || 0),
        activeTimeSec: Math.max(0, Number(data.stats.activeTimeSec) || 0),
        idleTimeSec: Math.max(0, Number(data.stats.idleTimeSec) || 0),
      };
    }

    if (!this.enabled) {
      this.state = 'disabled';
      this.diagnostic = 'Machine paused by operator';
    } else if (this.def.placeholderLocked) {
      this.state = 'missing_power';
      this.diagnostic = this.def.placeholderLockReason ?? 'Locked · Future Phase';
    }
  }
}

export { getRotatedFootprint };
