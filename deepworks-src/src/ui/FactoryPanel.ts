import type { FactoryDiagnostic, FactoryStatsSnapshot } from '../data/types/logistics';
import type { GameManager } from '../game/GameManager';

type FactoryTab = 'overview' | 'logistics' | 'diagnostics';

/**
 * Factory-wide management & analytics modal displaying live production rates,
 * consumption, throughput, machine utilization, network summaries, and plain-English diagnostics.
 */
export class FactoryPanel {
  private readonly app: GameManager;
  private readonly container: HTMLElement;
  private root: HTMLElement | null = null;
  private open = false;
  private activeTab: FactoryTab = 'overview';
  private refreshAccum = 0;

  constructor(app: GameManager, container: HTMLElement) {
    this.app = app;
    this.container = container;
  }

  isOpen(): boolean {
    return this.open;
  }

  openPanel(tab: FactoryTab = 'overview'): void {
    this.activeTab = tab;
    this.open = true;
    this.render();
    this.app.events.emit('ui:modal-toggled', { open: true, modalId: 'factory' });
  }

  close(): void {
    if (!this.open) return;
    this.open = false;
    this.root?.remove();
    this.root = null;
    this.app.events.emit('ui:modal-toggled', { open: this.app.ui.isModalOpen(), modalId: this.app.ui.isModalOpen() ? 'other' : null });
  }

  refresh(): void {
    if (!this.open) return;
    this.render();
  }

  tickLive(dt: number): void {
    if (!this.open) return;
    this.refreshAccum += dt;
    if (this.refreshAccum >= 1.0) {
      this.refreshAccum = 0;
      this.render();
    }
  }

  private render(): void {
    this.root?.remove();
    const stats = this.app.getFactoryStats();

    const backdrop = document.createElement('div');
    backdrop.className =
      'pointer-events-auto fixed inset-0 z-40 flex items-center justify-center bg-black/65 backdrop-blur-sm p-2 sm:p-4';
    backdrop.addEventListener('pointerdown', (e) => {
      e.stopPropagation();
      if (e.target === backdrop) this.close();
    });

    const card = document.createElement('div');
    card.className =
      'dw-panel w-full max-w-2xl max-h-[88dvh] rounded-2xl p-3.5 sm:p-5 flex flex-col gap-3 text-slate-200 overflow-hidden shadow-2xl';
    card.addEventListener('pointerdown', (e) => e.stopPropagation());

    // Header
    const header = document.createElement('div');
    header.className = 'flex items-center justify-between gap-2 shrink-0';
    const titleWrap = document.createElement('div');
    const kicker = document.createElement('div');
    kicker.className = 'text-[10px] font-semibold tracking-wider uppercase text-amber-400';
    kicker.textContent = 'Factory Management';
    const title = document.createElement('h2');
    title.className = 'dw-display text-base sm:text-lg font-bold text-white';
    title.textContent = 'Production & Logistics';
    titleWrap.append(kicker, title);

    const headBtns = document.createElement('div');
    headBtns.className = 'flex items-center gap-1.5';
    const overlayBtn = document.createElement('button');
    overlayBtn.type = 'button';
    const overlayOn = this.app.isLogisticsOverlayEnabled();
    overlayBtn.className = `${overlayOn ? 'dw-btn-primary' : 'dw-btn-secondary'} rounded-lg px-2.5 py-1.5 text-[11px] font-semibold cursor-pointer min-h-[40px]`;
    overlayBtn.textContent = overlayOn ? 'Overlay: ON' : 'Overlay: OFF';
    overlayBtn.onclick = () => {
      this.app.toggleLogisticsOverlay();
      this.render();
    };
    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = 'dw-btn-secondary rounded-lg px-3 py-1.5 text-xs font-semibold cursor-pointer min-h-[40px]';
    closeBtn.textContent = 'Close';
    closeBtn.onclick = () => this.close();
    headBtns.append(overlayBtn, closeBtn);
    header.append(titleWrap, headBtns);

    // Tabs
    const tabBar = document.createElement('div');
    tabBar.className = 'flex items-center gap-1.5 shrink-0 border-b border-slate-700/70 pb-2';
    const tabs: Array<{ id: FactoryTab; label: string }> = [
      { id: 'overview', label: 'Overview' },
      { id: 'logistics', label: `Logistics (${stats.networks.length})` },
      {
        id: 'diagnostics',
        label: `Diagnostics (${stats.diagnostics.filter((d) => d.severity !== 'info').length})`,
      },
    ];
    for (const t of tabs) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `${this.activeTab === t.id ? 'dw-btn-primary' : 'dw-btn-secondary'} rounded-lg px-3 py-1.5 text-xs font-semibold cursor-pointer min-h-[40px] whitespace-nowrap`;
      btn.textContent = t.label;
      btn.onclick = () => {
        this.activeTab = t.id;
        this.render();
      };
      tabBar.appendChild(btn);
    }

    const body = document.createElement('div');
    body.className = 'flex-1 min-h-0 overflow-y-auto space-y-3 pr-0.5';

    if (this.activeTab === 'overview') {
      body.appendChild(this.renderOverview(stats));
    } else if (this.activeTab === 'logistics') {
      body.appendChild(this.renderLogistics(stats));
    } else {
      body.appendChild(this.renderDiagnostics(stats.diagnostics));
    }

    card.append(header, tabBar, body);
    backdrop.appendChild(card);
    this.container.appendChild(backdrop);
    this.root = backdrop;
  }

  private kpiCard(label: string, value: string, sub?: string, tone = 'text-white'): HTMLElement {
    const el = document.createElement('div');
    el.className = 'rounded-xl border border-slate-700/70 bg-slate-900/70 p-2.5';
    const l = document.createElement('div');
    l.className = 'text-[10px] uppercase tracking-wider text-slate-400';
    l.textContent = label;
    const v = document.createElement('div');
    v.className = `dw-mono text-base font-bold ${tone} mt-0.5`;
    v.textContent = value;
    el.append(l, v);
    if (sub) {
      const s = document.createElement('div');
      s.className = 'text-[10px] text-slate-400 mt-0.5';
      s.textContent = sub;
      el.appendChild(s);
    }
    return el;
  }

  private renderOverview(stats: FactoryStatsSnapshot): HTMLElement {
    const wrap = document.createElement('div');
    wrap.className = 'space-y-3';

    const kpis = document.createElement('div');
    kpis.className = 'grid grid-cols-2 sm:grid-cols-4 gap-2';
    kpis.append(
      this.kpiCard('Machines Active', `${stats.workingMachineCount}/${stats.machineCount}`, `${stats.avgMachineUtilizationPct}% util`, stats.workingMachineCount > 0 ? 'text-emerald-300' : 'text-slate-200'),
      this.kpiCard('Belt Throughput', `${stats.totalThroughputPerMin}/m`, `${stats.itemsInTransit} moving`, 'text-sky-300'),
      this.kpiCard('Input Shortages', `${stats.inputShortageCount}`, 'waiting machines', stats.inputShortageCount > 0 ? 'text-amber-300' : 'text-slate-200'),
      this.kpiCard('Blocked / Full', `${stats.blockedBeltCount + stats.fullStorageCount + stats.outputCongestionCount}`, `${stats.blockedBeltCount} belts · ${stats.fullStorageCount} crates`, stats.blockedBeltCount > 0 ? 'text-rose-300' : 'text-slate-200')
    );
    wrap.appendChild(kpis);

    const tableWrap = document.createElement('div');
    tableWrap.className = 'rounded-xl border border-slate-700/70 bg-slate-900/50 overflow-x-auto';
    if (stats.itemFlows.length === 0) {
      const empty = document.createElement('p');
      empty.className = 'p-4 text-xs text-slate-400 text-center';
      empty.textContent = 'No active production or stored items recorded yet.';
      tableWrap.appendChild(empty);
    } else {
      const table = document.createElement('table');
      table.className = 'w-full text-[11px] text-left';
      table.innerHTML = `<thead class="text-[10px] uppercase text-slate-400 border-b border-slate-800">
        <tr>
          <th class="px-2.5 py-2">Item</th>
          <th class="px-2 py-2 text-right">Prod/m</th>
          <th class="px-2 py-2 text-right">Cons/m</th>
          <th class="px-2 py-2 text-right">Belt/m</th>
          <th class="px-2.5 py-2 text-right">Stored</th>
        </tr>
      </thead>`;
      const tbody = document.createElement('tbody');
      for (const row of stats.itemFlows) {
        const tr = document.createElement('tr');
        tr.className = 'border-t border-slate-800/70';
        const tdName = document.createElement('td');
        tdName.className = 'px-2.5 py-1.5 text-slate-100 font-medium';
        tdName.textContent = row.itemName;
        const cells = [
          { v: row.producedPerMin > 0 ? `+${row.producedPerMin}` : '0', cls: row.producedPerMin > 0 ? 'text-emerald-300' : 'text-slate-500' },
          { v: row.consumedPerMin > 0 ? `-${row.consumedPerMin}` : '0', cls: row.consumedPerMin > 0 ? 'text-amber-300' : 'text-slate-500' },
          { v: `${row.transportedPerMin}`, cls: row.transportedPerMin > 0 ? 'text-sky-300' : 'text-slate-500' },
          { v: `${row.storedTotal}`, cls: 'text-slate-200' },
        ];
        tr.appendChild(tdName);
        for (const c of cells) {
          const td = document.createElement('td');
          td.className = `px-2 py-1.5 text-right dw-mono ${c.cls}`;
          td.textContent = c.v;
          tr.appendChild(td);
        }
        tbody.appendChild(tr);
      }
      table.appendChild(tbody);
      tableWrap.appendChild(table);
    }
    wrap.appendChild(tableWrap);
    return wrap;
  }

  private renderLogistics(stats: FactoryStatsSnapshot): HTMLElement {
    const wrap = document.createElement('div');
    wrap.className = 'space-y-3';

    const grid = document.createElement('div');
    grid.className = 'grid grid-cols-2 sm:grid-cols-3 gap-2';
    grid.append(
      this.kpiCard('Conveyors', `${stats.totalBelts}`, `${stats.disconnectedBeltCount} disconnected`),
      this.kpiCard('Split / Merge', `${stats.totalSplitters} / ${stats.totalMergers}`, `${stats.totalSorters} sorters`),
      this.kpiCard('Links & IO', `${stats.totalUndergroundLinks}`, `${stats.totalLoaders} loaders/unloaders`)
    );
    wrap.appendChild(grid);

    const netTitle = document.createElement('div');
    netTitle.className = 'text-[11px] font-semibold text-slate-300';
    netTitle.textContent = 'Connected Logistics Networks';
    wrap.appendChild(netTitle);

    if (stats.networks.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'rounded-xl border border-slate-700/70 bg-slate-900/50 p-4 text-xs text-slate-400 text-center';
      empty.textContent = 'Place conveyors, splitters, or loaders adjacent to machines and storage to form networks.';
      wrap.appendChild(empty);
    } else {
      const list = document.createElement('div');
      list.className = 'space-y-1.5';
      for (const n of stats.networks) {
        const card = document.createElement('div');
        card.className = 'rounded-xl border border-slate-700/70 bg-slate-900/70 px-3 py-2 flex items-center justify-between gap-2 text-xs';
        const left = document.createElement('div');
        left.className = 'flex items-center gap-2 min-w-0';
        const swatch = document.createElement('span');
        swatch.className = 'w-3 h-3 rounded-sm shrink-0';
        swatch.style.backgroundColor = n.colorHex;
        const txt = document.createElement('div');
        txt.className = 'truncate';
        txt.textContent = `Network #${n.networkId} · ${n.beltCount} belts · ${n.machineCount} machines · ${n.storageCount} storage`;
        left.append(swatch, txt);

        const right = document.createElement('div');
        right.className = 'dw-mono text-[11px] shrink-0 text-slate-300';
        right.textContent = n.blockedCount > 0 ? `${n.itemsInTransit} moving · ${n.blockedCount} blocked` : `${n.itemsInTransit} moving`;
        card.append(left, right);
        list.appendChild(card);
      }
      wrap.appendChild(list);
    }

    return wrap;
  }

  private renderDiagnostics(diagnostics: FactoryDiagnostic[]): HTMLElement {
    const wrap = document.createElement('div');
    wrap.className = 'space-y-2';

    if (diagnostics.length === 0) {
      const ok = document.createElement('div');
      ok.className = 'rounded-xl border border-emerald-500/30 bg-emerald-950/30 p-4 text-xs text-emerald-200 text-center';
      ok.textContent = 'No bottlenecks or blocked routes detected.';
      wrap.appendChild(ok);
      return wrap;
    }

    for (const d of diagnostics) {
      const borderCls =
        d.severity === 'critical'
          ? 'border-rose-500/50 bg-rose-950/35'
          : d.severity === 'warning'
            ? 'border-amber-500/45 bg-amber-950/25'
            : 'border-sky-500/35 bg-sky-950/25';
      const titleCls =
        d.severity === 'critical'
          ? 'text-rose-200'
          : d.severity === 'warning'
            ? 'text-amber-200'
            : 'text-sky-200';

      const card = document.createElement('div');
      card.className = `rounded-xl border ${borderCls} p-3 flex items-start justify-between gap-2`;
      const info = document.createElement('div');
      info.className = 'space-y-0.5 min-w-0';
      const t = document.createElement('div');
      t.className = `text-xs font-semibold ${titleCls}`;
      t.textContent = d.title;
      const p = document.createElement('p');
      p.className = 'text-[11px] text-slate-300 leading-snug';
      p.textContent = d.explanation;
      info.append(t, p);
      card.appendChild(info);

      if (typeof d.tx === 'number' && typeof d.ty === 'number') {
        const jumpBtn = document.createElement('button');
        jumpBtn.type = 'button';
        jumpBtn.className = 'dw-btn-secondary rounded-lg px-2.5 py-1.5 text-[11px] font-semibold cursor-pointer min-h-[38px] shrink-0';
        jumpBtn.textContent = 'Jump';
        jumpBtn.onclick = () => {
          this.app.focusWorldPosition(d.tx! * 16 + 8, d.ty! * 16 + 8, false);
          if (d.objectId) {
            this.app.inspectWorldObject(d.objectId);
          }
          this.close();
        };
        card.appendChild(jumpBtn);
      }

      wrap.appendChild(card);
    }
    return wrap;
  }
}
