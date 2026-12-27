import React, { useEffect, useRef, useState } from 'react';
import { DIFFICULTY_PRESETS, WORLD_SIZE_PRESETS } from '../data/presets';
import { SaveRepository } from '../storage/SaveRepository';
import { CreateWorldOptions, SavedWorldBundle, WorldSaveSummary } from '../types/bridge';
import { DifficultyKey, WorldSizeKey } from '../types/world';

interface TitleScreenProps {
  onCreateWorld: (options: CreateWorldOptions) => void;
  onLoadWorld: (bundle: SavedWorldBundle) => void;
}

export const TitleScreen: React.FC<TitleScreenProps> = ({ onCreateWorld, onLoadWorld }) => {
  const [worlds, setWorlds] = useState<WorldSaveSummary[]>([]);
  const [loadingList, setLoadingList] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const [worldName, setWorldName] = useState('Aethelgard Frontier');
  const [seedInput, setSeedInput] = useState(() => String(Math.floor(100000 + Math.random() * 899999)));
  const [size, setSize] = useState<WorldSizeKey>('medium');
  const [difficulty, setDifficulty] = useState<DifficultyKey>('standard');
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const refreshWorlds = async () => {
    setLoadingList(true);
    try {
      const list = await SaveRepository.listWorlds();
      setWorlds(list);
      setErrorMsg(null);
    } catch {
      setErrorMsg('Unable to access local browser storage.');
    } finally {
      setLoadingList(false);
    }
  };

  useEffect(() => {
    void refreshWorlds();
  }, []);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const numericSeed = Number(seedInput.trim());
    const seed = Number.isFinite(numericSeed) && seedInput.trim() !== ''
      ? Math.abs(Math.floor(numericSeed))
      : Math.floor(Math.random() * 999999);
    onCreateWorld({
      name: worldName.trim() || 'New Frontier',
      seed,
      size,
      difficulty,
    });
  };

  const handleOpenSaved = async (worldId: string) => {
    try {
      const bundle = await SaveRepository.loadWorld(worldId);
      if (bundle) {
        onLoadWorld(bundle);
      } else {
        setErrorMsg('Saved world could not be found.');
      }
    } catch {
      setErrorMsg('Failed to load world save.');
    }
  };

  const handleDeleteSaved = async (worldId: string) => {
    try {
      await SaveRepository.deleteWorld(worldId);
      setConfirmDeleteId(null);
      await refreshWorlds();
    } catch {
      setErrorMsg('Failed to delete world save.');
    }
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const text = await file.text();
      const bundle = SaveRepository.parseImportedJson(text);
      await SaveRepository.saveWorld(bundle);
      await refreshWorlds();
      onLoadWorld(bundle);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Invalid world JSON file.');
    }
  };

  const formatTime = (sec: number) => {
    const mins = Math.floor(sec / 60);
    if (mins < 60) return `${mins}m played`;
    return `${Math.floor(mins / 60)}h ${mins % 60}m played`;
  };

  return (
    <div className="relative w-full h-full overflow-y-auto bg-[#0b101b] text-slate-100 flex flex-col">
      {/* Subtle atmospheric sky gradient backdrop */}
      <div
        className="pointer-events-none fixed inset-0 opacity-80"
        style={{
          background:
            'radial-gradient(circle at 20% 15%, rgba(56, 189, 248, 0.14), transparent 48%), radial-gradient(circle at 80% 25%, rgba(245, 158, 11, 0.10), transparent 45%), linear-gradient(180deg, #0b101b 0%, #10192b 100%)',
        }}
      />

      <div className="relative z-10 w-full max-w-5xl mx-auto px-4 sm:px-6 py-8 sm:py-12 flex-1 flex flex-col justify-center">
        <div className="mb-8 flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4 border-b border-slate-800/90 pb-6">
          <div>
            <p className="text-xs font-medium tracking-wide text-amber-400 mb-1.5">
              Procedural 2D Exploration &amp; Engineering Sandbox
            </p>
            <h1 className="font-display text-3xl sm:text-5xl font-bold tracking-tight text-white">
              Terraforge
            </h1>
          </div>
          <div className="flex items-center gap-3">
            <input
              ref={fileInputRef}
              type="file"
              accept=".json,application/json"
              className="hidden"
              onChange={handleImportFile}
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="px-4 py-2 text-sm font-medium rounded-lg border border-slate-700 bg-slate-900/90 text-slate-200 hover:bg-slate-800 hover:border-slate-600 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Import Save
            </button>
            <a
              href="../games/"
              className="px-4 py-2 text-sm font-medium rounded-lg border border-slate-800 text-slate-400 hover:text-slate-200 hover:border-slate-700 transition-colors whitespace-nowrap shrink-0"
            >
              Back to Games
            </a>
          </div>
        </div>

        {errorMsg && (
          <div className="mb-6 rounded-lg border border-rose-500/40 bg-rose-950/50 px-4 py-3 text-sm text-rose-200">
            {errorMsg}
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left: New World Generator */}
          <form
            onSubmit={handleSubmit}
            className="lg:col-span-7 rounded-xl border border-slate-800 bg-[#121a2a]/95 p-5 sm:p-6 space-y-5"
          >
            <div className="flex items-center justify-between gap-4">
              <h2 className="font-display text-lg font-semibold text-white">Create New World</h2>
              <span className="text-xs text-slate-400">Deterministic seed</span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <label className="block space-y-1.5">
                <span className="text-xs font-medium text-slate-300">World Name</span>
                <input
                  type="text"
                  maxLength={36}
                  value={worldName}
                  onChange={(e) => setWorldName(e.target.value)}
                  className="w-full rounded-lg border border-slate-700 bg-slate-950/80 px-3 py-2 text-sm text-white focus:outline-none focus:border-amber-400"
                  placeholder="Enter world name"
                />
              </label>

              <label className="block space-y-1.5">
                <span className="text-xs font-medium text-slate-300">World Seed</span>
                <div className="flex gap-2">
                  <input
                    type="text"
                    inputMode="numeric"
                    value={seedInput}
                    onChange={(e) => setSeedInput(e.target.value.replace(/[^0-9]/g, ''))}
                    className="w-full rounded-lg border border-slate-700 bg-slate-950/80 px-3 py-2 text-sm font-mono-num text-white focus:outline-none focus:border-amber-400"
                  />
                  <button
                    type="button"
                    onClick={() => setSeedInput(String(Math.floor(100000 + Math.random() * 899999)))}
                    className="px-3 py-2 text-xs font-medium rounded-lg border border-slate-700 bg-slate-900 text-slate-300 hover:bg-slate-800 whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    Random
                  </button>
                </div>
              </label>
            </div>

            <div className="space-y-2">
              <span className="text-xs font-medium text-slate-300 block">World Size</span>
              <div className="grid grid-cols-3 gap-2">
                {(['small', 'medium', 'large'] as WorldSizeKey[]).map((key) => {
                  const p = WORLD_SIZE_PRESETS[key];
                  const active = size === key;
                  return (
                    <button
                      key={key}
                      type="button"
                      onClick={() => setSize(key)}
                      className={`rounded-lg border px-3 py-2.5 text-left transition-colors cursor-pointer ${
                        active
                          ? 'border-amber-400 bg-amber-500/10 text-white'
                          : 'border-slate-800 bg-slate-950/60 text-slate-400 hover:border-slate-700 hover:text-slate-200'
                      }`}
                    >
                      <div className="text-sm font-semibold">{p.label}</div>
                      <div className="text-xs text-slate-400 font-mono-num mt-0.5">
                        {p.widthTiles}×{p.heightTiles}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-2">
              <span className="text-xs font-medium text-slate-300 block">Difficulty Preset</span>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {(['casual', 'standard', 'challenging', 'hardcore'] as DifficultyKey[]).map((key) => {
                  const p = DIFFICULTY_PRESETS[key];
                  const active = difficulty === key;
                  return (
                    <button
                      key={key}
                      type="button"
                      onClick={() => setDifficulty(key)}
                      className={`rounded-lg border px-3 py-2 text-left transition-colors cursor-pointer ${
                        active
                          ? 'border-sky-400 bg-sky-500/10 text-white'
                          : 'border-slate-800 bg-slate-950/60 text-slate-400 hover:border-slate-700 hover:text-slate-200'
                      }`}
                    >
                      <div className="text-xs font-semibold whitespace-nowrap">{p.label}</div>
                    </button>
                  );
                })}
              </div>
              <p className="text-xs text-slate-400">{DIFFICULTY_PRESETS[difficulty].description}</p>
            </div>

            <div className="pt-2 flex flex-wrap items-center justify-between gap-4 border-t border-slate-800/80">
              <div className="text-xs text-slate-400">
                <span>Move: A/D or Arrows</span>
                <span className="mx-2" aria-hidden="true">·</span>
                <span>Jump: Space</span>
                <span className="mx-2" aria-hidden="true">·</span>
                <span>Mine / Place: Click or Tap</span>
              </div>
              <button
                type="submit"
                className="px-6 py-2.5 rounded-lg bg-amber-500 text-slate-950 text-sm font-semibold hover:bg-amber-400 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Enter World
              </button>
            </div>
          </form>

          {/* Right: Saved Worlds */}
          <div className="lg:col-span-5 rounded-xl border border-slate-800 bg-[#121a2a]/95 p-5 sm:p-6 space-y-4">
            <div className="flex items-center justify-between gap-4">
              <h2 className="font-display text-lg font-semibold text-white">Saved Worlds</h2>
              <span className="text-xs text-slate-400 font-mono-num">{worlds.length} stored</span>
            </div>

            {loadingList ? (
              <div className="py-10 text-center text-sm text-slate-400">Loading saved worlds…</div>
            ) : worlds.length === 0 ? (
              <div className="py-10 text-center space-y-2 border border-dashed border-slate-800 rounded-lg px-4">
                <p className="text-sm text-slate-300 font-medium">No worlds saved yet</p>
                <p className="text-xs text-slate-400">
                  Create a new frontier on the left. Progress autosaves locally in IndexedDB.
                </p>
              </div>
            ) : (
              <div className="space-y-2.5 max-h-[360px] overflow-y-auto pr-1">
                {worlds.map((w) => (
                  <div
                    key={w.id}
                    className="rounded-lg border border-slate-800 bg-slate-950/70 p-3.5 flex flex-col gap-2.5"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="text-sm font-semibold text-white truncate">{w.name}</div>
                        <div className="text-xs text-slate-400 font-mono-num mt-0.5">
                          <span>Seed {w.seed}</span>
                          <span className="mx-1.5" aria-hidden="true">·</span>
                          <span className="capitalize">{w.size}</span>
                          <span className="mx-1.5" aria-hidden="true">·</span>
                          <span>{formatTime(w.playTimeSeconds)}</span>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => void handleOpenSaved(w.id)}
                        className="px-3.5 py-1.5 rounded-md bg-sky-500 text-slate-950 text-xs font-semibold hover:bg-sky-400 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        Load
                      </button>
                    </div>

                    <div className="flex items-center justify-between text-xs text-slate-500 pt-1 border-t border-slate-800/70">
                      <span className="capitalize">{w.difficulty} difficulty</span>
                      {confirmDeleteId === w.id ? (
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => void handleDeleteSaved(w.id)}
                            className="text-rose-400 hover:text-rose-300 font-medium cursor-pointer"
                          >
                            Confirm Delete
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(null)}
                            className="text-slate-400 hover:text-slate-200 cursor-pointer"
                          >
                            Cancel
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(w.id)}
                          className="text-slate-400 hover:text-rose-400 transition-colors cursor-pointer"
                        >
                          Delete
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
