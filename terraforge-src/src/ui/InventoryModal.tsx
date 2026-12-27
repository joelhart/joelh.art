import React, { useMemo, useState } from 'react';
import { CRAFT_RECIPES, getItemDef } from '../data/items';
import { HOTBAR_SIZE, INVENTORY_SIZE } from '../engine/GameSimulation';
import { InventorySlot } from '../types/items';
import { ItemIcon } from './ItemIcon';

interface InventoryModalProps {
  inventory: (InventorySlot | null)[];
  selectedHotbarIndex: number;
  onSwapSlots: (a: number, b: number) => void;
  onSortBackpack: () => void;
  onCraft: (recipeId: string) => void;
  onClose: () => void;
}

export const InventoryModal: React.FC<InventoryModalProps> = ({
  inventory,
  selectedHotbarIndex,
  onSwapSlots,
  onSortBackpack,
  onCraft,
  onClose,
}) => {
  const [heldSlot, setHeldSlot] = useState<number | null>(null);
  const [searchQuery, setSearchQuery] = useState('');

  const itemTotals = useMemo(() => {
    const map = new Map<string, number>();
    for (const slot of inventory) {
      if (slot) {
        map.set(slot.itemId, (map.get(slot.itemId) ?? 0) + slot.count);
      }
    }
    return map;
  }, [inventory]);

  const filteredRecipes = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return CRAFT_RECIPES.filter((r) => {
      const def = getItemDef(r.outputItemId);
      if (!q) return true;
      return (def?.name ?? '').toLowerCase().includes(q) || r.id.toLowerCase().includes(q);
    });
  }, [searchQuery]);

  const handleSlotClick = (idx: number) => {
    if (heldSlot === null) {
      if (inventory[idx]) setHeldSlot(idx);
    } else {
      onSwapSlots(heldSlot, idx);
      setHeldSlot(null);
    }
  };

  const renderSlot = (idx: number, label?: string) => {
    const slot = inventory[idx];
    const def = slot ? getItemDef(slot.itemId) : undefined;
    const isHeld = heldSlot === idx;
    const isHotbarActive = idx < HOTBAR_SIZE && idx === selectedHotbarIndex;
    const matchesSearch =
      searchQuery.trim() !== '' &&
      def &&
      def.name.toLowerCase().includes(searchQuery.trim().toLowerCase());

    return (
      <button
        key={idx}
        type="button"
        onClick={() => handleSlotClick(idx)}
        className={`relative aspect-square rounded-lg border flex items-center justify-center transition-colors cursor-pointer ${
          isHeld
            ? 'border-sky-400 bg-sky-500/20'
            : matchesSearch
              ? 'border-emerald-400 bg-emerald-500/15'
              : isHotbarActive
                ? 'border-amber-400/80 bg-amber-500/10'
                : 'border-slate-800 bg-slate-950/80 hover:border-slate-600'
        }`}
        title={def ? `${def.name} — ${def.description}` : 'Empty slot'}
      >
        {label && (
          <span className="absolute top-0.5 left-1 text-[9px] font-mono-num text-slate-500">{label}</span>
        )}
        {slot && <ItemIcon itemId={slot.itemId} size={28} />}
        {slot && slot.count > 1 && (
          <span className="absolute bottom-0.5 right-1 text-[10px] font-semibold font-mono-num text-slate-100">
            {slot.count}
          </span>
        )}
      </button>
    );
  };

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-slate-950/70 backdrop-blur-sm p-3 sm:p-6">
      <div className="w-full max-w-4xl max-h-[90vh] flex flex-col rounded-xl border border-slate-700/90 bg-[#101827] shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 border-b border-slate-800">
          <div>
            <h2 className="font-display text-lg font-semibold text-white">Inventory &amp; Hand Crafting</h2>
            <p className="text-xs text-slate-400">
              {heldSlot !== null
                ? 'Select a destination slot to move or stack item.'
                : 'Click a slot to move/swap items · No weight limit'}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search items or recipes…"
              className="rounded-lg border border-slate-700 bg-slate-950/90 px-3 py-1.5 text-xs text-white focus:outline-none focus:border-amber-400 w-44 sm:w-56"
            />
            <button
              type="button"
              onClick={onSortBackpack}
              className="px-3 py-1.5 rounded-lg border border-slate-700 bg-slate-900 text-xs font-medium text-slate-200 hover:bg-slate-800 whitespace-nowrap shrink-0 cursor-pointer"
            >
              Sort Bag
            </button>
            <button
              type="button"
              onClick={onClose}
              className="px-3.5 py-1.5 rounded-lg bg-slate-800 text-xs font-semibold text-white hover:bg-slate-700 whitespace-nowrap shrink-0 cursor-pointer"
            >
              Close [Esc]
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 p-5 overflow-y-auto">
          {/* Slots */}
          <div className="lg:col-span-7 space-y-4">
            <div>
              <div className="text-xs font-medium text-slate-400 mb-2">Hotbar (Slots 1–9)</div>
              <div className="grid grid-cols-9 gap-1.5">
                {Array.from({ length: HOTBAR_SIZE }).map((_, i) => renderSlot(i, String(i + 1)))}
              </div>
            </div>
            <div>
              <div className="text-xs font-medium text-slate-400 mb-2">Backpack</div>
              <div className="grid grid-cols-9 gap-1.5">
                {Array.from({ length: INVENTORY_SIZE - HOTBAR_SIZE }).map((_, i) =>
                  renderSlot(HOTBAR_SIZE + i),
                )}
              </div>
            </div>
          </div>

          {/* Starter Crafting */}
          <div className="lg:col-span-5 flex flex-col border-t lg:border-t-0 lg:border-l border-slate-800 pt-4 lg:pt-0 lg:pl-5 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-slate-300">Starter Recipes</span>
              <span className="text-xs text-slate-500 font-mono-num">{filteredRecipes.length} shown</span>
            </div>

            <div className="space-y-2 max-h-[340px] overflow-y-auto pr-1">
              {filteredRecipes.map((recipe) => {
                const outDef = getItemDef(recipe.outputItemId);
                const craftable = recipe.ingredients.every(
                  (ing) => (itemTotals.get(ing.itemId) ?? 0) >= ing.count,
                );
                return (
                  <div
                    key={recipe.id}
                    className={`rounded-lg border p-2.5 flex items-center justify-between gap-3 ${
                      craftable
                        ? 'border-slate-700 bg-slate-900/90'
                        : 'border-slate-800/80 bg-slate-950/60 opacity-75'
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div className="w-9 h-9 rounded-md border border-slate-800 bg-slate-950 flex items-center justify-center shrink-0">
                        <ItemIcon itemId={recipe.outputItemId} size={24} />
                      </div>
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-white truncate">
                          {outDef?.name ?? recipe.outputItemId}
                          {recipe.outputCount > 1 ? ` ×${recipe.outputCount}` : ''}
                        </div>
                        <div className="text-[11px] text-slate-400 truncate">
                          {recipe.ingredients
                            .map((ing) => {
                              const have = itemTotals.get(ing.itemId) ?? 0;
                              const name = getItemDef(ing.itemId)?.name ?? ing.itemId;
                              return `${name} ${have}/${ing.count}`;
                            })
                            .join(' · ')}
                        </div>
                      </div>
                    </div>

                    <button
                      type="button"
                      disabled={!craftable}
                      onClick={() => onCraft(recipe.id)}
                      className={`px-3 py-1.5 rounded-md text-xs font-semibold whitespace-nowrap shrink-0 transition-colors ${
                        craftable
                          ? 'bg-amber-500 text-slate-950 hover:bg-amber-400 cursor-pointer'
                          : 'bg-slate-800 text-slate-500 cursor-not-allowed'
                      }`}
                    >
                      Craft
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
