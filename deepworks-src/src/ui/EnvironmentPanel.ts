import { getBuildingDef } from '../data/registries/BuildingRegistry';
import { getItemDef } from '../data/registries/ItemRegistry';
import type {
  CreatureFamilyId,
  SensorTargetAction,
  SensorTriggerOperator,
} from '../data/types/environment';
import type { GameManager } from '../game/GameManager';
import { CREATURE_SPECIMENS } from '../world/CreatureManager';

export type EnvironmentPanelTab = 'hazards' | 'defenses' | 'ecosystem';

const DEFENSE_IDS = new Set([
  'reinforced_wall',
  'sealed_door',
  'ventilation_fan',
  'air_scrubber',
  'drainage_pump',
  'acoustic_deterrent',
  'hazard_sensor',
  'emergency_relay',
]);

export class EnvironmentPanel {
  private readonly app: GameManager;
  private readonly container: HTMLElement;

  private backdrop: HTMLElement | null = null;
  private bodyEl: HTMLElement | null = null;
  private pendingScroll = 0;
  private open = false;
  private activeTab: EnvironmentPanelTab = 'hazards';
  private liveTimer = 0;

  constructor(app: GameManager, container: HTMLElement) {
    this.app = app;
    this.container = container;
  }

  isOpen(): boolean {
    return this.open;
  }

  openPanel(tab: EnvironmentPanelTab = 'hazards'): void {
    this.activeTab = tab;
    this.open = true;
    this.pendingScroll = 0;
    this.app.events.emit('ui:modal-toggled', { open: true, modalId: 'environment' });
    this.render(false);
  }

  close(): void {
    if (!this.open) return;
    this.open = false;
    this.backdrop?.remove();
    this.backdrop = null;
    this.bodyEl = null;
    this.pendingScroll = 0;
    this.app.events.emit('ui:modal-toggled', { open: false, modalId: null });
  }

  refresh(): void {
    if (!this.open) return;
    const active = document.activeElement;
    if (
      active instanceof HTMLInputElement ||
      active instanceof HTMLSelectElement
    ) {
      if (this.backdrop?.contains(active)) return;
    }
    this.render();
  }

  tickLive(dt: number): void {
    if (!this.open) return;
    this.liveTimer += dt;
    if (this.liveTimer >= 1.2) {
      this.liveTimer = 0;
      this.refresh();
    }
  }

  private render(preserveScroll = true): void {
    if (preserveScroll && this.bodyEl) {
      this.pendingScroll = this.bodyEl.scrollTop;
    } else if (!preserveScroll) {
      this.pendingScroll = 0;
    }
    this.backdrop?.remove();
    this.backdrop = null;
    this.bodyEl = null;
    if (!this.open) return;

    const profile = this.app.ui.getLayoutProfile();
    const minBtnH = profile.minButtonHeightPx >= 44 ? 'min-h-[44px]' : 'min-h-[36px]';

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

    const tabRow = document.createElement('div');
    tabRow.className = 'flex flex-wrap items-center gap-1.5';

    const summary = this.app.world.environment.getSummary(this.app.world);
    const scannedCount = this.app.world.creatureManager.getScannedSpecies().size;
    const totalSpecies = Object.keys(CREATURE_SPECIMENS).length;

    const mkTab = (id: EnvironmentPanelTab, label: string) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = `${minBtnH} rounded-lg px-3 py-1.5 text-xs font-semibold cursor-pointer whitespace-nowrap ${
        this.activeTab === id
          ? 'border border-amber-400/70 bg-amber-500/20 text-amber-200'
          : 'dw-btn-secondary text-slate-300'
      }`;
      b.textContent = label;
      b.onclick = () => {
        this.app.audio.playUiClick();
        this.activeTab = id;
        this.render(false);
      };
      return b;
    };

    tabRow.append(
      mkTab('hazards', summary.activeAlerts > 0 ? `Hazards (${summary.activeAlerts})` : 'Hazards'),
      mkTab('defenses', `Defenses (${summary.defensiveCount})`),
      mkTab('ecosystem', `Field Guide (${scannedCount}/${totalSpecies})`)
    );

    const rightBtns = document.createElement('div');
    rightBtns.className = 'flex items-center gap-2';

    const overlayBtn = document.createElement('button');
    overlayBtn.type = 'button';
    const overlayOn = this.app.isHazardOverlayEnabled();
    overlayBtn.className = `${minBtnH} rounded-lg px-2.5 py-1.5 text-xs font-semibold cursor-pointer whitespace-nowrap ${
      overlayOn
        ? 'border border-rose-400/70 bg-rose-500/25 text-rose-200'
        : 'dw-btn-secondary text-slate-300'
    }`;
    overlayBtn.textContent = overlayOn ? 'Overlay: ON' : 'Overlay: OFF';
    overlayBtn.onclick = () => {
      this.app.toggleHazardOverlay();
      this.render();
    };

    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = `${minBtnH} dw-btn-secondary rounded-lg px-3 py-1.5 text-xs font-semibold cursor-pointer`;
    closeBtn.textContent = 'Close';
    closeBtn.onclick = () => {
      this.app.audio.playUiClick();
      this.close();
    };

    rightBtns.append(overlayBtn, closeBtn);
    header.append(tabRow, rightBtns);

    // Body
    const body = document.createElement('div');
    body.className = 'flex-1 overflow-y-auto p-3 sm:p-4 space-y-3 min-h-0';

    if (this.activeTab === 'hazards') {
      this.renderHazardsTab(body, minBtnH);
    } else if (this.activeTab === 'defenses') {
      this.renderDefensesTab(body, minBtnH);
    } else {
      this.renderEcosystemTab(body);
    }

    modal.append(header, body);
    backdrop.appendChild(modal);
    this.container.appendChild(backdrop);
    this.backdrop = backdrop;
    this.bodyEl = body;
    if (this.pendingScroll > 0) {
      body.scrollTop = this.pendingScroll;
    }
  }

  private renderHazardsTab(body: HTMLElement, minBtnH: string): void {
    const env = this.app.world.environment;
    const s = env.getSummary(this.app.world);

    // KPI grid
    const kpi = document.createElement('div');
    kpi.className = 'grid grid-cols-2 sm:grid-cols-5 gap-2';

    const mkStat = (label: string, value: string, tone: string) => {
      const card = document.createElement('div');
      card.className = 'rounded-lg border border-slate-800 bg-[#0d1118] p-2.5';
      const l = document.createElement('div');
      l.className = 'text-[10px] uppercase tracking-wider text-slate-400';
      l.textContent = label;
      const v = document.createElement('div');
      v.className = `dw-mono text-sm font-semibold mt-0.5 ${tone}`;
      v.textContent = value;
      card.append(l, v);
      return card;
    };

    kpi.append(
      mkStat('Peak Gas', `${s.maxGasPpm} PPM`, s.maxGasPpm > 250 ? 'text-amber-300' : 'text-emerald-300'),
      mkStat('Spores', `${Math.round(s.maxSporeDensity * 100)}%`, s.maxSporeDensity > 0.45 ? 'text-purple-300' : 'text-slate-200'),
      mkStat('Peak Temp', `${s.maxTemperatureC}°C`, s.maxTemperatureC > 85 ? 'text-rose-300' : 'text-sky-300'),
      mkStat('Flooding', `${Math.round(s.maxWaterDepth * 100)}%`, s.maxWaterDepth > 0.25 ? 'text-cyan-300' : 'text-slate-200'),
      mkStat('Roof Stress', `${Math.round(s.maxStructuralStress * 100)}%`, s.maxStructuralStress > 0.75 ? 'text-rose-400' : 'text-slate-200')
    );
    body.appendChild(kpi);

    // Alerts header
    const alertHead = document.createElement('div');
    alertHead.className = 'flex items-center justify-between gap-2 pt-1';
    const ahTitle = document.createElement('h3');
    ahTitle.className = 'text-xs font-semibold uppercase tracking-wider text-slate-300';
    ahTitle.textContent = 'Environmental Alert Feed';
    const clearBtn = document.createElement('button');
    clearBtn.type = 'button';
    clearBtn.className = `${minBtnH} dw-btn-secondary rounded-md px-2.5 py-1 text-[11px] font-semibold cursor-pointer`;
    clearBtn.textContent = 'Clear All';
    clearBtn.onclick = () => {
      env.clearAllAlerts();
      this.render();
    };
    alertHead.append(ahTitle, clearBtn);
    body.appendChild(alertHead);

    const alerts = env.getAlerts();
    if (alerts.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'rounded-lg border border-slate-800 bg-[#0d1118] p-4 text-xs text-slate-400 text-center';
      empty.textContent =
        'No active environmental hazards detected. Deep caverns, Fungal Depths, Magma Chambers, and breached aquifers will report alerts here.';
      body.appendChild(empty);
      return;
    }

    const list = document.createElement('div');
    list.className = 'space-y-1.5';
    for (const a of alerts) {
      const row = document.createElement('div');
      row.className = `rounded-lg border p-2.5 flex flex-wrap items-center justify-between gap-2 ${
        a.acknowledged
          ? 'border-slate-800/70 bg-[#0b0f15] opacity-60'
          : a.severity === 'critical'
            ? 'border-rose-500/60 bg-rose-950/25'
            : 'border-amber-500/50 bg-amber-950/20'
      }`;

      const info = document.createElement('div');
      info.className = 'min-w-0 flex-1';
      const msg = document.createElement('div');
      msg.className = `text-xs font-medium ${a.severity === 'critical' ? 'text-rose-200' : 'text-amber-200'}`;
      msg.textContent = a.message;
      const meta = document.createElement('div');
      meta.className = 'dw-mono text-[10px] text-slate-400 mt-0.5';
      meta.textContent = `${a.kind.replace(/_/g, ' ')} · Tile (${a.tx}, ${a.ty})`;
      info.append(msg, meta);

      const btns = document.createElement('div');
      btns.className = 'flex items-center gap-1.5';

      const locateBtn = document.createElement('button');
      locateBtn.type = 'button';
      locateBtn.className = `${minBtnH} dw-btn-secondary rounded-md px-2.5 py-1 text-[11px] font-semibold cursor-pointer`;
      locateBtn.textContent = 'Locate';
      locateBtn.onclick = () => {
        const tilePx = this.app.world.getConfig().tileSizePx;
        this.app.camera.smoothFocusTo(a.tx * tilePx + tilePx * 0.5, a.ty * tilePx + tilePx * 0.5);
        this.close();
      };
      btns.appendChild(locateBtn);

      if (!a.acknowledged) {
        const ackBtn = document.createElement('button');
        ackBtn.type = 'button';
        ackBtn.className = `${minBtnH} dw-btn-secondary rounded-md px-2.5 py-1 text-[11px] font-semibold cursor-pointer`;
        ackBtn.textContent = 'Dismiss';
        ackBtn.onclick = () => {
          env.dismissAlert(a.id);
          this.render();
        };
        btns.appendChild(ackBtn);
      }

      row.append(info, btns);
      list.appendChild(row);
    }
    body.appendChild(list);
  }

  private renderDefensesTab(body: HTMLElement, minBtnH: string): void {
    const env = this.app.world.environment;
    const objects = this.app.world.placedObjects
      .getAllObjects()
      .filter((o) => DEFENSE_IDS.has(o.buildingId));

    const quickRow = document.createElement('div');
    quickRow.className = 'rounded-lg border border-slate-800 bg-[#0d1118] p-2.5 flex flex-wrap items-center justify-between gap-2';
    const note = document.createElement('div');
    note.className = 'text-xs text-slate-300';
    note.textContent = 'Build walls, airlocks, scrubbers, fans, drainage pumps, acoustic beacons, sensors, and relays.';
    const openBuildBtn = document.createElement('button');
    openBuildBtn.type = 'button';
    openBuildBtn.className = `${minBtnH} dw-btn-primary rounded-lg px-3 py-1.5 text-xs font-semibold cursor-pointer whitespace-nowrap`;
    openBuildBtn.textContent = 'Open Construction (B)';
    openBuildBtn.onclick = () => {
      this.close();
      this.app.ui.openBuildingModal();
    };
    quickRow.append(note, openBuildBtn);
    body.appendChild(quickRow);

    if (objects.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'rounded-lg border border-slate-800 bg-[#0d1118] p-4 text-xs text-slate-400 text-center';
      empty.textContent = 'No defensive or environmental infrastructure placed yet.';
      body.appendChild(empty);
      return;
    }

    const list = document.createElement('div');
    list.className = 'space-y-2';

    for (const obj of objects) {
      const def = getBuildingDef(obj.buildingId);
      const card = document.createElement('div');
      card.className = 'rounded-lg border border-slate-800 bg-[#0d1118] p-2.5 space-y-2';

      const top = document.createElement('div');
      top.className = 'flex flex-wrap items-center justify-between gap-2';

      const info = document.createElement('div');
      const title = document.createElement('div');
      title.className = 'text-xs font-semibold text-white';
      title.textContent = def?.name ?? obj.label;
      const meta = document.createElement('div');
      meta.className = 'dw-mono text-[10px] text-slate-400';
      meta.textContent = `Tile (${obj.tx}, ${obj.ty})`;
      info.append(title, meta);

      const actions = document.createElement('div');
      actions.className = 'flex flex-wrap items-center gap-1.5';

      if (obj.buildingId === 'sealed_door') {
        const isOpen = Boolean(obj.state.open);
        const toggleBtn = document.createElement('button');
        toggleBtn.type = 'button';
        toggleBtn.className = `${minBtnH} rounded-md px-2.5 py-1 text-[11px] font-semibold cursor-pointer ${
          isOpen
            ? 'border border-emerald-500/60 bg-emerald-950/50 text-emerald-200'
            : 'border border-sky-500/60 bg-sky-950/50 text-sky-200'
        }`;
        toggleBtn.textContent = isOpen ? 'Open — Seal' : 'Sealed — Open';
        toggleBtn.onclick = () => {
          obj.state.open = !isOpen;
          this.app.audio.playUiClick();
          this.render();
        };
        actions.appendChild(toggleBtn);
      }

      if (obj.buildingId === 'emergency_relay') {
        const active = obj.state.active !== false;
        const relayBtn = document.createElement('button');
        relayBtn.type = 'button';
        relayBtn.className = `${minBtnH} rounded-md px-2.5 py-1 text-[11px] font-semibold cursor-pointer ${
          active
            ? 'border border-emerald-500/60 bg-emerald-950/50 text-emerald-200'
            : 'border border-rose-500/60 bg-rose-950/50 text-rose-200'
        }`;
        relayBtn.textContent = active ? 'Armed — Trip' : 'Tripped — Reset';
        relayBtn.onclick = () => {
          obj.state.active = !active;
          this.app.audio.playUiClick();
          this.render();
        };
        actions.appendChild(relayBtn);
      }

      const locBtn = document.createElement('button');
      locBtn.type = 'button';
      locBtn.className = `${minBtnH} dw-btn-secondary rounded-md px-2.5 py-1 text-[11px] font-semibold cursor-pointer`;
      locBtn.textContent = 'Locate';
      locBtn.onclick = () => {
        const tilePx = this.app.world.getConfig().tileSizePx;
        this.app.camera.smoothFocusTo(obj.tx * tilePx + tilePx * 0.5, obj.ty * tilePx + tilePx * 0.5);
        this.close();
      };
      actions.appendChild(locBtn);

      top.append(info, actions);
      card.appendChild(top);

      if (obj.buildingId === 'hazard_sensor') {
        const cfg = env.getSensorConfig(obj.id);
        const cfgRow = document.createElement('div');
        cfgRow.className = 'flex flex-wrap items-center gap-2 border-t border-slate-800/80 pt-2 text-[11px]';

        const typeSel = document.createElement('select');
        typeSel.className = 'rounded border border-slate-700 bg-[#090c11] px-2 py-1 text-[11px] text-slate-200';
        for (const t of ['gas', 'temperature', 'water', 'creature'] as const) {
          const opt = document.createElement('option');
          opt.value = t;
          opt.textContent = t[0].toUpperCase() + t.slice(1);
          if (cfg.sensorType === t) opt.selected = true;
          typeSel.appendChild(opt);
        }
        typeSel.onchange = () => {
          env.setSensorConfig(obj.id, { sensorType: typeSel.value as typeof cfg.sensorType });
        };

        const opSel = document.createElement('select');
        opSel.className = 'rounded border border-slate-700 bg-[#090c11] px-2 py-1 text-[11px] text-slate-200';
        for (const op of ['>', '<'] as SensorTriggerOperator[]) {
          const opt = document.createElement('option');
          opt.value = op;
          opt.textContent = op;
          if (cfg.operator === op) opt.selected = true;
          opSel.appendChild(opt);
        }
        opSel.onchange = () => {
          env.setSensorConfig(obj.id, { operator: opSel.value as SensorTriggerOperator });
        };

        const threshInput = document.createElement('input');
        threshInput.type = 'number';
        threshInput.value = String(cfg.threshold);
        threshInput.className = 'w-16 rounded border border-slate-700 bg-[#090c11] px-2 py-1 dw-mono text-[11px] text-slate-200';
        threshInput.onchange = () => {
          const n = Number(threshInput.value);
          if (Number.isFinite(n)) env.setSensorConfig(obj.id, { threshold: n });
        };

        const actSel = document.createElement('select');
        actSel.className = 'rounded border border-slate-700 bg-[#090c11] px-2 py-1 text-[11px] text-slate-200';
        const actionsList: Array<[SensorTargetAction, string]> = [
          ['close_doors', 'Seal Doors'],
          ['open_doors', 'Open Doors'],
          ['start_pumps', 'Boost Pumps'],
          ['boost_fans', 'Boost Fans'],
          ['trip_relay', 'Trip Relays'],
        ];
        for (const [val, lbl] of actionsList) {
          const opt = document.createElement('option');
          opt.value = val;
          opt.textContent = lbl;
          if (cfg.targetAction === val) opt.selected = true;
          actSel.appendChild(opt);
        }
        actSel.onchange = () => {
          env.setSensorConfig(obj.id, { targetAction: actSel.value as SensorTargetAction });
        };

        cfgRow.append('If ', typeSel, opSel, threshInput, '→ ', actSel);
        card.appendChild(cfgRow);
      }

      list.appendChild(card);
    }
    body.appendChild(list);
  }

  private renderEcosystemTab(body: HTMLElement): void {
    const cm = this.app.world.creatureManager;
    const scanned = cm.getScannedSpecies();
    const liveCounts = new Map<CreatureFamilyId, number>();
    for (const c of cm.getAll()) {
      liveCounts.set(c.family, (liveCounts.get(c.family) ?? 0) + 1);
    }

    const hint = document.createElement('div');
    hint.className = 'rounded-lg border border-slate-800 bg-[#0d1118] p-2.5 text-xs text-slate-300';
    hint.textContent =
      'Use Scan mode (F) on any underground creature to record its biological specimen profile in the Field Guide.';
    body.appendChild(hint);

    const grid = document.createElement('div');
    grid.className = 'grid grid-cols-1 sm:grid-cols-2 gap-2.5';

    for (const spec of Object.values(CREATURE_SPECIMENS)) {
      const isScanned = scanned.has(spec.id);
      const count = liveCounts.get(spec.id) ?? 0;

      const card = document.createElement('div');
      card.className = `rounded-lg border p-3 space-y-1.5 ${
        isScanned ? 'border-slate-700 bg-[#0d1118]' : 'border-slate-800/80 bg-[#090d13]'
      }`;

      const head = document.createElement('div');
      head.className = 'flex items-center justify-between gap-2';

      const nameWrap = document.createElement('div');
      nameWrap.className = 'flex items-center gap-2 min-w-0';
      const swatch = document.createElement('span');
      swatch.className = 'inline-block w-3 h-3 rounded-sm shrink-0 border border-white/20';
      swatch.style.backgroundColor = spec.colorHex;
      const name = document.createElement('span');
      name.className = 'text-xs font-semibold text-white truncate';
      name.textContent = isScanned ? spec.name : 'Unscanned Specimen';
      nameWrap.append(swatch, name);

      const badge = document.createElement('span');
      const threatTone =
        spec.threatLevel === 'guardian'
          ? 'text-teal-300 border-teal-500/50'
          : spec.threatLevel === 'territorial' || spec.threatLevel === 'predatory'
            ? 'text-rose-300 border-rose-500/50'
            : 'text-emerald-300 border-emerald-500/40';
      badge.className = `text-[10px] border rounded px-1.5 py-0.5 uppercase tracking-wide shrink-0 ${threatTone}`;
      badge.textContent = isScanned ? spec.threatLevel : `${count} active`;
      head.append(nameWrap, badge);

      card.appendChild(head);

      if (isScanned) {
        const sci = document.createElement('div');
        sci.className = 'text-[10px] italic text-slate-400';
        sci.textContent = `${spec.scientificName} · ${spec.habitat} · ${count} active`;

        const desc = document.createElement('p');
        desc.className = 'text-[11px] text-slate-300 leading-snug';
        desc.textContent = spec.description;

        const dropsText = spec.drops
          .map((d) => `${getItemDef(d.itemId).name} (${Math.round(d.chance * 100)}%)`)
          .join(', ');
        const meta = document.createElement('div');
        meta.className = 'text-[10px] text-amber-300/90';
        meta.textContent = `Traits: ${spec.traits.join(' · ')}  |  Samples: ${dropsText}`;

        card.append(sci, desc, meta);
      } else {
        const locked = document.createElement('p');
        locked.className = 'text-[11px] text-slate-500';
        locked.textContent = `Habitat: ${spec.habitat}. Survey with Scan mode (F) to unlock details.`;
        card.appendChild(locked);
      }

      grid.appendChild(card);
    }
    body.appendChild(grid);
  }
}
