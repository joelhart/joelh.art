import { useState } from 'react';
import type { CompletedCaseRecord, SaveSlotRecord } from '../types/archive';
import type { Difficulty, Era, ScenarioType } from '../types/case';

interface ArchiveViewProps {
  saves: SaveSlotRecord[];
  archive: CompletedCaseRecord[];
  onBack: () => void;
  onResumeSave: (save: SaveSlotRecord) => void;
  onDeleteSave: (caseId: string) => void;
  onReplayCase: (opts: { era: Era; difficulty: Difficulty; scenario: ScenarioType; seed: string }) => void;
}

const TIER_LABELS: Record<string, string> = {
  complete_solution: 'Solved',
  incomplete_reasoning: 'Incomplete',
  weak_evidence: 'Weak Proof',
  incorrect_accusation: 'Wrongful',
  inconclusive: 'Unresolved',
};

export function ArchiveView({
  saves,
  archive,
  onBack,
  onResumeSave,
  onDeleteSave,
  onReplayCase,
}: ArchiveViewProps) {
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  return (
    <div className="min-h-screen bg-[#0e0c0a] mf-desk-glow flex flex-col">
      <header className="w-full max-w-5xl mx-auto px-5 sm:px-8 h-16 flex items-center justify-between border-b border-[#2a231c] mf-safe-top">
        <button
          type="button"
          onClick={onBack}
          className="min-h-[44px] text-sm text-[#a69986] hover:text-[#e9e1d3] cursor-pointer"
        >
          ← Back to Office
        </button>
        <span className="mf-mono text-xs uppercase tracking-[0.18em] text-[#c8964a]">
          Case Archive
        </span>
      </header>

      <main className="flex-1 w-full max-w-5xl mx-auto px-5 sm:px-8 py-8 space-y-10">
        {/* Saved investigations */}
        <section className="space-y-4">
          <h1 className="mf-display text-3xl text-[#f0e7d8]">Saved Files</h1>
          {saves.length === 0 ? (
            <div className="p-6 bg-[#171411] border border-[#332c24] rounded-sm text-sm text-[#a69986]">
              No saved investigations in this browser yet. Start a new case from the office.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {saves.map((save) => (
                <div
                  key={save.id}
                  className="mf-surface-card p-5 bg-[#171411] border border-[#332c24] rounded-sm flex flex-col justify-between gap-4"
                >
                  <div>
                    <div className="flex items-baseline justify-between gap-2 mb-1">
                      <span className="mf-mono text-[11px] text-[#c8964a]">
                        {save.caseNumber} · {save.era} · {save.difficulty.toUpperCase()}
                      </span>
                      <span className="mf-mono text-[10px] uppercase text-[#9c8f7d]">
                        {save.status === 'active' ? 'Open' : TIER_LABELS[save.outcomeTier ?? 'inconclusive']}
                      </span>
                    </div>
                    <h2 className="mf-display text-xl text-[#f0e7d8]">{save.title}</h2>
                    <p className="text-xs text-[#a69986] mt-0.5">
                      Victim: {save.victimName} · Seed {save.seed}
                    </p>
                    <p className="mf-mono text-[11px] text-[#8d8170] mt-2">
                      Clues {save.evidenceFound}/{save.totalEvidence} · Contradictions {save.contradictionsFound}
                    </p>
                  </div>

                  <div className="flex items-center justify-between gap-2 pt-3 border-t border-[#29221b]">
                    <button
                      type="button"
                      onClick={() => onResumeSave(save)}
                      className="min-h-[42px] px-4 bg-[#c8964a] hover:bg-[#dca95c] text-[#14100b] font-semibold text-xs rounded-sm cursor-pointer"
                    >
                      {save.status === 'active' ? 'Continue Case' : 'Inspect Report'}
                    </button>

                    {confirmDeleteId === save.id ? (
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(null)}
                          className="min-h-[38px] px-2.5 text-xs border border-[#3d342a] text-[#a69986] rounded-sm cursor-pointer"
                        >
                          Cancel
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            onDeleteSave(save.id);
                            setConfirmDeleteId(null);
                          }}
                          className="min-h-[38px] px-2.5 text-xs bg-[#962f2f] text-white rounded-sm cursor-pointer"
                        >
                          Delete
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(save.id)}
                        className="min-h-[38px] px-2.5 text-xs text-[#8d8170] hover:text-[#df7878] cursor-pointer"
                      >
                        Remove
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Completed Cases Ledger */}
        <section className="space-y-4">
          <h2 className="mf-display text-2xl text-[#f0e7d8]">Completed Case Ledger</h2>
          {archive.length === 0 ? (
            <div className="p-6 bg-[#171411] border border-[#332c24] rounded-sm text-sm text-[#a69986]">
              Closed investigations and verdicts will appear here with replayable seeds.
            </div>
          ) : (
            <div className="overflow-x-auto border border-[#332c24] rounded-sm bg-[#171411]">
              <table className="w-full text-left text-xs min-w-[640px]">
                <thead className="bg-[#1d1813] border-b border-[#332c24]">
                  <tr>
                    <th className="p-3 mf-mono uppercase tracking-wider text-[#a69986]">Case</th>
                    <th className="p-3 mf-mono uppercase tracking-wider text-[#a69986]">Verdict</th>
                    <th className="p-3 mf-mono uppercase tracking-wider text-[#a69986]">Score</th>
                    <th className="p-3 mf-mono uppercase tracking-wider text-[#a69986]">Culprit</th>
                    <th className="p-3 mf-mono uppercase tracking-wider text-[#a69986]">Seed</th>
                    <th className="p-3" />
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#28211b]">
                  {archive.map((rec) => (
                    <tr key={rec.id}>
                      <td className="p-3">
                        <div className="font-medium text-[#f0e7d8]">{rec.title}</div>
                        <div className="text-[#8d8170]">
                          {rec.era} · {rec.difficulty}
                        </div>
                      </td>
                      <td className="p-3 mf-mono text-[#c8964a]">
                        {TIER_LABELS[rec.tier] ?? rec.tier}
                      </td>
                      <td className="p-3 mf-mono text-[#f0e7d8]">{rec.score}/100</td>
                      <td className="p-3 text-[#c7baa5]">{rec.culpritName}</td>
                      <td className="p-3 mf-mono text-[#9c8f7d]">{rec.seed}</td>
                      <td className="p-3 text-right">
                        <button
                          type="button"
                          onClick={() =>
                            onReplayCase({
                              era: rec.era,
                              difficulty: rec.difficulty,
                              scenario: rec.scenario,
                              seed: rec.seed,
                            })
                          }
                          className="min-h-[34px] px-3 border border-[#3d342a] hover:border-[#c8964a] text-[#d9ccb7] rounded-sm cursor-pointer whitespace-nowrap"
                        >
                          Replay Seed
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </main>
    </div>
  );
}
