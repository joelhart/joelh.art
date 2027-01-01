
import { CraftingEngine, type RecipeEvaluation } from '../crafting/CraftingEngine';
import { getItemDef } from '../data/registries/ItemRegistry';
import type { LayoutProfileConfig } from '../data/registries/LayoutProfiles';
import { CRAFTING_CATEGORIES, RECIPE_DEFINITIONS, type CraftingCategory } from '../data/registries/RecipeRegistry';
import type { EquipmentSlotId, ItemCategory, ItemRarity } from '../data/types/items';
import type { GameManager } from '../game/GameManager';
import {
  EQUIPMENT_SLOT_LABELS,
  EQUIPMENT_SLOT_ORDER,
} from '../inventory/EquipmentManager';
import type { InventoryContainer, ItemStack } from '../inventory/InventoryContainer';
import type { Player } from '../player/Player';
import { getItemIconDataUrl } from '../rendering/PixelItemIcons';

export type InventoryPanelTab = 'inventory' | 'crafting' | 'storage';

type SelectedSlotRef =
  | { source: 'player'; index: number }
  | { source: 'crate'; crateId: string; index: number }
  | { source: 'equip'; slotId: EquipmentSlotId };

type DragPayload = SelectedSlotRef;

const RARITY_STYLES: Record<ItemRarity, { border: string; text: string; label: string }> = {
  common: { border: 'border-slate-700', text: 'text-slate-300', label: 'Common' },
  uncommon: { border: 'border-emerald-500/60', text: 'text-emerald-300', label: 'Uncommon' },
  rare: { border: 'border-sky-400/70', text: 'text-sky-300', label: 'Rare' },
  relic: { border: 'border-fuchsia-400/70', text: 'text-fuchsia-300', label: 'Relic' },
};

const INVENTORY_FILTER_CATEGORIES: Array<{ id: ItemCategory | 'all'; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'raw_material', label: 'Raw' },
  { id: 'ore_mineral', label: 'Ores' },
  { id: 'processed_material', label: 'Refined' },
  { id: 'component', label: 'Parts' },
  { id: 'tool', label: 'Tools' },
  { id: 'armor', label: 'Armor' },
  { id: 'accessory', label: 'Gear' },
  { id: 'consumable', label: 'Usable' },
];

export class InventoryPanel {
  private readonly app: GameManager;
  private readonly container: HTMLElement;

  private backdrop: HTMLElement | null = null;
  private bodyEl: HTMLElement | null = null;
  private craftListEl: HTMLElement | null = null;
  private pendingBodyScroll = 0;
  private pendingCraftListScroll = 0;
  private open = false;
  private activeTab: InventoryPanelTab = 'inventory';
  private activeCrateId: string | null = null;

  private selectedRef: SelectedSlotRef | null = null;
  private moveModeActive = false;
  private bagSearch = '';
  private bagCategory: ItemCategory | 'all' = 'all';

  private craftCategory: CraftingCategory | 'all' = 'all';
  private craftSearch = '';
  private craftOnlyCraftable = false;
  private selectedRecipeId: string = RECIPE_DEFINITIONS[0]?.id ?? '';

  private feedbackText: string | null = null;
  private feedbackKind: 'ok' | 'error' = 'ok';
  private dragPayload: DragPayload | null = null;

  constructor(app: GameManager, container: HTMLElement) {
    this.app = app;
    this.container = container;
  }

  isOpen(): boolean {
    return this.open;
  }

  openPanel(tab: InventoryPanelTab = 'inventory', crateId?: string): void {
    this.open = true;
    this.activeTab = tab;
    this.activeCrateId = crateId ?? this.app.getNearbyStorageObject()?.id ?? null;
    this.moveModeActive = false;
    this.feedbackText = null;
    this.pendingBodyScroll = 0;
    this.pendingCraftListScroll = 0;
    this.app.events.emit('ui:modal-toggled', { open: true, modalId: 'inventory' });
    this.render(false);
  }

  close(): void {
    if (!this.open) return;
    this.open = false;
    this.moveModeActive = false;
    this.dragPayload = null;
    this.backdrop?.remove();
    this.backdrop = null;
    this.bodyEl = null;
    this.craftListEl = null;
    this.pendingBodyScroll = 0;
    this.pendingCraftListScroll = 0;
    this.app.events.emit('ui:modal-toggled', { open: false, modalId: null });
  }

  refresh(): void {
    if (!this.open) return;
    // Keep cursor & input focus stable if typing inside a search input
    const activeEl = document.activeElement;
    if (
      activeEl instanceof HTMLInputElement &&
      this.backdrop?.contains(activeEl) &&
      (activeEl.dataset.role === 'bag-search' || activeEl.dataset.role === 'craft-search')
    ) {
      return;
    }
    this.render();
  }

  private setFeedback(msg: string, kind: 'ok' | 'error'): void {
    this.feedbackText = msg;
    this.feedbackKind = kind;
  }

  private getLayoutProfile(): LayoutProfileConfig {
    return this.app.ui.getLayoutProfile();
  }

  private render(preserveScroll = true): void {
    if (preserveScroll) {
      if (this.bodyEl) this.pendingBodyScroll = this.bodyEl.scrollTop;
      if (this.craftListEl) this.pendingCraftListScroll = this.craftListEl.scrollTop;
    } else {
      this.pendingBodyScroll = 0;
      this.pendingCraftListScroll = 0;
    }
    this.backdrop?.remove();
    this.backdrop = null;
    this.bodyEl = null;
    this.craftListEl = null;
    if (!this.open) return;

    const player = this.app.getActivePlayer();
    if (!player) {
      this.close();
      return;
    }

    const nearbyCrate = this.app.getNearbyStorageObject();
    const openCrate =
      (this.activeCrateId ? this.app.world.placedObjects.getObjectById(this.activeCrateId) : null) ??
      nearbyCrate;
    if (openCrate && openCrate.container) {
      this.activeCrateId = openCrate.id;
    } else {
      this.activeCrateId = null;
    }

    const resolvedCrate = this.activeCrateId
      ? this.app.world.placedObjects.getObjectById(this.activeCrateId)
      : null;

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

    // Header Bar with Tabs
    const header = document.createElement('div');
    header.className =
      'flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 px-3 sm:px-4 py-2.5 bg-[#0e131b] shrink-0';

    const tabRow = document.createElement('div');
    tabRow.className = 'flex flex-wrap items-center gap-1.5';

    const makeTab = (id: InventoryPanelTab, label: string): HTMLButtonElement => {
      const active = this.activeTab === id;
      const b = document.createElement('button');
      b.type = 'button';
      b.className = `${minBtnH} rounded-lg px-3 py-1.5 text-xs font-semibold cursor-pointer whitespace-nowrap ${
        active
          ? 'border border-amber-400 bg-amber-500/20 text-amber-200'
          : 'dw-btn-secondary text-slate-300'
      }`;
      b.textContent = label;
      b.onclick = () => {
        this.app.audio.playUiClick();
        this.activeTab = id;
        this.moveModeActive = false;
        this.feedbackText = null;
        this.render(false);
      };
      return b;
    };

    tabRow.append(makeTab('inventory', `Inventory (${player.inventory.getUsedSlotCount()}/${player.inventory.getCapacity()})`),
      makeTab('crafting', 'Crafting'),
      makeTab('storage', resolvedCrate ? `${resolvedCrate.label}` : 'Storage')
    );

    const rightHead = document.createElement('div');
    rightHead.className = 'flex items-center gap-2';

    if (this.feedbackText) {
      const badge = document.createElement('span');
      badge.className = `rounded border px-2 py-1 text-[11px] font-medium ${
        this.feedbackKind === 'ok'
          ? 'border-emerald-500/50 bg-emerald-950/70 text-emerald-200'
          : 'border-rose-500/50 bg-rose-950/70 text-rose-200'
      }`;
      badge.textContent = this.feedbackText;
      rightHead.appendChild(badge);
    }

    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = `${minBtnH} dw-btn-secondary rounded-lg px-3 py-1 text-xs font-semibold cursor-pointer`;
    closeBtn.textContent = 'Close';
    closeBtn.onclick = () => {
      this.app.audio.playUiClick();
      this.close();
    };
    rightHead.appendChild(closeBtn);
    header.append(tabRow, rightHead);

    // Scrollable Body
    const body = document.createElement('div');
    body.className = 'flex-1 overflow-y-auto p-3 sm:p-4 space-y-3';

    if (this.activeTab === 'inventory') {
      this.buildInventoryAndGearView(body, player, resolvedCrate?.id ?? null, minBtnH);
    } else if (this.activeTab === 'crafting') {
      this.buildCraftingView(body, player, minBtnH);
    } else {
      this.buildStorageView(body, player, resolvedCrate?.id ?? null, minBtnH);
    }

    modal.append(header, body);
    backdrop.appendChild(modal);
    this.container.appendChild(backdrop);
    this.backdrop = backdrop;
    this.bodyEl = body;
    if (this.pendingBodyScroll > 0) {
      body.scrollTop = this.pendingBodyScroll;
    }
    const nextCraftList = backdrop.querySelector<HTMLElement>('[data-role="craft-list"]');
    if (nextCraftList && this.pendingCraftListScroll > 0) {
      nextCraftList.scrollTop = this.pendingCraftListScroll;
    }
  }

  private buildInventoryAndGearView(
    body: HTMLElement,
    player: Player,
    nearbyCrateId: string | null,
    minBtnH: string
  ): void {
    const layout = document.createElement('div');
    layout.className = 'grid grid-cols-1 lg:grid-cols-12 gap-3 items-start';

    // Left (4 cols): Equipment & Stats
    const leftCol = document.createElement('div');
    leftCol.className = 'lg:col-span-4 rounded-lg border border-slate-800 bg-[#0d1118] p-3 space-y-3';

    const equipHead = document.createElement('div');
    equipHead.className = 'flex items-center justify-between';
    const equipTitle = document.createElement('h3');
    equipTitle.className = 'text-xs font-semibold uppercase tracking-wider text-amber-400';
    equipTitle.textContent = 'Operations & Survey';
    equipHead.appendChild(equipTitle);
    leftCol.appendChild(equipHead);

    const exMods = this.app.world.getExplorationModifiers();
    const unlockedCount = this.app.world.getUnlockedUpgrades().size;
    const statsBox = document.createElement('div');
    statsBox.className = 'rounded border border-slate-800 bg-[#090c11] p-2.5 text-[11px] space-y-1.5 dw-mono';
    const statRows: Array<[string, string]> = [
      ['Excavation Tier', `Tier ${exMods.excavationTier + 1}`],
      ['Order Speed', `${Math.round(exMods.excavationSpeedMult * 100)}%`],
      ['Parallel Workers', `${exMods.maxParallelOrders}`],
      ['Scanner Radius', `${exMods.scanRadiusTiles} tiles`],
      ['Drill Bonus', `${Math.round(exMods.drillSpeedMult * 100)}%`],
      ['Tech Unlocked', `${unlockedCount} / 7`],
      ['Storage Slots', `${player.inventory.getCapacity()} Slots`],
    ];
    for (const [k, v] of statRows) {
      const r = document.createElement('div');
      r.className = 'flex items-center justify-between text-slate-300';
      const kl = document.createElement('span');
      kl.className = 'text-slate-400';
      kl.textContent = k;
      const vl = document.createElement('span');
      vl.className = 'text-amber-300 font-semibold';
      vl.textContent = v;
      r.append(kl, vl);
      statsBox.appendChild(r);
    }
    leftCol.appendChild(statsBox);

    const techBtn = document.createElement('button');
    techBtn.type = 'button';
    techBtn.className = `${minBtnH} dw-btn-primary w-full rounded-lg px-3 py-1.5 text-xs font-semibold cursor-pointer`;
    techBtn.textContent = 'Open Exploration Tech';
    techBtn.onclick = () => {
      this.app.audio.playUiClick();
      this.app.ui.openTechModal();
    };
    leftCol.appendChild(techBtn);

    const noteEl = document.createElement('p');
    noteEl.className = 'text-[10px] text-slate-500 leading-snug';
    noteEl.textContent =
      'Character armor & backpack gear slots are archived for operational management; existing items remain preserved in storage.';
    leftCol.appendChild(noteEl);

    // Right (8 cols): Search/Sort/Filter + Main Grid + Hotbar + Inspector
    const rightCol = document.createElement('div');
    rightCol.className = 'lg:col-span-8 space-y-3';

    rightCol.appendChild(this.buildBagToolbar(player, minBtnH));

    const gridsBox = document.createElement('div');
    gridsBox.className = 'rounded-lg border border-slate-800 bg-[#0d1118] p-3 space-y-3';

    const mainLabel = document.createElement('div');
    mainLabel.className = 'flex items-center justify-between text-[11px] text-slate-400';
    mainLabel.innerHTML = '';
    const lblLeft = document.createElement('span');
    lblLeft.textContent = `Backpack Grid (Slots 10–${player.inventory.getCapacity()})`;
    const lblRight = document.createElement('span');
    lblRight.textContent = this.moveModeActive
      ? 'TAP ANY TARGET SLOT TO MOVE / MERGE / SWAP'
      : 'Drag or Tap slots · Long-press / Right-click for quick equip/transfer';
    mainLabel.append(lblLeft, lblRight);

    const matchingSet = this.getBagFilterMatchSet(player.inventory);
    const mainGrid = this.buildSlotRangeGrid(
      player.inventory,
      9,
      player.inventory.getCapacity() - 1,
      { source: 'player' },
      matchingSet
    );

    const hotbarHdr = document.createElement('div');
    hotbarHdr.className = 'text-[11px] text-slate-400 pt-1 border-t border-slate-800';
    hotbarHdr.textContent = 'Hotbar (Keys 1–9 · Active Slot Highlighted)';

    const hotbarGrid = this.buildSlotRangeGrid(
      player.inventory,
      0,
      8,
      { source: 'player' },
      matchingSet,
      player.selectedHotbarIndex
    );

    gridsBox.append(mainLabel, mainGrid, hotbarHdr, hotbarGrid);
    rightCol.appendChild(gridsBox);

    rightCol.appendChild(this.buildSelectedInspector(player, nearbyCrateId, minBtnH));

    layout.append(leftCol, rightCol);
    body.appendChild(layout);
  }

  private buildStorageView(
    body: HTMLElement,
    player: Player,
    crateId: string | null,
    minBtnH: string
  ): void {
    const crate = crateId ? this.app.world.placedObjects.getObjectById(crateId) : null;
    if (!crate || !crate.container) {
      const emptyBox = document.createElement('div');
      emptyBox.className = 'rounded-lg border border-slate-800 bg-[#0d1118] p-5 text-center space-y-2.5';
      const title = document.createElement('div');
      title.className = 'text-sm font-semibold text-white';
      title.textContent = 'No Storage Crates Built Yet';
      const desc = document.createElement('p');
      desc.className = 'text-xs text-slate-400 max-w-md mx-auto';
      desc.textContent =
        'Craft and place a Storage Crate anywhere in a discovered sector, then tap it to transfer items directly.';
      const goCraft = document.createElement('button');
      goCraft.type = 'button';
      goCraft.className = `${minBtnH} dw-btn-primary rounded-lg px-4 py-1.5 text-xs font-semibold cursor-pointer`;
      goCraft.textContent = 'Open Crafting Tab';
      goCraft.onclick = () => {
        this.activeTab = 'crafting';
        this.render();
      };
      emptyBox.append(title, desc, goCraft);
      body.appendChild(emptyBox);
      return;
    }

    const crateContainer = crate.container;

    const cols = document.createElement('div');
    cols.className = 'grid grid-cols-1 lg:grid-cols-12 gap-3 items-start';

    // Crate panel
    const cratePanel = document.createElement('div');
    cratePanel.className = 'lg:col-span-5 rounded-lg border border-amber-500/40 bg-[#0d1118] p-3 space-y-2.5';

    const cHead = document.createElement('div');
    cHead.className = 'flex flex-wrap items-center justify-between gap-2';
    const cTitle = document.createElement('div');
    cTitle.className = 'text-xs font-semibold text-amber-200';
    cTitle.textContent = `${crate.label} (${crateContainer.getUsedSlotCount()}/${crateContainer.getCapacity()})`;

    const cBtns = document.createElement('div');
    cBtns.className = 'flex items-center gap-1.5';

    const sortCrateBtn = document.createElement('button');
    sortCrateBtn.type = 'button';
    sortCrateBtn.className = `${minBtnH} dw-btn-secondary rounded-md px-2.5 py-1 text-[11px] font-medium cursor-pointer`;
    sortCrateBtn.textContent = 'Sort Crate';
    sortCrateBtn.onclick = () => {
      crateContainer.sort(0);
      this.app.audio.playUiClick();
      this.app.notifyInventoryChanged();
      this.setFeedback(`Sorted ${crate.label}`, 'ok');
      this.render();
    };

    const pickCrateBtn = document.createElement('button');
    pickCrateBtn.type = 'button';
    pickCrateBtn.className = `${minBtnH} dw-btn-secondary rounded-md px-2.5 py-1 text-[11px] font-medium cursor-pointer`;
    pickCrateBtn.textContent = 'Pick Up';
    pickCrateBtn.onclick = () => {
      const res = this.app.dismantleWorldObject(crate.id);
      if (res.ok) {
        this.activeCrateId = null;
        this.setFeedback(`Dismantled empty ${crate.label}`, 'ok');
        this.activeTab = 'inventory';
      } else {
        this.setFeedback(res.message ?? 'Cannot pick up container', 'error');
      }
      this.render();
    };

    cBtns.append(sortCrateBtn, pickCrateBtn);
    cHead.append(cTitle, cBtns);

    const crateHint = document.createElement('p');
    crateHint.className = 'text-[11px] text-slate-400';
    crateHint.textContent = 'Drag, Right-Click, or Long-Press any slot to quick-transfer between Crate & Bag.';

    const crateGrid = this.buildSlotRangeGrid(
      crate.container,
      0,
      crate.container.getCapacity() - 1,
      { source: 'crate', crateId: crate.id },
      null
    );

    cratePanel.append(cHead, crateHint, crateGrid);

    // Player bag panel
    const bagPanel = document.createElement('div');
    bagPanel.className = 'lg:col-span-7 space-y-2.5';
    bagPanel.appendChild(this.buildBagToolbar(player, minBtnH));

    const bagBox = document.createElement('div');
    bagBox.className = 'rounded-lg border border-slate-800 bg-[#0d1118] p-3 space-y-2.5';
    const matchingSet = this.getBagFilterMatchSet(player.inventory);
    const mainGrid = this.buildSlotRangeGrid(
      player.inventory,
      9,
      player.inventory.getCapacity() - 1,
      { source: 'player' },
      matchingSet
    );
    const hotbarLbl = document.createElement('div');
    hotbarLbl.className = 'text-[11px] text-slate-400 border-t border-slate-800 pt-1.5';
    hotbarLbl.textContent = 'Hotbar (1–9)';
    const hotbarGrid = this.buildSlotRangeGrid(
      player.inventory,
      0,
      8,
      { source: 'player' },
      matchingSet,
      player.selectedHotbarIndex
    );

    bagBox.append(mainGrid, hotbarLbl, hotbarGrid);
    bagPanel.append(bagBox, this.buildSelectedInspector(player, crate.id, minBtnH));

    cols.append(cratePanel, bagPanel);
    body.appendChild(cols);
  }

  private buildCraftingView(body: HTMLElement, player: Player, minBtnH: string): void {
    const controls = document.createElement('div');
    controls.className = 'flex flex-wrap items-center justify-between gap-2';

    const catRow = document.createElement('div');
    catRow.className = 'flex flex-wrap items-center gap-1';
    for (const cat of CRAFTING_CATEGORIES) {
      const b = document.createElement('button');
      b.type = 'button';
      const active = this.craftCategory === cat.id;
      b.className = `${minBtnH} rounded-md px-2.5 py-1 text-[11px] font-medium cursor-pointer ${
        active
          ? 'border border-amber-400 bg-amber-500/20 text-amber-200 font-semibold'
          : 'dw-btn-secondary text-slate-300'
      }`;
      b.textContent = cat.label;
      b.onclick = () => {
        this.craftCategory = cat.id;
        this.app.audio.playUiClick();
        this.render();
      };
      catRow.appendChild(b);
    }

    const filterGroup = document.createElement('div');
    filterGroup.className = 'flex flex-wrap items-center gap-1.5';

    const searchInput = document.createElement('input');
    searchInput.type = 'search';
    searchInput.dataset.role = 'craft-search';
    searchInput.placeholder = 'Search recipes…';
    searchInput.value = this.craftSearch;
    searchInput.className =
      'rounded-md border border-slate-700 bg-[#090c11] px-2.5 py-1.5 text-xs text-slate-100 w-40 sm:w-48';

    const craftableToggle = document.createElement('button');
    craftableToggle.type = 'button';
    craftableToggle.className = `${minBtnH} rounded-md px-2.5 py-1 text-[11px] font-medium cursor-pointer ${
      this.craftOnlyCraftable
        ? 'border border-emerald-400 bg-emerald-500/20 text-emerald-200 font-semibold'
        : 'dw-btn-secondary text-slate-300'
    }`;
    craftableToggle.textContent = this.craftOnlyCraftable ? 'Craftable: Only' : 'Show: All';
    craftableToggle.onclick = () => {
      this.craftOnlyCraftable = !this.craftOnlyCraftable;
      this.app.audio.playUiClick();
      this.render();
    };

    filterGroup.append(searchInput, craftableToggle);
    controls.append(catRow, filterGroup);
    body.appendChild(controls);

    const split = document.createElement('div');
    split.className = 'grid grid-cols-1 lg:grid-cols-12 gap-3 items-start';

    // Left list
    const listCol = document.createElement('div');
    listCol.className =
      'lg:col-span-7 rounded-lg border border-slate-800 bg-[#0d1118] p-2 max-h-[54dvh] overflow-y-auto space-y-1';
    listCol.dataset.role = 'craft-list';
    this.craftListEl = listCol;

    // Right detail
    const detailCol = document.createElement('div');
    detailCol.className = 'lg:col-span-5 rounded-lg border border-slate-800 bg-[#0d1118] p-3.5 space-y-3';

    const updateCraftingResults = (keepListScroll = true): void => {
      const prevScrollTop = keepListScroll
        ? listCol.isConnected
          ? listCol.scrollTop
          : this.pendingCraftListScroll
        : 0;
      listCol.replaceChildren();
      detailCol.replaceChildren();

      // Evaluate all recipes
      const needle = this.craftSearch.trim().toLowerCase();
      const evaluated: RecipeEvaluation[] = RECIPE_DEFINITIONS.filter((r) => {
        if (this.craftCategory !== 'all' && r.category !== this.craftCategory) return false;
        if (needle) {
          const outDef = getItemDef(r.output.itemId);
          const matches =
            r.name.toLowerCase().includes(needle) ||
            outDef.name.toLowerCase().includes(needle) ||
            outDef.description.toLowerCase().includes(needle);
          if (!matches) return false;
        }
        return true;
      }).map((r) =>
        CraftingEngine.evaluateRecipe(r, player.inventory, {
          unlimitedResources: this.app.isUnlimitedResourcesEnabled(),
        })
      );

      const visibleEvals = (this.craftOnlyCraftable ? evaluated.filter((e) => e.craftable) : evaluated).sort(
        (a, b) => Number(b.craftable) - Number(a.craftable)
      );

      if (!visibleEvals.some((e) => e.recipe.id === this.selectedRecipeId) && visibleEvals.length > 0) {
        this.selectedRecipeId = visibleEvals[0].recipe.id;
      }

      if (visibleEvals.length === 0) {
        const empty = document.createElement('div');
        empty.className = 'p-4 text-center text-xs text-slate-400';
        empty.textContent = 'No matching recipes. Gather Copper, Iron, Coal, Timber, or switch filters.';
        listCol.appendChild(empty);
      } else {
        for (const ev of visibleEvals) {
          const outDef = getItemDef(ev.recipe.output.itemId);
          const isSel = ev.recipe.id === this.selectedRecipeId;
          const row = document.createElement('button');
          row.type = 'button';
          row.className = `w-full rounded-md border px-2.5 py-2 flex items-center justify-between gap-2 text-left cursor-pointer transition-colors ${
            isSel
              ? 'border-amber-400 bg-amber-500/15'
              : ev.craftable
                ? 'border-slate-700 bg-[#121722] hover:border-amber-400/60'
                : 'border-slate-800/80 bg-[#090c11] opacity-70 hover:opacity-95'
          }`;
          row.onclick = () => {
            this.selectedRecipeId = ev.recipe.id;
            this.app.audio.playUiClick();
            updateCraftingResults();
          };

          const left = document.createElement('div');
          left.className = 'flex items-center gap-2.5 min-w-0';
          const icon = document.createElement('img');
          icon.src = getItemIconDataUrl(outDef.id);
          icon.alt = outDef.name;
          icon.className = 'w-7 h-7 shrink-0 [image-rendering:pixelated]';

          const meta = document.createElement('div');
          meta.className = 'min-w-0';
          const nameEl = document.createElement('div');
          nameEl.className = 'text-xs font-semibold text-white truncate';
          nameEl.textContent = ev.recipe.name;
          const ingLine = document.createElement('div');
          ingLine.className = 'text-[10px] text-slate-400 truncate';
          ingLine.textContent = ev.ingredients
            .map((i) => `${i.itemName} ${i.available}/${i.required}`)
            .join(' · ');
          meta.append(nameEl, ingLine);
          left.append(icon, meta);

          const right = document.createElement('span');
          right.className = `dw-mono text-[10px] font-semibold px-1.5 py-0.5 rounded border whitespace-nowrap ${
            ev.craftable
              ? 'border-emerald-500/50 bg-emerald-950/60 text-emerald-300'
              : 'border-slate-700 bg-slate-900 text-slate-400'
          }`;
          right.textContent = ev.craftable ? `Ready ×${ev.maxCraftable}` : 'Locked';

          row.append(left, right);
          listCol.appendChild(row);
        }
      }

      const activeEval =
        visibleEvals.find((e) => e.recipe.id === this.selectedRecipeId) ?? evaluated[0] ?? null;

      if (!activeEval) {
        detailCol.textContent = 'Select a recipe to inspect ingredients.';
      } else {
        const outDef = getItemDef(activeEval.recipe.output.itemId);
        const rarity = RARITY_STYLES[outDef.rarity];

        const unlimited = this.app.isUnlimitedResourcesEnabled();
        const outHead = document.createElement('button');
        outHead.type = 'button';
        outHead.title = `Click to inspect all recipes & sources for ${outDef.name}`;
        outHead.className =
          'w-full flex items-center gap-3 border-b border-slate-800 pb-2.5 text-left cursor-pointer hover:opacity-90 transition-opacity';
        const icon = document.createElement('img');
        icon.src = getItemIconDataUrl(outDef.id);
        icon.alt = outDef.name;
        icon.className = 'w-10 h-10 shrink-0 rounded border border-slate-700 bg-[#090c11] p-1 [image-rendering:pixelated]';

        const titles = document.createElement('div');
        const titleEl = document.createElement('div');
        titleEl.className = 'text-sm font-semibold text-white underline decoration-slate-600/60 underline-offset-2';
        titleEl.textContent = `${outDef.name} ×${activeEval.recipe.output.quantity}`;
        const subEl = document.createElement('div');
        subEl.className = `text-[11px] ${rarity.text}`;
        subEl.textContent = `${rarity.label} · ${outDef.category.replace(/_/g, ' ')} · Tap to inspect chain`;
        titles.append(titleEl, subEl);
        outHead.append(icon, titles);
        outHead.onclick = () => {
          this.app.audio.playUiClick();
          this.app.ui.openItemRecipeInspector(outDef.id);
        };

        const desc = document.createElement('p');
        desc.className = 'text-xs text-slate-300 leading-relaxed';
        desc.textContent = outDef.description;

        const ingBox = document.createElement('div');
        ingBox.className = 'space-y-1.5';
        const ingHdr = document.createElement('div');
        ingHdr.className = 'text-[11px] font-semibold uppercase tracking-wider text-slate-400';
        ingHdr.textContent = 'Required Ingredients (Tap to Inspect)';
        ingBox.appendChild(ingHdr);

        for (const ing of activeEval.ingredients) {
          const iRow = document.createElement('button');
          iRow.type = 'button';
          iRow.title = `Click to inspect recipe for ${ing.itemName}`;
          iRow.className =
            'w-full rounded border border-slate-800 hover:border-amber-400/70 bg-[#090c11] hover:bg-slate-900/90 px-2.5 py-1.5 flex items-center justify-between gap-2 text-xs text-left cursor-pointer transition-colors';
          const iLeft = document.createElement('div');
          iLeft.className = 'flex items-center gap-2 min-w-0';
          const iImg = document.createElement('img');
          iImg.src = getItemIconDataUrl(ing.itemId);
          iImg.alt = ing.itemName;
          iImg.className = 'w-5 h-5 [image-rendering:pixelated]';
          const iName = document.createElement('span');
          iName.className = ing.satisfied
            ? 'text-slate-200 truncate underline decoration-slate-600/60 underline-offset-2'
            : 'text-rose-200 truncate underline decoration-rose-500/50 underline-offset-2';
          iName.textContent = ing.itemName;
          iLeft.append(iImg, iName);

          const iQty = document.createElement('span');
          iQty.className = `dw-mono font-semibold ${ing.satisfied ? 'text-emerald-300' : 'text-rose-400'}`;
          iQty.textContent = unlimited ? `∞ / ${ing.required}` : `${ing.available} / ${ing.required}`;
          iRow.append(iLeft, iQty);
          iRow.onclick = () => {
            this.app.audio.playUiClick();
            this.app.ui.openItemRecipeInspector(ing.itemId);
          };
          ingBox.appendChild(iRow);
        }

        if (activeEval.blockedReason) {
          const warn = document.createElement('div');
          warn.className =
            'rounded border border-rose-500/40 bg-rose-950/50 px-2.5 py-1.5 text-[11px] text-rose-200';
          warn.textContent = activeEval.blockedReason;
          detailCol.append(outHead, desc, ingBox, warn);
        } else {
          detailCol.append(outHead, desc, ingBox);
        }

        const craftRow = document.createElement('div');
        craftRow.className = 'flex flex-wrap items-center gap-2 pt-1';

        const makeCraftBtn = (label: string, batch: number, disabled: boolean, primary: boolean): HTMLButtonElement => {
          const b = document.createElement('button');
          b.type = 'button';
          b.disabled = disabled;
          b.className = `${minBtnH} rounded-lg px-3 py-1.5 text-xs font-semibold cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
            primary ? 'dw-btn-primary' : 'dw-btn-secondary'
          }`;
          b.textContent = label;
          b.onclick = () => {
            const res = CraftingEngine.craft(activeEval.recipe.id, player.inventory, batch, {
              unlimitedResources: this.app.isUnlimitedResourcesEnabled(),
            });
            if (res.ok) {
              this.app.audio.playUiConfirm();
              this.setFeedback(`Crafted ${res.craftedQuantity}× ${outDef.name}`, 'ok');
              this.app.notifyInventoryChanged();
            } else {
              this.setFeedback(res.reason ?? 'Cannot craft recipe.', 'error');
            }
            this.render();
          };
          return b;
        };

        craftRow.append(makeCraftBtn('Craft ×1', 1, !activeEval.craftable, true),
          makeCraftBtn('Craft ×5', 5, activeEval.maxCraftable < 5, false),
          makeCraftBtn(
            `Craft Max (${Math.max(1, activeEval.maxCraftable)})`,
            Math.max(1, activeEval.maxCraftable),
            !activeEval.craftable || activeEval.maxCraftable < 2,
            false
          )
        );
        detailCol.appendChild(craftRow);
      }

      if (keepListScroll) {
        this.pendingCraftListScroll = prevScrollTop;
        listCol.scrollTop = prevScrollTop;
      } else {
        this.pendingCraftListScroll = 0;
        listCol.scrollTop = 0;
      }
    };

    searchInput.oninput = () => {
      this.craftSearch = searchInput.value;
      updateCraftingResults(false);
    };

    updateCraftingResults(true);
    split.append(listCol, detailCol);
    body.appendChild(split);
  }

  private buildBagToolbar(player: Player, minBtnH: string): HTMLElement {
    const bar = document.createElement('div');
    bar.className = 'rounded-lg border border-slate-800 bg-[#0d1118] p-2.5 flex flex-wrap items-center justify-between gap-2';

    const left = document.createElement('div');
    left.className = 'flex flex-wrap items-center gap-1.5';

    const search = document.createElement('input');
    search.type = 'search';
    search.dataset.role = 'bag-search';
    search.placeholder = 'Search bag items…';
    search.value = this.bagSearch;
    search.className =
      'rounded-md border border-slate-700 bg-[#090c11] px-2.5 py-1 text-xs text-slate-100 w-36 sm:w-44';
    search.oninput = () => {
      this.bagSearch = search.value;
      this.updateBagFilterHighlights(player.inventory);
    };

    const catSelect = document.createElement('select');
    catSelect.ariaLabel = 'Filter item category';
    catSelect.className =
      'rounded-md border border-slate-700 bg-[#090c11] px-2 py-1 text-xs text-slate-200 cursor-pointer';
    for (const c of INVENTORY_FILTER_CATEGORIES) {
      const opt = document.createElement('option');
      opt.value = c.id;
      opt.textContent = c.label;
      if (this.bagCategory === c.id) opt.selected = true;
      catSelect.appendChild(opt);
    }
    catSelect.onchange = () => {
      this.bagCategory = catSelect.value as ItemCategory | 'all';
      this.render();
    };

    left.append(search, catSelect);

    const right = document.createElement('div');
    right.className = 'flex flex-wrap items-center gap-1.5';

    if (this.selectedRef && this.selectedRef.source !== 'equip') {
      const moveBtn = document.createElement('button');
      moveBtn.type = 'button';
      moveBtn.className = `${minBtnH} rounded-md px-2.5 py-1 text-[11px] font-semibold cursor-pointer ${
        this.moveModeActive
          ? 'border border-amber-400 bg-amber-500/25 text-amber-200'
          : 'dw-btn-secondary text-slate-200'
      }`;
      moveBtn.textContent = this.moveModeActive ? 'Cancel Move' : 'Move / Swap';
      moveBtn.onclick = () => {
        this.moveModeActive = !this.moveModeActive;
        this.app.audio.playUiClick();
        this.render();
      };
      right.appendChild(moveBtn);
    }

    const sortBtn = document.createElement('button');
    sortBtn.type = 'button';
    sortBtn.className = `${minBtnH} dw-btn-secondary rounded-md px-2.5 py-1 text-[11px] font-medium cursor-pointer`;
    sortBtn.textContent = 'Sort Bag';
    sortBtn.onclick = () => {
      player.inventory.sort(9);
      this.app.audio.playUiClick();
      this.setFeedback('Sorted main backpack (hotbar preserved)', 'ok');
      this.app.notifyInventoryChanged();
      this.render();
    };
    right.appendChild(sortBtn);

    bar.append(left, right);
    return bar;
  }

  private getBagFilterMatchSet(inventory: InventoryContainer): Set<number> | null {
    if (!this.bagSearch.trim() && this.bagCategory === 'all') return null;
    const matches = inventory.filterSlots(this.bagSearch, this.bagCategory);
    return new Set(matches.map((m) => m.slotIndex));
  }

  private updateBagFilterHighlights(inventory: InventoryContainer): void {
    const root = this.backdrop;
    if (!root) return;
    const matchSet = this.getBagFilterMatchSet(inventory);
    const buttons = root.querySelectorAll<HTMLButtonElement>('button[data-bag-slot]');
    buttons.forEach((btn) => {
      const idx = Number(btn.dataset.bagSlot);
      const hasStack = btn.dataset.hasStack === '1';
      const dimmed = matchSet !== null && hasStack && !matchSet.has(idx);
      btn.classList.toggle('opacity-30', dimmed);
    });
  }

  private buildSlotRangeGrid(
    container: InventoryContainer,
    startIndex: number,
    endIndex: number,
    owner: { source: 'player' } | { source: 'crate'; crateId: string },
    filterMatchSet: Set<number> | null,
    activeHotbarIndex?: number
  ): HTMLElement {
    const count = Math.max(0, endIndex - startIndex + 1);
    const colsClass = count <= 9 ? 'grid-cols-5 sm:grid-cols-9' : 'grid-cols-5 sm:grid-cols-9';
    const grid = document.createElement('div');
    grid.className = `grid ${colsClass} gap-1.5`;

    const player = this.app.getActivePlayer();

    for (let i = startIndex; i <= endIndex && i < container.getCapacity(); i++) {
      const stack = container.getSlot(i);
      const isSelected =
        this.selectedRef !== null &&
        this.selectedRef.source === owner.source &&
        (owner.source === 'player'
          ? (this.selectedRef as { source: 'player'; index: number }).index === i
          : (this.selectedRef as { source: 'crate'; crateId: string; index: number }).crateId === owner.crateId &&
            (this.selectedRef as { source: 'crate'; crateId: string; index: number }).index === i);

      const isActiveHotbar = typeof activeHotbarIndex === 'number' && i === activeHotbarIndex;
      const dimmedByFilter = filterMatchSet !== null && stack !== null && !filterMatchSet.has(i);

      const btn = document.createElement('button');
      btn.type = 'button';
      if (owner.source === 'player') {
        btn.dataset.bagSlot = String(i);
        btn.dataset.hasStack = stack ? '1' : '0';
      }
      const def = stack ? getItemDef(stack.itemId) : null;
      const rarityBorder = def ? RARITY_STYLES[def.rarity].border : 'border-slate-800';
      btn.className = `relative aspect-square min-h-[44px] rounded-md border flex flex-col items-center justify-center p-1 cursor-pointer select-none transition-colors ${
        isSelected
          ? 'border-amber-400 bg-amber-500/20 ring-1 ring-amber-400/60'
          : isActiveHotbar
            ? 'border-sky-400/80 bg-[#141d2b]'
            : `${rarityBorder} bg-[#090c11] hover:border-slate-500`
      } ${dimmedByFilter ? 'opacity-30' : ''}`;

      if (owner.source === 'player' && i < 9) {
        const keyNum = document.createElement('span');
        keyNum.className = 'absolute top-0.5 left-1 dw-mono text-[9px] text-slate-500 leading-none';
        keyNum.textContent = String(i + 1);
        btn.appendChild(keyNum);
      }

      if (stack && def) {
        const img = document.createElement('img');
        img.src = getItemIconDataUrl(stack.itemId);
        img.alt = def.name;
        img.className = 'w-6 h-6 sm:w-7 sm:h-7 pointer-events-none [image-rendering:pixelated]';
        btn.appendChild(img);

        if (stack.quantity > 1) {
          const qty = document.createElement('span');
          qty.className =
            'absolute bottom-0.5 right-1 dw-mono text-[10px] font-bold text-amber-200 leading-none drop-shadow-[0_1px_1px_rgba(0,0,0,0.95)]';
          qty.textContent = String(stack.quantity);
          btn.appendChild(qty);
        }
        btn.title = `${def.name} (${stack.quantity})`;
      }

      // Desktop drag and drop
      btn.draggable = Boolean(stack);
      btn.addEventListener('dragstart', (ev) => {
        if (!stack) {
          ev.preventDefault();
          return;
        }
        this.dragPayload =
          owner.source === 'player'
            ? { source: 'player', index: i }
            : { source: 'crate', crateId: owner.crateId, index: i };
        ev.dataTransfer?.setData('text/plain', stack.itemId);
      });
      btn.addEventListener('dragover', (ev) => {
        if (this.dragPayload) {
          ev.preventDefault();
        }
      });
      btn.addEventListener('drop', (ev) => {
        ev.preventDefault();
        if (!this.dragPayload || !player) return;
        const dest: SelectedSlotRef =
          owner.source === 'player'
            ? { source: 'player', index: i }
            : { source: 'crate', crateId: owner.crateId, index: i };
        this.performSlotTransfer(player, this.dragPayload, dest);
        this.dragPayload = null;
      });

      // Right-click contextual action (desktop)
      btn.addEventListener('contextmenu', (ev) => {
        ev.preventDefault();
        if (!stack || !player) return;
        const ref: SelectedSlotRef =
          owner.source === 'player'
            ? { source: 'player', index: i }
            : { source: 'crate', crateId: owner.crateId, index: i };
        if (ev.shiftKey && stack.quantity >= 2) {
          this.performSplitOnRef(player, ref);
        } else {
          this.performQuickActionOnRef(player, ref);
        }
      });

      // Long-press quick transfer/action for touch devices
      let longPressTimer: number | null = null;
      let longPressTriggered = false;
      btn.addEventListener('pointerdown', (e) => {
        if (e.pointerType !== 'touch') return;
        longPressTriggered = false;
        longPressTimer = window.setTimeout(() => {
          if (stack && player) {
            longPressTriggered = true;
            const ref: SelectedSlotRef =
              owner.source === 'player'
                ? { source: 'player', index: i }
                : { source: 'crate', crateId: owner.crateId, index: i };
            this.performQuickActionOnRef(player, ref);
          }
        }, 420);
      });
      const cancelLongPress = (): void => {
        if (longPressTimer !== null) {
          clearTimeout(longPressTimer);
          longPressTimer = null;
        }
      };
      btn.addEventListener('pointerup', cancelLongPress);
      btn.addEventListener('pointercancel', cancelLongPress);
      btn.addEventListener('pointermove', cancelLongPress);

      btn.onclick = () => {
        if (longPressTriggered) {
          longPressTriggered = false;
          return;
        }
        if (!player) return;
        const clickedRef: SelectedSlotRef =
          owner.source === 'player'
            ? { source: 'player', index: i }
            : { source: 'crate', crateId: owner.crateId, index: i };

        if (this.selectedRef && (this.moveModeActive || !stack)) {
          const moved = this.performSlotTransfer(player, this.selectedRef, clickedRef);
          if (moved) {
            this.moveModeActive = false;
            this.selectedRef = clickedRef;
            this.render();
            return;
          }
        }

        if (stack) {
          this.selectedRef = isSelected ? null : clickedRef;
          this.moveModeActive = false;
          this.app.audio.playUiClick();
          this.render();
        } else {
          this.selectedRef = null;
          this.moveModeActive = false;
          this.render();
        }
      };

      grid.appendChild(btn);
    }

    return grid;
  }

  private createEquipmentSlotTile(player: Player, slotId: EquipmentSlotId): HTMLElement {
    const equippedId = player.equipment.getEquippedItemId(slotId);
    const def = equippedId ? getItemDef(equippedId) : null;
    const isSelected =
      this.selectedRef?.source === 'equip' && this.selectedRef.slotId === slotId;

    const tile = document.createElement('button');
    tile.type = 'button';
    tile.className = `rounded-md border p-2 flex items-center gap-2 text-left min-h-[46px] cursor-pointer ${
      isSelected
        ? 'border-amber-400 bg-amber-500/20'
        : equippedId
          ? `${RARITY_STYLES[def!.rarity].border} bg-[#121722] hover:border-amber-400/60`
          : 'border-slate-800 bg-[#090c11] hover:border-slate-600'
    }`;

    const iconWrap = document.createElement('div');
    iconWrap.className =
      'w-7 h-7 rounded border border-slate-800 bg-[#0c1017] flex items-center justify-center shrink-0';
    if (equippedId && def) {
      const img = document.createElement('img');
      img.src = getItemIconDataUrl(equippedId);
      img.alt = def.name;
      img.className = 'w-6 h-6 [image-rendering:pixelated]';
      iconWrap.appendChild(img);
    } else {
      const dot = document.createElement('span');
      dot.className = 'dw-mono text-[10px] text-slate-600';
      dot.textContent = '+';
      iconWrap.appendChild(dot);
    }

    const txt = document.createElement('div');
    txt.className = 'min-w-0';
    const slotLbl = document.createElement('div');
    slotLbl.className = 'text-[10px] uppercase tracking-wider text-slate-400 truncate';
    slotLbl.textContent = EQUIPMENT_SLOT_LABELS[slotId];
    const itemLbl = document.createElement('div');
    itemLbl.className = equippedId ? 'text-[11px] font-semibold text-white truncate' : 'text-[11px] text-slate-600 truncate';
    itemLbl.textContent = def ? def.name : 'Empty';
    txt.append(slotLbl, itemLbl);

    tile.append(iconWrap, txt);

    tile.draggable = Boolean(equippedId);
    tile.addEventListener('dragstart', (ev) => {
      if (!equippedId) {
        ev.preventDefault();
        return;
      }
      this.dragPayload = { source: 'equip', slotId };
      ev.dataTransfer?.setData('text/plain', equippedId);
    });
    tile.addEventListener('dragover', (ev) => {
      if (this.dragPayload && this.dragPayload.source === 'player') {
        ev.preventDefault();
      }
    });
    tile.addEventListener('drop', (ev) => {
      ev.preventDefault();
      if (!this.dragPayload || this.dragPayload.source !== 'player') return;
      const res = player.equipment.equipFromInventory(player.inventory, this.dragPayload.index, slotId);
      if (res.ok) {
        this.app.audio.playUiConfirm();
        this.setFeedback(`Equipped ${EQUIPMENT_SLOT_LABELS[slotId]}`, 'ok');
        this.app.notifyInventoryChanged();
      } else {
        this.setFeedback(res.reason ?? 'Cannot equip in that slot.', 'error');
      }
      this.dragPayload = null;
      this.render();
    });

    tile.addEventListener('contextmenu', (ev) => {
      ev.preventDefault();
      if (!equippedId) return;
      const res = player.equipment.unequipToInventory(slotId, player.inventory);
      if (res.ok) {
        this.app.audio.playUiClick();
        this.setFeedback(`Unequipped ${def!.name}`, 'ok');
        this.app.notifyInventoryChanged();
      } else {
        this.setFeedback(res.reason ?? 'Cannot unequip.', 'error');
      }
      this.render();
    });

    tile.onclick = () => {
      // Allow clicking equipment slot when a compatible inventory item is selected!
      if (this.selectedRef?.source === 'player') {
        const srcStack = player.inventory.getSlot(this.selectedRef.index);
        if (srcStack && player.equipment.canEquipInSlot(srcStack.itemId, slotId)) {
          const res = player.equipment.equipFromInventory(player.inventory, this.selectedRef.index, slotId);
          if (res.ok) {
            this.selectedRef = { source: 'equip', slotId };
            this.moveModeActive = false;
            this.app.audio.playUiConfirm();
            this.setFeedback(`Equipped ${getItemDef(srcStack.itemId).name}`, 'ok');
            this.app.notifyInventoryChanged();
          } else {
            this.setFeedback(res.reason ?? 'Cannot equip here.', 'error');
          }
          this.render();
          return;
        }
      }

      if (equippedId) {
        this.selectedRef = isSelected ? null : { source: 'equip', slotId };
        this.moveModeActive = false;
        this.app.audio.playUiClick();
        this.render();
      }
    };

    return tile;
  }

  private buildSelectedInspector(player: Player, nearbyCrateId: string | null, minBtnH: string): HTMLElement {
    const box = document.createElement('div');
    box.className = 'rounded-lg border border-slate-800 bg-[#0d1118] p-3';

    const resolved = this.resolveSelectedStack(player);
    if (!resolved) {
      const hint = document.createElement('div');
      hint.className = 'text-xs text-slate-400';
      hint.textContent =
        'Select any item to inspect description, properties, split stacks, equip gear, consume rations, or drop items.';
      box.appendChild(hint);
      return box;
    }

    const { ref, stack } = resolved;
    const def = getItemDef(stack.itemId);
    const rarity = RARITY_STYLES[def.rarity];

    const top = document.createElement('div');
    top.className = 'flex flex-wrap items-start justify-between gap-3';

    const info = document.createElement('div');
    info.className = 'flex items-start gap-2.5 min-w-0 flex-1';

    const img = document.createElement('img');
    img.src = getItemIconDataUrl(def.id);
    img.alt = def.name;
    img.className = 'w-10 h-10 shrink-0 rounded border border-slate-700 bg-[#090c11] p-1 [image-rendering:pixelated]';

    const copy = document.createElement('div');
    copy.className = 'min-w-0 space-y-0.5';
    const nameRow = document.createElement('div');
    nameRow.className = 'flex flex-wrap items-center gap-2';
    const nameEl = document.createElement('span');
    nameEl.className = 'text-xs sm:text-sm font-semibold text-white';
    nameEl.textContent = `${def.name}`;
    const qtyBadge = document.createElement('span');
    qtyBadge.className = 'dw-mono text-[11px] text-amber-300 font-semibold';
    qtyBadge.textContent = `${stack.quantity}/${def.maxStack}`;
    const rarBadge = document.createElement('span');
    rarBadge.className = `text-[10px] border px-1.5 py-0.5 rounded ${rarity.border} ${rarity.text}`;
    rarBadge.textContent = `${rarity.label} · ${def.category.replace(/_/g, ' ')}`;
    nameRow.append(nameEl, qtyBadge, rarBadge);

    const descEl = document.createElement('p');
    descEl.className = 'text-[11px] text-slate-300 leading-snug';
    descEl.textContent = def.description;

    copy.append(nameRow, descEl);
    info.append(img, copy);

    // Actions row
    const actions = document.createElement('div');
    actions.className = 'flex flex-wrap items-center gap-1.5';

    const mkBtn = (label: string, onClick: () => void, primary = false): HTMLButtonElement => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = `${minBtnH} rounded-md px-2.5 py-1 text-[11px] font-semibold cursor-pointer ${
        primary ? 'dw-btn-primary' : 'dw-btn-secondary'
      }`;
      b.textContent = label;
      b.onclick = onClick;
      return b;
    };

    if (ref.source === 'player' && (def.consumable || def.placeable)) {
      actions.appendChild(
        mkBtn(
          def.placeable ? `Place ${def.name}` : 'Use Item',
          () => {
            const res = this.app.useSlotItem(ref.index);
            this.setFeedback(res.message ?? (res.ok ? 'Used' : 'Blocked'), res.ok ? 'ok' : 'error');
            if (res.ok && def.placeable) {
              this.close();
              return;
            }
            this.render();
          },
          true
        )
      );
    }

    if (ref.source === 'equip') {
      actions.appendChild(
        mkBtn('Unequip', () => {
          const res = player.equipment.unequipToInventory(ref.slotId, player.inventory);
          if (res.ok) {
            this.selectedRef = null;
            this.app.audio.playUiClick();
            this.setFeedback(`Unequipped ${def.name}`, 'ok');
            this.app.notifyInventoryChanged();
          } else {
            this.setFeedback(res.reason ?? 'Cannot unequip.', 'error');
          }
          this.render();
        })
      );
    }

    if (ref.source === 'player' && def.equippableSlot) {
      actions.appendChild(
        mkBtn(
          'Equip',
          () => {
            const res = player.equipment.equipFromInventory(player.inventory, ref.index);
            if (res.ok && res.slot) {
              this.selectedRef = { source: 'equip', slotId: res.slot };
              this.app.audio.playUiConfirm();
              this.setFeedback(`Equipped ${def.name}`, 'ok');
              this.app.notifyInventoryChanged();
            } else {
              this.setFeedback(res.reason ?? 'Cannot equip.', 'error');
            }
            this.render();
          },
          true
        )
      );
    }

    actions.appendChild(
      mkBtn('Inspect Craft', () => {
        this.app.audio.playUiClick();
        this.app.ui.openItemRecipeInspector(def.id);
      })
    );

    if (nearbyCrateId && this.app.world.placedObjects.getObjectById(nearbyCrateId)?.container) {
        const label = ref.source === 'player' ? 'To Storage' : 'To Bag';
        actions.appendChild(
          mkBtn(label, () => {
            this.performQuickActionOnRef(player, ref);
          })
        );
      } else if (ref.source === 'player') {
        const toHotbar = ref.index >= 9;
        actions.appendChild(
          mkBtn(toHotbar ? 'To Hotbar' : 'To Bag', () => {
            const moved = toHotbar
              ? player.inventory.quickTransfer(ref.index, player.inventory, 0, 8)
              : player.inventory.quickTransfer(ref.index, player.inventory, 9, player.inventory.getCapacity() - 1);
            if (moved > 0) {
              this.app.audio.playUiClick();
              this.setFeedback(`Transferred ${moved}× ${def.name}`, 'ok');
              this.app.notifyInventoryChanged();
            } else {
              this.setFeedback('Target area is full.', 'error');
            }
            this.render();
          })
        );
      }

      if (stack.quantity >= 2) {
        actions.appendChild(
          mkBtn('Split ½', () => {
            this.performSplitOnRef(player, ref);
          })
        );
      }

      if (ref.source === 'player') {
        actions.appendChild(
          mkBtn('Drop 1', () => {
            const res = this.app.dropSlotItem(ref.index, 1);
            if (res.ok) {
              if (!player.inventory.getSlot(ref.index)) this.selectedRef = null;
              this.setFeedback(`Dropped 1× ${def.name}`, 'ok');
            }
            this.render();
          })
        );
        if (stack.quantity > 1) {
          actions.appendChild(
            mkBtn('Drop Stack', () => {
              const res = this.app.dropSlotItem(ref.index, stack.quantity);
              if (res.ok) {
                this.selectedRef = null;
                this.setFeedback(`Dropped ${stack.quantity}× ${def.name}`, 'ok');
              }
              this.render();
            })
          );
        }
      }

    top.appendChild(info);
    top.appendChild(actions);
    box.appendChild(top);
    return box;
  }

  private resolveSelectedStack(player: Player): { ref: SelectedSlotRef; stack: ItemStack } | null {
    if (!this.selectedRef) return null;
    if (this.selectedRef.source === 'player') {
      const s = player.inventory.getSlot(this.selectedRef.index);
      return s ? { ref: this.selectedRef, stack: s } : null;
    }
    if (this.selectedRef.source === 'crate') {
      const crate = this.app.world.placedObjects.getObjectById(this.selectedRef.crateId);
      const s = crate?.container?.getSlot(this.selectedRef.index) ?? null;
      return s ? { ref: this.selectedRef, stack: s } : null;
    }
    const eqId = player.equipment.getEquippedItemId(this.selectedRef.slotId);
    return eqId ? { ref: this.selectedRef, stack: { itemId: eqId, quantity: 1 } } : null;
  }

  private performSlotTransfer(player: Player, from: SelectedSlotRef, to: SelectedSlotRef): boolean {
    if (from.source === 'equip') {
      if (to.source === 'player') {
        const res = player.equipment.unequipToInventory(from.slotId, player.inventory, to.index);
        if (res.ok) {
          this.app.audio.playUiClick();
          this.app.notifyInventoryChanged();
          return true;
        }
        this.setFeedback(res.reason ?? 'Cannot unequip there.', 'error');
        this.render();
        return false;
      }
      return false;
    }

    const fromContainer =
      from.source === 'player'
        ? player.inventory
        : this.app.world.placedObjects.getObjectById(from.crateId)?.container ?? null;
    if (!fromContainer) return false;

    if (to.source === 'equip') {
      if (from.source === 'player') {
        const res = player.equipment.equipFromInventory(player.inventory, from.index, to.slotId);
        if (res.ok) {
          this.app.audio.playUiConfirm();
          this.app.notifyInventoryChanged();
          return true;
        }
        this.setFeedback(res.reason ?? 'Cannot equip there.', 'error');
        this.render();
      }
      return false;
    }

    const toContainer =
      to.source === 'player'
        ? player.inventory
        : this.app.world.placedObjects.getObjectById(to.crateId)?.container ?? null;
    if (!toContainer) return false;

    const ok = fromContainer.transferSlots(from.index, toContainer, to.index);
    if (ok) {
      this.app.audio.playUiClick();
      this.app.notifyInventoryChanged();
      this.render();
    }
    return ok;
  }

  private performSplitOnRef(player: Player, ref: SelectedSlotRef): void {
    if (ref.source === 'equip') return;
    const container =
      ref.source === 'player'
        ? player.inventory
        : this.app.world.placedObjects.getObjectById(ref.crateId)?.container ?? null;
    if (!container) return;

    const dest = container.splitStack(ref.index, undefined, container, ref.source === 'player' ? 9 : 0);
    if (dest >= 0) {
      this.app.audio.playUiClick();
      this.setFeedback('Split stack in half', 'ok');
      this.app.notifyInventoryChanged();
    } else {
      this.setFeedback('No empty slot available to split stack.', 'error');
    }
    this.render();
  }

  private performQuickActionOnRef(player: Player, ref: SelectedSlotRef): void {
    if (ref.source === 'equip') return;

    // If a Storage Container is active in context, quick-transfer between bag and container!
    const activeCrate = this.activeCrateId
      ? this.app.world.placedObjects.getObjectById(this.activeCrateId)
      : this.app.getNearbyStorageObject();

    if (ref.source === 'crate' && activeCrate?.container) {
      const moved = activeCrate.container.quickTransfer(ref.index, player.inventory);
      if (moved > 0) {
        this.app.audio.playPickup();
        this.setFeedback(`Transferred ${moved} item(s) to bag`, 'ok');
        this.app.notifyInventoryChanged();
      } else {
        this.setFeedback('Player inventory is full.', 'error');
      }
      this.render();
      return;
    }

    if (ref.source === 'player' && activeCrate?.container && this.activeTab === 'storage') {
      const moved = player.inventory.quickTransfer(ref.index, activeCrate.container);
      if (moved > 0) {
        this.app.audio.playUiConfirm();
        this.setFeedback(`Stored ${moved} item(s) in ${activeCrate.label}`, 'ok');
        this.app.notifyInventoryChanged();
      } else {
        this.setFeedback(`${activeCrate.label} is full.`, 'error');
      }
      this.render();
      return;
    }

    if (ref.source === 'player') {
      const stack = player.inventory.getSlot(ref.index);
      if (!stack) return;
      const def = getItemDef(stack.itemId);
      if (def.equippableSlot) {
        const res = player.equipment.equipFromInventory(player.inventory, ref.index);
        if (res.ok && res.slot) {
          this.selectedRef = { source: 'equip', slotId: res.slot };
          this.app.audio.playUiConfirm();
          this.setFeedback(`Equipped ${def.name}`, 'ok');
          this.app.notifyInventoryChanged();
        } else {
          this.setFeedback(res.reason ?? 'Cannot equip.', 'error');
        }
        this.render();
        return;
      }
      if (def.consumable || def.placeable) {
        const res = this.app.useSlotItem(ref.index);
        this.setFeedback(res.message ?? (res.ok ? 'Used' : 'Blocked'), res.ok ? 'ok' : 'error');
        if (res.ok && def.placeable) {
          this.close();
          return;
        }
        this.render();
        return;
      }

      // Otherwise quick move hotbar <-> bag
      const toHotbar = ref.index >= 9;
      const moved = toHotbar
        ? player.inventory.quickTransfer(ref.index, player.inventory, 0, 8)
        : player.inventory.quickTransfer(ref.index, player.inventory, 9, player.inventory.getCapacity() - 1);
      if (moved > 0) {
        this.app.audio.playUiClick();
        this.setFeedback(`Moved ${moved}× ${def.name}`, 'ok');
        this.app.notifyInventoryChanged();
      }
      this.render();
    }
  }
}
