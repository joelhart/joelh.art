import { getItemDef } from '../data/registries/ItemRegistry';
import {
  DISCOVERY_LABELS,
  LAB_TIER_LABELS,
  RESEARCH_TECH_DEFINITIONS,
  RESEARCH_TECH_MAP,
} from '../data/registries/ResearchRegistry';
import {
  RESEARCH_CATEGORIES,
  RESEARCH_TIER_NAMES,
  type CircuitAction,
  type CircuitGateMode,
  type CircuitOperator,
  type CircuitRule,
  type ResearchCategory,
  type ResearchTechDefinition,
  type ResearchTier,
} from '../data/types/research';
import type { GameManager } from '../game/GameManager';

export type ResearchPanelTab = 'tree' | 'queue' | 'automation' | 'milestones';

export class ResearchPanel {
  private readonly app: GameManager;
  private readonly container: HTMLElement;
  private backdrop: HTMLElement | null = null;
  private open = false;
  private activeTab: ResearchPanelTab = 'tree';
  private categoryFilter: ResearchCategory | 'all' = 'all';
  private tierFilter: ResearchTier | 'all' = 'all';
  private selectedTechId: string = 'basic_metallurgy';
  private feedback: { text: string; ok: boolean } | null = null;
  private liveTimer = 0;

  constructor(app: GameManager, container: HTMLElement) {
    this.app = app;
    this.container = container;
  }

  isOpen(): boolean {
    return this.open;
  }

  openPanel(tab: ResearchPanelTab = 'tree'): void {
    this.activeTab = tab;
    this.open = true;
    this.feedback = null;
    this.app.world.research.markAllNotificationsRead();
    this.app.events.emit('ui:modal-toggled', { open: true, modalId: 'tech' });
    this.render();
  }

  close(): void {
    if (!this.open) return;
    this.open = false;
    this.backdrop?.remove();
    this.backdrop = null;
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
    if (this.liveTimer >= 0.85) {
      this.liveTimer = 0;
      // Preserve scroll position on live refresh
      const scrollEl = this.backdrop?.querySelector<HTMLElement>('[data-role="res-scroll"]');
      const scrollTop = scrollEl?.scrollTop ?? 0;
      this.refresh();
      const nextScrollEl = this.backdrop?.querySelector<HTMLElement>('[data-role="res-scroll"]');
      if (nextScrollEl) nextScrollEl.scrollTop = scrollTop;
    }
  }

  private setFeedback(text: string, ok: boolean): void {
    this.feedback = { text, ok };
  }

  private render(): void {
    this.backdrop?.remove();
    this.backdrop = null;
    if (!this.open) return;

    const profile = this.app.ui.getLayoutProfile();
    const minBtnH = profile.minButtonHeightPx >= 44 ? 'min-h-[44px]' : 'min-h-[36px]';
    const research = this.app.world.research;
    const lab = research.getLabStatus(this.app.world);
    const activeEntry = research.getActiveEntry();
    const activeDef = activeEntry ? RESEARCH_TECH_MAP.get(activeEntry.techId) : null;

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
      'dw-panel rounded-xl w-full max-w-6xl max-h-[92dvh] flex flex-col overflow-hidden text-slate-200';
    modal.addEventListener('pointerdown', (e) => e.stopPropagation());

    // Header
    const header = document.createElement('div');
    header.className =
      'flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 px-3 sm:px-4 py-2.5 bg-[#0e131b] shrink-0';

    const tabRow = document.createElement('div');
    tabRow.className = 'flex flex-wrap items-center gap-1.5';

    const qLen = research.getQueue().length;
    const msAchieved = research.getMilestoneStatuses(this.app.world).filter((m) => m.achieved).length;

    const mkTab = (id: ResearchPanelTab, label: string) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = `${minBtnH} rounded-lg px-3 py-1.5 text-xs font-semibold cursor-pointer whitespace-nowrap ${
        this.activeTab === id
          ? 'border border-sky-400/80 bg-sky-500/20 text-sky-200'
          : 'dw-btn-secondary text-slate-300'
      }`;
      b.textContent = label;
      b.onclick = () => {
        this.app.audio.playUiClick();
        this.activeTab = id;
        this.feedback = null;
        this.render();
      };
      return b;
    };

    tabRow.append(
      mkTab('tree', `Tech Tree (${research.getUnlockedIds().size}/${RESEARCH_TECH_DEFINITIONS.length})`),
      mkTab('queue', qLen > 0 ? `Queue & Labs (${qLen})` : 'Queue & Labs'),
      mkTab('automation', 'Automation'),
      mkTab('milestones', `Milestones (${msAchieved}/7)`)
    );

    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = `${minBtnH} dw-btn-secondary rounded-lg px-3 py-1.5 text-xs font-semibold cursor-pointer`;
    closeBtn.textContent = 'Close';
    closeBtn.onclick = () => {
      this.app.audio.playUiClick();
      this.close();
    };

    header.append(tabRow, closeBtn);

    // Compact live telemetry bar
    const statusBar = document.createElement('div');
    statusBar.className =
      'flex flex-wrap items-center justify-between gap-2 border-b border-slate-800/80 bg-[#090d14] px-3 sm:px-4 py-1.5 text-[11px] shrink-0';

    const labInfo = document.createElement('div');
    labInfo.className = 'dw-mono text-slate-300';
    labInfo.textContent = `Lab: ${lab.label} (T${lab.maxTier}) · ${lab.speedMult.toFixed(2)}× speed`;

    const activeInfo = document.createElement('div');
    activeInfo.className = 'flex items-center gap-2 min-w-0';
    if (activeEntry && activeDef) {
      const pct = Math.min(100, Math.round((activeEntry.progressSec / Math.max(1, activeEntry.totalSec)) * 100));
      const blockedLab = lab.maxTier < activeDef.requiresLabTier;
      const lbl = document.createElement('span');
      lbl.className = blockedLab ? 'text-amber-300 truncate' : 'text-sky-300 truncate';
      lbl.textContent = blockedLab
        ? `${activeDef.name} (Needs ${LAB_TIER_LABELS[activeDef.requiresLabTier]})`
        : `${activeDef.name} · ${pct}%`;
      const bar = document.createElement('div');
      bar.className = 'w-24 h-2 rounded-full bg-slate-800 overflow-hidden shrink-0';
      const fill = document.createElement('div');
      fill.className = blockedLab ? 'h-full bg-amber-400' : 'h-full bg-sky-400';
      fill.style.width = `${pct}%`;
      bar.appendChild(fill);
      activeInfo.append(lbl, bar);
    } else {
      activeInfo.className = 'text-slate-500';
      activeInfo.textContent = 'No active research queued';
    }
    statusBar.append(labInfo, activeInfo);

    // Body
    const body = document.createElement('div');
    body.dataset.role = 'res-scroll';
    body.className = 'flex-1 overflow-y-auto p-3 sm:p-4 space-y-3 min-h-0';

    if (this.feedback) {
      const note = document.createElement('div');
      note.className = `rounded-lg border px-3 py-2 text-xs ${
        this.feedback.ok
          ? 'border-emerald-500/50 bg-emerald-950/35 text-emerald-200'
          : 'border-amber-500/50 bg-amber-950/35 text-amber-200'
      }`;
      note.textContent = this.feedback.text;
      body.appendChild(note);
    }

    if (this.activeTab === 'tree') {
      this.renderTechTreeTab(body, minBtnH);
    } else if (this.activeTab === 'queue') {
      this.renderQueueTab(body, minBtnH);
    } else if (this.activeTab === 'automation') {
      this.renderAutomationTab(body, minBtnH);
    } else {
      this.renderMilestonesTab(body);
    }

    modal.append(header, statusBar, body);
    backdrop.appendChild(modal);
    this.container.appendChild(backdrop);
    this.backdrop = backdrop;
  }

  private renderTechTreeTab(body: HTMLElement, minBtnH: string): void {
    const research = this.app.world.research;
    const player = this.app.getActivePlayer();
    const unlimited = this.app.isUnlimitedResourcesEnabled();

    // Filters
    const filterWrap = document.createElement('div');
    filterWrap.className = 'flex flex-wrap items-center justify-between gap-2';

    const catRow = document.createElement('div');
    catRow.className = 'flex flex-wrap gap-1';
    for (const c of RESEARCH_CATEGORIES) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = `${minBtnH} rounded-md px-2 py-1 text-[11px] cursor-pointer whitespace-nowrap ${
        this.categoryFilter === c.id
          ? 'border border-sky-400 bg-sky-500/20 text-sky-200 font-semibold'
          : 'dw-btn-secondary text-slate-300'
      }`;
      b.textContent = c.label;
      b.onclick = () => {
        this.categoryFilter = c.id;
        this.app.audio.playUiClick();
        this.render();
      };
      catRow.appendChild(b);
    }

    const tierRow = document.createElement('div');
    tierRow.className = 'flex flex-wrap gap-1';
    for (const t of ['all', 1, 2, 3, 4, 5, 6] as const) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = `${minBtnH} rounded-md px-2 py-1 text-[11px] dw-mono cursor-pointer ${
        this.tierFilter === t
          ? 'border border-amber-400 bg-amber-500/20 text-amber-200 font-semibold'
          : 'dw-btn-secondary text-slate-300'
      }`;
      b.textContent = t === 'all' ? 'All' : `T${t}`;
      b.onclick = () => {
        this.tierFilter = t;
        this.app.audio.playUiClick();
        this.render();
      };
      tierRow.appendChild(b);
    }

    filterWrap.append(catRow, tierRow);
    body.appendChild(filterWrap);

    const split = document.createElement('div');
    split.className = 'grid grid-cols-1 lg:grid-cols-12 gap-3 items-start';

    const listCol = document.createElement('div');
    listCol.className = 'lg:col-span-8 space-y-3';

    const tiersToShow: ResearchTier[] =
      this.tierFilter === 'all' ? [1, 2, 3, 4, 5, 6] : [this.tierFilter];

    for (const tier of tiersToShow) {
      const techs = RESEARCH_TECH_DEFINITIONS.filter((t) => {
        if (t.tier !== tier) return false;
        if (this.categoryFilter !== 'all' && t.category !== this.categoryFilter) return false;
        return true;
      });
      if (techs.length === 0) continue;

      const sec = document.createElement('div');
      sec.className = 'space-y-1.5';

      const hdr = document.createElement('div');
      hdr.className = 'text-[11px] font-semibold uppercase tracking-wider text-amber-300/90 border-b border-slate-800 pb-1';
      hdr.textContent = `Tier ${tier} — ${RESEARCH_TIER_NAMES[tier]} Technology`;
      sec.appendChild(hdr);

      const grid = document.createElement('div');
      grid.className = 'grid grid-cols-1 sm:grid-cols-2 gap-2';

      for (const tech of techs) {
        const visible = research.isTechVisible(tech, this.app.world) || unlimited;
        const check = research.inspectTech(tech.id, this.app.world, player?.inventory, unlimited);
        const isSel = tech.id === this.selectedTechId;

        const card = document.createElement('button');
        card.type = 'button';
        let tone = 'border-slate-800 bg-[#0c1017] hover:border-slate-600';
        let badgeText = 'Locked';
        let badgeClass = 'text-slate-400 border-slate-700';

        if (!visible) {
          tone = 'border-slate-800/60 bg-[#080b10] opacity-70';
          badgeText = 'Undiscovered';
          badgeClass = 'text-purple-300 border-purple-700/60';
        } else if (check.alreadyUnlocked) {
          tone = 'border-emerald-500/50 bg-emerald-950/25';
          badgeText = 'Online';
          badgeClass = 'text-emerald-300 border-emerald-500/60';
        } else if (check.alreadyQueued) {
          tone = 'border-sky-400/70 bg-sky-950/35';
          badgeText = 'Queued';
          badgeClass = 'text-sky-200 border-sky-400/70';
        } else if (check.canQueue) {
          tone = 'border-amber-400/70 bg-amber-950/20 hover:border-amber-300';
          badgeText = 'Ready';
          badgeClass = 'text-amber-200 border-amber-400/70';
        } else if (check.missingDiscoveries.length > 0) {
          tone = 'border-purple-500/40 bg-purple-950/15';
          badgeText = 'Explore';
          badgeClass = 'text-purple-300 border-purple-500/50';
        }

        card.className = `w-full rounded-lg border p-2.5 text-left cursor-pointer transition-colors space-y-1 ${tone} ${
          isSel ? 'ring-2 ring-sky-400/80' : ''
        }`;
        card.onclick = () => {
          this.selectedTechId = tech.id;
          this.app.audio.playUiClick();
          this.render();
        };

        const top = document.createElement('div');
        top.className = 'flex items-center justify-between gap-2';
        const nm = document.createElement('div');
        nm.className = 'text-xs font-semibold text-white truncate';
        nm.textContent = visible ? tech.name : '??? Classified Discovery';
        const badge = document.createElement('span');
        badge.className = `dw-mono text-[9px] uppercase px-1.5 py-0.5 rounded border shrink-0 ${badgeClass}`;
        badge.textContent = badgeText;
        top.append(nm, badge);

        const sub = document.createElement('div');
        sub.className = 'text-[10px] text-slate-400 truncate';
        sub.textContent = visible
          ? `${tech.category} · ${tech.unlockSummary}`
          : tech.requiredDiscoveries?.length
            ? `Explore to reveal (${DISCOVERY_LABELS[tech.requiredDiscoveries[0]]})`
            : 'Unlock earlier prerequisites to reveal';

        card.append(top, sub);
        grid.appendChild(card);
      }

      sec.appendChild(grid);
      listCol.appendChild(sec);
    }

    // Detail Column
    const detailCol = document.createElement('div');
    detailCol.className = 'lg:col-span-4 rounded-xl border border-slate-700/80 bg-[#0d1118] p-3.5 space-y-3 lg:sticky lg:top-0';
    const selTech = RESEARCH_TECH_MAP.get(this.selectedTechId) ?? RESEARCH_TECH_DEFINITIONS[0];
    this.populateTechDetail(detailCol, selTech, minBtnH);

    split.append(listCol, detailCol);
    body.appendChild(split);
  }

  private populateTechDetail(col: HTMLElement, tech: ResearchTechDefinition, minBtnH: string): void {
    const research = this.app.world.research;
    const player = this.app.getActivePlayer();
    const unlimited = this.app.isUnlimitedResourcesEnabled();
    const visible = research.isTechVisible(tech, this.app.world) || unlimited;
    const check = research.inspectTech(tech.id, this.app.world, player?.inventory, unlimited);

    const head = document.createElement('div');
    head.className = 'space-y-1 border-b border-slate-800 pb-2';
    const k = document.createElement('div');
    k.className = 'dw-mono text-[10px] uppercase tracking-wider text-sky-400';
    k.textContent = `Tier ${tech.tier} ${RESEARCH_TIER_NAMES[tech.tier]} · ${tech.category}`;
    const title = document.createElement('h3');
    title.className = 'text-sm font-bold text-white';
    title.textContent = visible ? tech.name : 'Undiscovered Technology';
    head.append(k, title);
    col.appendChild(head);

    if (!visible) {
      const p = document.createElement('p');
      p.className = 'text-xs text-slate-400 leading-relaxed';
      p.textContent = tech.requiredDiscoveries?.length
        ? `This technology is hidden until you discover: ${tech.requiredDiscoveries.map((d) => DISCOVERY_LABELS[d]).join(', ')}. Use Scan mode (F) to explore deeper strata.`
        : 'Unlock prerequisite technologies to reveal full schematics and research requirements.';
      col.appendChild(p);
      return;
    }

    const desc = document.createElement('p');
    desc.className = 'text-xs text-slate-300 leading-relaxed';
    desc.textContent = tech.description;

    const fxBox = document.createElement('div');
    fxBox.className = 'rounded-lg border border-sky-500/30 bg-sky-950/20 p-2.5 text-[11px] text-sky-200 space-y-1';
    const fxLbl = document.createElement('div');
    fxLbl.className = 'text-[10px] uppercase tracking-wider font-semibold text-sky-400';
    fxLbl.textContent = 'Unlocks & Effects';
    const fxTxt = document.createElement('div');
    fxTxt.textContent = tech.unlockSummary;
    fxBox.append(fxLbl, fxTxt);

    const labRow = document.createElement('div');
    labRow.className = 'dw-mono text-[11px] text-slate-400';
    labRow.textContent = `Lab: ${LAB_TIER_LABELS[tech.requiresLabTier]} (T${tech.requiresLabTier}) · Time: ${tech.researchTimeSec}s${
      tech.powerDemandWatts > 0 ? ` · ${tech.powerDemandWatts}W` : ''
    }`;

    col.append(desc, fxBox, labRow);

    // Prerequisites
    if (tech.prerequisites.length > 0) {
      const pWrap = document.createElement('div');
      pWrap.className = 'space-y-1';
      const pLbl = document.createElement('div');
      pLbl.className = 'text-[10px] uppercase tracking-wider text-slate-400 font-semibold';
      pLbl.textContent = 'Prerequisites';
      const chips = document.createElement('div');
      chips.className = 'flex flex-wrap gap-1';
      for (const pid of tech.prerequisites) {
        const done = research.isUnlocked(pid);
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = `text-[10px] px-2 py-0.5 rounded border cursor-pointer ${
          done
            ? 'border-emerald-500/50 bg-emerald-950/40 text-emerald-300'
            : 'border-amber-500/50 bg-amber-950/30 text-amber-200'
        }`;
        btn.textContent = RESEARCH_TECH_MAP.get(pid)?.name ?? pid;
        btn.onclick = () => {
          this.selectedTechId = pid;
          this.render();
        };
        chips.appendChild(btn);
      }
      pWrap.append(pLbl, chips);
      col.appendChild(pWrap);
    }

    // Discovery Requirements
    if (tech.requiredDiscoveries && tech.requiredDiscoveries.length > 0) {
      const dWrap = document.createElement('div');
      dWrap.className = 'space-y-1';
      const dLbl = document.createElement('div');
      dLbl.className = 'text-[10px] uppercase tracking-wider text-purple-300 font-semibold';
      dLbl.textContent = 'Exploration Discovery Required';
      for (const dk of tech.requiredDiscoveries) {
        const met = !check.missingDiscoveries.includes(dk);
        const row = document.createElement('div');
        row.className = `text-[11px] dw-mono ${met ? 'text-emerald-300' : 'text-purple-200'}`;
        row.textContent = `${met ? '✓' : '○'} ${DISCOVERY_LABELS[dk]}`;
        dWrap.appendChild(row);
      }
      col.appendChild(dWrap);
    }

    // Costs
    if (tech.cost.length > 0 && !check.alreadyUnlocked) {
      const cWrap = document.createElement('div');
      cWrap.className = 'space-y-1';
      const cLbl = document.createElement('div');
      cLbl.className = 'text-[10px] uppercase tracking-wider text-slate-400 font-semibold';
      cLbl.textContent = 'Research Components (tap to inspect recipe)';
      for (const c of tech.cost) {
        const have = player?.inventory.countItem(c.itemId) ?? 0;
        const ok = unlimited || have >= c.quantity;
        const row = document.createElement('button');
        row.type = 'button';
        row.className =
          'w-full flex items-center justify-between gap-2 rounded border border-slate-800 hover:border-sky-400/60 bg-[#090c11] px-2.5 py-1.5 text-[11px] cursor-pointer';
        const nm = document.createElement('span');
        nm.className = 'text-slate-200 underline decoration-slate-600/60 underline-offset-2 truncate';
        nm.textContent = getItemDef(c.itemId).name;
        const q = document.createElement('span');
        q.className = `dw-mono font-semibold ${ok ? 'text-emerald-300' : 'text-rose-300'}`;
        q.textContent = unlimited ? `∞ / ${c.quantity}` : `${have} / ${c.quantity}`;
        row.append(nm, q);
        row.onclick = () => {
          this.app.audio.playUiClick();
          this.app.ui.openItemRecipeInspector(c.itemId);
        };
        cWrap.appendChild(row);
      }
      col.appendChild(cWrap);
    }

    if (check.needsLabTier !== null && !check.alreadyUnlocked) {
      const warn = document.createElement('div');
      warn.className = 'rounded border border-amber-500/40 bg-amber-950/30 p-2 text-[11px] text-amber-200';
      warn.textContent = `Requires ${LAB_TIER_LABELS[check.needsLabTier]} (T${check.needsLabTier}) placed to process.`;
      col.appendChild(warn);
    }

    // Action button
    const actionBtn = document.createElement('button');
    actionBtn.type = 'button';
    if (check.alreadyUnlocked) {
      actionBtn.disabled = true;
      actionBtn.className = `${minBtnH} w-full rounded-lg border border-emerald-500/40 bg-emerald-950/30 text-xs font-semibold text-emerald-300`;
      actionBtn.textContent = 'Researched & Online';
    } else if (check.alreadyQueued) {
      actionBtn.className = `${minBtnH} w-full rounded-lg border border-rose-500/50 bg-rose-950/50 text-xs font-semibold text-rose-200 cursor-pointer`;
      actionBtn.textContent = 'Cancel & Refund Materials';
      actionBtn.onclick = () => {
        research.cancelQueuedTech(tech.id, player?.inventory);
        this.app.notifyInventoryChanged();
        this.setFeedback(`Cancelled ${tech.name} and refunded materials.`, true);
        this.render();
      };
    } else {
      actionBtn.disabled = !check.canQueue;
      actionBtn.className = check.canQueue
        ? `${minBtnH} dw-btn-primary w-full rounded-lg text-xs font-bold cursor-pointer`
        : `${minBtnH} w-full rounded-lg border border-slate-800 bg-slate-900/70 text-xs font-medium text-slate-500 cursor-not-allowed`;
      actionBtn.textContent = check.canQueue
        ? unlimited
          ? 'Unlock Instantly (Dev Mode)'
          : 'Queue Research'
        : check.missingPrereqs.length > 0
          ? 'Prerequisites Required'
          : check.missingDiscoveries.length > 0
            ? 'Discovery Required'
            : 'Missing Components';
      actionBtn.onclick = () => {
        const res = research.enqueueTech(tech.id, this.app.world, player?.inventory, unlimited);
        if (res.ok) {
          this.app.audio.playUiClick();
          this.app.notifyInventoryChanged();
          this.setFeedback(
            res.instant ? `Unlocked ${tech.name}!` : `Queued ${tech.name} for research.`,
            true
          );
        } else {
          this.setFeedback(res.reason ?? 'Cannot queue tech.', false);
        }
        this.render();
      };
    }
    col.appendChild(actionBtn);
  }

  private renderQueueTab(body: HTMLElement, minBtnH: string): void {
    const research = this.app.world.research;
    const lab = research.getLabStatus(this.app.world);
    const player = this.app.getActivePlayer();

    // Lab Infrastructure Summary
    const labCard = document.createElement('div');
    labCard.className = 'rounded-xl border border-slate-800 bg-[#0d1118] p-3 flex flex-wrap items-center justify-between gap-2';
    const labMeta = document.createElement('div');
    labMeta.className = 'space-y-0.5';
    const lt = document.createElement('div');
    lt.className = 'text-xs font-semibold text-white';
    lt.textContent = `Active Infrastructure: ${lab.label} (Tier ${lab.maxTier}) · ${lab.speedMult.toFixed(2)}× Speed`;
    const ls = document.createElement('div');
    ls.className = 'dw-mono text-[11px] text-slate-400';
    ls.textContent = `Stations (T1): ${lab.stationCount} · Automated Labs (T2): ${lab.automatedLabCount} · Ancient Chambers (T3): ${lab.ancientChamberCount}`;
    labMeta.append(lt, ls);

    const buildLabBtn = document.createElement('button');
    buildLabBtn.type = 'button';
    buildLabBtn.className = `${minBtnH} dw-btn-primary rounded-lg px-3 py-1.5 text-xs font-semibold cursor-pointer`;
    buildLabBtn.textContent = 'Build Lab (B)';
    buildLabBtn.onclick = () => {
      this.close();
      this.app.ui.openBuildingModal();
    };
    labCard.append(labMeta, buildLabBtn);
    body.appendChild(labCard);

    // Queue list
    const qTitle = document.createElement('h3');
    qTitle.className = 'text-xs font-semibold uppercase tracking-wider text-slate-300';
    qTitle.textContent = 'Active Research Queue';
    body.appendChild(qTitle);

    const queue = research.getQueue();
    if (queue.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'rounded-lg border border-slate-800 bg-[#0d1118] p-4 text-xs text-slate-400 text-center';
      empty.textContent = 'Queue is empty. Select a ready technology in the Tech Tree tab to begin.';
      body.appendChild(empty);
    } else {
      const qList = document.createElement('div');
      qList.className = 'space-y-2';
      queue.forEach((entry, idx) => {
        const def = RESEARCH_TECH_MAP.get(entry.techId);
        if (!def) return;
        const pct = Math.min(100, Math.round((entry.progressSec / Math.max(1, entry.totalSec)) * 100));
        const etaSec = Math.max(0, (entry.totalSec - entry.progressSec) / Math.max(0.1, lab.speedMult));

        const row = document.createElement('div');
        row.className = `rounded-lg border p-3 space-y-2 ${
          idx === 0 ? 'border-sky-500/60 bg-sky-950/20' : 'border-slate-800 bg-[#0d1118]'
        }`;

        const top = document.createElement('div');
        top.className = 'flex flex-wrap items-center justify-between gap-2';
        const info = document.createElement('div');
        const nm = document.createElement('div');
        nm.className = 'text-xs font-semibold text-white';
        nm.textContent = `${idx === 0 ? '▶ ' : `#${idx + 1} `}${def.name}`;
        const meta = document.createElement('div');
        meta.className = 'dw-mono text-[10px] text-slate-400';
        meta.textContent = `${pct}% · ~${etaSec.toFixed(0)}s remaining · Lab T${def.requiresLabTier}`;
        info.append(nm, meta);

        const btns = document.createElement('div');
        btns.className = 'flex items-center gap-1.5';
        if (idx > 0) {
          const upBtn = document.createElement('button');
          upBtn.type = 'button';
          upBtn.className = `${minBtnH} dw-btn-secondary rounded px-2 py-1 text-[11px] font-semibold cursor-pointer`;
          upBtn.textContent = 'Move First';
          upBtn.onclick = () => {
            research.prioritizeQueuedTech(entry.techId);
            this.render();
          };
          btns.appendChild(upBtn);
        }
        const cancelBtn = document.createElement('button');
        cancelBtn.type = 'button';
        cancelBtn.className = `${minBtnH} rounded border border-rose-500/50 bg-rose-950/40 px-2.5 py-1 text-[11px] font-semibold text-rose-200 cursor-pointer`;
        cancelBtn.textContent = 'Cancel';
        cancelBtn.onclick = () => {
          research.cancelQueuedTech(entry.techId, player?.inventory);
          this.app.notifyInventoryChanged();
          this.render();
        };
        btns.appendChild(cancelBtn);
        top.append(info, btns);

        const bar = document.createElement('div');
        bar.className = 'w-full h-2 rounded-full bg-slate-800 overflow-hidden';
        const fill = document.createElement('div');
        fill.className = 'h-full bg-sky-400';
        fill.style.width = `${pct}%`;
        bar.appendChild(fill);

        row.append(top, bar);
        qList.appendChild(row);
      });
      body.appendChild(qList);
    }

    // History
    const hTitle = document.createElement('h3');
    hTitle.className = 'text-xs font-semibold uppercase tracking-wider text-slate-300 pt-2';
    hTitle.textContent = 'Research History';
    body.appendChild(hTitle);

    const history = research.getHistory();
    if (history.length === 0) {
      const e = document.createElement('div');
      e.className = 'text-xs text-slate-500';
      e.textContent = 'No completed research logged yet.';
      body.appendChild(e);
    } else {
      const hList = document.createElement('div');
      hList.className = 'space-y-1';
      for (const h of history.slice(0, 15)) {
        const def = RESEARCH_TECH_MAP.get(h.techId);
        if (!def) continue;
        const item = document.createElement('div');
        item.className = 'rounded border border-slate-800 bg-[#0a0e15] px-2.5 py-1.5 flex items-center justify-between gap-2 text-xs';
        const nm = document.createElement('span');
        nm.className = 'text-emerald-300 font-medium';
        nm.textContent = `✓ ${def.name}`;
        const t = document.createElement('span');
        t.className = 'dw-mono text-[10px] text-slate-400';
        t.textContent = `T${def.tier} · ${def.category}`;
        item.append(nm, t);
        hList.appendChild(item);
      }
      body.appendChild(hList);
    }
  }

  private renderAutomationTab(body: HTMLElement, minBtnH: string): void {
    const research = this.app.world.research;
    const autoTier = research.getModifiers().circuitAutomationTier;
    const unlimited = this.app.isUnlimitedResourcesEnabled();

    if (autoTier < 1 && !unlimited) {
      const locked = document.createElement('div');
      locked.className = 'rounded-xl border border-slate-700 bg-[#0d1118] p-5 text-center space-y-2';
      const t = document.createElement('div');
      t.className = 'text-sm font-semibold text-white';
      t.textContent = 'Circuit Logic Networks Locked';
      const p = document.createElement('p');
      p.className = 'text-xs text-slate-400 max-w-md mx-auto';
      p.textContent =
        'Research "Circuit Logic Networks" (Tier 3) to build no-code logic gates (AND/OR/NOT/XOR) connecting sensors, machines, sealed airlock doors, and emergency power relays.';
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `${minBtnH} dw-btn-primary rounded-lg px-4 py-2 text-xs font-semibold cursor-pointer`;
      btn.textContent = 'View in Tech Tree';
      btn.onclick = () => {
        this.activeTab = 'tree';
        this.selectedTechId = 'circuit_networks';
        this.render();
      };
      locked.append(t, p, btn);
      body.appendChild(locked);
      return;
    }

    const objects = this.app.world.placedObjects.getAllObjects();
    const sources = objects.filter(
      (o) =>
        o.buildingId === 'hazard_sensor' ||
        o.buildingId === 'circuit_relay' ||
        Boolean(this.app.world.machineManager.getMachine(o.id))
    );
    const targets = objects.filter(
      (o) =>
        o.buildingId === 'sealed_door' ||
        o.buildingId === 'emergency_relay' ||
        Boolean(this.app.world.machineManager.getMachine(o.id))
    );

    const builder = document.createElement('div');
    builder.className = 'rounded-xl border border-slate-700/80 bg-[#0d1118] p-3 space-y-2.5';
    const bTitle = document.createElement('div');
    bTitle.className = 'text-xs font-semibold text-sky-300';
    bTitle.textContent = `Create Circuit Rule (Automation Tier ${Math.max(autoTier, unlimited ? 2 : autoTier)})`;
    builder.appendChild(bTitle);

    if (sources.length === 0 || targets.length === 0) {
      const msg = document.createElement('div');
      msg.className = 'text-xs text-slate-400';
      msg.textContent = 'Place at least one sensor/machine and one target machine, sealed door, or emergency relay to link signals.';
      builder.appendChild(msg);
    } else {
      const row = document.createElement('div');
      row.className = 'grid grid-cols-1 sm:grid-cols-3 gap-2 text-[11px]';

      const selClass = 'w-full rounded border border-slate-700 bg-[#090c11] px-2 py-1.5 text-[11px] text-slate-200';
      const srcSel = document.createElement('select');
      srcSel.className = selClass;
      for (const s of sources) {
        const opt = document.createElement('option');
        opt.value = s.id;
        opt.textContent = `IF ${s.label} (${s.tx},${s.ty})`;
        srcSel.appendChild(opt);
      }

      const metricSel = document.createElement('select');
      metricSel.className = selClass;
      const metrics: Array<[CircuitRule['metric'], string]> = [
        ['gas_ppm', 'Gas PPM'],
        ['temp_c', 'Temp °C'],
        ['water_pct', 'Flood %'],
        ['creature_near', 'Creature (0/1)'],
        ['machine_output_count', 'Output Items'],
        ['machine_working', 'Working (0/1)'],
      ];
      for (const [v, l] of metrics) {
        const opt = document.createElement('option');
        opt.value = v;
        opt.textContent = l;
        metricSel.appendChild(opt);
      }

      const condRow = document.createElement('div');
      condRow.className = 'flex items-center gap-1';
      const opSel = document.createElement('select');
      opSel.className = 'rounded border border-slate-700 bg-[#090c11] px-2 py-1.5 text-[11px] text-slate-200';
      for (const op of ['>', '<', '='] as CircuitOperator[]) {
        const opt = document.createElement('option');
        opt.value = op;
        opt.textContent = op;
        opSel.appendChild(opt);
      }
      const threshIn = document.createElement('input');
      threshIn.type = 'number';
      threshIn.value = '200';
      threshIn.className = 'flex-1 rounded border border-slate-700 bg-[#090c11] px-2 py-1.5 dw-mono text-[11px] text-slate-200 min-w-0';
      condRow.append(opSel, threshIn);

      const gateSel = document.createElement('select');
      gateSel.className = selClass;
      for (const g of ['OR', 'AND', 'NOT', 'XOR'] as CircuitGateMode[]) {
        const opt = document.createElement('option');
        opt.value = g;
        opt.textContent = `Gate: ${g}`;
        gateSel.appendChild(opt);
      }

      const tgtSel = document.createElement('select');
      tgtSel.className = selClass;
      for (const t of targets) {
        const opt = document.createElement('option');
        opt.value = t.id;
        opt.textContent = `THEN ${t.label} (${t.tx},${t.ty})`;
        tgtSel.appendChild(opt);
      }

      const actSel = document.createElement('select');
      actSel.className = selClass;
      const acts: Array<[CircuitAction, string]> = [
        ['disable_machine', 'Pause Machine'],
        ['enable_machine', 'Start Machine'],
        ['seal_door', 'Seal Airlock Door'],
        ['open_door', 'Open Airlock Door'],
        ['trip_relay', 'Trip Power Relay'],
        ['arm_relay', 'Arm Power Relay'],
      ];
      for (const [v, l] of acts) {
        const opt = document.createElement('option');
        opt.value = v;
        opt.textContent = l;
        actSel.appendChild(opt);
      }

      row.append(srcSel, metricSel, condRow, gateSel, tgtSel, actSel);
      builder.appendChild(row);

      const addBtn = document.createElement('button');
      addBtn.type = 'button';
      addBtn.className = `${minBtnH} dw-btn-primary rounded-lg px-3.5 py-1.5 text-xs font-semibold cursor-pointer`;
      addBtn.textContent = 'Add Logic Rule';
      addBtn.onclick = () => {
        research.addCircuitRule({
          name: `${metricSel.value} ${opSel.value} ${threshIn.value}`,
          sourceObjectId: srcSel.value,
          targetObjectId: tgtSel.value,
          metric: metricSel.value as CircuitRule['metric'],
          operator: opSel.value as CircuitOperator,
          threshold: Number(threshIn.value) || 0,
          gateMode: gateSel.value as CircuitGateMode,
          action: actSel.value as CircuitAction,
        });
        this.app.audio.playUiClick();
        this.setFeedback('Added circuit logic rule.', true);
        this.render();
      };
      builder.appendChild(addBtn);
    }

    body.appendChild(builder);

    const rules = research.getCircuitRules();
    const list = document.createElement('div');
    list.className = 'space-y-1.5';
    for (const r of rules) {
      const card = document.createElement('div');
      card.className = `rounded-lg border p-2.5 flex flex-wrap items-center justify-between gap-2 text-xs ${
        r.lastResult && r.enabled
          ? 'border-emerald-500/60 bg-emerald-950/25'
          : 'border-slate-800 bg-[#0d1118]'
      }`;
      const info = document.createElement('div');
      const title = document.createElement('div');
      title.className = 'font-semibold text-white';
      title.textContent = `${r.lastResult ? '● ' : '○ '}[${r.gateMode}] ${r.metric} ${r.operator} ${r.threshold} → ${r.action.replace(/_/g, ' ')}`;
      const sub = document.createElement('div');
      sub.className = 'dw-mono text-[10px] text-slate-400';
      sub.textContent = r.enabled ? (r.lastResult ? 'Signal ACTIVE' : 'Signal Standby') : 'Rule Disabled';
      info.append(title, sub);

      const btns = document.createElement('div');
      btns.className = 'flex items-center gap-1.5';
      const tog = document.createElement('button');
      tog.type = 'button';
      tog.className = `${minBtnH} dw-btn-secondary rounded px-2.5 py-1 text-[11px] font-semibold cursor-pointer`;
      tog.textContent = r.enabled ? 'Disable' : 'Enable';
      tog.onclick = () => {
        research.toggleCircuitRule(r.id);
        this.render();
      };
      const del = document.createElement('button');
      del.type = 'button';
      del.className = `${minBtnH} rounded border border-rose-500/50 bg-rose-950/40 px-2.5 py-1 text-[11px] font-semibold text-rose-200 cursor-pointer`;
      del.textContent = 'Delete';
      del.onclick = () => {
        research.removeCircuitRule(r.id);
        this.render();
      };
      btns.append(tog, del);
      card.append(info, btns);
      list.appendChild(card);
    }
    body.appendChild(list);
  }

  private renderMilestonesTab(body: HTMLElement): void {
    const statuses = this.app.world.research.getMilestoneStatuses(this.app.world);
    const intro = document.createElement('div');
    intro.className = 'rounded-lg border border-slate-800 bg-[#0d1118] p-3 text-xs text-slate-300';
    intro.textContent =
      'Long-term milestones chart your transformation from an abandoned mining outpost to a deep subterranean industrial network. Achieving endgame milestones never forces the game to stop — keep expanding indefinitely.';
    body.appendChild(intro);

    const grid = document.createElement('div');
    grid.className = 'grid grid-cols-1 sm:grid-cols-2 gap-2.5';

    for (const ms of statuses) {
      const pct = Math.round(ms.progress * 100);
      const card = document.createElement('div');
      card.className = `rounded-xl border p-3 space-y-2 ${
        ms.achieved
          ? 'border-emerald-500/60 bg-emerald-950/20'
          : 'border-slate-800 bg-[#0d1118]'
      }`;

      const top = document.createElement('div');
      top.className = 'flex items-center justify-between gap-2';
      const title = document.createElement('div');
      title.className = 'text-xs font-bold text-white';
      title.textContent = ms.def.title;
      const badge = document.createElement('span');
      badge.className = `dw-mono text-[10px] uppercase px-1.5 py-0.5 rounded border ${
        ms.achieved
          ? 'border-emerald-500/60 text-emerald-300'
          : 'border-slate-700 text-slate-400'
      }`;
      badge.textContent = ms.achieved ? 'Achieved' : `${pct}%`;
      top.append(title, badge);

      const desc = document.createElement('p');
      desc.className = 'text-[11px] text-slate-400 leading-snug';
      desc.textContent = ms.def.description;

      const bar = document.createElement('div');
      bar.className = 'w-full h-2 rounded-full bg-slate-800 overflow-hidden';
      const fill = document.createElement('div');
      fill.className = ms.achieved ? 'h-full bg-emerald-400' : 'h-full bg-amber-400';
      fill.style.width = `${pct}%`;
      bar.appendChild(fill);

      const lbl = document.createElement('div');
      lbl.className = 'dw-mono text-[10px] text-slate-300';
      lbl.textContent = ms.progressLabel;

      card.append(top, desc, bar, lbl);
      grid.appendChild(card);
    }

    body.appendChild(grid);
  }
}
