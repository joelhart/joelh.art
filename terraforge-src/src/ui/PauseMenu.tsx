import React from 'react';
import { HudSnapshot } from '../types/bridge';

interface PauseMenuProps {
  snapshot: HudSnapshot;
  onResume: () => void;
  onSaveNow: () => void;
  onExportSave: () => void;
  onToggleMute: () => void;
  onToggleTouch: () => void;
  onAdjustZoom: (delta: number) => void;
  onRespawn: () => void;
  onExitToTitle: () => void;
}

export const PauseMenu: React.FC<PauseMenuProps> = ({
  snapshot,
  onResume,
  onSaveNow,
  onExportSave,
  onToggleMute,
  onToggleTouch,
  onAdjustZoom,
  onRespawn,
  onExitToTitle,
}) => {
  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-slate-950/75 backdrop-blur-sm p-4">
      <div className="w-full max-w-md rounded-xl border border-slate-700/90 bg-[#101827] p-6 space-y-5 shadow-2xl">
        <div className="border-b border-slate-800 pb-4">
          <h2 className="font-display text-xl font-semibold text-white">{snapshot.worldName}</h2>
          <p className="text-xs text-slate-400 font-mono-num mt-1">
            Seed {snapshot.worldSeed} · Day {snapshot.dayCount} · Zoom {snapshot.cameraZoom.toFixed(2)}×
          </p>
        </div>

        <div className="space-y-2.5">
          <button
            type="button"
            onClick={onResume}
            className="w-full py-2.5 rounded-lg bg-amber-500 text-slate-950 text-sm font-semibold hover:bg-amber-400 transition-colors cursor-pointer"
          >
            Resume Exploration
          </button>

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={onSaveNow}
              className="py-2 rounded-lg border border-slate-700 bg-slate-900 text-xs font-medium text-slate-100 hover:bg-slate-800 cursor-pointer"
            >
              {snapshot.saveStatus === 'saving' ? 'Saving…' : 'Save World'}
            </button>
            <button
              type="button"
              onClick={onExportSave}
              className="py-2 rounded-lg border border-slate-700 bg-slate-900 text-xs font-medium text-slate-100 hover:bg-slate-800 cursor-pointer"
            >
              Export JSON
            </button>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={onToggleMute}
              className="py-2 rounded-lg border border-slate-700 bg-slate-900 text-xs font-medium text-slate-200 hover:bg-slate-800 cursor-pointer"
            >
              Audio: {snapshot.muted ? 'Muted' : 'On'}
            </button>
            <button
              type="button"
              onClick={onToggleTouch}
              className="py-2 rounded-lg border border-slate-700 bg-slate-900 text-xs font-medium text-slate-200 hover:bg-slate-800 cursor-pointer"
            >
              Touch Pad: {snapshot.touchEnabled ? 'Visible' : 'Hidden'}
            </button>
          </div>

          <div className="flex items-center justify-between rounded-lg border border-slate-800 bg-slate-950/70 px-3 py-2">
            <span className="text-xs text-slate-300">Camera Zoom</span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => onAdjustZoom(-0.25)}
                className="px-2.5 py-1 rounded bg-slate-800 text-xs font-semibold text-white hover:bg-slate-700 cursor-pointer"
              >
                −
              </button>
              <span className="text-xs font-mono-num text-slate-200 w-10 text-center">
                {snapshot.cameraZoom.toFixed(1)}×
              </span>
              <button
                type="button"
                onClick={() => onAdjustZoom(0.25)}
                className="px-2.5 py-1 rounded bg-slate-800 text-xs font-semibold text-white hover:bg-slate-700 cursor-pointer"
              >
                +
              </button>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              onRespawn();
              onResume();
            }}
            className="w-full py-2 rounded-lg border border-slate-700 bg-slate-900 text-xs font-medium text-slate-200 hover:bg-slate-800 cursor-pointer"
          >
            Return to Surface Spawn
          </button>

          <button
            type="button"
            onClick={onExitToTitle}
            className="w-full py-2 rounded-lg border border-rose-500/40 bg-rose-950/35 text-xs font-medium text-rose-200 hover:bg-rose-950/60 cursor-pointer"
          >
            Save &amp; Exit to Title
          </button>
        </div>
      </div>
    </div>
  );
};
