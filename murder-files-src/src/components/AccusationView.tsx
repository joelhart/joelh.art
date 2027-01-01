import { useState } from 'react';
import type { CaseTruth } from '../types/case';
import type { AccusationInput, InvestigationState } from '../types/state';
import { PortraitSvg } from './PortraitSvg';

interface AccusationViewProps {
  truth: CaseTruth;
  state: InvestigationState;
  onSubmitAccusation: (input: AccusationInput) => void;
  onCloseUnresolved: () => void;
}

export function AccusationView({
  truth,
  state,
  onSubmitAccusation,
  onCloseUnresolved,
}: AccusationViewProps) {
  const [suspectId, setSuspectId] = useState('');
  const [motiveCategory, setMotiveCategory] = useState('');
  const [methodId, setMethodId] = useState('');
  const [opportunityId, setOpportunityId] = useState('');
  const [selectedEvidence, setSelectedEvidence] = useState<string[]>([]);
  const [notes, setNotes] = useState('');
  const [confirming, setConfirming] = useState(false);

  const collected = truth.evidence.filter((e) => state.collectedEvidenceIds.includes(e.id));

  const toggleEvidence = (id: string) => {
    setSelectedEvidence((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const canSubmit = Boolean(suspectId && motiveCategory && methodId && opportunityId);

  const handleConfirm = () => {
    onSubmitAccusation({
      suspectId,
      motiveCategory,
      methodId,
      opportunityId,
      evidenceIds: selectedEvidence,
      notes: notes.trim(),
    });
  };

  return (
    <div className="space-y-6 max-w-4xl">
      <div>
        <div className="mf-mono text-xs uppercase tracking-[0.18em] text-[#df7878] mb-1">
          Final Prosecution Filing
        </div>
        <h2 className="mf-display text-3xl text-[#f0e7d8]">Formal Accusation</h2>
        <p className="text-sm text-[#a69986] mt-1">
          Identify the killer, motive, method, opportunity, and supporting exhibits. Filing closes this investigation and seals the official verdict.
        </p>
      </div>

      {/* 1. Suspect */}
      <section className="space-y-3">
        <h3 className="mf-mono text-xs uppercase tracking-[0.18em] text-[#c8964a]">
          1. Accused Suspect
        </h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
          {truth.suspects.map((s) => {
            const active = suspectId === s.id;
            return (
              <button
                key={s.id}
                type="button"
                onClick={() => {
                  setSuspectId(s.id);
                  setConfirming(false);
                }}
                className={`p-3 rounded-sm border text-left flex items-center gap-3 cursor-pointer transition-colors ${
                  active
                    ? 'bg-[#2a1816] border-[#c24141] text-[#f3eadb]'
                    : 'bg-[#171411] border-[#332c24] hover:border-[#554736] text-[#c7baa5]'
                }`}
              >
                <PortraitSvg spec={s.portrait} name={s.name} size={42} />
                <div className="min-w-0">
                  <div className="text-sm font-medium truncate">{s.name}</div>
                  <div className="text-xs text-[#9c8f7d] truncate">{s.occupation}</div>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* 2-4. Motive, Method, Opportunity */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <label className="block">
          <span className="block mf-mono text-xs uppercase tracking-[0.18em] text-[#c8964a] mb-2">
            2. Motive
          </span>
          <select
            value={motiveCategory}
            onChange={(e) => setMotiveCategory(e.target.value)}
            className="w-full min-h-[46px] px-3 bg-[#171411] border border-[#3d342a] rounded-sm text-sm text-[#e9e1d3]"
          >
            <option value="">Select motive...</option>
            {truth.motiveOptions.map((opt) => (
              <option key={opt.id} value={opt.id}>
                {opt.label}
              </option>
            ))}
          </select>
        </label>

        <label className="block">
          <span className="block mf-mono text-xs uppercase tracking-[0.18em] text-[#c8964a] mb-2">
            3. Murder Method
          </span>
          <select
            value={methodId}
            onChange={(e) => setMethodId(e.target.value)}
            className="w-full min-h-[46px] px-3 bg-[#171411] border border-[#3d342a] rounded-sm text-sm text-[#e9e1d3]"
          >
            <option value="">Select method...</option>
            {truth.methodOptions.map((opt) => (
              <option key={opt.id} value={opt.id}>
                {opt.label}
              </option>
            ))}
          </select>
        </label>

        <label className="block">
          <span className="block mf-mono text-xs uppercase tracking-[0.18em] text-[#c8964a] mb-2">
            4. Opportunity
          </span>
          <select
            value={opportunityId}
            onChange={(e) => setOpportunityId(e.target.value)}
            className="w-full min-h-[46px] px-3 bg-[#171411] border border-[#3d342a] rounded-sm text-sm text-[#e9e1d3]"
          >
            <option value="">Select opportunity...</option>
            {truth.opportunityOptions.map((opt) => (
              <option key={opt.id} value={opt.id}>
                {opt.label}
              </option>
            ))}
          </select>
        </label>
      </div>

      {/* 5. Supporting Exhibits */}
      <section className="space-y-3">
        <div className="flex items-baseline justify-between gap-2">
          <h3 className="mf-mono text-xs uppercase tracking-[0.18em] text-[#c8964a]">
            5. Supporting Evidence ({selectedEvidence.length} attached)
          </h3>
          <span className="text-xs text-[#9c8f7d]">Avoid attaching misleading clues.</span>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-64 overflow-y-auto pr-1">
          {collected.map((ev) => {
            const checked = selectedEvidence.includes(ev.id);
            return (
              <label
                key={ev.id}
                className={`p-3 rounded-sm border flex items-start gap-3 cursor-pointer ${
                  checked
                    ? 'bg-[#251f18] border-[#c8964a]'
                    : 'bg-[#171411] border-[#332c24] hover:border-[#554736]'
                }`}
              >
                <input
                  type="checkbox"
                  checked={checked}
                  onChange={() => toggleEvidence(ev.id)}
                  className="mt-1 accent-[#c8964a]"
                />
                <div className="min-w-0">
                  <div className="text-sm text-[#f0e7d8] font-medium">{ev.name}</div>
                  <div className="mf-mono text-[10px] text-[#9c8f7d] uppercase">
                    {ev.category}
                  </div>
                </div>
              </label>
            );
          })}
        </div>
      </section>

      <label className="block">
        <span className="block mf-mono text-xs uppercase tracking-[0.18em] text-[#a69986] mb-2">
          Closing Remarks (Optional)
        </span>
        <textarea
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          rows={3}
          placeholder="Summarize your closing argument for the case archive..."
          className="w-full p-3 bg-[#171411] border border-[#3d342a] rounded-sm text-sm text-[#e9e1d3]"
        />
      </label>

      <div className="pt-4 border-t border-[#2a231c] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <button
          type="button"
          onClick={onCloseUnresolved}
          className="min-h-[46px] px-5 bg-transparent hover:bg-[#1a1612] border border-[#3d342a] text-[#a69986] text-sm rounded-sm cursor-pointer"
        >
          Close as Unresolved
        </button>

        {!confirming ? (
          <button
            type="button"
            disabled={!canSubmit}
            onClick={() => setConfirming(true)}
            className="min-h-[48px] px-8 bg-[#b83f3f] hover:bg-[#cc4b4b] disabled:bg-[#2a241d] disabled:text-[#7d7263] text-[#f8f1e6] font-semibold text-sm rounded-sm transition-colors cursor-pointer"
          >
            File Formal Charge
          </button>
        ) : (
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setConfirming(false)}
              className="min-h-[46px] px-4 border border-[#3d342a] text-sm text-[#c7baa5] rounded-sm cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleConfirm}
              className="min-h-[48px] px-6 bg-[#c24141] hover:bg-[#d64e4e] text-white font-semibold text-sm rounded-sm cursor-pointer"
            >
              Confirm &amp; Seal Verdict
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
