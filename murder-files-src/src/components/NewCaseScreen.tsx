import { useState } from 'react';
import type { Difficulty, Era, ScenarioType } from '../types/case';
import { generateRandomSeed, getDailySeed } from '../rng/SeededRng';

interface NewCaseScreenProps {
  onBack: () => void;
  onStart: (options: {
    era: Era;
    difficulty: Difficulty;
    scenario: ScenarioType | 'random';
    seed: string;
  }) => void;
}

const ERAS: Array<{ id: Era; label: string; note: string }> = [
  { id: '1920s', label: '1920s', note: 'Rotary phones, ledgers, telegrams, estate parlors' },
  { id: '1940s', label: '1940s', note: 'Post-war noir, rain-slick alleys, trench coats' },
  { id: '1970s', label: '1970s', note: 'Cassette reels, Polaroids, analogue wiretaps' },
  { id: 'modern', label: 'Modern', note: 'Keycards, phone logs, encrypted drives, CCTV' },
];

const DIFFICULTIES: Array<{ id: Difficulty; label: string; suspects: string; desc: string }> = [
  { id: 'easy', label: 'Easy', suspects: '5 suspects', desc: 'Direct clues, clear motives, lighter red herrings.' },
  { id: 'normal', label: 'Normal', suspects: '6 suspects', desc: 'Balanced investigation with unrelated secrets.' },
  { id: 'hard', label: 'Hard', suspects: '7 suspects', desc: 'Tighter timelines, layered lies, misleading leads.' },
  { id: 'expert', label: 'Expert', suspects: '8 suspects', desc: 'Full web of deception, conspiracies, minimal margin.' },
];

const SCENARIOS: Array<{ id: ScenarioType | 'random'; label: string }> = [
  { id: 'random', label: 'Random Scenario' },
  { id: 'locked_room', label: 'Locked Room Mystery' },
  { id: 'mansion', label: 'Mansion Murder' },
  { id: 'small_town', label: 'Small-Town Disappearance' },
  { id: 'hotel', label: 'Hotel Death' },
  { id: 'cabin', label: 'Isolated Cabin' },
  { id: 'corporate', label: 'Corporate Executive' },
  { id: 'train', label: 'Train / Travel Murder' },
  { id: 'estate', label: 'Country Estate' },
  { id: 'blackmail', label: 'Blackmail Case' },
  { id: 'inheritance', label: 'Inheritance Dispute' },
  { id: 'secret_affair', label: 'Secret Affair' },
  { id: 'conspiracy', label: 'Conspiracy Plot' },
];

export function NewCaseScreen({ onBack, onStart }: NewCaseScreenProps) {
  const [era, setEra] = useState<Era>('1940s');
  const [difficulty, setDifficulty] = useState<Difficulty>('normal');
  const [scenario, setScenario] = useState<ScenarioType | 'random'>('random');
  const [seed, setSeed] = useState<string>(() => generateRandomSeed());

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onStart({
      era,
      difficulty,
      scenario,
      seed: seed.trim() || generateRandomSeed(),
    });
  };

  return (
    <div className="min-h-screen bg-[#0e0c0a] mf-desk-glow flex flex-col">
      <header className="w-full max-w-4xl mx-auto px-5 sm:px-8 h-16 flex items-center justify-between border-b border-[#2a231c] mf-safe-top">
        <button
          type="button"
          onClick={onBack}
          className="min-h-[44px] text-sm text-[#a69986] hover:text-[#e9e1d3] transition-colors cursor-pointer"
        >
          ← Back to Office
        </button>
        <span className="mf-mono text-xs uppercase tracking-[0.18em] text-[#c8964a]">
          Open New Dossier
        </span>
      </header>

      <main className="flex-1 w-full max-w-4xl mx-auto px-5 sm:px-8 py-8 sm:py-12">
        <h1 className="mf-display text-3xl sm:text-4xl text-[#f0e7d8] mb-2">
          Assign Investigation
        </h1>
        <p className="text-sm sm:text-base text-[#a69986] mb-8">
          Configure the era, case type, and difficulty. Every seed produces an identical, reproducible mystery.
        </p>

        <form onSubmit={handleSubmit} className="space-y-8">
          {/* Era selection */}
          <section>
            <h2 className="mf-mono text-xs uppercase tracking-[0.18em] text-[#c8964a] mb-3">
              Period &amp; Setting
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              {ERAS.map((item) => {
                const active = era === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setEra(item.id)}
                    className={`min-h-[76px] p-4 text-left rounded-sm border transition-colors cursor-pointer ${
                      active
                        ? 'bg-[#251f18] border-[#c8964a] text-[#f0e7d8]'
                        : 'bg-[#171411] border-[#332c24] hover:border-[#534636] text-[#c7baa5]'
                    }`}
                  >
                    <div className="mf-display text-lg font-medium mb-1">{item.label}</div>
                    <div className="text-xs text-[#9c8f7d] leading-snug">{item.note}</div>
                  </button>
                );
              })}
            </div>
          </section>

          {/* Difficulty */}
          <section>
            <h2 className="mf-mono text-xs uppercase tracking-[0.18em] text-[#c8964a] mb-3">
              Complexity
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              {DIFFICULTIES.map((item) => {
                const active = difficulty === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setDifficulty(item.id)}
                    className={`min-h-[82px] p-4 text-left rounded-sm border transition-colors cursor-pointer ${
                      active
                        ? 'bg-[#251f18] border-[#c8964a] text-[#f0e7d8]'
                        : 'bg-[#171411] border-[#332c24] hover:border-[#534636] text-[#c7baa5]'
                    }`}
                  >
                    <div className="flex items-baseline justify-between gap-2 mb-1">
                      <span className="mf-display text-lg font-medium">{item.label}</span>
                      <span className="mf-mono text-[11px] text-[#c8964a]">{item.suspects}</span>
                    </div>
                    <div className="text-xs text-[#9c8f7d] leading-snug">{item.desc}</div>
                  </button>
                );
              })}
            </div>
          </section>

          {/* Scenario & seed */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
            <label className="block">
              <span className="block mf-mono text-xs uppercase tracking-[0.18em] text-[#c8964a] mb-2">
                Case Type
              </span>
              <select
                value={scenario}
                onChange={(e) => setScenario(e.target.value as ScenarioType | 'random')}
                className="w-full min-h-[46px] px-3 bg-[#171411] border border-[#3d342a] rounded-sm text-[#e9e1d3] text-sm"
              >
                {SCENARIOS.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.label}
                  </option>
                ))}
              </select>
            </label>

            <div>
              <span className="block mf-mono text-xs uppercase tracking-[0.18em] text-[#c8964a] mb-2">
                Case Seed
              </span>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={seed}
                  onChange={(e) => setSeed(e.target.value)}
                  placeholder="Enter seed code..."
                  className="flex-1 min-h-[46px] px-3 bg-[#171411] border border-[#3d342a] rounded-sm text-[#e9e1d3] mf-mono text-sm"
                />
                <button
                  type="button"
                  onClick={() => setSeed(generateRandomSeed())}
                  className="min-h-[46px] px-3 bg-[#201c17] hover:bg-[#2a241d] border border-[#3d342a] rounded-sm text-xs text-[#d9ccb7] whitespace-nowrap cursor-pointer"
                >
                  Random
                </button>
                <button
                  type="button"
                  onClick={() => setSeed(getDailySeed())}
                  className="min-h-[46px] px-3 bg-[#201c17] hover:bg-[#2a241d] border border-[#3d342a] rounded-sm text-xs text-[#c8964a] whitespace-nowrap cursor-pointer"
                >
                  Daily
                </button>
              </div>
            </div>
          </div>

          <div className="pt-4 border-t border-[#2a231c] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <p className="text-xs text-[#8d8170]">
              Each generated case is verified before play to ensure a unique culprit, reachable evidence, and solvable contradictions.
            </p>
            <button
              type="submit"
              className="min-h-[48px] px-8 bg-[#c8964a] hover:bg-[#dca95c] text-[#14100b] font-semibold text-sm tracking-wide rounded-sm transition-colors cursor-pointer whitespace-nowrap"
            >
              Generate &amp; Open File
            </button>
          </div>
        </form>
      </main>
    </div>
  );
}
