import {
  BUILDING_REQUIRED_TECH_MAP,
  DISCOVERY_LABELS,
  LAB_TIER_LABELS,
  RESEARCH_MILESTONES,
  RESEARCH_TECH_DEFINITIONS,
  RESEARCH_TECH_MAP,
  computeResearchModifiers,
  getStarterResearchIds,
} from '../data/registries/ResearchRegistry';
import type { DiscoveryKind } from '../data/types/exploration';
import type {
  CircuitAction,
  CircuitGateMode,
  CircuitOperator,
  CircuitRule,
  ResearchHistoryEntry,
  ResearchMilestoneStatus,
  ResearchModifiers,
  ResearchNotification,
  ResearchQueueEntry,
  ResearchTechDefinition,
  SerializedResearchState,
} from '../data/types/research';
import type { InventoryContainer } from '../inventory/InventoryContainer';
import type { WorldManager } from '../world/WorldManager';

export interface ActiveLabStatus {
  maxTier: 0 | 1 | 2 | 3;
  speedMult: number;
  stationCount: number;
  automatedLabCount: number;
  ancientChamberCount: number;
  powerSatisfaction: number;
  label: string;
}

export interface TechCheckResult {
  canQueue: boolean;
  missingPrereqs: string[];
  missingDiscoveries: DiscoveryKind[];
  missingMaterials: Array<{ itemId: string; need: number; have: number }>;
  needsLabTier: 0 | 1 | 2 | 3 | null;
  alreadyUnlocked: boolean;
  alreadyQueued: boolean;
}

export class ResearchManager {
  private readonly unlocked = new Set<string>(getStarterResearchIds());
  private queue: ResearchQueueEntry[] = [];
  private history: ResearchHistoryEntry[] = [];
  private readonly achievedMilestones = new Set<string>();
  private circuitRules: CircuitRule[] = [];
  private notifications: ResearchNotification[] = [];
  private nextNotifSeq = 1;
  private nextRuleSeq = 1;
  private circuitAccumSec = 0;
  private milestoneAccumSec = 0;
  private modifiersCache: ResearchModifiers | null = null;
  private tickCounter = 0;

  // Callbacks set by scene/game manager for toast notifications
  onTechCompleted?: (tech: ResearchTechDefinition) => void;
  onMilestoneAchieved?: (title: string) => void;

  clear(): void {
    this.unlocked.clear();
    for (const id of getStarterResearchIds()) {
      this.unlocked.add(id);
    }
    this.queue = [];
    this.history = [];
    this.achievedMilestones.clear();
    this.circuitRules = [];
    this.notifications = [];
    this.nextNotifSeq = 1;
    this.nextRuleSeq = 1;
    this.circuitAccumSec = 0;
    this.milestoneAccumSec = 0;
    this.modifiersCache = null;
    this.tickCounter = 0;
  }

  getUnlockedIds(): ReadonlySet<string> {
    return this.unlocked;
  }

  isUnlocked(techId: string): boolean {
    return this.unlocked.has(techId);
  }

  getQueue(): ReadonlyArray<ResearchQueueEntry> {
    return this.queue;
  }

  getActiveEntry(): ResearchQueueEntry | null {
    return this.queue[0] ?? null;
  }

  getHistory(): ReadonlyArray<ResearchHistoryEntry> {
    return this.history;
  }

  getNotifications(): ReadonlyArray<ResearchNotification> {
    return this.notifications;
  }

  getUnreadNotificationCount(): number {
    return this.notifications.filter((n) => !n.read).length;
  }

  markAllNotificationsRead(): void {
    for (const n of this.notifications) n.read = true;
  }

  getCircuitRules(): ReadonlyArray<CircuitRule> {
    return this.circuitRules;
  }

  getModifiers(): ResearchModifiers {
    if (!this.modifiersCache) {
      this.modifiersCache = computeResearchModifiers(this.unlocked);
    }
    return this.modifiersCache;
  }

  private invalidateModifiers(): void {
    this.modifiersCache = null;
  }

  getRequiredTechForBuilding(buildingId: string): string | null {
    return BUILDING_REQUIRED_TECH_MAP.get(buildingId) ?? null;
  }

  isBuildingUnlocked(buildingId: string, unlimitedResources = false): boolean {
    if (unlimitedResources) return true;
    const req = this.getRequiredTechForBuilding(buildingId);
    if (!req) return true;
    return this.unlocked.has(req);
  }

  getDiscoveredKinds(world: WorldManager): Set<DiscoveryKind> {
    const out = new Set<DiscoveryKind>();
    for (const lm of world.discoveryManager.getDiscovered()) {
      out.add(lm.kind);
    }
    return out;
  }

  isTechVisible(tech: ResearchTechDefinition, world: WorldManager): boolean {
    if (this.unlocked.has(tech.id)) return true;
    if (this.queue.some((q) => q.techId === tech.id)) return true;
    if (!tech.visibility) return true;

    const discovered = this.getDiscoveredKinds(world);
    if (tech.visibility.anyPrereqUnlocked && tech.prerequisites.some((p) => this.unlocked.has(p))) {
      return true;
    }
    if (tech.visibility.anyDiscovery && tech.visibility.anyDiscovery.some((d) => discovered.has(d))) {
      return true;
    }
    if (tech.prerequisites.length > 0 && tech.prerequisites.every((p) => this.unlocked.has(p))) {
      return true;
    }
    return false;
  }

  getLabStatus(world: WorldManager): ActiveLabStatus {
    let stationCount = 0;
    let automatedLabCount = 0;
    let ancientChamberCount = 0;
    let powerSatSum = 0;
    let poweredLabCount = 0;

    for (const obj of world.placedObjects.getAllObjects()) {
      if (obj.buildingId === 'research_station') {
        stationCount++;
      } else if (obj.buildingId === 'automated_lab') {
        automatedLabCount++;
        const sat = world.power.getSatisfactionForObject(obj.id);
        powerSatSum += sat;
        poweredLabCount++;
      } else if (obj.buildingId === 'ancient_chamber') {
        ancientChamberCount++;
        const sat = world.power.getSatisfactionForObject(obj.id);
        powerSatSum += sat;
        poweredLabCount++;
      }
    }

    const avgPowerSat = poweredLabCount > 0 ? Math.max(0.25, powerSatSum / poweredLabCount) : 1;

    let maxTier: 0 | 1 | 2 | 3 = 0;
    let speedMult = 0.75; // Built-in Outpost Field Console
    if (ancientChamberCount > 0) {
      maxTier = 3;
      speedMult = (2.8 + (ancientChamberCount - 1) * 0.5) * avgPowerSat + automatedLabCount * 0.4 + stationCount * 0.2;
    } else if (automatedLabCount > 0) {
      maxTier = 2;
      speedMult = (1.7 + (automatedLabCount - 1) * 0.35) * avgPowerSat + stationCount * 0.2;
    } else if (stationCount > 0) {
      maxTier = 1;
      speedMult = 1.0 + (stationCount - 1) * 0.25;
    }

    return {
      maxTier,
      speedMult: Math.min(6, Math.max(0.5, speedMult)),
      stationCount,
      automatedLabCount,
      ancientChamberCount,
      powerSatisfaction: avgPowerSat,
      label: LAB_TIER_LABELS[maxTier],
    };
  }

  inspectTech(
    techId: string,
    world: WorldManager,
    inventory: InventoryContainer | undefined,
    unlimitedResources: boolean
  ): TechCheckResult {
    const def = RESEARCH_TECH_MAP.get(techId);
    if (!def) {
      return {
        canQueue: false,
        missingPrereqs: [],
        missingDiscoveries: [],
        missingMaterials: [],
        needsLabTier: null,
        alreadyUnlocked: false,
        alreadyQueued: false,
      };
    }

    const alreadyUnlocked = this.unlocked.has(techId);
    const alreadyQueued = this.queue.some((q) => q.techId === techId);
    const missingPrereqs = def.prerequisites.filter((p) => !this.unlocked.has(p));

    const discovered = this.getDiscoveredKinds(world);
    const missingDiscoveries = unlimitedResources
      ? []
      : (def.requiredDiscoveries ?? []).filter((d) => !discovered.has(d));

    const missingMaterials: Array<{ itemId: string; need: number; have: number }> = [];
    if (!unlimitedResources) {
      for (const c of def.cost) {
        const have = inventory ? inventory.countItem(c.itemId) : 0;
        if (have < c.quantity) {
          missingMaterials.push({ itemId: c.itemId, need: c.quantity, have });
        }
      }
    }

    const lab = this.getLabStatus(world);
    const needsLabTier = !unlimitedResources && lab.maxTier < def.requiresLabTier ? def.requiresLabTier : null;

    const canQueue =
      !alreadyUnlocked &&
      !alreadyQueued &&
      missingPrereqs.length === 0 &&
      missingDiscoveries.length === 0 &&
      missingMaterials.length === 0;

    return {
      canQueue,
      missingPrereqs,
      missingDiscoveries,
      missingMaterials,
      needsLabTier,
      alreadyUnlocked,
      alreadyQueued,
    };
  }

  enqueueTech(
    techId: string,
    world: WorldManager,
    inventory: InventoryContainer | undefined,
    unlimitedResources = false
  ): { ok: boolean; reason?: string; instant?: boolean } {
    const def = RESEARCH_TECH_MAP.get(techId);
    if (!def) return { ok: false, reason: 'Technology not found.' };

    const check = this.inspectTech(techId, world, inventory, unlimitedResources);
    if (check.alreadyUnlocked) return { ok: false, reason: 'Already researched.' };
    if (check.alreadyQueued) return { ok: false, reason: 'Already in research queue.' };
    if (check.missingPrereqs.length > 0) {
      return {
        ok: false,
        reason: `Requires: ${check.missingPrereqs.map((p) => RESEARCH_TECH_MAP.get(p)?.name ?? p).join(', ')}`,
      };
    }
    if (check.missingDiscoveries.length > 0) {
      return {
        ok: false,
        reason: `Discover: ${check.missingDiscoveries.map((d) => DISCOVERY_LABELS[d] ?? d).join(', ')}`,
      };
    }
    if (check.missingMaterials.length > 0) {
      return { ok: false, reason: 'Insufficient research materials in inventory.' };
    }

    // Consume materials atomically (unless unlimited testing mode)
    let materialsPaid = false;
    if (!unlimitedResources && inventory && def.cost.length > 0) {
      for (const c of def.cost) {
        inventory.removeItem(c.itemId, c.quantity);
      }
      materialsPaid = true;
    }

    // In dev unlimited mode or zero-time starter techs, complete immediately if instant
    if (unlimitedResources || def.researchTimeSec <= 0) {
      this.completeTech(def, world);
      return { ok: true, instant: true };
    }

    this.queue.push({
      techId: def.id,
      progressSec: 0,
      totalSec: def.researchTimeSec,
      materialsPaid,
    });
    return { ok: true };
  }

  cancelQueuedTech(techId: string, inventory: InventoryContainer | undefined): { ok: boolean; refunded: boolean } {
    const idx = this.queue.findIndex((q) => q.techId === techId);
    if (idx < 0) return { ok: false, refunded: false };
    const [entry] = this.queue.splice(idx, 1);
    const def = RESEARCH_TECH_MAP.get(entry.techId);
    let refunded = false;
    if (entry.materialsPaid && def && inventory) {
      for (const c of def.cost) {
        inventory.addItem(c.itemId, c.quantity);
      }
      refunded = true;
    }
    return { ok: true, refunded };
  }

  prioritizeQueuedTech(techId: string): boolean {
    const idx = this.queue.findIndex((q) => q.techId === techId);
    if (idx <= 0) return false;
    const [entry] = this.queue.splice(idx, 1);
    this.queue.unshift(entry);
    return true;
  }

  private completeTech(def: ResearchTechDefinition, world: WorldManager): void {
    if (this.unlocked.has(def.id)) return;
    this.unlocked.add(def.id);
    this.invalidateModifiers();

    // Bridge linked ExplorationUpgradeIds automatically (no material double-charge)
    for (const upgId of def.effects.explorationUpgradeIds ?? []) {
      world.unlockUpgrade(upgId, undefined, true);
    }

    this.history.unshift({
      techId: def.id,
      completedAtTick: this.tickCounter,
      completedAtMs: Date.now(),
    });
    if (this.history.length > 60) {
      this.history.length = 60;
    }

    this.notifications.unshift({
      id: `rn_${this.nextNotifSeq++}`,
      techId: def.id,
      title: `Unlocked: ${def.name}`,
      summary: def.unlockSummary,
      read: false,
    });
    if (this.notifications.length > 20) {
      this.notifications.length = 20;
    }

    this.onTechCompleted?.(def);
  }

  step(dtSeconds: number, world: WorldManager): void {
    if (dtSeconds <= 0) return;
    this.tickCounter++;

    // Advance active research queue item
    if (this.queue.length > 0) {
      const head = this.queue[0];
      const def = RESEARCH_TECH_MAP.get(head.techId);
      if (!def || this.unlocked.has(head.techId)) {
        this.queue.shift();
      } else {
        const lab = this.getLabStatus(world);
        if (lab.maxTier >= def.requiresLabTier) {
          head.progressSec += dtSeconds * lab.speedMult;
          if (head.progressSec >= head.totalSec) {
            this.queue.shift();
            this.completeTech(def, world);
          }
        }
      }
    }

    // Evaluate Circuit Network Rules every 0.8s
    this.circuitAccumSec += dtSeconds;
    if (this.circuitAccumSec >= 0.8) {
      this.circuitAccumSec = 0;
      if (this.circuitRules.length > 0 && this.getModifiers().circuitAutomationTier >= 1) {
        this.evaluateCircuitRules(world);
      }
    }

    // Evaluate Long-Term Milestones every 2.0s
    this.milestoneAccumSec += dtSeconds;
    if (this.milestoneAccumSec >= 2.0) {
      this.milestoneAccumSec = 0;
      for (const ms of this.getMilestoneStatuses(world)) {
        if (ms.achieved && !this.achievedMilestones.has(ms.def.id)) {
          this.achievedMilestones.add(ms.def.id);
          this.notifications.unshift({
            id: `rn_${this.nextNotifSeq++}`,
            techId: ms.def.id,
            title: `Milestone: ${ms.def.title}`,
            summary: ms.def.description,
            read: false,
          });
          this.onMilestoneAchieved?.(ms.def.title);
        }
      }
    }
  }

  // === CIRCUIT AUTOMATION RULES ===
  addCircuitRule(input: {
    name: string;
    sourceObjectId: string;
    targetObjectId: string;
    metric: CircuitRule['metric'];
    operator: CircuitOperator;
    threshold: number;
    gateMode: CircuitGateMode;
    secondarySourceId?: string;
    action: CircuitAction;
  }): CircuitRule {
    const rule: CircuitRule = {
      id: `cr_${this.nextRuleSeq++}`,
      name: input.name.trim().slice(0, 32) || `Rule #${this.nextRuleSeq - 1}`,
      enabled: true,
      sourceObjectId: input.sourceObjectId,
      targetObjectId: input.targetObjectId,
      metric: input.metric,
      operator: input.operator,
      threshold: Number.isFinite(input.threshold) ? input.threshold : 0,
      gateMode: input.gateMode,
      secondarySourceId: input.secondarySourceId || undefined,
      action: input.action,
      lastResult: false,
    };
    this.circuitRules.push(rule);
    return rule;
  }

  removeCircuitRule(id: string): boolean {
    const idx = this.circuitRules.findIndex((r) => r.id === id);
    if (idx < 0) return false;
    this.circuitRules.splice(idx, 1);
    return true;
  }

  toggleCircuitRule(id: string): boolean {
    const r = this.circuitRules.find((x) => x.id === id);
    if (!r) return false;
    r.enabled = !r.enabled;
    return true;
  }

  private sampleCircuitMetric(objectId: string, metric: CircuitRule['metric'], world: WorldManager): number {
    const obj = world.placedObjects.getObjectById(objectId);
    if (!obj) return 0;

    if (metric === 'machine_working') {
      const m = world.machineManager.getMachine(objectId);
      return m && m.state === 'working' ? 1 : 0;
    }
    if (metric === 'machine_output_count') {
      const m = world.machineManager.getMachine(objectId);
      if (!m) return 0;
      let total = 0;
      for (let i = 0; i < m.outputInventory.getCapacity(); i++) {
        total += m.outputInventory.getSlot(i)?.quantity ?? 0;
      }
      return total;
    }

    const cell = world.environment.getCell(obj.tx, obj.ty);
    if (metric === 'gas_ppm') return cell?.gasPpm ?? 0;
    if (metric === 'temp_c') return cell?.temperatureC ?? 22;
    if (metric === 'water_pct') return Math.round((cell?.waterDepth ?? 0) * 100);
    if (metric === 'creature_near') {
      const tilePx = world.getConfig().tileSizePx;
      const nearby = world.creatureManager.findCreatureNear(
        obj.tx * tilePx + tilePx * 0.5,
        obj.ty * tilePx + tilePx * 0.5,
        tilePx * 10
      );
      return nearby ? 1 : 0;
    }
    return 0;
  }

  private evaluateCond(val: number, op: CircuitOperator, threshold: number): boolean {
    if (op === '>') return val > threshold;
    if (op === '<') return val < threshold;
    return Math.abs(val - threshold) < 0.001;
  }

  private evaluateCircuitRules(world: WorldManager): void {
    const autoTier = this.getModifiers().circuitAutomationTier;
    for (const rule of this.circuitRules) {
      if (!rule.enabled) continue;
      const a = this.evaluateCond(
        this.sampleCircuitMetric(rule.sourceObjectId, rule.metric, world),
        rule.operator,
        rule.threshold
      );
      let result = a;
      if (rule.gateMode === 'NOT') {
        result = !a;
      } else if (autoTier >= 2 && rule.secondarySourceId) {
        const b = this.evaluateCond(
          this.sampleCircuitMetric(rule.secondarySourceId, rule.metric, world),
          rule.operator,
          rule.threshold
        );
        if (rule.gateMode === 'AND') result = a && b;
        else if (rule.gateMode === 'OR') result = a || b;
        else if (rule.gateMode === 'XOR') result = a !== b;
      }
      rule.lastResult = result;

      if (!result) continue;

      const targetObj = world.placedObjects.getObjectById(rule.targetObjectId);
      if (!targetObj) continue;

      if (rule.action === 'enable_machine') {
        world.machineManager.getMachine(rule.targetObjectId)?.setEnabled(true);
      } else if (rule.action === 'disable_machine') {
        world.machineManager.getMachine(rule.targetObjectId)?.setEnabled(false);
      } else if (rule.action === 'seal_door' && targetObj.buildingId === 'sealed_door') {
        targetObj.state.open = false;
      } else if (rule.action === 'open_door' && targetObj.buildingId === 'sealed_door') {
        targetObj.state.open = true;
      } else if (rule.action === 'trip_relay' && targetObj.buildingId === 'emergency_relay') {
        targetObj.state.active = false;
      } else if (rule.action === 'arm_relay' && targetObj.buildingId === 'emergency_relay') {
        targetObj.state.active = true;
      }
    }
  }

  // === LONG-TERM MILESTONES ===
  getMilestoneStatuses(world: WorldManager): ResearchMilestoneStatus[] {
    const machines = world.machineManager.getAllMachines();
    const workingOrPlaced = machines.length;
    const powerStats = world.power.getStats();
    const totalPowerGen = powerStats.totalCapacityWatts ?? 0;
    const genCount = world.power
      .getAllNodes()
      .filter(
        (n) =>
          n.kind === 'generator_basic' ||
          n.kind === 'generator_steam' ||
          n.kind === 'generator_geothermal' ||
          n.kind === 'generator_ancient'
      ).length;
    const beltOrPipeCount = world.logistics.getAllNodes().length + world.fluids.getAllNodes().length;
    const discoveredLandmarks = world.discoveryManager.getDiscovered();
    const scannedSpecies = world.creatureManager.getScannedSpecies().size;
    const nonStarterTechs = Array.from(this.unlocked).filter((id) => !RESEARCH_TECH_MAP.get(id)?.starterUnlocked).length;
    const hasAncientRuin = discoveredLandmarks.some((l) => l.kind === 'ancient_ruin');
    const hasTier6Tech = RESEARCH_TECH_DEFINITIONS.some((t) => t.tier === 6 && this.unlocked.has(t.id));
    const hasCoreMastery = this.unlocked.has('precursor_singularity');

    const map: Record<string, { achieved: boolean; progress: number; label: string }> = {
      restore_outpost: {
        achieved: workingOrPlaced >= 3 && genCount >= 1,
        progress: Math.min(1, (Math.min(workingOrPlaced, 3) + Math.min(genCount, 1)) / 4),
        label: `${workingOrPlaced}/3 machines · ${genCount}/1 generator`,
      },
      first_research: {
        achieved: nonStarterTechs >= 1,
        progress: Math.min(1, nonStarterTechs / 1),
        label: `${nonStarterTechs}/1 researched`,
      },
      self_sustaining_grid: {
        achieved: totalPowerGen >= 250 && beltOrPipeCount >= 10,
        progress: Math.min(1, (Math.min(totalPowerGen, 250) / 250 + Math.min(beltOrPipeCount, 10) / 10) * 0.5),
        label: `${Math.round(totalPowerGen)}/250W · ${beltOrPipeCount}/10 conduits`,
      },
      reach_deep_strata: {
        achieved: discoveredLandmarks.length >= 4,
        progress: Math.min(1, discoveredLandmarks.length / 4),
        label: `${discoveredLandmarks.length}/4 landmarks`,
      },
      biological_survey: {
        achieved: scannedSpecies >= 4,
        progress: Math.min(1, scannedSpecies / 4),
        label: `${scannedSpecies}/4 species scanned`,
      },
      ancient_origins: {
        achieved: hasAncientRuin && hasTier6Tech,
        progress: (hasAncientRuin ? 0.5 : 0) + (hasTier6Tech ? 0.5 : 0),
        label: `${hasAncientRuin ? 'Monolith found' : 'Find Monolith'} · ${hasTier6Tech ? 'T6 unlocked' : 'Unlock T6 tech'}`,
      },
      core_mastery: {
        achieved: this.unlocked.size >= 20 && hasCoreMastery,
        progress: Math.min(1, (Math.min(this.unlocked.size, 20) / 20) * 0.6 + (hasCoreMastery ? 0.4 : 0)),
        label: `${this.unlocked.size}/20 techs · ${hasCoreMastery ? 'Mastery complete' : 'Research Core Mastery'}`,
      },
    };

    return RESEARCH_MILESTONES.map((def) => {
      const m = map[def.id] ?? { achieved: false, progress: 0, label: '' };
      return {
        def,
        achieved: m.achieved || this.achievedMilestones.has(def.id),
        progress: m.achieved ? 1 : m.progress,
        progressLabel: m.label,
      };
    });
  }

  /**
   * Sanity check for reachability, missing prerequisites, and cycles.
   */
  validateIntegrity(): string[] {
    const issues: string[] = [];
    const ids = new Set<string>();
    for (const t of RESEARCH_TECH_DEFINITIONS) {
      if (ids.has(t.id)) issues.push(`Duplicate tech id: ${t.id}`);
      ids.add(t.id);
    }
    for (const t of RESEARCH_TECH_DEFINITIONS) {
      for (const p of t.prerequisites) {
        if (!ids.has(p)) issues.push(`Tech ${t.id} references missing prereq: ${p}`);
      }
      if (!t.starterUnlocked && Object.keys(t.effects).length === 0) {
        issues.push(`Tech ${t.id} has empty effects`);
      }
    }
    // Check cycles via DFS
    const visiting = new Set<string>();
    const visited = new Set<string>();
    const visit = (id: string) => {
      if (visited.has(id)) return;
      if (visiting.has(id)) {
        issues.push(`Cycle detected involving tech: ${id}`);
        return;
      }
      visiting.add(id);
      const t = RESEARCH_TECH_MAP.get(id);
      if (t) {
        for (const p of t.prerequisites) visit(p);
      }
      visiting.delete(id);
      visited.add(id);
    };
    for (const id of ids) visit(id);
    return issues;
  }

  serialize(): SerializedResearchState {
    return {
      unlockedTechIds: Array.from(this.unlocked),
      queue: this.queue.map((q) => ({ ...q })),
      history: this.history.map((h) => ({ ...h })),
      achievedMilestoneIds: Array.from(this.achievedMilestones),
      circuitRules: this.circuitRules.map((r) => ({ ...r })),
      notifications: this.notifications.map((n) => ({ ...n })),
    };
  }

  hydrate(raw?: SerializedResearchState | null): void {
    this.clear();
    if (!raw) return;
    if (Array.isArray(raw.unlockedTechIds)) {
      for (const id of raw.unlockedTechIds) {
        if (RESEARCH_TECH_MAP.has(id)) this.unlocked.add(id);
      }
    }
    if (Array.isArray(raw.queue)) {
      this.queue = raw.queue
        .filter((q) => q && typeof q.techId === 'string' && RESEARCH_TECH_MAP.has(q.techId) && !this.unlocked.has(q.techId))
        .map((q) => ({
          techId: q.techId,
          progressSec: Math.max(0, Number(q.progressSec) || 0),
          totalSec: Math.max(1, Number(q.totalSec) || RESEARCH_TECH_MAP.get(q.techId)?.researchTimeSec || 10),
          materialsPaid: Boolean(q.materialsPaid),
        }));
    }
    if (Array.isArray(raw.history)) {
      this.history = raw.history.filter((h) => h && typeof h.techId === 'string').slice(0, 60);
    }
    if (Array.isArray(raw.achievedMilestoneIds)) {
      for (const id of raw.achievedMilestoneIds) this.achievedMilestones.add(id);
    }
    if (Array.isArray(raw.circuitRules)) {
      let maxSeq = 0;
      this.circuitRules = raw.circuitRules
        .filter((r) => r && typeof r.id === 'string' && typeof r.sourceObjectId === 'string' && typeof r.targetObjectId === 'string')
        .map((r) => {
          const m = /(\d+)$/.exec(r.id);
          if (m) maxSeq = Math.max(maxSeq, parseInt(m[1], 10));
          return { ...r };
        });
      this.nextRuleSeq = Math.max(1, maxSeq + 1);
    }
    if (Array.isArray(raw.notifications)) {
      let maxSeq = 0;
      this.notifications = raw.notifications.slice(0, 20).map((n) => {
        const m = /(\d+)$/.exec(n.id);
        if (m) maxSeq = Math.max(maxSeq, parseInt(m[1], 10));
        return { ...n };
      });
      this.nextNotifSeq = Math.max(1, maxSeq + 1);
    }
    this.invalidateModifiers();
  }
}
