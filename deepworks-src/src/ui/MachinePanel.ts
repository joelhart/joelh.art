import { getItemDef } from '../data/registries/ItemRegistry';
import { getFuelDef, isValidFuelItem } from '../data/registries/MachineRegistry';
import type { MachineState } from '../data/types/machines';
import type { PowerPriority } from '../data/types/power';
import { getFluidDef } from '../data/types/fluids';
import type { GameManager } from '../game/GameManager';
import { MACHINE_STATE_LABELS, type MachineInstance } from '../machines/MachineInstance';
import type { Player } from '../player/Player';
import { getItemIconDataUrl } from '../rendering/PixelItemIcons';

const STATE_STYLES: Record<MachineState, string> = {
  idle: 'text-slate-300 border-slate-700 bg-slate-900/70',
  working: 'text-emerald-300 border-emerald-500/60 bg-emerald-950/60',
  waiting_for_input: 'text-amber-300 border-amber-500/60 bg-amber-950/60',
  output_full: 'text-rose-300 border-rose-500/60 bg-rose-950/60',
  missing_power: 'text-sky-300 border-sky-500/60 bg-sky-950/60',
  disabled: 'text-slate-400 border-slate-700 bg-slate-900/90',
  blocked: 'text-rose-300 border-rose-500/60 bg-rose-950/60',
  damaged: 'text-rose-300 border-rose-500/60 bg-rose-950/60',
};

/**
 * Interactive industrial machine control panel supporting recipe selection,
 * solid fuel & material loading from player bag, output collection,
 * speed presets, extraction status, upgrade slot scaffolding, and live telemetry.
 */
export class MachinePanel {
  private readonly app: GameManager;
  private readonly container: HTMLElement;
  private backdrop: HTMLElement | null = null;
  private activeObjectId: string | null = null;
  private feedbackText: string | null = null;
  private feedbackOk = true;
  private lastInventorySignature = '';

  // Live DOM refs updated smoothly on simulation ticks without tearing down buttons/scroll
  private stateBadgeEl: HTMLElement | null = null;
  private diagBannerEl: HTMLElement | null = null;
  private progressFillEl: HTMLElement | null = null;
  private progressTextEl: HTMLElement | null = null;
  private fuelFillEl: HTMLElement | null = null;
  private fuelTextEl: HTMLElement | null = null;
  private statProducedEl: HTMLElement | null = null;
  private statConsumedEl: HTMLElement | null = null;
  private statRateEl: HTMLElement | null = null;
  private statActiveEl: HTMLElement | null = null;
  private envStatusEl: HTMLElement | null = null;
  private powerBadgeEl: HTMLElement | null = null;
  private bodyEl: HTMLElement | null = null;
  private recGridEl: HTMLElement | null = null;
  private bagListEl: HTMLElement | null = null;
  private pendingScrollBody = 0;
  private pendingScrollRecipes = 0;
  private pendingScrollBag = 0;

  constructor(app: GameManager, container: HTMLElement) {
    this.app = app;
    this.container = container;
  }

  isOpen(): boolean {
    return this.activeObjectId !== null;
  }

  openMachine(objectId: string): void {
    const machine = this.app.world.machineManager.getMachine(objectId);
    if (!machine) return;
    if (this.activeObjectId !== objectId) {
      this.pendingScrollBody = 0;
      this.pendingScrollRecipes = 0;
      this.pendingScrollBag = 0;
    }
    this.activeObjectId = objectId;
    this.feedbackText = null;
    this.app.events.emit('ui:modal-toggled', { open: true, modalId: 'machine' });
    this.render();
  }

  close(): void {
    if (!this.activeObjectId && !this.backdrop) return;
    this.activeObjectId = null;
    this.feedbackText = null;
    this.clearLiveRefs();
    this.backdrop?.remove();
    this.backdrop = null;
    this.app.events.emit('ui:modal-toggled', { open: false, modalId: null });
  }

  refreshLive(): void {
    if (!this.activeObjectId) return;
    const machine = this.app.world.machineManager.getMachine(this.activeObjectId);
    if (!machine) {
      this.close();
      return;
    }

    const sig = this.computeInventorySignature(machine);
    if (sig !== this.lastInventorySignature) {
      this.render();
      return;
    }

    this.updateLiveRefs(machine);
  }

  private computeInventorySignature(m: MachineInstance): string {
    const parts = [
      m.enabled ? '1' : '0',
      m.selectedRecipeId ?? '',
      String(m.settings.speedSetting),
      m.settings.extractionTargetMode,
      m.settings.powerPriority ?? 'normal',
      m.settings.disableOnLowPower ? '1' : '0',
      String(m.settings.runOnlyWhenInputAbove ?? 0),
      m.settings.stopWhenOutputFull === false ? '0' : '1',
      String(m.settings.targetStockLimit ?? 0),
      m.inputInventory.getAllItemTotals().map((t) => `${t.itemId}:${t.quantity}`).join(','),
      m.outputInventory.getAllItemTotals().map((t) => `${t.itemId}:${t.quantity}`).join(','),
      m.fuelInventory.getAllItemTotals().map((t) => `${t.itemId}:${t.quantity}`).join(','),
    ];
    return parts.join('|');
  }

  private clearLiveRefs(): void {
    this.stateBadgeEl = null;
    this.diagBannerEl = null;
    this.progressFillEl = null;
    this.progressTextEl = null;
    this.fuelFillEl = null;
    this.fuelTextEl = null;
    this.statProducedEl = null;
    this.statConsumedEl = null;
    this.statRateEl = null;
    this.statActiveEl = null;
    this.envStatusEl = null;
    this.powerBadgeEl = null;
    this.bodyEl = null;
    this.recGridEl = null;
    this.bagListEl = null;
  }

  private updateLiveRefs(m: MachineInstance): void {
    if (this.stateBadgeEl) {
      this.stateBadgeEl.textContent = MACHINE_STATE_LABELS[m.state];
      this.stateBadgeEl.className = `rounded border px-2 py-0.5 text-[11px] font-semibold whitespace-nowrap ${STATE_STYLES[m.state]}`;
    }
    if (this.diagBannerEl) {
      this.diagBannerEl.textContent = m.diagnostic;
    }
    if (this.progressFillEl) {
      this.progressFillEl.style.width = `${Math.round(m.getProgressRatio() * 100)}%`;
    }
    if (this.progressTextEl) {
      const pct = Math.round(m.getProgressRatio() * 100);
      this.progressTextEl.textContent = `${m.progressSec.toFixed(1)}s / ${m.currentCycleDurationSec.toFixed(1)}s (${pct}%)`;
    }
    if (this.fuelFillEl) {
      this.fuelFillEl.style.width = `${Math.round(m.getFuelRatio() * 100)}%`;
    }
    if (this.fuelTextEl) {
      if (m.fuelRemainingSec > 0 && m.activeFuelItemId) {
        const fuelName = getFuelDef(m.activeFuelItemId)?.name ?? m.activeFuelItemId;
        this.fuelTextEl.textContent = `Burning ${fuelName}: ${m.fuelRemainingSec.toFixed(1)}s left`;
      } else {
        this.fuelTextEl.textContent = 'No active fuel burning';
      }
    }
    if (this.statProducedEl) this.statProducedEl.textContent = String(m.stats.itemsProduced);
    if (this.statConsumedEl) this.statConsumedEl.textContent = String(m.stats.itemsConsumed);
    if (this.statRateEl) this.statRateEl.textContent = `${m.getThroughputPerMin().toFixed(1)}/min`;
    if (this.statActiveEl) {
      this.statActiveEl.textContent = `${Math.floor(m.stats.activeTimeSec)}s / ${Math.floor(m.stats.idleTimeSec)}s`;
    }
    if (this.envStatusEl) {
      if (m.def.extractionMode === 'ore_drill') {
        this.envStatusEl.textContent = m.cachedDrillTargetName
          ? `Active Vein: ${m.cachedDrillTargetName} (${m.cachedDrillRemaining} units remaining)`
          : 'No extractable vein claimed in range';
      } else if (m.def.extractionMode === 'water_pump') {
        this.envStatusEl.textContent =
          m.cachedWaterTileCount > 0
            ? `Water Aquifer Detected (${m.cachedWaterTileCount} tiles)`
            : 'Requires Subterranean Water within 2 tiles';
      } else if (m.def.extractionMode === 'water_pipe') {
        this.envStatusEl.textContent =
          m.cachedWaterTileCount > 0
            ? `Water Source Connected (${m.cachedWaterTileCount} tiles) → Pipes`
            : 'Place adjacent to Water tiles & connect Fluid Pipes';
      } else if (m.def.extractionMode === 'oil_pipe') {
        this.envStatusEl.textContent = m.cachedOilSiteValid
          ? 'Deep Oil Reservoir Active → Pipes'
          : 'Requires deep strata oil seam (below 42% depth)';
      }
    }
    if (this.powerBadgeEl) {
      const reqW = m.getPowerDemandWatts();
      if (reqW > 0) {
        const satPct = Math.round(m.cachedPowerSatisfaction * 100);
        this.powerBadgeEl.textContent = `Grid Power: ${satPct}% (${Math.round(reqW * m.settings.speedSetting)}W max)`;
        this.powerBadgeEl.className =
          satPct >= 95
            ? 'dw-mono text-[11px] text-emerald-300'
            : satPct >= 25
              ? 'dw-mono text-[11px] text-amber-300'
              : 'dw-mono text-[11px] text-rose-300';
      }
    }
  }

  private render(): void {
    if (this.bodyEl) this.pendingScrollBody = this.bodyEl.scrollTop;
    if (this.recGridEl) this.pendingScrollRecipes = this.recGridEl.scrollTop;
    if (this.bagListEl) this.pendingScrollBag = this.bagListEl.scrollTop;

    this.backdrop?.remove();
    this.backdrop = null;
    this.clearLiveRefs();
    if (!this.activeObjectId) return;

    const machine = this.app.world.machineManager.getMachine(this.activeObjectId);
    const player = this.app.getActivePlayer();
    if (!machine || !player) {
      this.close();
      return;
    }

    this.lastInventorySignature = this.computeInventorySignature(machine);
    const profile = this.app.ui.getLayoutProfile();
    const minBtnH = profile.minButtonHeightPx >= 44 ? 'min-h-[44px]' : 'min-h-[38px]';

    const backdrop = document.createElement('div');
    backdrop.className =
      'pointer-events-auto fixed inset-0 z-40 flex items-center justify-center bg-black/75 p-2 sm:p-4 dw-safe-inset';
    backdrop.addEventListener('pointerdown', (e) => {
      e.stopPropagation();
      if (e.target === backdrop) {
        this.app.audio.playUiClick();
        this.close();
      }
    });
    backdrop.addEventListener('touchstart', (e) => e.stopPropagation(), { passive: true });

    const modal = document.createElement('div');
    modal.className =
      'dw-panel rounded-xl w-full max-w-5xl max-h-[92dvh] flex flex-col overflow-hidden text-slate-200';
    modal.addEventListener('pointerdown', (e) => e.stopPropagation());

    // Header
    const header = document.createElement('div');
    header.className =
      'flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 px-3 sm:px-4 py-2.5 bg-[#0e131b] shrink-0';

    const hLeft = document.createElement('div');
    hLeft.className = 'flex flex-wrap items-center gap-2 min-w-0';

    const title = document.createElement('h2');
    title.className = 'dw-display text-sm sm:text-base font-semibold text-white whitespace-nowrap';
    title.textContent = machine.def.name;

    const stateBadge = document.createElement('span');
    stateBadge.className = `rounded border px-2 py-0.5 text-[11px] font-semibold whitespace-nowrap ${STATE_STYLES[machine.state]}`;
    stateBadge.textContent = MACHINE_STATE_LABELS[machine.state];
    this.stateBadgeEl = stateBadge;

    const fpNote = document.createElement('span');
    fpNote.className = 'dw-mono text-[11px] text-slate-400';
    fpNote.textContent = `${machine.def.footprint.width}×${machine.def.footprint.height} · (${machine.tx},${machine.ty})`;

    hLeft.append(title, stateBadge, fpNote);

    const hRight = document.createElement('div');
    hRight.className = 'flex items-center gap-1.5';

    if (!machine.def.placeholderLocked) {
      const toggleBtn = document.createElement('button');
      toggleBtn.type = 'button';
      toggleBtn.className = `${minBtnH} rounded-lg px-3 py-1 text-xs font-semibold cursor-pointer whitespace-nowrap ${
        machine.enabled
          ? 'border border-emerald-500/50 bg-emerald-950/60 text-emerald-200 hover:bg-emerald-900/60'
          : 'border border-amber-500/50 bg-amber-950/60 text-amber-200 hover:bg-amber-900/60'
      }`;
      toggleBtn.textContent = machine.enabled ? 'Enabled' : 'Disabled';
      toggleBtn.onclick = () => {
        machine.setEnabled(!machine.enabled);
        this.app.audio.playUiClick();
        this.render();
      };
      hRight.appendChild(toggleBtn);
    }

    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = `${minBtnH} dw-btn-secondary rounded-lg px-3 py-1 text-xs font-semibold cursor-pointer whitespace-nowrap`;
    closeBtn.textContent = 'Close';
    closeBtn.onclick = () => {
      this.app.audio.playUiClick();
      this.close();
    };
    hRight.appendChild(closeBtn);
    header.append(hLeft, hRight);

    // Body
    const body = document.createElement('div');
    body.className = 'flex-1 overflow-y-auto p-3 sm:p-4 space-y-3';
    this.bodyEl = body;

    // Diagnostic Status Banner
    const diagBanner = document.createElement('div');
    diagBanner.className =
      'rounded-lg border border-slate-800 bg-[#0b0f16] px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-xs';
    const diagTxt = document.createElement('span');
    diagTxt.className = 'text-slate-200 font-medium';
    diagTxt.textContent = machine.diagnostic;
    this.diagBannerEl = diagTxt;
    const pwrTxt = document.createElement('span');
    pwrTxt.className = 'dw-mono text-[11px] text-slate-400';
    pwrTxt.textContent =
      machine.getPowerDemandWatts() > 0
        ? `Power Required: ${machine.getPowerDemandWatts()}W Grid`
        : 'Fuel Powered (Coal / Timber)';
    this.powerBadgeEl = pwrTxt;
    diagBanner.append(diagTxt, pwrTxt);
    body.appendChild(diagBanner);

    if (this.feedbackText) {
      const fb = document.createElement('div');
      fb.className = `rounded-md border px-3 py-1.5 text-xs ${
        this.feedbackOk
          ? 'border-emerald-500/50 bg-emerald-950/50 text-emerald-200'
          : 'border-rose-500/50 bg-rose-950/50 text-rose-200'
      }`;
      fb.textContent = this.feedbackText;
      body.appendChild(fb);
    }

    const grid = document.createElement('div');
    grid.className = 'grid grid-cols-1 lg:grid-cols-12 gap-3 items-start';

    // Left (7 cols): Machine Operations, Recipe, Slots, Progress, Stats
    const leftCol = document.createElement('div');
    leftCol.className = 'lg:col-span-7 space-y-3';

    // Progress + Fuel Bar Box
    const runBox = document.createElement('div');
    runBox.className = 'rounded-lg border border-slate-800 bg-[#0d1118] p-3 space-y-2.5';

    // Progress
    const progWrap = document.createElement('div');
    progWrap.className = 'space-y-1';
    const progHead = document.createElement('div');
    progHead.className = 'flex items-center justify-between text-[11px]';
    const pLbl = document.createElement('span');
    pLbl.className = 'font-semibold uppercase tracking-wider text-slate-400';
    pLbl.textContent = 'Cycle Progress';
    const pVal = document.createElement('span');
    pVal.className = 'dw-mono text-slate-200';
    this.progressTextEl = pVal;
    progHead.append(pLbl, pVal);
    const progTrack = document.createElement('div');
    progTrack.className = 'h-2.5 w-full rounded bg-slate-900 border border-slate-800 overflow-hidden';
    const progFill = document.createElement('div');
    progFill.className = 'h-full bg-amber-500 transition-[width] duration-100';
    this.progressFillEl = progFill;
    progTrack.appendChild(progFill);
    progWrap.append(progHead, progTrack);
    runBox.appendChild(progWrap);

    if (machine.def.hasFuelSlot) {
      const fuelWrap = document.createElement('div');
      fuelWrap.className = 'space-y-1';
      const fHead = document.createElement('div');
      fHead.className = 'flex items-center justify-between text-[11px]';
      const fLbl = document.createElement('span');
      fLbl.className = 'font-semibold uppercase tracking-wider text-slate-400';
      fLbl.textContent = 'Combustion Fuel';
      const fVal = document.createElement('span');
      fVal.className = 'dw-mono text-orange-300';
      this.fuelTextEl = fVal;
      fHead.append(fLbl, fVal);
      const fTrack = document.createElement('div');
      fTrack.className = 'h-2 w-full rounded bg-slate-900 border border-slate-800 overflow-hidden';
      const fFill = document.createElement('div');
      fFill.className = 'h-full bg-orange-500 transition-[width] duration-100';
      this.fuelFillEl = fFill;
      fTrack.appendChild(fFill);
      fuelWrap.append(fHead, fTrack);
      runBox.appendChild(fuelWrap);
    }

    // Speed & Extraction controls
    if (!machine.def.placeholderLocked) {
      const ctrlRow = document.createElement('div');
      ctrlRow.className = 'flex flex-wrap items-center justify-between gap-2 pt-1';

      const speedGroup = document.createElement('div');
      speedGroup.className = 'flex items-center gap-1';
      const speedLbl = document.createElement('span');
      speedLbl.className = 'text-[11px] text-slate-400 mr-1';
      speedLbl.textContent = 'Speed:';
      speedGroup.appendChild(speedLbl);
      for (const [val, text] of [
        [0.5, '0.5× Eco'],
        [1, '1.0× Std'],
        [1.5, '1.5× Overdrive'],
      ] as Array<[number, string]>) {
        const active = machine.settings.speedSetting === val;
        const b = document.createElement('button');
        b.type = 'button';
        b.className = `rounded-md px-2 py-1 text-[11px] font-medium cursor-pointer min-h-[34px] whitespace-nowrap ${
          active
            ? 'border border-amber-400 bg-amber-500/20 text-amber-200 font-semibold'
            : 'dw-btn-secondary text-slate-300'
        }`;
        b.textContent = text;
        b.onclick = () => {
          machine.setSpeedSetting(val);
          this.app.audio.playUiClick();
          this.render();
        };
        speedGroup.appendChild(b);
      }
      ctrlRow.appendChild(speedGroup);

      if (machine.def.extractionMode === 'ore_drill') {
        const modeBtn = document.createElement('button');
        modeBtn.type = 'button';
        modeBtn.className =
          'dw-btn-secondary rounded-md px-2.5 py-1 text-[11px] font-medium cursor-pointer min-h-[34px] whitespace-nowrap';
        modeBtn.textContent =
          machine.settings.extractionTargetMode === 'nearest' ? 'Target: Nearest' : 'Target: Rich First';
        modeBtn.onclick = () => {
          machine.setExtractionTargetMode(
            machine.settings.extractionTargetMode === 'nearest' ? 'rich_first' : 'nearest'
          );
          this.app.audio.playUiClick();
          this.render();
        };
        ctrlRow.appendChild(modeBtn);
      }
      runBox.appendChild(ctrlRow);
    }

    if (machine.def.extractionMode) {
      const env = document.createElement('div');
      env.className = 'text-[11px] dw-mono text-sky-300 pt-1 border-t border-slate-800';
      this.envStatusEl = env;
      runBox.appendChild(env);
    }

    // Power Priority & Automation Conditions (no programming required)
    if (!machine.def.placeholderLocked) {
      const autoBox = document.createElement('div');
      autoBox.className = 'pt-2 border-t border-slate-800 space-y-1.5';
      const autoTitle = document.createElement('div');
      autoTitle.className = 'text-[10px] font-semibold uppercase tracking-wider text-slate-400';
      autoTitle.textContent = 'Automation & Power Priority';
      autoBox.appendChild(autoTitle);

      const autoRow = document.createElement('div');
      autoRow.className = 'grid grid-cols-2 sm:grid-cols-3 gap-1.5';

      if (machine.getPowerDemandWatts() > 0) {
        const pSel = document.createElement('select');
        pSel.className =
          'rounded border border-slate-700 bg-slate-900 px-2 py-1 text-[10px] text-slate-100 min-h-[34px]';
        pSel.title = 'Power allocation priority during shortages';
        for (const [val, lbl] of [
          ['critical', 'Prio: Critical'],
          ['high', 'Prio: High'],
          ['normal', 'Prio: Normal'],
          ['low', 'Prio: Low'],
        ] as Array<[PowerPriority, string]>) {
          const o = document.createElement('option');
          o.value = val;
          o.textContent = lbl;
          if ((machine.settings.powerPriority ?? 'normal') === val) o.selected = true;
          pSel.appendChild(o);
        }
        pSel.onchange = () => {
          machine.setPowerPriority(pSel.value as PowerPriority);
          this.app.audio.playUiClick();
          this.render();
        };
        autoRow.appendChild(pSel);

        const lowPwrBtn = document.createElement('button');
        lowPwrBtn.type = 'button';
        const stopOnLow = Boolean(machine.settings.disableOnLowPower);
        lowPwrBtn.className = stopOnLow
          ? 'rounded border border-amber-400 bg-amber-500/20 px-2 py-1 text-[10px] font-semibold text-amber-200 min-h-[34px] cursor-pointer'
          : 'dw-btn-secondary rounded px-2 py-1 text-[10px] font-medium text-slate-300 min-h-[34px] cursor-pointer';
        lowPwrBtn.textContent = stopOnLow ? 'Low Pwr: Stop' : 'Low Pwr: Slow';
        lowPwrBtn.onclick = () => {
          machine.setDisableOnLowPower(!stopOnLow);
          this.app.audio.playUiClick();
          this.render();
        };
        autoRow.appendChild(lowPwrBtn);
      }

      const inThreshSel = document.createElement('select');
      inThreshSel.className =
        'rounded border border-slate-700 bg-slate-900 px-2 py-1 text-[10px] text-slate-100 min-h-[34px]';
      inThreshSel.title = 'Run only when buffered input is above threshold';
      for (const n of [0, 2, 5, 10]) {
        const o = document.createElement('option');
        o.value = String(n);
        o.textContent = n === 0 ? 'Input Min: Off' : `Input > ${n}`;
        if ((machine.settings.runOnlyWhenInputAbove ?? 0) === n) o.selected = true;
        inThreshSel.appendChild(o);
      }
      inThreshSel.onchange = () => {
        machine.setRunOnlyWhenInputAbove(parseInt(inThreshSel.value, 10));
        this.app.audio.playUiClick();
        this.render();
      };
      autoRow.appendChild(inThreshSel);

      const stockSel = document.createElement('select');
      stockSel.className =
        'rounded border border-slate-700 bg-slate-900 px-2 py-1 text-[10px] text-slate-100 min-h-[34px]';
      stockSel.title = 'Pause production when output stock reaches target';
      for (const n of [0, 10, 25, 50, 100]) {
        const o = document.createElement('option');
        o.value = String(n);
        o.textContent = n === 0 ? 'Stock Cap: Off' : `Cap: ${n}`;
        if ((machine.settings.targetStockLimit ?? 0) === n) o.selected = true;
        stockSel.appendChild(o);
      }
      stockSel.onchange = () => {
        machine.setTargetStockLimit(parseInt(stockSel.value, 10));
        this.app.audio.playUiClick();
        this.render();
      };
      autoRow.appendChild(stockSel);

      const outFullBtn = document.createElement('button');
      outFullBtn.type = 'button';
      const stopFull = machine.settings.stopWhenOutputFull !== false;
      outFullBtn.className = stopFull
        ? 'rounded border border-emerald-500/50 bg-emerald-950/50 px-2 py-1 text-[10px] font-semibold text-emerald-200 min-h-[34px] cursor-pointer'
        : 'dw-btn-secondary rounded px-2 py-1 text-[10px] font-medium text-slate-300 min-h-[34px] cursor-pointer';
      outFullBtn.textContent = stopFull ? 'Stop on Full: ON' : 'Stop on Full: OFF';
      outFullBtn.onclick = () => {
        machine.setStopWhenOutputFull(!stopFull);
        this.app.audio.playUiClick();
        this.render();
      };
      autoRow.appendChild(outFullBtn);

      autoBox.appendChild(autoRow);
      runBox.appendChild(autoBox);
    }

    leftCol.appendChild(runBox);

    // Recipe Selector (for Crusher, Furnace, Press, Assembler)
    const recipes = machine.getAvailableRecipes();
    if (recipes.length > 0) {
      const recBox = document.createElement('div');
      recBox.className = 'rounded-lg border border-slate-800 bg-[#0d1118] p-3 space-y-2';
      const rHead = document.createElement('div');
      rHead.className = 'flex items-center justify-between';
      const rTitle = document.createElement('div');
      rTitle.className = 'text-xs font-semibold uppercase tracking-wider text-slate-400';
      rTitle.textContent = 'Active Recipe';
      const rHint = document.createElement('span');
      rHint.className = 'text-[10px] text-slate-500';
      rHint.textContent = 'Switching preserves inputs';
      rHead.append(rTitle, rHint);
      recBox.appendChild(rHead);

      const recGrid = document.createElement('div');
      recGrid.className = 'grid grid-cols-1 sm:grid-cols-2 gap-1.5 max-h-40 overflow-y-auto';
      this.recGridEl = recGrid;
      for (const r of recipes) {
        const active = machine.selectedRecipeId === r.id;
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = `rounded-md border px-2.5 py-2 text-left cursor-pointer transition-colors ${
          active
            ? 'border-amber-400 bg-amber-500/15 text-amber-100'
            : 'border-slate-800 bg-[#090c11] text-slate-300 hover:border-slate-600'
        }`;
        const n = document.createElement('div');
        n.className = 'text-xs font-semibold truncate';
        n.textContent = r.name;
        const sub = document.createElement('div');
        sub.className = 'dw-mono text-[10px] text-slate-400 truncate';
        const ins = [
          ...r.inputs.map((i) => `${i.quantity}× ${getItemDef(i.itemId).name}`),
          ...(r.fluidInputs ?? []).map((f) => `${f.amount} ${getFluidDef(f.fluidId).name}`),
        ].join(' + ');
        const outs = (r.fluidOutputs ?? []).map((f) => `${f.amount} ${getFluidDef(f.fluidId).name}`).join(' + ');
        sub.textContent = `${ins || 'No solid input'}${outs ? ` → ${outs}` : ''} (${r.processTimeSec}s)`;
        btn.append(n, sub);
        btn.onclick = () => {
          machine.setRecipe(r.id);
          this.app.audio.playUiClick();
          this.setFeedback(`Switched recipe to ${r.name}`, true);
          this.render();
        };
        recGrid.appendChild(btn);
      }
      recBox.appendChild(recGrid);

      const activeRecipe = machine.getSelectedRecipe();
      if (activeRecipe) {
        const ioChips = document.createElement('div');
        ioChips.className = 'flex flex-wrap items-center gap-1.5 pt-2 border-t border-slate-800';
        const lbl = document.createElement('span');
        lbl.className = 'text-[10px] uppercase tracking-wider text-slate-500 mr-1';
        lbl.textContent = 'Inspect:';
        ioChips.appendChild(lbl);
        for (const itemEntry of [...activeRecipe.inputs, ...activeRecipe.outputs]) {
          const d = getItemDef(itemEntry.itemId);
          const chip = document.createElement('button');
          chip.type = 'button';
          chip.className =
            'inline-flex items-center gap-1 rounded border border-slate-700 bg-[#090c11] hover:border-amber-400 px-1.5 py-0.5 text-[10px] text-slate-200 cursor-pointer';
          const img = document.createElement('img');
          img.src = getItemIconDataUrl(d.id);
          img.alt = d.name;
          img.className = 'w-3.5 h-3.5 [image-rendering:pixelated]';
          const t = document.createElement('span');
          t.textContent = `${itemEntry.quantity}× ${d.name}`;
          chip.append(img, t);
          chip.onclick = () => this.app.ui.openItemRecipeInspector(d.id);
          ioChips.appendChild(chip);
        }
        recBox.appendChild(ioChips);
      }

      leftCol.appendChild(recBox);
    }

    // Machine Buffers: Input, Fuel, Output
    const buffersBox = document.createElement('div');
    buffersBox.className = 'rounded-lg border border-slate-800 bg-[#0d1118] p-3 space-y-3';

    const buildSlotStrip = (
      titleText: string,
      slots: Array<{ itemId: string; quantity: number } | null>,
      onSlotClick: (idx: number) => void,
      hintText: string,
      extraBtn?: HTMLButtonElement
    ): HTMLElement => {
      const wrap = document.createElement('div');
      wrap.className = 'space-y-1.5';
      const head = document.createElement('div');
      head.className = 'flex items-center justify-between gap-2';
      const left = document.createElement('div');
      left.className = 'text-[11px] font-semibold uppercase tracking-wider text-slate-400';
      left.textContent = titleText;
      head.appendChild(left);
      if (extraBtn) head.appendChild(extraBtn);
      wrap.appendChild(head);

      const row = document.createElement('div');
      row.className = 'flex flex-wrap items-center gap-1.5';
      for (let i = 0; i < slots.length; i++) {
        const s = slots[i];
        const b = document.createElement('button');
        b.type = 'button';
        b.className =
          'relative w-12 h-12 rounded-md border border-slate-700 bg-[#090c11] hover:border-amber-400 flex items-center justify-center cursor-pointer';
        if (s) {
          const def = getItemDef(s.itemId);
          const img = document.createElement('img');
          img.src = getItemIconDataUrl(s.itemId);
          img.alt = def.name;
          img.className = 'w-7 h-7 [image-rendering:pixelated]';
          const qty = document.createElement('span');
          qty.className =
            'absolute bottom-0.5 right-1 dw-mono text-[10px] font-bold text-amber-200 leading-none';
          qty.textContent = String(s.quantity);
          b.title = `${def.name} (${s.quantity}) — ${hintText}`;
          b.append(img, qty);
        } else {
          b.title = 'Empty slot';
        }
        b.onclick = () => onSlotClick(i);
        row.appendChild(b);
      }
      wrap.appendChild(row);
      return wrap;
    };

    if (machine.def.inputSlots > 0) {
      const inpSlots = Array.from({ length: machine.def.inputSlots }, (_, i) => machine.inputInventory.getSlot(i));
      buffersBox.appendChild(
        buildSlotStrip('Input Slots (Tap to Return)', inpSlots, (i) => {
          const s = machine.inputInventory.getSlot(i);
          if (!s) return;
          const moved = machine.inputInventory.quickTransfer(i, player.inventory);
          if (moved > 0) {
            this.app.audio.playPickup();
            this.setFeedback(`Returned ${moved}× ${getItemDef(s.itemId).name}`, true);
            this.app.notifyInventoryChanged();
          } else {
            this.setFeedback('Inventory full.', false);
          }
          this.render();
        }, 'Tap to return to bag')
      );
    }

    if (machine.def.hasFuelSlot) {
      const fuelSlots = [machine.fuelInventory.getSlot(0)];
      buffersBox.appendChild(
        buildSlotStrip('Fuel Slot (Coal / Timber)', fuelSlots, () => {
          const s = machine.fuelInventory.getSlot(0);
          if (!s) return;
          const moved = machine.fuelInventory.quickTransfer(0, player.inventory);
          if (moved > 0) {
            this.app.audio.playPickup();
            this.setFeedback(`Retrieved ${moved}× ${getItemDef(s.itemId).name}`, true);
            this.app.notifyInventoryChanged();
          } else {
            this.setFeedback('Inventory full.', false);
          }
          this.render();
        }, 'Tap to remove fuel')
      );
    }

    if (machine.def.outputSlots > 0) {
      const collectAllBtn = document.createElement('button');
      collectAllBtn.type = 'button';
      collectAllBtn.className =
        'rounded-md border border-emerald-500/60 bg-emerald-950/60 hover:bg-emerald-900/60 px-2.5 py-1 text-[11px] font-semibold text-emerald-200 cursor-pointer min-h-[32px]';
      collectAllBtn.textContent = 'Collect All';
      collectAllBtn.onclick = () => {
        const moved = machine.collectAllOutputs(player.inventory);
        if (moved > 0) {
          this.app.audio.playPickup();
          this.setFeedback(`Collected ${moved} output item(s)`, true);
          this.app.notifyInventoryChanged();
        } else {
          this.setFeedback(
            machine.outputInventory.hasAnyItems() ? 'Inventory full.' : 'No outputs ready yet.',
            false
          );
        }
        this.render();
      };

      const outSlots = Array.from({ length: machine.def.outputSlots }, (_, i) => machine.outputInventory.getSlot(i));
      buffersBox.appendChild(
        buildSlotStrip(
          'Output Slots (Tap to Take)',
          outSlots,
          (i) => {
            const s = machine.outputInventory.getSlot(i);
            if (!s) return;
            const moved = machine.extractOutput(i, player.inventory);
            if (moved > 0) {
              this.app.audio.playPickup();
              this.setFeedback(`Collected ${moved}× ${getItemDef(s.itemId).name}`, true);
              this.app.notifyInventoryChanged();
            } else {
              this.setFeedback('Inventory full.', false);
            }
            this.render();
          },
          'Tap to take into bag',
          collectAllBtn
        )
      );
    }

    // Interactive Upgrade Module Slots (Phase 11)
    if (machine.def.upgradeSlots > 0) {
      const upWrap = document.createElement('div');
      upWrap.className = 'pt-2 border-t border-slate-800 space-y-1.5';
      const modFx = machine.getUpgradeModuleEffects();
      const upLbl = document.createElement('div');
      upLbl.className = 'text-[10px] uppercase tracking-wider text-slate-400';
      const fxTag =
        modFx.speedMult !== 1 || modFx.powerDemandMult !== 1 || modFx.thermalShield > 0
          ? ` · SPD ${Math.round(modFx.speedMult * 100)}% · PWR ${Math.round(modFx.powerDemandMult * 100)}%${modFx.thermalShield > 0 ? ` · THM ${Math.round(modFx.thermalShield * 100)}%` : ''}`
          : '';
      upLbl.textContent = `Upgrade Modules (${machine.def.upgradeSlots})${fxTag}`;
      const upRow = document.createElement('div');
      upRow.className = 'flex flex-wrap items-center gap-1.5';
      const moduleIds = [
        'speed_module_mk1',
        'speed_module_mk2',
        'efficiency_module_mk1',
        'capacity_module_mk1',
        'durability_module_mk1',
        'overclock_module_ancient',
      ];
      for (let i = 0; i < machine.def.upgradeSlots; i++) {
        const installed = machine.upgradeSlots[i];
        if (installed) {
          const def = getItemDef(installed.itemId);
          const slotBtn = document.createElement('button');
          slotBtn.type = 'button';
          slotBtn.title = `${def.name} — tap to remove`;
          slotBtn.className =
            'min-h-[38px] px-2 rounded border border-sky-500/70 bg-sky-950/40 text-[10px] font-semibold text-sky-200 cursor-pointer dw-mono';
          slotBtn.textContent = `${def.name.replace(' Module', '').slice(0, 10)} ×`;
          slotBtn.onclick = () => {
            if (machine.removeUpgradeModule(i, player.inventory)) {
              this.app.audio.playUiClick();
              this.setFeedback(`Removed ${def.name}`, true);
              this.app.notifyInventoryChanged();
              this.render();
            } else {
              this.setFeedback('Inventory full.', false);
            }
          };
          upRow.appendChild(slotBtn);
        } else {
          const sel = document.createElement('select');
          sel.className =
            'min-h-[38px] rounded border border-dashed border-slate-700 bg-[#080b10] px-2 text-[10px] text-slate-300 dw-mono max-w-[130px]';
          const blank = document.createElement('option');
          blank.value = '';
          blank.textContent = '+ Install…';
          sel.appendChild(blank);
          let hasAny = false;
          for (const mid of moduleIds) {
            const cnt = player.inventory.countItem(mid);
            if (cnt <= 0) continue;
            hasAny = true;
            const opt = document.createElement('option');
            opt.value = mid;
            opt.textContent = `${getItemDef(mid).name} (${cnt})`;
            sel.appendChild(opt);
          }
          if (!hasAny) {
            sel.disabled = true;
            blank.textContent = '+ Empty Slot';
          }
          sel.onchange = () => {
            if (!sel.value) return;
            const chosen = sel.value;
            if (machine.installUpgradeModule(i, chosen, player.inventory)) {
              this.app.audio.playUiClick();
              this.setFeedback(`Installed ${getItemDef(chosen).name}`, true);
              this.app.notifyInventoryChanged();
              this.render();
            }
          };
          upRow.appendChild(sel);
        }
      }
      upWrap.append(upLbl, upRow);
      buffersBox.appendChild(upWrap);
    }

    leftCol.appendChild(buffersBox);

    // Statistics Row
    const statsBox = document.createElement('div');
    statsBox.className =
      'rounded-lg border border-slate-800 bg-[#0d1118] p-3 grid grid-cols-2 sm:grid-cols-4 gap-2 text-center';
    const mkStat = (label: string): HTMLElement => {
      const card = document.createElement('div');
      card.className = 'rounded border border-slate-800/80 bg-[#090c11] p-2';
      const lbl = document.createElement('div');
      lbl.className = 'text-[10px] uppercase tracking-wider text-slate-500';
      lbl.textContent = label;
      const val = document.createElement('div');
      val.className = 'dw-mono text-xs font-semibold text-white mt-0.5';
      card.append(lbl, val);
      statsBox.appendChild(card);
      return val;
    };
    this.statProducedEl = mkStat('Produced');
    this.statConsumedEl = mkStat('Consumed');
    this.statRateEl = mkStat('Throughput');
    this.statActiveEl = mkStat('Active / Idle');
    leftCol.appendChild(statsBox);

    // Right (5 cols): Quick-Load Bag Strip
    const rightCol = document.createElement('div');
    rightCol.className = 'lg:col-span-5 rounded-lg border border-slate-800 bg-[#0d1118] p-3 space-y-2.5';
    const bHead = document.createElement('div');
    bHead.className = 'space-y-0.5';
    const bTitle = document.createElement('div');
    bTitle.className = 'text-xs font-semibold uppercase tracking-wider text-slate-300';
    bTitle.textContent = 'Load From Backpack';
    const bHint = document.createElement('div');
    bHint.className = 'text-[11px] text-slate-400';
    bHint.textContent = machine.def.hasFuelSlot
      ? 'Tap Coal/Timber to load Fuel · Tap ore/ingots to load Inputs.'
      : machine.getPowerDemandWatts() > 0
        ? 'Powered by electrical grid — tap items below to load Inputs.'
        : 'Connect pipes or configure machine options.';
    bHead.append(bTitle, bHint);
    rightCol.appendChild(bHead);

    rightCol.appendChild(this.buildBagQuickLoadList(machine, player));

    // Dismantle button footer inside right column
    const dismantleWrap = document.createElement('div');
    dismantleWrap.className = 'pt-2 border-t border-slate-800';
    const disBtn = document.createElement('button');
    disBtn.type = 'button';
    disBtn.className = `${minBtnH} w-full rounded-lg border border-rose-500/50 bg-rose-950/40 hover:bg-rose-900/50 px-3 py-1.5 text-xs font-semibold text-rose-200 cursor-pointer`;
    disBtn.textContent = 'Pick Up / Dismantle Machine';
    disBtn.onclick = () => {
      const res = this.app.dismantleWorldObject(machine.id);
      if (res.ok) {
        this.close();
      } else {
        this.setFeedback(res.message ?? 'Empty machine before dismantling.', false);
        this.render();
      }
    };
    dismantleWrap.appendChild(disBtn);
    rightCol.appendChild(dismantleWrap);

    grid.append(leftCol, rightCol);
    body.appendChild(grid);
    modal.append(header, body);
    backdrop.appendChild(modal);
    this.container.appendChild(backdrop);
    this.backdrop = backdrop;

    // Restore scroll positions so live mining/production updates never jump the user back to top
    if (this.bodyEl) this.bodyEl.scrollTop = this.pendingScrollBody;
    if (this.recGridEl) this.recGridEl.scrollTop = this.pendingScrollRecipes;
    if (this.bagListEl) this.bagListEl.scrollTop = this.pendingScrollBag;

    this.updateLiveRefs(machine);
  }

  private buildBagQuickLoadList(machine: MachineInstance, player: Player): HTMLElement {
    const list = document.createElement('div');
    list.className = 'space-y-1.5 max-h-[54dvh] overflow-y-auto';
    this.bagListEl = list;

    const totals = player.inventory.getAllItemTotals();
    if (totals.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'text-xs text-slate-500 py-3 text-center';
      empty.textContent = 'Backpack is empty.';
      list.appendChild(empty);
      return list;
    }

    const recipeInputIds = new Set(machine.getSelectedRecipe()?.inputs.map((i) => i.itemId) ?? []);

    // Sort matching recipe inputs & fuel to the top for instant 1-tap loading
    const sorted = [...totals].sort((a, b) => {
      const score = (id: string): number => {
        if (recipeInputIds.has(id)) return 0;
        if (isValidFuelItem(id)) return 1;
        return 2;
      };
      return score(a.itemId) - score(b.itemId);
    });

    for (const entry of sorted) {
      const def = getItemDef(entry.itemId);
      const canFuel = machine.def.hasFuelSlot && isValidFuelItem(entry.itemId);
      const isRecipeInput = recipeInputIds.has(entry.itemId);
      const canInput = machine.def.inputSlots > 0;
      if (!canFuel && !canInput) continue;

      const row = document.createElement('div');
      row.className = `rounded-md border px-2.5 py-2 flex items-center justify-between gap-2 ${
        isRecipeInput
          ? 'border-amber-500/50 bg-amber-950/20'
          : canFuel
            ? 'border-orange-500/40 bg-orange-950/15'
            : 'border-slate-800 bg-[#090c11]'
      }`;

      const left = document.createElement('button');
      left.type = 'button';
      left.className = 'flex items-center gap-2 min-w-0 text-left cursor-pointer';
      left.title = `Inspect ${def.name}`;
      const img = document.createElement('img');
      img.src = getItemIconDataUrl(entry.itemId);
      img.alt = def.name;
      img.className = 'w-6 h-6 shrink-0 [image-rendering:pixelated]';
      const txt = document.createElement('div');
      txt.className = 'min-w-0';
      const nm = document.createElement('div');
      nm.className = 'text-xs font-medium text-white truncate';
      nm.textContent = def.name;
      const qt = document.createElement('div');
      qt.className = 'dw-mono text-[10px] text-slate-400';
      qt.textContent = `Owned: ${entry.quantity}`;
      txt.append(nm, qt);
      left.append(img, txt);
      left.onclick = () => this.app.ui.openItemRecipeInspector(entry.itemId);

      const btns = document.createElement('div');
      btns.className = 'flex items-center gap-1 shrink-0';

      if (canFuel) {
        const fuelBtn = document.createElement('button');
        fuelBtn.type = 'button';
        fuelBtn.className =
          'rounded border border-orange-500/60 bg-orange-500/20 hover:bg-orange-500/35 px-2 py-1 text-[10px] font-semibold text-orange-200 cursor-pointer min-h-[32px] whitespace-nowrap';
        fuelBtn.textContent = '+ Fuel';
        fuelBtn.onclick = () => {
          const loadQty = Math.min(entry.quantity, 8);
          const res = machine.insertFuel(entry.itemId, loadQty);
          if (res.added > 0) {
            player.inventory.removeItem(entry.itemId, res.added);
            this.app.audio.playUiConfirm();
            this.setFeedback(`Loaded ${res.added}× ${def.name} into Fuel`, true);
            this.app.notifyInventoryChanged();
          } else {
            this.setFeedback(res.reason ?? 'Fuel slot full.', false);
          }
          this.render();
        };
        btns.appendChild(fuelBtn);
      }

      if (canInput) {
        const inBtn = document.createElement('button');
        inBtn.type = 'button';
        inBtn.className =
          'rounded border border-sky-500/60 bg-sky-500/20 hover:bg-sky-500/35 px-2 py-1 text-[10px] font-semibold text-sky-200 cursor-pointer min-h-[32px] whitespace-nowrap';
        inBtn.textContent = '+ Input';
        inBtn.onclick = () => {
          const loadQty = Math.min(entry.quantity, 10);
          const res = machine.insertInput(entry.itemId, loadQty);
          if (res.added > 0) {
            player.inventory.removeItem(entry.itemId, res.added);
            this.app.audio.playUiConfirm();
            this.setFeedback(`Loaded ${res.added}× ${def.name} into Input`, true);
            this.app.notifyInventoryChanged();
          } else {
            this.setFeedback(res.reason ?? 'Input slots full.', false);
          }
          this.render();
        };
        btns.appendChild(inBtn);
      }

      row.append(left, btns);
      list.appendChild(row);
    }

    return list;
  }

  private setFeedback(text: string, ok: boolean): void {
    this.feedbackText = text;
    this.feedbackOk = ok;
  }
}
