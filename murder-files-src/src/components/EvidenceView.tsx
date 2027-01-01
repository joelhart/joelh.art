import { useMemo, useState } from 'react';
import type { CaseTruth, EvidenceCategory, EvidenceItem } from '../types/case';
import type { InvestigationState } from '../types/state';

interface EvidenceViewProps {
  truth: CaseTruth;
  state: InvestigationState;
  onCompleteAnalysis: (evidenceId: string) => void;
  onCombineEvidence: (evidenceA: string, evidenceB: string) => void;
  onPinToBoard: (ev: EvidenceItem) => void;
}

const CATEGORIES: Array<{ id: EvidenceCategory | 'all'; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'physical', label: 'Physical' },
  { id: 'forensic', label: 'Forensic' },
  { id: 'documentary', label: 'Documents' },
  { id: 'photographic', label: 'Photos' },
  { id: 'financial', label: 'Financial' },
  { id: 'digital', label: 'Digital' },
  { id: 'circumstantial', label: 'Circumstantial' },
  { id: 'witness', label: 'Witness' },
];

const RELIABILITY_LABELS: Record<string, string> = {
  verified: 'Verified',
  circumstantial: 'Circumstantial',
  unreliable_witness: 'Unreliable Witness',
  misleading: 'Questionable',
};

export function EvidenceView({
  truth,
  state,
  onCompleteAnalysis,
  onCombineEvidence,
  onPinToBoard,
}: EvidenceViewProps) {
  const [category, setCategory] = useState<EvidenceCategory | 'all'>('all');
  const [query, setQuery] = useState('');
  const [selectedId, setSelectedId] = useState<string | null>(
    state.collectedEvidenceIds[0] ?? null
  );
  const [docModalItem, setDocModalItem] = useState<EvidenceItem | null>(null);
  const [matchFeedback, setMatchFeedback] = useState<string | null>(null);
  const [activeHotspotId, setActiveHotspotId] = useState<string | null>(null);
  const [comboA, setComboA] = useState<string>('');
  const [comboB, setComboB] = useState<string>('');

  const collected = useMemo(
    () => truth.evidence.filter((e) => state.collectedEvidenceIds.includes(e.id)),
    [truth.evidence, state.collectedEvidenceIds]
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return collected.filter((e) => {
      if (category !== 'all' && e.category !== category) return false;
      if (!q) return true;
      return (
        e.name.toLowerCase().includes(q) ||
        e.shortDesc.toLowerCase().includes(q) ||
        e.fullDesc.toLowerCase().includes(q) ||
        e.category.toLowerCase().includes(q)
      );
    });
  }, [collected, category, query]);

  const selected =
    collected.find((e) => e.id === selectedId) ?? filtered[0] ?? collected[0] ?? null;

  const isAnalyzed = selected ? state.analyzedEvidenceIds.includes(selected.id) : false;

  const handleMatchChoice = (ev: EvidenceItem, isMatch: boolean, label: string) => {
    if (isMatch) {
      setMatchFeedback(`Match confirmed: ${label}`);
      onCompleteAnalysis(ev.id);
    } else {
      setMatchFeedback(`No definitive match with ${label}. Compare the ridge and ink profile again.`);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <div>
          <h2 className="mf-display text-2xl text-[#f0e7d8]">Evidence Locker &amp; Forensic Lab</h2>
          <p className="text-sm text-[#a69986]">
            Inspect documents, verify forensic samples, and compare paired clues for breakthroughs.
          </p>
        </div>
        <span className="mf-mono text-xs text-[#c8964a]">
          {collected.length} / {truth.evidence.length} collected
        </span>
      </div>

      {/* Filter & search bar */}
      <div className="space-y-3">
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search collected clues..."
          aria-label="Search evidence"
          className="w-full sm:max-w-sm min-h-[44px] px-3.5 bg-[#171411] border border-[#332c24] rounded-sm text-sm text-[#e9e1d3] placeholder:text-[#7d7263]"
        />
        <div className="flex gap-1.5 overflow-x-auto pb-1">
          {CATEGORIES.map((cat) => {
            const active = category === cat.id;
            return (
              <button
                key={cat.id}
                type="button"
                onClick={() => setCategory(cat.id)}
                className={`min-h-[40px] px-3 text-xs mf-mono uppercase tracking-wider rounded-sm border shrink-0 cursor-pointer transition-colors ${
                  active
                    ? 'bg-[#261f17] border-[#c8964a] text-[#f0e7d8]'
                    : 'bg-[#171411] border-[#332c24] text-[#a69986] hover:text-[#e9e1d3]'
                }`}
              >
                {cat.label}
              </button>
            );
          })}
        </div>
      </div>

      {collected.length === 0 ? (
        <div className="p-8 bg-[#171411] border border-[#332c24] rounded-sm text-center text-sm text-[#a69986]">
          No evidence collected yet. Examine and search rooms in Locations to recover physical clues.
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* Clue list */}
          <div className="lg:col-span-5 space-y-2 max-h-[58vh] overflow-y-auto pr-1">
            {filtered.map((ev) => {
              const active = selected?.id === ev.id;
              const analyzed = state.analyzedEvidenceIds.includes(ev.id);
              return (
                <button
                  key={ev.id}
                  type="button"
                  onClick={() => {
                    setSelectedId(ev.id);
                    setMatchFeedback(null);
                    setActiveHotspotId(null);
                  }}
                  className={`w-full text-left p-4 rounded-sm border transition-colors cursor-pointer ${
                    active
                      ? 'bg-[#241e17] border-[#c8964a]'
                      : 'bg-[#171411] border-[#332c24] hover:border-[#554736]'
                  }`}
                >
                  <div className="flex items-baseline justify-between gap-2 mb-1">
                    <span className="mf-display text-base text-[#f0e7d8] leading-snug">
                      {ev.name}
                    </span>
                    <span className="mf-mono text-[10px] uppercase text-[#c8964a] shrink-0">
                      {ev.category}
                    </span>
                  </div>
                  <p className="text-xs text-[#b4a691] line-clamp-2">{ev.shortDesc}</p>
                  <div className="mf-mono text-[10px] text-[#8d8170] mt-1.5 flex gap-3">
                    <span>{RELIABILITY_LABELS[ev.reliability]}</span>
                    {ev.analysis && (
                      <span className={analyzed ? 'text-[#84b393]' : 'text-[#c8964a]'}>
                        {analyzed ? 'Lab verified' : 'Lab ready'}
                      </span>
                    )}
                  </div>
                </button>
              );
            })}
          </div>

          {/* Selected detail & forensic lab */}
          {selected && (
            <section className="lg:col-span-7 mf-surface-card bg-[#171411] border border-[#3d342a] rounded-sm p-5 space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#2b241c] pb-3">
                <div>
                  <div className="mf-mono text-[11px] uppercase tracking-[0.16em] text-[#c8964a]">
                    {selected.category} · {RELIABILITY_LABELS[selected.reliability]}
                    {selected.timestampLabel ? ` · ${selected.timestampLabel}` : ''}
                  </div>
                  <h3 className="mf-display text-2xl text-[#f0e7d8] mt-0.5">
                    {selected.name}
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => onPinToBoard(selected)}
                  className="min-h-[40px] px-3 bg-[#201c17] hover:bg-[#2a241d] border border-[#3d342a] text-xs text-[#d9ccb7] rounded-sm cursor-pointer"
                >
                  Pin to Board
                </button>
              </div>

              <p className="text-sm text-[#d9ccb7] leading-relaxed">{selected.fullDesc}</p>

              {selected.relevantSuspectIds.length > 0 && (
                <div className="text-xs text-[#a69986]">
                  Connected suspects:{' '}
                  <span className="text-[#e9e1d3]">
                    {selected.relevantSuspectIds
                      .map((id) => truth.suspects.find((s) => s.id === id)?.name ?? id)
                      .join(', ')}
                  </span>
                </div>
              )}

              {selected.documentText && (
                <button
                  type="button"
                  onClick={() => setDocModalItem(selected)}
                  className="min-h-[44px] px-4 bg-[#241e16] hover:bg-[#2f271d] border border-[#5f4d35] text-sm text-[#f0e7d8] rounded-sm cursor-pointer"
                >
                  Read Original Document
                </button>
              )}

              {/* Forensic Lab Panel */}
              {selected.analysis && (
                <div className="pt-4 border-t border-[#2b241c] space-y-3">
                  <div className="flex items-baseline justify-between gap-2">
                    <h4 className="mf-mono text-xs uppercase tracking-[0.18em] text-[#c8964a]">
                      Forensic Analysis · {selected.analysis.method}
                    </h4>
                    <span className="mf-mono text-[11px] text-[#9c8f7d]">
                      {isAnalyzed ? 'Complete' : 'Pending'}
                    </span>
                  </div>
                  <p className="text-sm text-[#c7baa5]">{selected.analysis.prompt}</p>
                  <p className="text-xs text-[#9c8f7d]">{selected.analysis.rawSummary}</p>

                  {/* Interactive match options (fingerprints / handwriting / financial) */}
                  {selected.analysis.matchOptions && !isAnalyzed && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {selected.analysis.matchOptions.map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => handleMatchChoice(selected, opt.isMatch, opt.label)}
                          className="min-h-[52px] p-3 text-left bg-[#1d1813] hover:bg-[#28211a] border border-[#3d342a] rounded-sm cursor-pointer"
                        >
                          <div className="text-sm font-medium text-[#f0e7d8]">{opt.label}</div>
                          <div className="text-xs text-[#9c8f7d]">{opt.detail}</div>
                        </button>
                      ))}
                    </div>
                  )}

                  {/* Interactive photo hotspot magnifier SVG */}
                  {selected.analysis.hotspots && selected.analysis.hotspots.length > 0 && (
                    <div className="space-y-2">
                      <div className="relative aspect-[16/9] rounded-sm overflow-hidden border border-[#3d342a] bg-[#0e0c0a]">
                        <img
                          src={
                            truth.rooms.find((r) => r.id === selected.locationId)?.imageUrl ??
                            truth.heroImageUrl
                          }
                          alt="Forensic photo plate"
                          className="w-full h-full object-cover opacity-70"
                        />
                        <svg viewBox="0 0 100 100" className="absolute inset-0 w-full h-full">
                          {selected.analysis.hotspots.map((hs) => (
                            <g
                              key={hs.id}
                              onClick={() => {
                                setActiveHotspotId(hs.id);
                                onCompleteAnalysis(selected.id);
                              }}
                              className="cursor-pointer"
                            >
                              <circle
                                cx={hs.x}
                                cy={hs.y}
                                r={activeHotspotId === hs.id ? 6.5 : 5.5}
                                fill="rgba(200,150,74,0.22)"
                                stroke="#dca95c"
                                strokeWidth="1.2"
                              />
                              <circle cx={hs.x} cy={hs.y} r="1.4" fill="#dca95c" />
                            </g>
                          ))}
                        </svg>
                      </div>
                      {activeHotspotId && (
                        <div className="p-3 bg-[#201b14] border border-[#5f4d35] rounded-sm text-xs text-[#e9e1d3]">
                          {selected.analysis.hotspots.find((h) => h.id === activeHotspotId)?.note}
                        </div>
                      )}
                    </div>
                  )}

                  {matchFeedback && (
                    <div className="text-xs mf-mono text-[#dfa964]">{matchFeedback}</div>
                  )}

                  {!isAnalyzed ? (
                    <button
                      type="button"
                      onClick={() => onCompleteAnalysis(selected.id)}
                      className="min-h-[44px] px-4 bg-[#c8964a] hover:bg-[#dca95c] text-[#14100b] font-semibold text-sm rounded-sm cursor-pointer"
                    >
                      Run Lab Examination
                    </button>
                  ) : (
                    <div className="p-4 bg-[#142018] border border-[#3e644b] rounded-sm space-y-1">
                      <div className="mf-mono text-[11px] uppercase tracking-wider text-[#90c4a1]">
                        Verified Forensic Finding
                      </div>
                      <p className="text-sm text-[#e9e1d3]">{selected.analysis.finding}</p>
                      <p className="text-xs text-[#b7cfbe]">{selected.analysis.revealedFact}</p>
                    </div>
                  )}
                </div>
              )}
            </section>
          )}
        </div>
      )}

      {/* Clue Combination Bench */}
      <section className="p-5 bg-[#14110e] border border-[#332c24] rounded-sm space-y-4">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <div>
            <h3 className="mf-display text-xl text-[#f0e7d8]">Cross-Examine Two Clues</h3>
            <p className="text-xs text-[#a69986]">
              Pair two collected items to uncover hidden contradictions, timelines, or shared links.
            </p>
          </div>
          <span className="mf-mono text-xs text-[#c8964a]">
            {state.discoveredCombinationIds.length} / {truth.combinations.length} deductions made
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <select
            value={comboA}
            onChange={(e) => setComboA(e.target.value)}
            aria-label="First clue"
            className="min-h-[44px] px-3 bg-[#171411] border border-[#3d342a] rounded-sm text-sm text-[#e9e1d3]"
          >
            <option value="">Select first clue...</option>
            {collected.map((ev) => (
              <option key={ev.id} value={ev.id}>
                {ev.name}
              </option>
            ))}
          </select>
          <select
            value={comboB}
            onChange={(e) => setComboB(e.target.value)}
            aria-label="Second clue"
            className="min-h-[44px] px-3 bg-[#171411] border border-[#3d342a] rounded-sm text-sm text-[#e9e1d3]"
          >
            <option value="">Select second clue...</option>
            {collected.map((ev) => (
              <option key={ev.id} value={ev.id}>
                {ev.name}
              </option>
            ))}
          </select>
          <button
            type="button"
            disabled={!comboA || !comboB}
            onClick={() => onCombineEvidence(comboA, comboB)}
            className="min-h-[44px] px-5 bg-[#c8964a] hover:bg-[#dca95c] disabled:bg-[#2a241d] disabled:text-[#7d7263] text-[#14100b] font-semibold text-sm rounded-sm transition-colors cursor-pointer"
          >
            Compare Evidence
          </button>
        </div>

        {state.discoveredCombinationIds.length > 0 && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-2">
            {truth.combinations
              .filter((c) => state.discoveredCombinationIds.includes(c.id))
              .map((combo) => (
                <div
                  key={combo.id}
                  className="p-3.5 bg-[#1b1712] border border-[#5f4d35] rounded-sm text-sm"
                >
                  <div className="mf-mono text-[10px] uppercase tracking-wider text-[#c8964a] mb-1">
                    Confirmed Deduction
                  </div>
                  <div className="font-semibold text-[#f0e7d8]">{combo.title}</div>
                  <p className="text-xs text-[#c7baa5] mt-1 leading-relaxed">
                    {combo.conclusion}
                  </p>
                </div>
              ))}
          </div>
        )}
      </section>

      {/* Aged-paper Document Reader Modal */}
      {docModalItem && (
        <div
          className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label={docModalItem.name}
          onClick={() => setDocModalItem(null)}
        >
          <div
            className="mf-paper max-w-lg w-full rounded-sm p-6 sm:p-8 border border-[#bda986] max-h-[85vh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mf-mono text-[11px] uppercase tracking-[0.18em] text-[#6e5a3e] mb-1">
              Evidence Exhibit · {docModalItem.category}
            </div>
            <h3 className="mf-display text-2xl text-[#1e1812] mb-4">
              {docModalItem.name}
            </h3>
            <div className="mf-mono text-sm leading-relaxed whitespace-pre-wrap text-[#2b2218] border-y border-[#c4b190] py-4">
              {docModalItem.documentText}
            </div>
            <div className="mt-5 flex justify-end">
              <button
                type="button"
                onClick={() => setDocModalItem(null)}
                className="min-h-[44px] px-5 bg-[#261f17] hover:bg-[#332a20] text-[#f0e7d8] text-sm rounded-sm cursor-pointer"
              >
                Close Exhibit
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
