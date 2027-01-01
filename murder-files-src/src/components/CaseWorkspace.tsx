import type { ReactNode } from 'react';
import type { WorkspaceTab } from '../types/archive';
import type { CaseTruth } from '../types/case';
import type { InvestigationState } from '../types/state';

interface CaseWorkspaceProps {
  truth: CaseTruth;
  state: InvestigationState;
  activeTab: WorkspaceTab;
  onChangeTab: (tab: WorkspaceTab) => void;
  onReturnOffice: () => void;
  toast: string | null;
  children: ReactNode;
}

const NAV_ITEMS: Array<{ id: WorkspaceTab; label: string; shortLabel: string }> = [
  { id: 'locations', label: 'Locations', shortLabel: 'Scene' },
  { id: 'suspects', label: 'Suspects', shortLabel: 'Suspects' },
  { id: 'interrogate', label: 'Interrogate', shortLabel: 'Talk' },
  { id: 'evidence', label: 'Evidence Lab', shortLabel: 'Clues' },
  { id: 'timeline', label: 'Timeline', shortLabel: 'Time' },
  { id: 'board', label: 'Evidence Board', shortLabel: 'Board' },
  { id: 'journal', label: 'Case Journal', shortLabel: 'Notes' },
];

export function CaseWorkspace({
  truth,
  state,
  activeTab,
  onChangeTab,
  onReturnOffice,
  toast,
  children,
}: CaseWorkspaceProps) {
  const mins = Math.floor(state.elapsedSeconds / 60);
  const secs = state.elapsedSeconds % 60;

  return (
    <div className="min-h-screen flex flex-col bg-[#0e0c0a] mf-desk-glow">
      {/* Single-line 3-zone top bar */}
      <header className="sticky top-0 z-30 bg-[#120f0c]/95 backdrop-blur border-b border-[#2c251d] mf-safe-top">
        <div className="h-14 px-3 sm:px-6 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={onReturnOffice}
              className="min-h-[40px] px-2.5 text-xs uppercase tracking-[0.14em] text-[#a69986] hover:text-[#e9e1d3] whitespace-nowrap cursor-pointer"
            >
              Office
            </button>
            <span className="hidden sm:inline text-[#3d342a]">|</span>
            <h1 className="mf-display text-base sm:text-lg text-[#f0e7d8] truncate">
              {truth.title}
            </h1>
          </div>

          <div className="hidden md:flex items-center gap-4 mf-mono text-xs text-[#a69986] whitespace-nowrap">
            <span>Clues {state.collectedEvidenceIds.length}/{truth.evidence.length}</span>
            <span>Lies {state.foundContradictionIds.length}</span>
            <span>{mins}:{String(secs).padStart(2, '0')}</span>
          </div>

          <button
            type="button"
            onClick={() => onChangeTab('accuse')}
            className={`min-h-[38px] px-3.5 text-xs font-semibold rounded-sm whitespace-nowrap cursor-pointer transition-colors ${
              activeTab === 'accuse'
                ? 'bg-[#c24141] text-white'
                : 'bg-[#2a1816] hover:bg-[#3a201d] border border-[#753939] text-[#f0c7c7]'
            }`}
          >
            Accuse
          </button>
        </div>
      </header>

      <div className="flex-1 flex min-h-0">
        {/* Desktop left rail */}
        <nav
          aria-label="Investigation tools"
          className="hidden lg:flex flex-col w-52 shrink-0 border-r border-[#2a231c] bg-[#120f0c] p-3 gap-1"
        >
          {NAV_ITEMS.map((item) => {
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onChangeTab(item.id)}
                className={`min-h-[44px] px-3.5 text-left text-sm rounded-sm transition-colors cursor-pointer whitespace-nowrap ${
                  active
                    ? 'bg-[#241e17] text-[#f0e7d8] border border-[#6e5638]'
                    : 'text-[#a69986] hover:text-[#e9e1d3] hover:bg-[#1a1612] border border-transparent'
                }`}
              >
                {item.label}
              </button>
            );
          })}

          <div className="mt-auto pt-4 border-t border-[#26201a] px-2 space-y-1 mf-mono text-[11px] text-[#8d8170]">
            <div>{truth.caseNumber}</div>
            <div>Seed: {truth.seed}</div>
            <div>{truth.eraLabel} · {truth.difficulty}</div>
          </div>
        </nav>

        {/* Main workspace content */}
        <main className="flex-1 min-w-0 px-4 sm:px-6 lg:px-8 py-6 pb-24 lg:pb-10 overflow-x-hidden">
          {toast && (
            <div
              role="status"
              aria-live="polite"
              className="mb-4 px-4 py-2.5 bg-[#231d15] border border-[#c8964a] rounded-sm text-xs mf-mono text-[#f0e7d8]"
            >
              {toast}
            </div>
          )}
          {children}
        </main>
      </div>

      {/* Mobile bottom navigation bar (compact, touch-friendly >=44px targets) */}
      <nav
        aria-label="Mobile investigation navigation"
        className="lg:hidden fixed inset-x-0 bottom-0 z-30 bg-[#120f0c]/96 backdrop-blur border-t border-[#2c251d] mf-safe-bottom"
      >
        <div className="flex overflow-x-auto">
          {NAV_ITEMS.map((item) => {
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onChangeTab(item.id)}
                className={`flex-1 min-w-[60px] min-h-[52px] px-1.5 flex items-center justify-center text-[11px] font-medium whitespace-nowrap cursor-pointer border-t-2 transition-colors ${
                  active
                    ? 'border-[#c8964a] text-[#f0e7d8] bg-[#1d1812]'
                    : 'border-transparent text-[#9c8f7d]'
                }`}
              >
                {item.shortLabel}
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
