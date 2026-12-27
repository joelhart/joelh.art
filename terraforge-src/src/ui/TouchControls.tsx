import React from 'react';
import { GameBridge } from '../bridge/GameBridge';
import { TouchActionMode } from '../types/bridge';

interface TouchControlsProps {
  bridge: GameBridge;
  touchMode: TouchActionMode;
  zoom: number;
}

export const TouchControls: React.FC<TouchControlsProps> = ({ bridge, touchMode, zoom }) => {
  const modeOptions: { key: TouchActionMode; label: string }[] = [
    { key: 'auto', label: 'Smart' },
    { key: 'mine', label: 'Mine' },
    { key: 'place', label: 'Place' },
  ];

  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-[74px] sm:bottom-[82px] z-20 flex items-end justify-between px-3 sm:px-6">
      {/* Bottom-Left: Left / Down / Right Movement Pad */}
      <div
        onTouchStart={(e) => e.stopPropagation()}
        onPointerDown={(e) => e.stopPropagation()}
        className="pointer-events-auto flex items-center gap-1.5 touch-none select-none"
      >
        <button
          type="button"
          onPointerDown={() => bridge.setVirtualDirectional({ left: true })}
          onPointerUp={() => bridge.setVirtualDirectional({ left: false })}
          onPointerLeave={() => bridge.setVirtualDirectional({ left: false })}
          onPointerCancel={() => bridge.setVirtualDirectional({ left: false })}
          className="w-12 h-12 rounded-xl border border-slate-700/90 bg-[#0d1422]/85 text-slate-100 active:bg-amber-500/30 font-semibold text-base flex items-center justify-center"
          aria-label="Move Left"
        >
          ◀
        </button>
        <button
          type="button"
          onPointerDown={() => bridge.setVirtualDirectional({ down: true })}
          onPointerUp={() => bridge.setVirtualDirectional({ down: false })}
          onPointerLeave={() => bridge.setVirtualDirectional({ down: false })}
          onPointerCancel={() => bridge.setVirtualDirectional({ down: false })}
          className="w-11 h-12 rounded-xl border border-slate-700/90 bg-[#0d1422]/85 text-slate-300 active:bg-sky-500/30 font-semibold text-sm flex items-center justify-center"
          aria-label="Drop Down"
        >
          ▼
        </button>
        <button
          type="button"
          onPointerDown={() => bridge.setVirtualDirectional({ right: true })}
          onPointerUp={() => bridge.setVirtualDirectional({ right: false })}
          onPointerLeave={() => bridge.setVirtualDirectional({ right: false })}
          onPointerCancel={() => bridge.setVirtualDirectional({ right: false })}
          className="w-12 h-12 rounded-xl border border-slate-700/90 bg-[#0d1422]/85 text-slate-100 active:bg-amber-500/30 font-semibold text-base flex items-center justify-center"
          aria-label="Move Right"
        >
          ▶
        </button>
      </div>

      {/* Bottom-Right: Tap Mode + Zoom + Jump */}
      <div
        onTouchStart={(e) => e.stopPropagation()}
        onPointerDown={(e) => e.stopPropagation()}
        className="pointer-events-auto flex flex-col items-end gap-2 touch-none select-none"
      >
        <div className="flex items-center gap-1 p-1 rounded-lg border border-slate-800 bg-[#0d1422]/88">
          {modeOptions.map((opt) => (
            <button
              key={opt.key}
              type="button"
              onClick={() => bridge.setTouchActionMode(opt.key)}
              className={`px-2.5 py-1 rounded-md text-[11px] font-medium whitespace-nowrap transition-colors ${
                touchMode === opt.key
                  ? 'bg-amber-500 text-slate-950'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2">
          <div className="flex items-center rounded-lg border border-slate-700/90 bg-[#0d1422]/85 overflow-hidden">
            <button
              type="button"
              onClick={() => bridge.adjustZoom(-0.25)}
              className="w-9 h-10 text-slate-200 hover:bg-slate-800 text-sm font-bold"
              aria-label="Zoom Out"
            >
              −
            </button>
            <span className="px-1.5 text-[11px] font-mono-num text-slate-400">
              {zoom.toFixed(1)}×
            </span>
            <button
              type="button"
              onClick={() => bridge.adjustZoom(0.25)}
              className="w-9 h-10 text-slate-200 hover:bg-slate-800 text-sm font-bold"
              aria-label="Zoom In"
            >
              +
            </button>
          </div>

          <button
            type="button"
            onPointerDown={() => bridge.triggerVirtualJump()}
            onPointerUp={() => bridge.releaseVirtualJump()}
            onPointerLeave={() => bridge.releaseVirtualJump()}
            onPointerCancel={() => bridge.releaseVirtualJump()}
            className="h-12 px-5 rounded-xl border border-amber-400/70 bg-amber-500/20 text-amber-100 active:bg-amber-500/45 font-semibold text-sm whitespace-nowrap"
          >
            Jump
          </button>
        </div>
      </div>
    </div>
  );
};
