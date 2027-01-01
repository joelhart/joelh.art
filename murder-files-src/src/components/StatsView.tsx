import type { DetectiveStats } from '../types/archive';

interface StatsViewProps {
  stats: DetectiveStats;
  onBack: () => void;
}

export function StatsView({ stats, onBack }: StatsViewProps) {
  const closed = stats.correctAccusations + stats.incorrectAccusations + stats.inconclusiveCases;
  const accuracy = closed > 0 ? Math.round((stats.correctAccusations / closed) * 100) : 0;
  const hours = Math.floor(stats.totalInvestigationSeconds / 3600);
  const mins = Math.floor((stats.totalInvestigationSeconds % 3600) / 60);

  const cards = [
    { label: 'Cases Started', value: stats.casesStarted },
    { label: 'Cases Solved', value: stats.casesSolved },
    { label: 'Accuracy Rate', value: `${accuracy}%` },
    { label: 'Current Streak', value: stats.currentStreak },
    { label: 'Best Streak', value: stats.bestStreak },
    { label: 'Evidence Collected', value: stats.totalEvidenceCollected },
    { label: 'Contradictions Caught', value: stats.totalContradictionsFound },
    { label: 'Time in Field', value: hours > 0 ? `${hours}h ${mins}m` : `${mins}m` },
  ];

  return (
    <div className="min-h-screen bg-[#0e0c0a] mf-desk-glow flex flex-col">
      <header className="w-full max-w-4xl mx-auto px-5 sm:px-8 h-16 flex items-center justify-between border-b border-[#2a231c] mf-safe-top">
        <button
          type="button"
          onClick={onBack}
          className="min-h-[44px] text-sm text-[#a69986] hover:text-[#e9e1d3] cursor-pointer"
        >
          ← Back to Office
        </button>
        <span className="mf-mono text-xs uppercase tracking-[0.18em] text-[#c8964a]">
          Service Record
        </span>
      </header>

      <main className="flex-1 w-full max-w-4xl mx-auto px-5 sm:px-8 py-8 space-y-8">
        <div>
          <h1 className="mf-display text-3xl text-[#f0e7d8]">Detective Statistics</h1>
          <p className="text-sm text-[#a69986] mt-1">
            Lifetime career performance recorded locally in this browser.
          </p>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          {cards.map((card) => (
            <div
              key={card.label}
              className="mf-surface-card p-4 bg-[#171411] border border-[#332c24] rounded-sm"
            >
              <div className="mf-mono text-[10px] uppercase tracking-[0.14em] text-[#9c8f7d] mb-1">
                {card.label}
              </div>
              <div className="mf-mono text-2xl font-semibold text-[#f0e7d8]">{card.value}</div>
            </div>
          ))}
        </div>

        <section className="p-5 bg-[#171411] border border-[#332c24] rounded-sm space-y-3">
          <h2 className="mf-mono text-xs uppercase tracking-[0.18em] text-[#c8964a]">
            Solved by Difficulty
          </h2>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 text-sm">
            {(['easy', 'normal', 'hard', 'expert'] as const).map((diff) => (
              <div key={diff} className="flex items-baseline justify-between border-b border-[#28211b] pb-2">
                <span className="capitalize text-[#c7baa5]">{diff}</span>
                <span className="mf-mono text-[#f0e7d8]">
                  {stats.difficultiesCompleted[diff] ?? 0}
                </span>
              </div>
            ))}
          </div>
        </section>
      </main>
    </div>
  );
}
