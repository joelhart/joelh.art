import type { CaseTruth } from '../types/case';
import type { AccusationResult, InvestigationState } from '../types/state';
import { PortraitSvg } from './PortraitSvg';

interface ConclusionViewProps {
  truth: CaseTruth;
  state: InvestigationState;
  result: AccusationResult;
  onReplaySeed: () => void;
  onNewCase: () => void;
  onOpenArchive: () => void;
  onReturnOffice: () => void;
}

const STAMP_LABELS: Record<string, { label: string; color: string }> = {
  complete_solution: { label: 'Case Closed · Solved', color: 'text-[#6ea37f]' },
  incomplete_reasoning: { label: 'Closed · Incomplete', color: 'text-[#c8964a]' },
  weak_evidence: { label: 'Closed · Weak Case', color: 'text-[#c8964a]' },
  incorrect_accusation: { label: 'Wrongful Charge', color: 'text-[#df5a5a]' },
  inconclusive: { label: 'Unresolved File', color: 'text-[#9c8f7d]' },
};

export function ConclusionView({
  truth,
  state,
  result,
  onReplaySeed,
  onNewCase,
  onOpenArchive,
  onReturnOffice,
}: ConclusionViewProps) {
  const culprit = truth.suspects.find((s) => s.id === truth.solution.culpritId);
  const stamp = STAMP_LABELS[result.tier] ?? STAMP_LABELS.inconclusive;
  const redHerrings = truth.evidence.filter((e) => e.isRedHerring);
  const innocentLiars = truth.suspects.filter((s) => !s.isCulprit && s.alibi.isLie);

  const mins = Math.floor(state.elapsedSeconds / 60);
  const secs = state.elapsedSeconds % 60;

  return (
    <div className="min-h-screen bg-[#0e0c0a] mf-desk-glow flex flex-col">
      <main className="flex-1 w-full max-w-4xl mx-auto px-5 sm:px-8 py-10 space-y-8">
        {/* Verdict dossier header */}
        <section className="mf-paper rounded-sm p-6 sm:p-8 border border-[#bda986] space-y-5">
          <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#c2b090] pb-4">
            <div>
              <div className="mf-mono text-[11px] uppercase tracking-[0.2em] text-[#6d593e]">
                {truth.caseNumber} · Final Case Report
              </div>
              <h1 className="mf-display text-3xl sm:text-4xl text-[#1e1812] mt-1">
                {result.headline}
              </h1>
              <p className="text-sm text-[#4e4233] mt-1.5 max-w-xl leading-relaxed">
                {result.summary}
              </p>
            </div>
            <div className={`mf-stamp px-4 py-2 text-xs font-bold shrink-0 ${stamp.color}`}>
              {stamp.label}
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 text-sm">
            <div>
              <div className="mf-mono text-[10px] uppercase tracking-wider text-[#6d593e]">
                Score
              </div>
              <div className="mf-mono text-2xl font-bold text-[#1e1812]">{result.score}/100</div>
            </div>
            <div>
              <div className="mf-mono text-[10px] uppercase tracking-wider text-[#6d593e]">
                Evidence Found
              </div>
              <div className="mf-mono text-xl font-semibold text-[#1e1812]">
                {state.collectedEvidenceIds.length}/{truth.evidence.length}
              </div>
            </div>
            <div>
              <div className="mf-mono text-[10px] uppercase tracking-wider text-[#6d593e]">
                Contradictions
              </div>
              <div className="mf-mono text-xl font-semibold text-[#1e1812]">
                {state.foundContradictionIds.length}
              </div>
            </div>
            <div>
              <div className="mf-mono text-[10px] uppercase tracking-wider text-[#6d593e]">
                Time Spent
              </div>
              <div className="mf-mono text-xl font-semibold text-[#1e1812]">
                {mins}m {String(secs).padStart(2, '0')}s
              </div>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-3 border-t border-[#c2b090] text-xs mf-mono">
            <span className={result.culpritCorrect ? 'text-[#2b633c]' : 'text-[#9e2c2c]'}>
              Culprit: {result.culpritCorrect ? 'Correct' : 'Incorrect'}
            </span>
            <span className={result.motiveCorrect ? 'text-[#2b633c]' : 'text-[#9e2c2c]'}>
              Motive: {result.motiveCorrect ? 'Correct' : 'Missed'}
            </span>
            <span className={result.methodCorrect ? 'text-[#2b633c]' : 'text-[#9e2c2c]'}>
              Method: {result.methodCorrect ? 'Correct' : 'Missed'}
            </span>
            <span className={result.opportunityCorrect ? 'text-[#2b633c]' : 'text-[#9e2c2c]'}>
              Opportunity: {result.opportunityCorrect ? 'Correct' : 'Missed'}
            </span>
          </div>
        </section>

        {/* Full Truth Reconstruction */}
        {culprit && (
          <section className="p-6 bg-[#171411] border border-[#3d342a] rounded-sm space-y-4">
            <div className="flex items-start gap-4 border-b border-[#2a231c] pb-4">
              <PortraitSvg spec={culprit.portrait} name={culprit.name} size={72} />
              <div>
                <div className="mf-mono text-xs uppercase tracking-[0.18em] text-[#df7878]">
                  The True Culprit
                </div>
                <h2 className="mf-display text-2xl text-[#f0e7d8]">{culprit.name}</h2>
                <div className="text-sm text-[#a69986]">
                  {culprit.occupation} · {culprit.relationshipToVictim}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm leading-relaxed">
              <div>
                <div className="mf-mono text-[11px] uppercase tracking-wider text-[#c8964a] mb-1">
                  Motive
                </div>
                <p className="text-[#d3c7b4]">{truth.solution.motiveSummary}</p>
              </div>
              <div>
                <div className="mf-mono text-[11px] uppercase tracking-wider text-[#c8964a] mb-1">
                  Method &amp; Weapon
                </div>
                <p className="text-[#d3c7b4]">
                  {truth.solution.methodSummary} ({truth.solution.weapon})
                </p>
              </div>
              <div>
                <div className="mf-mono text-[11px] uppercase tracking-wider text-[#c8964a] mb-1">
                  Opportunity
                </div>
                <p className="text-[#d3c7b4]">{truth.solution.opportunitySummary}</p>
              </div>
              <div>
                <div className="mf-mono text-[11px] uppercase tracking-wider text-[#c8964a] mb-1">
                  Concealment Attempt
                </div>
                <p className="text-[#d3c7b4]">{truth.solution.concealmentSummary}</p>
              </div>
            </div>

            <div className="pt-3 border-t border-[#2a231c]">
              <div className="mf-mono text-[11px] uppercase tracking-wider text-[#a69986] mb-2">
                Actual Sequence of Events
              </div>
              <ul className="space-y-1.5 text-sm">
                {truth.solution.sequenceOfEvents.map((step, idx) => (
                  <li key={idx} className="flex gap-4">
                    <span className="mf-mono text-xs text-[#c8964a] w-24 shrink-0">
                      {step.timeSlot}
                    </span>
                    <span className="text-[#d3c7b4]">{step.event}</span>
                  </li>
                ))}
              </ul>
            </div>
          </section>
        )}

        {/* Innocent liars & Red Herrings */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          <section className="p-5 bg-[#171411] border border-[#332c24] rounded-sm space-y-3">
            <h3 className="mf-mono text-xs uppercase tracking-[0.18em] text-[#c8964a]">
              Unrelated Secrets &amp; Innocent Liars
            </h3>
            {innocentLiars.length === 0 ? (
              <p className="text-sm text-[#9c8f7d]">No other suspects falsified their primary alibi.</p>
            ) : (
              <ul className="space-y-2.5 text-sm">
                {innocentLiars.map((s) => (
                  <li key={s.id}>
                    <div className="font-medium text-[#f0e7d8]">{s.name}</div>
                    <p className="text-xs text-[#b9ab96]">{s.alibi.lieReason}</p>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className="p-5 bg-[#171411] border border-[#332c24] rounded-sm space-y-3">
            <h3 className="mf-mono text-xs uppercase tracking-[0.18em] text-[#a69986]">
              Red Herrings Explained
            </h3>
            {redHerrings.length === 0 ? (
              <p className="text-sm text-[#9c8f7d]">No misleading clues featured in this file.</p>
            ) : (
              <ul className="space-y-2.5 text-sm">
                {redHerrings.map((ev) => (
                  <li key={ev.id}>
                    <div className="font-medium text-[#f0e7d8]">{ev.name}</div>
                    <p className="text-xs text-[#b9ab96]">
                      {ev.redHerringExplanation ?? 'An unrelated detail that only appeared suspicious.'}
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>

        {/* Missed Key Evidence */}
        {result.missedEvidenceIds.length > 0 && (
          <section className="p-5 bg-[#171411] border border-[#332c24] rounded-sm space-y-2">
            <h3 className="mf-mono text-xs uppercase tracking-[0.18em] text-[#a69986]">
              Key Proof Not Attached ({result.missedEvidenceIds.length})
            </h3>
            <ul className="space-y-1 text-sm text-[#c7baa5]">
              {result.missedEvidenceIds.map((id) => {
                const ev = truth.evidence.find((e) => e.id === id);
                return (
                  <li key={id}>
                    <span className="text-[#f0e7d8]">{ev?.name ?? id}</span> — {ev?.shortDesc}
                  </li>
                );
              })}
            </ul>
          </section>
        )}

        {/* Next actions */}
        <div className="flex flex-wrap gap-3 pt-2">
          <button
            type="button"
            onClick={onNewCase}
            className="min-h-[48px] px-7 bg-[#c8964a] hover:bg-[#dca95c] text-[#14100b] font-semibold text-sm rounded-sm cursor-pointer"
          >
            New Case
          </button>
          <button
            type="button"
            onClick={onReplaySeed}
            className="min-h-[48px] px-5 bg-[#201c17] hover:bg-[#2a241d] border border-[#4a3e30] text-[#f0e7d8] text-sm rounded-sm cursor-pointer"
          >
            Replay Seed: {truth.seed}
          </button>
          <button
            type="button"
            onClick={onOpenArchive}
            className="min-h-[48px] px-5 bg-transparent hover:bg-[#1a1612] border border-[#3d342a] text-[#c7baa5] text-sm rounded-sm cursor-pointer"
          >
            Case Archive
          </button>
          <button
            type="button"
            onClick={onReturnOffice}
            className="min-h-[48px] px-5 bg-transparent hover:bg-[#1a1612] border border-[#3d342a] text-[#a69986] text-sm rounded-sm cursor-pointer"
          >
            Return to Office
          </button>
        </div>
      </main>
    </div>
  );
}
