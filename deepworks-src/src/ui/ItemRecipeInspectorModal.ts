import { CraftingEngine } from '../crafting/CraftingEngine';
import { lookupItemCraftingInfo } from '../crafting/RecipeLookup';
import { getItemDef } from '../data/registries/ItemRegistry';
import type { ItemRarity } from '../data/types/items';
import type { GameManager } from '../game/GameManager';
import { getItemIconDataUrl } from '../rendering/PixelItemIcons';

const RARITY_STYLES: Record<ItemRarity, { border: string; text: string; label: string }> = {
  common: { border: 'border-slate-700', text: 'text-slate-300', label: 'Common' },
  uncommon: { border: 'border-emerald-500/60', text: 'text-emerald-300', label: 'Uncommon' },
  rare: { border: 'border-sky-400/70', text: 'text-sky-300', label: 'Rare' },
  relic: { border: 'border-fuchsia-400/70', text: 'text-fuchsia-300', label: 'Relic' },
};

/**
 * Click-to-inspect overlay showing every way to craft, process, build, or mine
 * any item, plus downstream uses and recursive ingredient navigation with Back history.
 */
export class ItemRecipeInspectorModal {
  private readonly app: GameManager;
  private readonly container: HTMLElement;
  private backdrop: HTMLElement | null = null;
  private history: string[] = [];
  private feedbackText: string | null = null;
  private feedbackOk = true;

  constructor(app: GameManager, container: HTMLElement) {
    this.app = app;
    this.container = container;
  }

  isOpen(): boolean {
    return this.history.length > 0;
  }

  openItem(itemId: string, resetHistory = false): void {
    if (!itemId) return;
    this.feedbackText = null;
    const wasClosed = this.history.length === 0;
    if (resetHistory) {
      this.history = [itemId];
    } else if (this.history[this.history.length - 1] !== itemId) {
      this.history.push(itemId);
    }
    if (wasClosed) {
      this.app.events.emit('ui:modal-toggled', { open: true, modalId: 'item-inspector' });
    }
    this.render();
  }

  goBack(): void {
    if (this.history.length <= 1) {
      this.close();
      return;
    }
    this.history.pop();
    this.feedbackText = null;
    this.app.audio.playUiClick();
    this.render();
  }

  close(): void {
    if (this.history.length === 0 && !this.backdrop) return;
    this.history = [];
    this.feedbackText = null;
    this.backdrop?.remove();
    this.backdrop = null;
    if (!this.app.ui.isModalOpen()) {
      this.app.events.emit('ui:modal-toggled', { open: false, modalId: null });
    }
  }

  refresh(): void {
    if (!this.isOpen()) return;
    this.render();
  }

  private createItemChip(itemId: string, qtyLabel: string, ownedCount?: number): HTMLButtonElement {
    const def = getItemDef(itemId);
    const chip = document.createElement('button');
    chip.type = 'button';
    chip.className =
      'inline-flex items-center gap-1.5 rounded-md border border-slate-700/90 bg-[#0a0e14] hover:border-amber-400/80 hover:bg-slate-900 px-2 py-1 text-[11px] text-slate-200 cursor-pointer transition-colors min-h-[34px]';
    chip.title = `Inspect ${def.name}`;

    const img = document.createElement('img');
    img.src = getItemIconDataUrl(itemId);
    img.alt = def.name;
    img.className = 'w-4 h-4 shrink-0 [image-rendering:pixelated]';

    const nameSpan = document.createElement('span');
    nameSpan.className = 'font-medium whitespace-nowrap';
    nameSpan.textContent = def.name;

    const qtySpan = document.createElement('span');
    qtySpan.className = 'dw-mono text-[10px] text-amber-300 font-semibold whitespace-nowrap';
    qtySpan.textContent = qtyLabel;

    chip.append(img, nameSpan, qtySpan);

    if (typeof ownedCount === 'number') {
      const ownedSpan = document.createElement('span');
      ownedSpan.className = 'dw-mono text-[10px] text-slate-400 whitespace-nowrap';
      ownedSpan.textContent = `(have ${ownedCount})`;
      chip.appendChild(ownedSpan);
    }

    chip.onclick = () => {
      this.app.audio.playUiClick();
      this.openItem(itemId, false);
    };
    return chip;
  }

  private render(): void {
    this.backdrop?.remove();
    this.backdrop = null;
    if (this.history.length === 0) return;

    const itemId = this.history[this.history.length - 1];
    const info = lookupItemCraftingInfo(itemId);
    const player = this.app.getActivePlayer();
    const unlimited = this.app.isUnlimitedResourcesEnabled();
    const owned = player ? player.inventory.countItem(itemId) : 0;
    const rarity = RARITY_STYLES[info.item.rarity];
    const profile = this.app.ui.getLayoutProfile();
    const minBtnH = profile.minButtonHeightPx >= 44 ? 'min-h-[44px]' : 'min-h-[38px]';

    const backdrop = document.createElement('div');
    backdrop.className =
      'pointer-events-auto fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-[2px] p-3 sm:p-4 dw-safe-inset';
    backdrop.addEventListener('pointerdown', (e) => {
      e.stopPropagation();
      if (e.target === backdrop) {
        this.app.audio.playUiClick();
        this.close();
      }
    });
    backdrop.addEventListener('touchstart', (e) => e.stopPropagation(), { passive: true });

    const card = document.createElement('div');
    card.className =
      'dw-panel rounded-xl w-full max-w-2xl max-h-[88dvh] flex flex-col overflow-hidden text-slate-200 border border-slate-700/90 shadow-2xl';
    card.addEventListener('pointerdown', (e) => e.stopPropagation());

    // Header
    const header = document.createElement('div');
    header.className =
      'flex items-center justify-between gap-2 border-b border-slate-800 px-4 py-3 bg-[#0e131b] shrink-0';

    const leftHead = document.createElement('div');
    leftHead.className = 'flex items-center gap-2 min-w-0';

    if (this.history.length > 1) {
      const backBtn = document.createElement('button');
      backBtn.type = 'button';
      backBtn.className = `${minBtnH} dw-btn-secondary rounded-lg px-2.5 py-1 text-xs font-medium whitespace-nowrap cursor-pointer`;
      backBtn.textContent = '← Back';
      backBtn.onclick = () => this.goBack();
      leftHead.appendChild(backBtn);
    }

    const title = document.createElement('h2');
    title.className = 'dw-display text-base font-semibold text-white truncate';
    title.textContent = 'Item & Recipe Inspector';
    leftHead.appendChild(title);

    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = `${minBtnH} dw-btn-secondary rounded-lg px-3 py-1 text-xs font-semibold whitespace-nowrap cursor-pointer`;
    closeBtn.textContent = 'Close';
    closeBtn.onclick = () => {
      this.app.audio.playUiClick();
      this.close();
    };

    header.append(leftHead, closeBtn);

    // Body
    const body = document.createElement('div');
    body.className = 'flex-1 overflow-y-auto p-4 space-y-4';

    // Item Overview Card
    const overview = document.createElement('div');
    overview.className =
      'rounded-lg border border-slate-800 bg-[#0c1017] p-3.5 flex flex-wrap items-start justify-between gap-3';

    const ovLeft = document.createElement('div');
    ovLeft.className = 'flex items-start gap-3 min-w-0 flex-1';

    const icon = document.createElement('img');
    icon.src = getItemIconDataUrl(info.item.id);
    icon.alt = info.item.name;
    icon.className =
      'w-12 h-12 shrink-0 rounded-lg border border-slate-700 bg-[#090c11] p-1.5 [image-rendering:pixelated]';

    const ovText = document.createElement('div');
    ovText.className = 'min-w-0 space-y-1';

    const nameRow = document.createElement('div');
    nameRow.className = 'flex flex-wrap items-center gap-2';
    const nameEl = document.createElement('div');
    nameEl.className = 'text-base font-semibold text-white';
    nameEl.textContent = info.item.name;
    const rarEl = document.createElement('span');
    rarEl.className = `text-[11px] font-medium ${rarity.text}`;
    rarEl.textContent = `${rarity.label} · ${info.item.category.replace(/_/g, ' ')}`;
    nameRow.append(nameEl, rarEl);

    const descEl = document.createElement('p');
    descEl.className = 'text-xs text-slate-300 leading-relaxed';
    descEl.textContent = info.item.description;

    const metaRow = document.createElement('div');
    metaRow.className = 'dw-mono text-[11px] text-slate-400';
    metaRow.textContent = player
      ? `In Bag: ${owned} · Max Stack: ${info.item.maxStack}`
      : `Max Stack: ${info.item.maxStack}`;

    ovText.append(nameRow, descEl, metaRow);
    ovLeft.append(icon, ovText);
    overview.appendChild(ovLeft);

    if (unlimited && player) {
      const devBtn = document.createElement('button');
      devBtn.type = 'button';
      devBtn.className = `${minBtnH} rounded-lg border border-amber-400/70 bg-amber-500/20 hover:bg-amber-500/30 px-3 py-1.5 text-xs font-semibold text-amber-200 whitespace-nowrap cursor-pointer`;
      devBtn.textContent = 'Grant ×10 (Dev)';
      devBtn.onclick = () => {
        const res = this.app.grantTestItem(info.item.id, 10);
        this.feedbackText = res.message;
        this.feedbackOk = res.ok;
        this.app.audio.playUiConfirm();
        this.render();
      };
      overview.appendChild(devBtn);
    }

    body.appendChild(overview);

    if (this.feedbackText) {
      const fb = document.createElement('div');
      fb.className = `rounded-md border px-3 py-1.5 text-xs ${
        this.feedbackOk
          ? 'border-emerald-500/50 bg-emerald-950/60 text-emerald-200'
          : 'border-rose-500/50 bg-rose-950/60 text-rose-200'
      }`;
      fb.textContent = this.feedbackText;
      body.appendChild(fb);
    }

    const addSection = (heading: string, contentBuilder: (sec: HTMLElement) => void): void => {
      const sec = document.createElement('div');
      sec.className = 'space-y-2';
      const h = document.createElement('h3');
      h.className = 'text-xs font-semibold uppercase tracking-wider text-slate-400';
      h.textContent = heading;
      sec.appendChild(h);
      contentBuilder(sec);
      body.appendChild(sec);
    };

    // 1. Hand Crafting Recipes
    if (info.handRecipes.length > 0) {
      addSection('Hand Crafting Recipes', (sec) => {
        for (const recipe of info.handRecipes) {
          const box = document.createElement('div');
          box.className = 'rounded-lg border border-slate-800 bg-[#0c1017] p-3 space-y-2';

          const top = document.createElement('div');
          top.className = 'flex flex-wrap items-center justify-between gap-2';
          const lbl = document.createElement('div');
          lbl.className = 'text-xs font-semibold text-white';
          lbl.textContent = `${recipe.name} → ×${recipe.output.quantity}`;
          top.appendChild(lbl);

          if (player) {
            const evalRes = CraftingEngine.evaluateRecipe(recipe, player.inventory, {
              unlimitedResources: unlimited,
            });
            const craftBtns = document.createElement('div');
            craftBtns.className = 'flex items-center gap-1.5';

            const mkCraft = (text: string, qty: number, enabled: boolean, primary: boolean): HTMLButtonElement => {
              const b = document.createElement('button');
              b.type = 'button';
              b.disabled = !enabled;
              b.className = `rounded-md px-2.5 py-1 text-[11px] font-semibold cursor-pointer whitespace-nowrap min-h-[34px] disabled:opacity-40 disabled:cursor-not-allowed ${
                primary ? 'dw-btn-primary' : 'dw-btn-secondary'
              }`;
              b.textContent = text;
              b.onclick = () => {
                const res = CraftingEngine.craft(recipe.id, player.inventory, qty, {
                  unlimitedResources: unlimited,
                });
                this.feedbackText = res.ok
                  ? `Crafted ${res.craftedQuantity}× ${info.item.name}`
                  : res.reason ?? 'Cannot craft.';
                this.feedbackOk = res.ok;
                if (res.ok) {
                  this.app.audio.playUiConfirm();
                  this.app.notifyInventoryChanged();
                }
                this.render();
              };
              return b;
            };

            craftBtns.append(
              mkCraft('Craft ×1', 1, evalRes.craftable, true),
              mkCraft('Craft ×5', 5, evalRes.maxCraftable >= 5, false)
            );
            top.appendChild(craftBtns);
          }

          const chips = document.createElement('div');
          chips.className = 'flex flex-wrap items-center gap-1.5';
          for (const ing of recipe.ingredients) {
            const have = player ? player.inventory.countItem(ing.itemId) : undefined;
            chips.appendChild(this.createItemChip(ing.itemId, `×${ing.quantity}`, have));
          }

          box.append(top, chips);
          sec.appendChild(box);
        }
      });
    }

    // 2. Industrial Machine Recipes
    if (info.machineRecipes.length > 0) {
      addSection('Industrial Machine Production', (sec) => {
        for (const { recipe, machineName } of info.machineRecipes) {
          const box = document.createElement('div');
          box.className = 'rounded-lg border border-slate-800 bg-[#0c1017] p-3 space-y-2';

          const top = document.createElement('div');
          top.className = 'flex flex-wrap items-center justify-between gap-2';
          const lbl = document.createElement('div');
          lbl.className = 'text-xs font-semibold text-sky-200';
          lbl.textContent = `${machineName} · ${recipe.name}`;
          const timeLbl = document.createElement('span');
          timeLbl.className = 'dw-mono text-[11px] text-slate-400';
          timeLbl.textContent = `${recipe.processTimeSec.toFixed(1)}s cycle`;
          top.append(lbl, timeLbl);

          const flow = document.createElement('div');
          flow.className = 'flex flex-wrap items-center gap-1.5';
          for (const inp of recipe.inputs) {
            const have = player ? player.inventory.countItem(inp.itemId) : undefined;
            flow.appendChild(this.createItemChip(inp.itemId, `×${inp.quantity}`, have));
          }
          const arrow = document.createElement('span');
          arrow.className = 'text-xs text-slate-500 font-bold px-1';
          arrow.textContent = '→';
          flow.appendChild(arrow);
          for (const out of recipe.outputs) {
            flow.appendChild(this.createItemChip(out.itemId, `×${out.quantity}`));
          }

          box.append(top, flow);
          sec.appendChild(box);
        }
      });
    }

    // 3. Direct Construction Costs
    if (info.buildingDefs.length > 0) {
      addSection('Direct Construction Cost', (sec) => {
        for (const bDef of info.buildingDefs) {
          const box = document.createElement('div');
          box.className = 'rounded-lg border border-slate-800 bg-[#0c1017] p-3 space-y-2';
          const meta = document.createElement('div');
          meta.className = 'text-xs text-emerald-300 font-medium';
          meta.textContent = `Build menu (${bDef.rules.footprint.width}×${bDef.rules.footprint.height} tiles) · ${bDef.placementInstructions}`;
          const chips = document.createElement('div');
          chips.className = 'flex flex-wrap items-center gap-1.5';
          for (const req of bDef.cost) {
            const have = player ? player.inventory.countItem(req.itemId) : undefined;
            chips.appendChild(this.createItemChip(req.itemId, `×${req.quantity}`, have));
          }
          box.append(meta, chips);
          sec.appendChild(box);
        }
      });
    }

    // 4. Underground Mining / Pumping Sources
    if (info.rawSources.length > 0) {
      addSection('Natural Extraction Sources', (sec) => {
        for (const src of info.rawSources) {
          const row = document.createElement('div');
          row.className = 'rounded-lg border border-slate-800 bg-[#0c1017] px-3 py-2 text-xs';
          const t = document.createElement('div');
          t.className = 'font-semibold text-amber-200';
          t.textContent = src.label;
          const m = document.createElement('div');
          m.className = 'text-[11px] text-slate-400 mt-0.5';
          m.textContent = src.method;
          row.append(t, m);
          sec.appendChild(row);
        }
      });
    }

    if (
      info.handRecipes.length === 0 &&
      info.machineRecipes.length === 0 &&
      info.buildingDefs.length === 0 &&
      info.rawSources.length === 0
    ) {
      const empty = document.createElement('div');
      empty.className = 'rounded-lg border border-slate-800 bg-[#0c1017] p-3 text-xs text-slate-400';
      empty.textContent = 'No crafting recipes recorded yet. May be produced by future tiers or found underground.';
      body.appendChild(empty);
    }

    // 5. Downstream Uses
    if (info.usedIn.length > 0) {
      addSection('Used To Produce', (sec) => {
        const wrap = document.createElement('div');
        wrap.className = 'flex flex-wrap items-center gap-1.5';
        const seen = new Set<string>();
        for (const use of info.usedIn) {
          const key = `${use.outputItemId}:${use.sourceKind}`;
          if (seen.has(key)) continue;
          seen.add(key);
          wrap.appendChild(this.createItemChip(use.outputItemId, use.sourceKind));
        }
        sec.appendChild(wrap);
      });
    }

    card.append(header, body);
    backdrop.appendChild(card);
    this.container.appendChild(backdrop);
    this.backdrop = backdrop;
  }
}
