import type { SaveSlotRecord } from '../types/archive';

interface TitleOfficeProps {
  saves: SaveSlotRecord[];
  archiveCount: number;
  casesSolved: number;
  onNewCase: () => void;
  onDailyCase: () => void;
  onContinue: (save: SaveSlotRecord) => void;
  onOpenArchive: () => void;
  onOpenStats: () => void;
  onOpenSettings: () => void;
}

export function TitleOffice({
  saves,
  archiveCount,
  casesSolved,
  onNewCase,
  onDailyCase,
  onContinue,
  onOpenArchive,
  onOpenStats,
  onOpenSettings,
}: TitleOfficeProps) {
  const activeSaves = saves.filter((s) => s.status === 'active');
  const latestActive = activeSaves[0];

  return (
    <div className="min-h-screen flex flex-col bg-[#0e0c0a] mf-desk-glow">
      {/* Atmospheric full-bleed hero */}
      <div className="relative flex-1 flex flex-col">
        <div className="absolute inset-0 overflow-hidden pointer-events-none">
          <img
            src="./images/office-hero.jpg"
            alt=""
            className="w-full h-full object-cover object-center opacity-50"
          />
          <div
            className="absolute inset-0"
            style={{
              background:
                'linear-gradient(105deg, rgba(9,8,6,0.95) 0%, rgba(14,12,10,0.82) 45%, rgba(14,12,10,0.58) 100%)',
            }}
          />
          <div
            className="absolute inset-x-0 bottom-0 h-40"
            style={{
              background: 'linear-gradient(180deg, rgba(14,12,10,0) 0%, #0e0c0a 100%)',
            }}
          />
        </div>

        {/* Minimal single-line top bar */}
        <header className="relative z-10 w-full max-w-6xl mx-auto px-5 sm:px-8 h-16 flex items-center justify-between gap-4 mf-safe-top">
          <a
            href="../games/"
            className="text-xs sm:text-sm uppercase tracking-[0.16em] text-[#a69986] hover:text-[#e9e1d3] transition-colors whitespace-nowrap"
          >
            Back to Library
          </a>
          <div className="mf-mono text-xs text-[#a69986] whitespace-nowrap">
            {casesSolved} solved · {archiveCount} archived
          </div>
        </header>

        {/* Main office focal content */}
        <main className="relative z-10 flex-1 w-full max-w-6xl mx-auto px-5 sm:px-8 py-10 sm:py-16 flex flex-col justify-center">
          <div className="max-w-xl">
            <p className="mf-mono text-xs uppercase tracking-[0.22em] text-[#c8964a] mb-3">
              Case Division · Procedural Noir Investigation
            </p>
            <h1 className="mf-display text-5xl sm:text-6xl font-semibold tracking-tight text-[#f0e7d8] leading-[1.03] mb-5">
              The Murder Files
            </h1>
            <p className="text-base sm:text-lg text-[#c7baa5] leading-relaxed mb-8">
              Every file opens a fresh crime scene, unreliable witnesses, concealed secrets, and verifiable physical proof. Question suspects, run lab tests, connect clues on the corkboard, and build a case that holds.
            </p>

            {/* Primary actions */}
            <div className="flex flex-col sm:flex-row gap-3 mb-4">
              <button
                type="button"
                onClick={onNewCase}
                className="min-h-[48px] px-6 bg-[#c8964a] hover:bg-[#dca95c] text-[#14100b] font-semibold text-sm tracking-wide rounded-sm transition-colors cursor-pointer"
              >
                New Case
              </button>
              {latestActive && (
                <button
                  type="button"
                  onClick={() => onContinue(latestActive)}
                  className="min-h-[48px] px-6 bg-[#201c17] hover:bg-[#2a241d] border border-[#5a4a37] text-[#e9e1d3] font-medium text-sm rounded-sm transition-colors cursor-pointer"
                >
                  Continue: {latestActive.title}
                </button>
              )}
              <button
                type="button"
                onClick={onDailyCase}
                className="min-h-[48px] px-5 bg-transparent hover:bg-[#1b1713] border border-[#3d342a] text-[#d9ccb7] font-medium text-sm rounded-sm transition-colors cursor-pointer"
              >
                Daily Mystery
              </button>
            </div>

            {/* Secondary office navigation */}
            <div className="flex flex-wrap items-center gap-x-6 gap-y-2 pt-3 border-t border-[#2d261f]">
              <button
                type="button"
                onClick={onOpenArchive}
                className="min-h-[44px] text-sm text-[#b9ab96] hover:text-[#e9e1d3] transition-colors cursor-pointer"
              >
                Case Archive ({archiveCount})
              </button>
              <button
                type="button"
                onClick={onOpenStats}
                className="min-h-[44px] text-sm text-[#b9ab96] hover:text-[#e9e1d3] transition-colors cursor-pointer"
              >
                Detective Statistics
              </button>
              <button
                type="button"
                onClick={onOpenSettings}
                className="min-h-[44px] text-sm text-[#b9ab96] hover:text-[#e9e1d3] transition-colors cursor-pointer"
              >
                Settings
              </button>
            </div>
          </div>

          {/* Open case folders strip if player has active saves */}
          {activeSaves.length > 0 && (
            <section className="mt-12 max-w-4xl">
              <h2 className="mf-mono text-xs uppercase tracking-[0.18em] text-[#a69986] mb-3">
                Open Investigations ({activeSaves.length})
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {activeSaves.slice(0, 3).map((save) => (
                  <button
                    key={save.id}
                    type="button"
                    onClick={() => onContinue(save)}
                    className="mf-surface-card text-left p-4 bg-[#171411]/92 hover:bg-[#201c17] border border-[#332c24] hover:border-[#6e5a42] rounded-sm transition-colors cursor-pointer"
                  >
                    <div className="mf-mono text-[11px] text-[#c8964a] mb-1">
                      {save.caseNumber} · {save.difficulty.toUpperCase()}
                    </div>
                    <div className="mf-display text-lg text-[#e9e1d3] leading-snug mb-1">
                      {save.title}
                    </div>
                    <div className="text-xs text-[#a69986] mb-2">
                      Victim: {save.victimName}
                    </div>
                    <div className="mf-mono text-[11px] text-[#8d8170]">
                      Clues {save.evidenceFound}/{save.totalEvidence} · Contradictions {save.contradictionsFound}
                    </div>
                  </button>
                ))}
              </div>
            </section>
          )}
        </main>
      </div>
    </div>
  );
}
