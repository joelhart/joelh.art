import { useState } from 'react';
import type { GameSettings } from '../types/archive';

interface SettingsViewProps {
  settings: GameSettings;
  onUpdate: (next: GameSettings) => void;
  onClearAll: () => void;
  onBack: () => void;
}

export function SettingsView({ settings, onUpdate, onClearAll, onBack }: SettingsViewProps) {
  const [confirmClear, setConfirmClear] = useState(false);

  const toggle = (key: keyof GameSettings) => {
    onUpdate({ ...settings, [key]: !settings[key] });
  };

  return (
    <div className="min-h-screen bg-[#0e0c0a] mf-desk-glow flex flex-col">
      <header className="w-full max-w-3xl mx-auto px-5 sm:px-8 h-16 flex items-center justify-between border-b border-[#2a231c] mf-safe-top">
        <button
          type="button"
          onClick={onBack}
          className="min-h-[44px] text-sm text-[#a69986] hover:text-[#e9e1d3] cursor-pointer"
        >
          ← Back to Office
        </button>
        <span className="mf-mono text-xs uppercase tracking-[0.18em] text-[#c8964a]">
          Preferences
        </span>
      </header>

      <main className="flex-1 w-full max-w-3xl mx-auto px-5 sm:px-8 py-8 space-y-6">
        <h1 className="mf-display text-3xl text-[#f0e7d8]">Settings</h1>

        {/* Audio */}
        <section className="p-5 bg-[#171411] border border-[#332c24] rounded-sm space-y-4">
          <h2 className="mf-mono text-xs uppercase tracking-[0.18em] text-[#c8964a]">
            Audio &amp; Atmosphere
          </h2>
          <label className="flex items-center justify-between gap-4 min-h-[44px] cursor-pointer">
            <span className="text-sm text-[#e9e1d3]">Mute All Audio</span>
            <input
              type="checkbox"
              checked={settings.audioMuted}
              onChange={() => toggle('audioMuted')}
              className="w-5 h-5 accent-[#c8964a]"
            />
          </label>
          <label className="flex items-center justify-between gap-4 min-h-[44px] cursor-pointer">
            <span className="text-sm text-[#e9e1d3]">Rain &amp; Office Ambience</span>
            <input
              type="checkbox"
              checked={settings.rainAmbience}
              onChange={() => toggle('rainAmbience')}
              className="w-5 h-5 accent-[#c8964a]"
            />
          </label>
          <label className="block space-y-1.5">
            <div className="flex justify-between text-xs text-[#a69986]">
              <span>Ambience Volume</span>
              <span className="mf-mono">{Math.round(settings.ambienceVolume * 100)}%</span>
            </div>
            <input
              type="range"
              min="0"
              max="1"
              step="0.05"
              value={settings.ambienceVolume}
              onChange={(e) => onUpdate({ ...settings, ambienceVolume: Number(e.target.value) })}
              className="w-full accent-[#c8964a]"
            />
          </label>
          <label className="block space-y-1.5">
            <div className="flex justify-between text-xs text-[#a69986]">
              <span>Effects Volume</span>
              <span className="mf-mono">{Math.round(settings.sfxVolume * 100)}%</span>
            </div>
            <input
              type="range"
              min="0"
              max="1"
              step="0.05"
              value={settings.sfxVolume}
              onChange={(e) => onUpdate({ ...settings, sfxVolume: Number(e.target.value) })}
              className="w-full accent-[#c8964a]"
            />
          </label>
        </section>

        {/* Accessibility & Gameplay */}
        <section className="p-5 bg-[#171411] border border-[#332c24] rounded-sm space-y-3">
          <h2 className="mf-mono text-xs uppercase tracking-[0.18em] text-[#c8964a]">
            Readability &amp; Assistance
          </h2>
          <label className="flex items-center justify-between gap-4 min-h-[44px] cursor-pointer">
            <span className="text-sm text-[#e9e1d3]">Larger Reading Text</span>
            <input
              type="checkbox"
              checked={settings.largeText}
              onChange={() => toggle('largeText')}
              className="w-5 h-5 accent-[#c8964a]"
            />
          </label>
          <label className="flex items-center justify-between gap-4 min-h-[44px] cursor-pointer">
            <span className="text-sm text-[#e9e1d3]">High Contrast Surfaces</span>
            <input
              type="checkbox"
              checked={settings.highContrast}
              onChange={() => toggle('highContrast')}
              className="w-5 h-5 accent-[#c8964a]"
            />
          </label>
          <label className="flex items-center justify-between gap-4 min-h-[44px] cursor-pointer">
            <span className="text-sm text-[#e9e1d3]">Reduced Motion</span>
            <input
              type="checkbox"
              checked={settings.reducedMotion}
              onChange={() => toggle('reducedMotion')}
              className="w-5 h-5 accent-[#c8964a]"
            />
          </label>
          <label className="flex items-center justify-between gap-4 min-h-[44px] cursor-pointer">
            <div>
              <span className="block text-sm text-[#e9e1d3]">Show Scene Clue Indicators</span>
              <span className="block text-xs text-[#9c8f7d]">
                Indicates when a location still contains unrecovered evidence.
              </span>
            </div>
            <input
              type="checkbox"
              checked={settings.showHints}
              onChange={() => toggle('showHints')}
              className="w-5 h-5 accent-[#c8964a]"
            />
          </label>
        </section>

        {/* Data reset */}
        <section className="p-5 bg-[#171411] border border-[#3d2828] rounded-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h2 className="text-sm font-semibold text-[#f0e7d8]">Clear Local Case Data</h2>
            <p className="text-xs text-[#a69986]">
              Removes saved investigations, completed archive, and career stats from this browser.
            </p>
          </div>
          {!confirmClear ? (
            <button
              type="button"
              onClick={() => setConfirmClear(true)}
              className="min-h-[44px] px-4 border border-[#733737] text-[#df7878] hover:bg-[#2a1818] text-xs font-medium rounded-sm shrink-0 cursor-pointer"
            >
              Clear Data
            </button>
          ) : (
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setConfirmClear(false)}
                className="min-h-[42px] px-3 border border-[#3d342a] text-xs text-[#c7baa5] rounded-sm cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  onClearAll();
                  setConfirmClear(false);
                }}
                className="min-h-[42px] px-4 bg-[#c24141] text-white text-xs font-semibold rounded-sm cursor-pointer"
              >
                Confirm Reset
              </button>
            </div>
          )}
        </section>
      </main>
    </div>
  );
}
