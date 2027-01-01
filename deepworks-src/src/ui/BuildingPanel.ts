import { PlacementController } from '../building/PlacementController';
import {
  BUILDING_CATEGORIES,
  getAllBuildingDefinitions,
  getBuildingDef,
} from '../data/registries/BuildingRegistry';
import { getItemDef } from '../data/registries/ItemRegistry';
import { getResearchTechDef } from '../data/registries/ResearchRegistry';
import type { LayoutProfileConfig } from '../data/registries/LayoutProfiles';
import type { BuildingCategory, BuildingDefinition } from '../data/types/building';
import type { GameManager } from '../game/GameManager';
import type { Player } from '../player/Player';
import { getItemIconDataUrl } from '../rendering/PixelItemIcons';

export class BuildingPanel {
  private readonly app: GameManager;
  private readonly container: HTMLElement;
  private readonly evaluator = new PlacementController();

  private backdrop: HTMLElement | null = null;
  private bodyEl: HTMLElement | null = null;
  private listColEl: HTMLElement | null = null;
  private pendingBodyScroll = 0;
  private pendingListScroll = 0;
  private open = false;
  private activeCategory: BuildingCategory | 'all' = 'all';
  private searchQuery = '';
  private onlyBuildable = false;
  private selectedBuildingId = 'timber_platform';

  constructor(app: GameManager, container: HTMLElement) {
    this.app = app;
    this.container = container;
  }

  isOpen(): boolean {
    return this.open;
  }

  openPanel(): void {
    this.open = true;
    this.pendingBodyScroll = 0;
    this.pendingListScroll = 0;
    this.app.events.emit('ui:modal-toggled', { open: true, modalId: 'building' });
    this.render(false);
  }

  close(): void {
    if (!this.open) return;
    this.open = false;
    this.backdrop?.remove();
    this.backdrop = null;
    this.bodyEl = null;
    this.listColEl = null;
    this.pendingBodyScroll = 0;
    this.pendingListScroll = 0;
    this.app.events.emit('ui:modal-toggled', { open: false, modalId: null });
  }

  refresh(): void {
    if (!this.open) return;
    const activeEl = document.activeElement;
    if (
      activeEl instanceof HTMLInputElement &&
      this.backdrop?.contains(activeEl) &&
      activeEl.dataset.role === 'build-search'
    ) {
      return;
    }
    this.render();
  }

  private getLayoutProfile(): LayoutProfileConfig {
    return this.app.ui.getLayoutProfile();
  }

  private render(preserveScroll = true): void {
    if (preserveScroll) {
      if (this.bodyEl) this.pendingBodyScroll = this.bodyEl.scrollTop;
      if (this.listColEl) this.pendingListScroll = this.listColEl.scrollTop;
    } else {
      this.pendingBodyScroll = 0;
      this.pendingListScroll = 0;
    }
    this.backdrop?.remove();
    this.backdrop = null;
    this.bodyEl = null;
    this.listColEl = null;
    if (!this.open) return;

    const player = this.app.getActivePlayer();
    if (!player) {
      this.close();
      return;
    }

    const profile = this.getLayoutProfile();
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
      'dw-panel rounded-xl w-full max-w-5xl max-h-[92dvh] flex flex-col overflow-hidden text-slate-200';
    modal.addEventListener('pointerdown', (e) => e.stopPropagation());

    // Header
    const header = document.createElement('div');
    header.className =
      'flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 px-3 sm:px-4 py-2.5 bg-[#0e131b] shrink-0';

    const titleWrap = document.createElement('div');
    titleWrap.className = 'flex items-center gap-3 min-w-0';
    const title = document.createElement('h2');
    title.className = 'text-sm sm:text-base font-semibold text-white whitespace-nowrap';
    title.textContent = 'Construction & Placement';
    const sub = document.createElement('span');
    sub.className = 'hidden sm:inline text-xs text-slate-400';
    sub.textContent = 'Place from Inventory Items or Raw Materials · Press R to Rotate';
    titleWrap.append(title, sub);

    const headBtns = document.createElement('div');
    headBtns.className = 'flex items-center gap-2';

    const dismantleBtn = document.createElement('button');
    dismantleBtn.type = 'button';
    dismantleBtn.className = `${minBtnH} rounded-lg border border-rose-500/60 bg-rose-950/50 hover:bg-rose-900/60 px-3 py-1.5 text-xs font-semibold text-rose-200 cursor-pointer whitespace-nowrap`;
    dismantleBtn.textContent = 'Dismantle Mode (X)';
    dismantleBtn.onclick = () => {
      this.close();
      this.app.toggleDismantleMode();
    };

    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = `${minBtnH} dw-btn-secondary rounded-lg px-3 py-1 text-xs font-semibold cursor-pointer`;
    closeBtn.textContent = 'Close';
    closeBtn.onclick = () => {
      this.app.audio.playUiClick();
      this.close();
    };

    headBtns.append(dismantleBtn, closeBtn);
    header.append(titleWrap, headBtns);

    // Body
    const body = document.createElement('div');
    body.className = 'flex-1 overflow-y-auto p-3 sm:p-4 space-y-3';

    const controls = document.createElement('div');
    controls.className = 'flex flex-wrap items-center justify-between gap-2';

    const catRow = document.createElement('div');
    catRow.className = 'flex flex-wrap items-center gap-1';
    for (const cat of BUILDING_CATEGORIES) {
      const active = this.activeCategory === cat.id;
      const b = document.createElement('button');
      b.type = 'button';
      b.className = `${minBtnH} rounded-md px-2.5 py-1 text-[11px] cursor-pointer whitespace-nowrap ${
        active
          ? 'border border-amber-400 bg-amber-500/20 text-amber-200 font-semibold'
          : 'dw-btn-secondary text-slate-300 font-medium'
      }`;
      b.textContent = cat.label;
      b.onclick = () => {
        this.activeCategory = cat.id;
        this.app.audio.playUiClick();
        this.render(false);
      };
      catRow.appendChild(b);
    }

    const filterRow = document.createElement('div');
    filterRow.className = 'flex flex-wrap items-center gap-1.5';

    const search = document.createElement('input');
    search.type = 'search';
    search.dataset.role = 'build-search';
    search.placeholder = 'Filter structures…';
    search.value = this.searchQuery;
    search.className =
      'rounded-md border border-slate-700 bg-[#090c11] px-2.5 py-1.5 text-xs text-slate-100 w-40 sm:w-48';

    const affordToggle = document.createElement('button');
    affordToggle.type = 'button';
    affordToggle.className = `${minBtnH} rounded-md px-2.5 py-1 text-[11px] cursor-pointer whitespace-nowrap ${
      this.onlyBuildable
        ? 'border border-emerald-400 bg-emerald-500/20 text-emerald-200 font-semibold'
        : 'dw-btn-secondary text-slate-300 font-medium'
    }`;
    affordToggle.textContent = this.onlyBuildable ? 'Ready Only' : 'Show: All';
    affordToggle.onclick = () => {
      this.onlyBuildable = !this.onlyBuildable;
      this.app.audio.playUiClick();
      this.render(false);
    };

    filterRow.append(search, affordToggle);
    controls.append(catRow, filterRow);
    body.appendChild(controls);

    const split = document.createElement('div');
    split.className = 'grid grid-cols-1 lg:grid-cols-12 gap-3 items-start';

    const listCol = document.createElement('div');
    listCol.className =
      'lg:col-span-7 rounded-lg border border-slate-800 bg-[#0d1118] p-2 max-h-[54dvh] overflow-y-auto grid grid-cols-1 sm:grid-cols-2 gap-1.5';
    this.listColEl = listCol;

    const detailCol = document.createElement('div');
    detailCol.className = 'lg:col-span-5 rounded-lg border border-slate-800 bg-[#0d1118] p-3.5 space-y-3';

    const footerHost = document.createElement('div');
    footerHost.className = 'shrink-0 sticky bottom-0 z-20';

    const updateCatalogView = (keepListScroll = true): void => {
      const prevScrollTop = keepListScroll
        ? listCol.isConnected
          ? listCol.scrollTop
          : this.pendingListScroll
        : 0;
      listCol.replaceChildren();
      detailCol.replaceChildren();
      footerHost.replaceChildren();

      const needle = this.searchQuery.trim().toLowerCase();
      const candidates = getAllBuildingDefinitions()
        .filter((def) => {
          if (this.activeCategory !== 'all' && def.category !== this.activeCategory) return false;
          if (needle) {
            return (
              def.name.toLowerCase().includes(needle) ||
              def.description.toLowerCase().includes(needle) ||
              def.category.toLowerCase().includes(needle)
            );
          }
          return true;
        })
        .map((def) => ({
          def,
          afford: this.evaluator.getAffordability(player, def.id, this.app.isUnlimitedResourcesEnabled()),
        }))
        .filter((entry) => (!this.onlyBuildable ? true : entry.afford.canAfford))
        .sort((a, b) => Number(b.afford.canAfford) - Number(a.afford.canAfford));

      if (!candidates.some((c) => c.def.id === this.selectedBuildingId) && candidates.length > 0) {
        this.selectedBuildingId = candidates[0].def.id;
      }

      if (candidates.length === 0) {
        const empty = document.createElement('div');
        empty.className = 'col-span-full p-4 text-center text-xs text-slate-400';
        empty.textContent = 'No structures match the active filter.';
        listCol.appendChild(empty);
      } else {
        for (const { def, afford } of candidates) {
          listCol.appendChild(this.buildCatalogCard(def, afford.canAfford, afford.itemCount));
        }
      }

      const selectedDef =
        getBuildingDef(this.selectedBuildingId) ?? candidates[0]?.def ?? null;
      if (selectedDef) {
        this.populateDetailColumn(detailCol, selectedDef, player, minBtnH);

        const selectedAfford = this.evaluator.getAffordability(
          player,
          selectedDef.id,
          this.app.isUnlimitedResourcesEnabled()
        );
        const stickyFooter = document.createElement('div');
        stickyFooter.className =
          'flex items-center justify-between gap-3 border-t border-slate-800 px-3 sm:px-4 py-2.5 bg-[#0a0e16] shadow-xl';

        const footLeft = document.createElement('div');
        footLeft.className = 'flex items-center gap-2.5 min-w-0';
        const footImg = document.createElement('img');
        footImg.src = getItemIconDataUrl(selectedDef.id);
        footImg.alt = selectedDef.name;
        footImg.className =
          'w-7 h-7 shrink-0 rounded border border-slate-700 bg-[#090c11] p-0.5 [image-rendering:pixelated]';
        const footInfo = document.createElement('div');
        footInfo.className = 'min-w-0';
        const footName = document.createElement('div');
        footName.className = 'text-xs font-semibold text-white truncate';
        footName.textContent = selectedDef.name;
        const footCost = document.createElement('div');
        footCost.className = 'text-[10px] text-slate-400 truncate';
        const reqTechId = this.app.world.research.getRequiredTechForBuilding(selectedDef.id);
        const isResearchLocked =
          Boolean(reqTechId) &&
          !this.app.world.research.isBuildingUnlocked(
            selectedDef.id,
            this.app.isUnlimitedResourcesEnabled()
          );
        const reqTechName = reqTechId ? (getResearchTechDef(reqTechId)?.name ?? reqTechId) : null;

        footCost.textContent = isResearchLocked
          ? `Requires tech: ${reqTechName}`
          : selectedAfford.canAfford
            ? selectedAfford.itemCount > 0
              ? `In Inventory (${selectedAfford.itemCount})`
              : 'Materials Ready'
            : 'Missing required items';
        footInfo.append(footName, footCost);
        footLeft.append(footImg, footInfo);

        const footPlaceBtn = document.createElement('button');
        footPlaceBtn.type = 'button';
        footPlaceBtn.dataset.role = 'modal-place-action';
        footPlaceBtn.className = `${minBtnH} rounded-lg px-4 py-2 text-xs font-bold cursor-pointer whitespace-nowrap shadow-md ${
          isResearchLocked
            ? 'border border-purple-500/60 bg-purple-950/60 text-purple-200 hover:bg-purple-900/60'
            : selectedAfford.canAfford
              ? 'dw-btn-primary'
              : 'border border-amber-500/40 bg-amber-500/20 text-amber-200 hover:bg-amber-500/30'
        }`;
        footPlaceBtn.textContent = isResearchLocked
          ? 'Open Tech Tree'
          : selectedAfford.canAfford
            ? `Place ${selectedDef.name}`
            : 'Preview Placement';
        footPlaceBtn.onclick = () => {
          if (isResearchLocked) {
            this.close();
            this.app.ui.openTechModal();
            return;
          }
          this.app.startBuildingPlacement(selectedDef.id, 'menu');
        };

        stickyFooter.append(footLeft, footPlaceBtn);
        footerHost.appendChild(stickyFooter);
      }

      if (keepListScroll) {
        this.pendingListScroll = prevScrollTop;
        listCol.scrollTop = prevScrollTop;
      } else {
        this.pendingListScroll = 0;
        listCol.scrollTop = 0;
      }
    };

    search.oninput = () => {
      this.searchQuery = search.value;
      updateCatalogView(false);
    };

    split.append(listCol, detailCol);
    body.appendChild(split);

    modal.append(header, body, footerHost);
    updateCatalogView(true);

    backdrop.appendChild(modal);
    this.container.appendChild(backdrop);
    this.backdrop = backdrop;
    this.bodyEl = body;
    if (this.pendingBodyScroll > 0) {
      body.scrollTop = this.pendingBodyScroll;
    }
    if (this.pendingListScroll > 0) {
      listCol.scrollTop = this.pendingListScroll;
    }
  }

  private buildCatalogCard(
    def: BuildingDefinition,
    canAfford: boolean,
    itemCount: number
  ): HTMLButtonElement {
    const isSel = def.id === this.selectedBuildingId;
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `w-full rounded-md border p-2 flex items-center justify-between gap-2 text-left cursor-pointer transition-colors ${
      isSel
        ? 'border-amber-400 bg-amber-500/15'
        : canAfford
          ? 'border-slate-700 bg-[#121722] hover:border-amber-400/60'
          : 'border-slate-800/80 bg-[#090c11] opacity-75 hover:opacity-100'
    }`;
    btn.onclick = () => {
      this.selectedBuildingId = def.id;
      this.app.audio.playUiClick();
      this.render();
    };

    const left = document.createElement('div');
    left.className = 'flex items-center gap-2.5 min-w-0';

    const icon = document.createElement('img');
    icon.src = getItemIconDataUrl(def.id);
    icon.alt = def.name;
    icon.className = 'w-7 h-7 shrink-0 [image-rendering:pixelated]';

    const meta = document.createElement('div');
    meta.className = 'min-w-0';
    const nameEl = document.createElement('div');
    nameEl.className = 'text-xs font-semibold text-white truncate';
    nameEl.textContent = def.name;

    const subEl = document.createElement('div');
    subEl.className = 'dw-mono text-[10px] text-slate-400 truncate';
    const fpText = `${def.rules.footprint.width}×${def.rules.footprint.height}`;
    subEl.textContent = `${fpText} · ${def.category}${def.rules.rotatable ? ' · Rot' : ''}`;

    meta.append(nameEl, subEl);
    left.append(icon, meta);

    const researchLocked = !this.app.world.research.isBuildingUnlocked(
      def.id,
      this.app.isUnlimitedResourcesEnabled()
    );
    const status = document.createElement('span');
    status.className = `dw-mono text-[10px] font-semibold px-1.5 py-0.5 rounded border whitespace-nowrap ${
      researchLocked
        ? 'border-purple-500/50 bg-purple-950/60 text-purple-200'
        : itemCount >= 1
          ? 'border-sky-500/50 bg-sky-950/60 text-sky-200'
          : canAfford
            ? 'border-emerald-500/50 bg-emerald-950/60 text-emerald-300'
            : 'border-slate-700 bg-slate-900 text-slate-400'
    }`;
    status.textContent = researchLocked
      ? 'Tech'
      : itemCount >= 1
        ? `Bag ×${itemCount}`
        : canAfford
          ? 'Ready'
          : 'Missing';

    btn.append(left, status);
    return btn;
  }

  private populateDetailColumn(
    detailCol: HTMLElement,
    def: BuildingDefinition,
    player: Player,
    minBtnH: string
  ): void {
    const afford = this.evaluator.getAffordability(player, def.id, this.app.isUnlimitedResourcesEnabled());
    const reqTechId = this.app.world.research.getRequiredTechForBuilding(def.id);
    const isResearchLocked =
      Boolean(reqTechId) &&
      !this.app.world.research.isBuildingUnlocked(def.id, this.app.isUnlimitedResourcesEnabled());
    const reqTechName = reqTechId ? (getResearchTechDef(reqTechId)?.name ?? reqTechId) : null;

    const head = document.createElement('div');
    head.className = 'flex items-center gap-3 border-b border-slate-800 pb-2.5';

    const icon = document.createElement('img');
    icon.src = getItemIconDataUrl(def.id);
    icon.alt = def.name;
    icon.className =
      'w-10 h-10 shrink-0 rounded border border-slate-700 bg-[#090c11] p-1 [image-rendering:pixelated]';

    const titles = document.createElement('div');
    titles.className = 'min-w-0';
    const titleEl = document.createElement('div');
    titleEl.className = 'text-sm font-semibold text-white';
    titleEl.textContent = def.name;
    const metaEl = document.createElement('div');
    metaEl.className = 'dw-mono text-[11px] text-slate-400';
    metaEl.textContent = `${def.rules.footprint.width}×${def.rules.footprint.height} tiles · ${def.category} · ${
      def.rules.rotatable ? 'Rotatable (R)' : 'Fixed orientation'
    }`;
    titles.append(titleEl, metaEl);
    head.append(icon, titles);

    const topActionRow = document.createElement('div');
    topActionRow.className = 'flex items-center gap-2 pt-1 pb-1';
    const topPlaceBtn = document.createElement('button');
    topPlaceBtn.type = 'button';
    topPlaceBtn.className = `${minBtnH} w-full rounded-lg px-3.5 py-2 text-xs font-bold cursor-pointer shadow ${
      isResearchLocked
        ? 'border border-purple-500/60 bg-purple-950/60 text-purple-200 hover:bg-purple-900/60'
        : afford.canAfford
          ? 'dw-btn-primary'
          : 'border border-amber-500/40 bg-amber-500/15 text-amber-200 hover:bg-amber-500/25'
    }`;
    topPlaceBtn.textContent = isResearchLocked
      ? `Locked — Research ${reqTechName} (Open Tech Tree)`
      : afford.canAfford
        ? `Place ${def.name}`
        : 'Preview Placement (Materials Missing)';
    topPlaceBtn.onclick = () => {
      if (isResearchLocked) {
        this.close();
        this.app.ui.openTechModal();
        return;
      }
      this.app.startBuildingPlacement(def.id, 'menu');
    };
    topActionRow.appendChild(topPlaceBtn);

    const desc = document.createElement('p');
    desc.className = 'text-xs text-slate-300 leading-relaxed';
    desc.textContent = def.description;

    const rulesBox = document.createElement('div');
    rulesBox.className =
      'rounded border border-slate-800 bg-[#090c11] px-2.5 py-2 text-[11px] text-sky-200/90 space-y-1';
    const rulesLbl = document.createElement('div');
    rulesLbl.className = 'text-[10px] font-semibold uppercase tracking-wider text-slate-400';
    rulesLbl.textContent = 'Placement Rules';
    const rulesTxt = document.createElement('div');
    rulesTxt.textContent = def.placementInstructions;
    rulesBox.append(rulesLbl, rulesTxt);

    const costBox = document.createElement('div');
    costBox.className = 'space-y-1.5';
    const costHdr = document.createElement('div');
    costHdr.className = 'flex items-center justify-between text-[11px]';
    const costLbl = document.createElement('span');
    costLbl.className = 'font-semibold uppercase tracking-wider text-slate-400';
    costLbl.textContent = 'Material Requirements';
    const bagCnt = document.createElement('span');
    bagCnt.className = 'dw-mono text-sky-300';
    bagCnt.textContent = afford.itemCount > 0 ? `Crafted in Bag: ×${afford.itemCount}` : '';
    costHdr.append(costLbl, bagCnt);
    costBox.appendChild(costHdr);

    for (const req of afford.requirements) {
      const satisfied = afford.method === 'unlimited' || req.available >= req.required;
      const rRow = document.createElement('button');
      rRow.type = 'button';
      rRow.title = `Click to inspect recipe for ${req.name}`;
      rRow.className =
        'w-full rounded border border-slate-800 hover:border-amber-400/70 bg-[#090c11] hover:bg-slate-900/90 px-2.5 py-1.5 flex items-center justify-between gap-2 text-xs text-left cursor-pointer transition-colors';
      const rLeft = document.createElement('div');
      rLeft.className = 'flex items-center gap-2 min-w-0';
      const rImg = document.createElement('img');
      rImg.src = getItemIconDataUrl(req.itemId);
      rImg.alt = req.name;
      rImg.className = 'w-5 h-5 [image-rendering:pixelated]';
      const rName = document.createElement('span');
      rName.className = satisfied ? 'text-slate-200 truncate underline decoration-slate-600/60 underline-offset-2' : 'text-rose-200 truncate underline decoration-rose-500/50 underline-offset-2';
      rName.textContent = req.name;
      rLeft.append(rImg, rName);

      const rQty = document.createElement('span');
      rQty.className = `dw-mono font-semibold ${satisfied ? 'text-emerald-300' : 'text-rose-400'}`;
      rQty.textContent =
        afford.method === 'unlimited' ? `∞ / ${req.required}` : `${req.available} / ${req.required}`;
      rRow.append(rLeft, rQty);
      rRow.onclick = () => {
        this.app.audio.playUiClick();
        this.app.ui.openItemRecipeInspector(req.itemId);
      };
      costBox.appendChild(rRow);
    }

    const recoveryNote = document.createElement('div');
    recoveryNote.className = 'text-[11px] text-slate-400';
    recoveryNote.textContent = `Dismantle returns: ${def.dismantleRecovery
      .map((r) => `${r.quantity}× ${getItemDef(r.itemId).name}`)
      .join(', ')}`;

    const actionRow = document.createElement('div');
    actionRow.className = 'flex flex-wrap items-center gap-2 pt-1';

    const placeBtn = document.createElement('button');
    placeBtn.type = 'button';
    placeBtn.className = `${minBtnH} w-full rounded-lg px-3.5 py-2 text-xs font-semibold cursor-pointer ${
      isResearchLocked
        ? 'border border-purple-500/60 bg-purple-950/60 text-purple-200 hover:bg-purple-900/60'
        : afford.canAfford
          ? 'dw-btn-primary'
          : 'border border-amber-500/40 bg-amber-500/15 text-amber-200 hover:bg-amber-500/25'
    }`;
    placeBtn.textContent = isResearchLocked
      ? `Open Tech Tree (${reqTechName})`
      : afford.canAfford
        ? `Place ${def.name}`
        : `Preview Placement (Materials Missing)`;
    placeBtn.onclick = () => {
      if (isResearchLocked) {
        this.close();
        this.app.ui.openTechModal();
        return;
      }
      this.app.startBuildingPlacement(def.id, 'menu');
    };

    actionRow.appendChild(placeBtn);
    detailCol.append(head, topActionRow, desc, rulesBox, costBox, recoveryNote, actionRow);
  }
}
