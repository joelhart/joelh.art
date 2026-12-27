import React from 'react';
import { getItemDef } from '../data/items';
import { HOTBAR_SIZE } from '../engine/GameSimulation';
import { HudSnapshot } from '../types/bridge';
import { ItemIcon } from './ItemIcon';

interface HudOverlayProps {
  snapshot: HudSnapshot;
  onSelectHotbar: (index: number) => void;
  onOpenInventory: () => void;
  onOpenMenu: () => void;
  onSaveNow: () => void;
  onToggleTouch: () => void;
}

export const HudOverlay: React.FC<HudOverlayProps> = ({
  snapshot,
  onSelectHotbar,
  onOpenInventory,
  onOpenMenu,
  onSaveNow,
  onToggleTouch,
}) => {
  const hpPct = Math.max(0, Math.min(100, (snapshot.hp / snapshot.maxHp) * 100));
  const activeSlot = snapshot.inventory[snapshot.selectedHotbarIndex];
  const activeDef = activeSlot ? getItemDef(activeSlot.itemId) : undefined;
  const depthText = snapshot.depthMeters > 2 ? `${snapshot.depthMeters}m deep` : 'Surface';

  return (
    <div className="pointer-events-none fixed inset-0 z-20 flex flex-col justify-between p-3 sm:p-4">
      {/* Top Bar */}
      <div className="flex items-start justify-between gap-3">
        {/* Top-left: Health + Clean Unboxed Location/Time Telemetry */}
        <div
          onTouchStart={(e) => e.stopPropagation()}
          onPointerDown={(e) => e.stopPropagation()}
          className="pointer-events-auto rounded-xl border border-slate-800/90 bg-[#0d1422]/88 backdrop-blur-sm px-3.5 py-2.5 space-y-1.5 min-w-[200px] sm:min-w-[240px]"
        >
          <div className="flex items-center justify-between gap-3 text-xs">
            <span className="font-semibold text-slate-200">Health</span>
            <span className="font-mono-num text-slate-200">
              {snapshot.hp} / {snapshot.maxHp}
            </span>
          </div>
          <div className="h-2 w-full rounded-sm bg-slate-900 overflow-hidden border border-slate-800">
            <div
              className="h-full transition-all duration-150"
              style={{
                width: `${hpPct}%`,
                backgroundColor: hpPct > 45 ? '#10b981' : hpPct > 22 ? '#f59e0b' : '#ef4444',
              }}
            />
          </div>
          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-slate-400">
            <span className="text-slate-200 font-medium">{snapshot.zoneLabel}</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono-num">{depthText}</span>
            <span aria-hidden="true">·</span>
            <span>
              Day {snapshot.dayCount} · {snapshot.timeLabel}
            </span>
          </div>
        </div>

        {/* Top-right: Functional Action Controls */}
        <div
          onTouchStart={(e) => e.stopPropagation()}
          onPointerDown={(e) => e.stopPropagation()}
          className="pointer-events-auto flex flex-wrap items-center justify-end gap-1.5 sm:gap-2"
        >
          <button
            type="button"
            onClick={onOpenInventory}
            className="min-h-[40px] px-3 py-1.5 rounded-lg border border-slate-700/90 bg-[#0d1422]/90 text-xs font-medium text-slate-100 hover:border-amber-400/70 hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Bag &amp; Craft [I]
          </button>
          <button
            type="button"
            onClick={onToggleTouch}
            className={`min-h-[40px] px-3 py-1.5 rounded-lg border text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              snapshot.touchEnabled
                ? 'border-sky-400/80 bg-sky-500/15 text-sky-200'
                : 'border-slate-700/90 bg-[#0d1422]/90 text-slate-300 hover:text-white'
            }`}
          >
            Touch Pad
          </button>
          <button
            type="button"
            onClick={onSaveNow}
            className="hidden sm:inline-flex items-center min-h-[40px] px-3 py-1.5 rounded-lg border border-slate-700/90 bg-[#0d1422]/90 text-xs font-medium text-slate-200 hover:border-slate-500 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {snapshot.saveStatus === 'saving'
              ? 'Saving…'
              : snapshot.saveStatus === 'saved'
                ? 'Saved'
                : 'Save'}
          </button>
          <button
            type="button"
            onClick={onOpenMenu}
            className="min-h-[40px] px-3 py-1.5 rounded-lg border border-slate-700/90 bg-[#0d1422]/90 text-xs font-medium text-slate-200 hover:border-slate-500 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Menu [Esc]
          </button>
        </div>
      </div>

      {/* Bottom Center: Selected Item Label + 9-Slot Hotbar */}
      <div className="flex flex-col items-center gap-1.5 pb-0.5">
        {snapshot.actionHint ? (
          <div className="text-xs font-medium text-amber-200 bg-amber-950/85 px-3 py-1 rounded-md border border-amber-500/60">
            {snapshot.actionHint}
          </div>
        ) : (
          <div className="text-xs text-slate-200 bg-[#0b101b]/75 px-2.5 py-0.5 rounded-md border border-slate-800/80">
            <span>{activeDef ? activeDef.name : 'Empty Hand'}</span>
            {activeDef?.placesTile !== undefined || activeDef?.placesWall !== undefined ? (
              <span className="text-slate-400">
                {snapshot.touchEnabled
                  ? ' · Tap air to place · Tap block to mine'
                  : ' · Click to place · Right-click to mine'}
              </span>
            ) : activeDef?.category === 'tool' ? (
              <span className="text-slate-400">
                {snapshot.touchEnabled ? ' · Tap or drag blocks to mine' : ' · Hold click to mine'}
              </span>
            ) : null}
          </div>
        )}

        <div
          onTouchStart={(e) => e.stopPropagation()}
          onPointerDown={(e) => e.stopPropagation()}
          className="pointer-events-auto flex items-center gap-1 sm:gap-1.5 p-1.5 rounded-xl border border-slate-800 bg-[#0d1422]/92 backdrop-blur-sm max-w-full overflow-x-auto"
        >
          {Array.from({ length: HOTBAR_SIZE }).map((_, idx) => {
            const slot = snapshot.inventory[idx];
            const selected = snapshot.selectedHotbarIndex === idx;
            return (
              <button
                key={idx}
                type="button"
                onClick={() => onSelectHotbar(idx)}
                className={`relative w-11 h-11 sm:w-12 sm:h-12 rounded-lg border flex items-center justify-center transition-colors shrink-0 cursor-pointer ${
                  selected
                    ? 'border-amber-400 bg-amber-500/15'
                    : 'border-slate-800 bg-slate-950/75 hover:border-slate-600'
                }`}
                title={slot ? getItemDef(slot.itemId)?.name : `Slot ${idx + 1}`}
              >
                <span className="absolute top-0.5 left-1 text-[9px] font-mono-num text-slate-500">
                  {idx + 1}
                </span>
                {slot && <ItemIcon itemId={slot.itemId} size={26} />}
                {slot && slot.count > 1 && (
                  <span className="absolute bottom-0.5 right-1 text-[10px] font-semibold font-mono-num text-slate-100 drop-shadow-[0_1px_1px_rgba(0,0,0,0.9)]">
                    {slot.count}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
};
