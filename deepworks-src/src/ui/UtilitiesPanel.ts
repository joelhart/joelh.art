import { getFluidDef } from '../data/types/fluids';
import { RESERVED_POWER_SYSTEMS } from '../data/types/power';
import type { GameManager } from '../game/GameManager';

export type UtilitiesPanelTab = 'power' | 'fluids' | 'diagnostics';

/**
 * Centralized Phase 8 Electrical Grid & Fluid Network Management Dashboard.
 * Displays live generation/demand, battery buffers, generator fuel status,
 * fluid network pressure/flow, wrong-fluid/shortage alerts with Jump-To buttons,
 * and architectural descriptors for future advanced power systems.
 */
export class UtilitiesPanel {
  private readonly app: GameManager;
  private readonly container: HTMLElement;
  private backdrop: HTMLElement | null = null;
  private activeTab: UtilitiesPanelTab = 'power';
  private refreshAccum = 0;
  private bodyEl: HTMLElement | null = null;
  private pendingScroll = 0;

  constructor(app: GameManager, container: HTMLElement) {
    this.app = app;
    this.container = container;
  }

  isOpen(): boolean {
    return this.backdrop !== null;
  }

  openPanel(tab: UtilitiesPanelTab = 'power'): void {
    this.activeTab = tab;
    this.pendingScroll = 0;
    this.app.events.emit('ui:modal-toggled', { open: true, modalId: 'utilities' });
    this.render();
  }

  close(): void {
    if (!this.backdrop) return;
    this.backdrop.remove();
    this.backdrop = null;
    this.bodyEl = null;
    this.app.events.emit('ui:modal-toggled', { open: false, modalId: null });
  }

  refresh(): void {
    if (!this.isOpen()) return;
    this.render();
  }

  tickLive(dtSeconds: number): void {
    if (!this.isOpen()) return;
    this.refreshAccum += dtSeconds;
    if (this.refreshAccum >= 0.75) {
      this.refreshAccum = 0;
      this.render();
    }
  }

  private render(): void {
    if (this.bodyEl) {
      this.pendingScroll = this.bodyEl.scrollTop;
    }
    this.backdrop?.remove();
    this.backdrop = null;
    this.bodyEl = null;

    const powerStats = this.app.getPowerStats();
    const fluidStats = this.app.getFluidStats();
    const overlayOn = this.app.isUtilityOverlayEnabled();
    const diagCount = powerStats.diagnostics.length + fluidStats.diagnostics.length;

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
      'dw-panel rounded-xl w-full max-w-4xl max-h-[90dvh] flex flex-col overflow-hidden text-slate-200';
    modal.addEventListener('pointerdown', (e) => e.stopPropagation());

    // Header
    const header = document.createElement('div');
    header.className =
      'flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 px-3 sm:px-4 py-2.5 bg-[#0e131b] shrink-0';

    const titleWrap = document.createElement('div');
    titleWrap.className = 'flex items-center gap-2';
    const title = document.createElement('h2');
    title.className = 'dw-display text-sm sm:text-base font-semibold text-white';
    title.textContent = 'Power & Fluid Grid';
    const badge = document.createElement('span');
    badge.className = 'dw-mono text-[11px] rounded border border-slate-700 bg-slate-900 px-2 py-0.5 text-amber-300';
    badge.textContent = `${powerStats.totalGenerationWatts}W / ${powerStats.totalConsumptionWatts}W`;
    titleWrap.append(title, badge);

    const hRight = document.createElement('div');
    hRight.className = 'flex items-center gap-1.5';

    const overlayBtn = document.createElement('button');
    overlayBtn.type = 'button';
    overlayBtn.className = overlayOn
      ? 'rounded-lg border border-sky-400 bg-sky-500/25 px-3 py-1.5 text-xs font-semibold text-sky-200 cursor-pointer min-h-[40px] whitespace-nowrap'
      : 'dw-btn-secondary rounded-lg px-3 py-1.5 text-xs font-semibold cursor-pointer min-h-[40px] whitespace-nowrap';
    overlayBtn.textContent = overlayOn ? 'Overlay: ON (O)' : 'Overlay: OFF (O)';
    overlayBtn.onclick = () => {
      this.app.toggleUtilityOverlay();
      this.app.audio.playUiClick();
      this.render();
    };

    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = 'dw-btn-secondary rounded-lg px-3 py-1.5 text-xs font-semibold cursor-pointer min-h-[40px]';
    closeBtn.textContent = 'Close';
    closeBtn.onclick = () => {
      this.app.audio.playUiClick();
      this.close();
    };
    hRight.append(overlayBtn, closeBtn);
    header.append(titleWrap, hRight);

    // Tabs
    const tabRow = document.createElement('div');
    tabRow.className = 'flex items-center gap-1.5 border-b border-slate-800 px-3 sm:px-4 py-2 bg-[#0b0f16] shrink-0 overflow-x-auto';
    const tabs: Array<[UtilitiesPanelTab, string]> = [
      ['power', `Power (${powerStats.networks.length})`],
      ['fluids', `Fluids (${fluidStats.networks.length})`],
      ['diagnostics', `Diagnostics (${diagCount})`],
    ];
    for (const [id, label] of tabs) {
      const active = this.activeTab === id;
      const b = document.createElement('button');
      b.type = 'button';
      b.className = active
        ? 'rounded-lg border border-amber-400 bg-amber-500/20 px-3 py-1.5 text-xs font-semibold text-amber-200 cursor-pointer min-h-[40px] whitespace-nowrap'
        : 'dw-btn-secondary rounded-lg px-3 py-1.5 text-xs font-semibold text-slate-300 cursor-pointer min-h-[40px] whitespace-nowrap';
      b.textContent = label;
      b.onclick = () => {
        this.activeTab = id;
        this.pendingScroll = 0;
        this.app.audio.playUiClick();
        this.render();
      };
      tabRow.appendChild(b);
    }

    // Body
    const body = document.createElement('div');
    body.className = 'flex-1 overflow-y-auto p-3 sm:p-4 space-y-3';
    this.bodyEl = body;

    if (this.activeTab === 'power') {
      this.renderPowerTab(body);
    } else if (this.activeTab === 'fluids') {
      this.renderFluidsTab(body);
    } else {
      this.renderDiagnosticsTab(body);
    }

    modal.append(header, tabRow, body);
    backdrop.appendChild(modal);
    this.container.appendChild(backdrop);
    this.backdrop = backdrop;
    body.scrollTop = this.pendingScroll;
  }

  private mkStatCard(label: string, value: string, sub?: string): HTMLElement {
    const c = document.createElement('div');
    c.className = 'rounded-lg border border-slate-800 bg-[#0d1118] p-2.5 text-center';
    const l = document.createElement('div');
    l.className = 'text-[10px] uppercase tracking-wider text-slate-400';
    l.textContent = label;
    const v = document.createElement('div');
    v.className = 'dw-mono text-sm font-semibold text-white mt-0.5';
    v.textContent = value;
    c.append(l, v);
    if (sub) {
      const s = document.createElement('div');
      s.className = 'text-[10px] text-slate-500 mt-0.5';
      s.textContent = sub;
      c.appendChild(s);
    }
    return c;
  }

  private renderPowerTab(body: HTMLElement): void {
    const s = this.app.getPowerStats();
    const kpi = document.createElement('div');
    kpi.className = 'grid grid-cols-2 sm:grid-cols-4 gap-2';
    const batPct = s.totalBatteryCapacityWh > 0 ? Math.round((s.totalBatteryChargeWh / s.totalBatteryCapacityWh) * 100) : 0;
    kpi.append(
      this.mkStatCard('Generation', `${s.totalGenerationWatts}W`, `Max ${s.totalCapacityWatts}W`),
      this.mkStatCard('Demand', `${s.totalConsumptionWatts}W`, `${s.connectedMachineCount} machines`),
      this.mkStatCard('Efficiency', `${s.avgEfficiencyPct}%`, s.shortageCount > 0 ? `${s.shortageCount} shortage` : 'Balanced'),
      this.mkStatCard('Batteries', `${batPct}%`, `${s.totalBatteryChargeWh}/${s.totalBatteryCapacityWh} Wh`)
    );
    body.appendChild(kpi);

    // Networks
    const netBox = document.createElement('div');
    netBox.className = 'rounded-lg border border-slate-800 bg-[#0d1118] p-3 space-y-2';
    const nHead = document.createElement('div');
    nHead.className = 'text-xs font-semibold uppercase tracking-wider text-slate-300';
    nHead.textContent = 'Connected Electrical Networks';
    netBox.appendChild(nHead);

    if (s.networks.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'text-xs text-slate-500 py-2';
      empty.textContent = 'No connected power networks yet. Place a Generator and link it with Electrical Cables or Power Poles.';
      netBox.appendChild(empty);
    } else {
      for (const net of s.networks) {
        const row = document.createElement('div');
        row.className = 'rounded-md border border-slate-800 bg-[#090c11] p-2.5 flex flex-wrap items-center justify-between gap-2 text-xs';
        const left = document.createElement('div');
        left.className = 'flex items-center gap-2 min-w-0';
        const dot = document.createElement('span');
        dot.className = 'w-2.5 h-2.5 rounded-full shrink-0';
        dot.style.backgroundColor = net.colorHex;
        const txt = document.createElement('div');
        txt.innerHTML = `<span class="font-semibold text-white">Network #${net.networkId}</span> <span class="dw-mono text-slate-400">· ${net.generatorCount} gen · ${net.consumerCount} load</span>`;
        left.append(dot, txt);
        const right = document.createElement('div');
        right.className = 'dw-mono text-[11px] flex items-center gap-2';
        const batTxt = net.batteryCapacityWh > 0 ? ` · Bat ${net.batteryChargeWh}/${net.batteryCapacityWh}Wh` : '';
        const span = document.createElement('span');
        span.className = net.shortageCount > 0 ? 'text-rose-300' : 'text-emerald-300';
        span.textContent = `${net.generationWatts}W / ${net.consumptionWatts}W (${net.efficiencyPct}%)${batTxt}`;
        right.appendChild(span);
        row.append(left, right);
        netBox.appendChild(row);
      }
    }
    body.appendChild(netBox);

    // Generators list
    const gens = this.app.world.power
      .getAllNodes()
      .filter((n) => n.kind === 'generator_basic' || n.kind === 'generator_steam' || n.kind === 'generator_geothermal');
    if (gens.length > 0) {
      const gBox = document.createElement('div');
      gBox.className = 'rounded-lg border border-slate-800 bg-[#0d1118] p-3 space-y-2';
      const gHead = document.createElement('div');
      gHead.className = 'text-xs font-semibold uppercase tracking-wider text-slate-300';
      gHead.textContent = `Generators (${gens.length})`;
      gBox.appendChild(gHead);
      for (const g of gens) {
        const row = document.createElement('div');
        row.className = 'rounded-md border border-slate-800 bg-[#090c11] p-2 flex flex-wrap items-center justify-between gap-2 text-xs';
        const info = document.createElement('div');
        const label =
          g.kind === 'generator_basic'
            ? 'Combustion Gen'
            : g.kind === 'generator_steam'
              ? 'Steam Gen'
              : 'Geothermal Gen';
        const detail =
          g.kind === 'generator_basic'
            ? g.fuelRemainingSec > 0
              ? `Burning ${g.activeFuelItemId ?? 'fuel'} (${g.fuelRemainingSec.toFixed(0)}s)`
              : 'Out of fuel'
            : g.kind === 'generator_steam'
              ? g.steamAvailable > 0
                ? 'Steam Active'
                : 'Waiting for Steam'
              : g.hasHeatSource
                ? 'Thermal Active'
                : 'No Heat Source';
        info.innerHTML = `<div class="font-semibold text-white">${label} <span class="dw-mono text-slate-500">(${g.tx}, ${g.ty})</span></div><div class="dw-mono text-[10px] text-slate-400">${Math.round(g.currentOutputWatts)}W · ${detail}</div>`;
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'dw-btn-secondary rounded px-2.5 py-1 text-[11px] font-semibold cursor-pointer min-h-[36px]';
        btn.textContent = 'Jump To';
        btn.onclick = () => {
          this.app.focusWorldPosition(g.tx * 16 + 8, g.ty * 16 + 8, false);
          this.app.inspectWorldObject(g.objectId);
          this.close();
        };
        row.append(info, btn);
        gBox.appendChild(row);
      }
      body.appendChild(gBox);
    }

    // Reserved Future Power Systems note
    const fut = document.createElement('div');
    fut.className = 'rounded-lg border border-slate-800/80 bg-[#090c11] p-3 space-y-1.5';
    const fTitle = document.createElement('div');
    fTitle.className = 'text-[10px] uppercase tracking-wider text-slate-500 font-semibold';
    fTitle.textContent = 'Reserved Future Power Technologies';
    fut.appendChild(fTitle);
    const fGrid = document.createElement('div');
    fGrid.className = 'grid grid-cols-1 sm:grid-cols-2 gap-1.5';
    for (const r of RESERVED_POWER_SYSTEMS) {
      const card = document.createElement('div');
      card.className = 'rounded border border-dashed border-slate-800 px-2.5 py-1.5 text-[10px] text-slate-400';
      card.innerHTML = `<div class="font-semibold text-slate-300">${r.name}</div><div>${r.phaseNote}</div>`;
      fGrid.appendChild(card);
    }
    fut.appendChild(fGrid);
    body.appendChild(fut);
  }

  private renderFluidsTab(body: HTMLElement): void {
    const s = this.app.getFluidStats();
    const kpi = document.createElement('div');
    kpi.className = 'grid grid-cols-2 sm:grid-cols-4 gap-2';
    kpi.append(
      this.mkStatCard('Fluid Volume', `${s.totalFluidVolume}`, `Cap ${s.totalFluidCapacity}`),
      this.mkStatCard('Pipes', `${s.totalPipeNodes}`, `${s.totalValves} valves`),
      this.mkStatCard('Tanks', `${s.totalTanks}`, `${s.totalPumps} pumps`),
      this.mkStatCard('Blocked', `${s.blockedCount}`, s.blockedCount > 0 ? 'Check valves/conflicts' : 'Clear')
    );
    body.appendChild(kpi);

    const netBox = document.createElement('div');
    netBox.className = 'rounded-lg border border-slate-800 bg-[#0d1118] p-3 space-y-2';
    const nHead = document.createElement('div');
    nHead.className = 'text-xs font-semibold uppercase tracking-wider text-slate-300';
    nHead.textContent = 'Fluid Networks';
    netBox.appendChild(nHead);

    if (s.networks.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'text-xs text-slate-500 py-2';
      empty.textContent = 'No fluid piping networks built yet. Place Fluid Pipes, Tanks, or Extractors.';
      netBox.appendChild(empty);
    } else {
      for (const net of s.networks) {
        const fName = net.fluidId ? getFluidDef(net.fluidId).name : 'Empty';
        const row = document.createElement('div');
        row.className = 'rounded-md border border-slate-800 bg-[#090c11] p-2.5 flex flex-wrap items-center justify-between gap-2 text-xs';
        const left = document.createElement('div');
        left.className = 'flex items-center gap-2';
        const dot = document.createElement('span');
        dot.className = 'w-2.5 h-2.5 rounded-full shrink-0';
        dot.style.backgroundColor = net.colorHex;
        const txt = document.createElement('div');
        txt.innerHTML = `<span class="font-semibold text-white">Line #${net.networkId} · ${fName}</span> <span class="dw-mono text-slate-400">(${net.nodeCount} nodes)</span>`;
        left.append(dot, txt);
        const right = document.createElement('div');
        right.className = 'dw-mono text-[11px] text-slate-300';
        right.textContent = `${net.totalAmount}/${net.totalCapacity} · ${net.avgPressurePct}% · ${net.totalFlowRate}/s${net.blockedCount > 0 ? ` · ${net.blockedCount} blocked` : ''}`;
        row.append(left, right);
        netBox.appendChild(row);
      }
    }
    body.appendChild(netBox);
  }

  private renderDiagnosticsTab(body: HTMLElement): void {
    const pDiags = this.app.getPowerStats().diagnostics;
    const fDiags = this.app.getFluidStats().diagnostics;
    const combined = [
      ...pDiags.map((d) => ({ ...d, domain: 'Power' })),
      ...fDiags.map((d) => ({ ...d, domain: 'Fluid' })),
    ];

    if (combined.length === 0) {
      const ok = document.createElement('div');
      ok.className = 'rounded-lg border border-emerald-500/40 bg-emerald-950/30 p-4 text-center text-xs text-emerald-200';
      ok.textContent = 'All power grids and fluid pipelines are operating cleanly with zero warnings.';
      body.appendChild(ok);
      return;
    }

    const list = document.createElement('div');
    list.className = 'space-y-2';
    for (const d of combined) {
      const tone =
        d.severity === 'critical'
          ? 'border-rose-500/50 bg-rose-950/30 text-rose-200'
          : d.severity === 'warning'
            ? 'border-amber-500/50 bg-amber-950/30 text-amber-200'
            : 'border-sky-500/40 bg-sky-950/20 text-sky-200';
      const row = document.createElement('div');
      row.className = `rounded-lg border p-2.5 flex flex-wrap items-center justify-between gap-2 text-xs ${tone}`;
      const txt = document.createElement('div');
      txt.className = 'flex-1 min-w-[200px]';
      txt.innerHTML = `<span class="dw-mono text-[10px] uppercase tracking-wider opacity-80 mr-1.5">[${d.domain}]</span>${d.message}`;
      row.appendChild(txt);
      if (typeof d.tx === 'number' && typeof d.ty === 'number') {
        const jumpBtn = document.createElement('button');
        jumpBtn.type = 'button';
        jumpBtn.className = 'dw-btn-secondary rounded px-2.5 py-1 text-[11px] font-semibold cursor-pointer min-h-[36px]';
        jumpBtn.textContent = 'Jump To';
        jumpBtn.onclick = () => {
          this.app.focusWorldPosition(d.tx! * 16 + 8, d.ty! * 16 + 8, false);
          if (d.objectId) this.app.inspectWorldObject(d.objectId);
          this.close();
        };
        row.appendChild(jumpBtn);
      }
      list.appendChild(row);
    }
    body.appendChild(list);
  }
}
