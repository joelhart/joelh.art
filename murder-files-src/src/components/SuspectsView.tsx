import { useState } from 'react';
import type { CaseTruth, Suspect } from '../types/case';
import type { InvestigationState } from '../types/state';
import { PortraitSvg } from './PortraitSvg';

interface SuspectsViewProps {
  truth: CaseTruth;
  state: InvestigationState;
  onInterrogate: (suspectId: string) => void;
  onPinToBoard: (suspect: Suspect) => void;
}

const STANCE_LABELS: Record<string, string> = {
  guarded: 'Guarded',
  cooperative: 'Cooperative',
  defensive: 'Defensive',
  rattled: 'Rattled',
  cornered: 'Cornered',
};

export function SuspectsView({
  truth,
  state,
  onInterrogate,
  onPinToBoard,
}: SuspectsViewProps) {
  const [selectedId, setSelectedId] = useState<string | null>(truth.suspects[0]?.id ?? null);
  const selected = truth.suspects.find((s) => s.id === selectedId) ?? truth.suspects[0];

  const getRoomName = (roomId: string) =>
    truth.rooms.find((r) => r.id === roomId)?.name ?? 'Unknown wing';

  const getSuspectContradictions = (suspectId: string) =>
    truth.contradictions.filter(
      (c) => c.suspectId === suspectId && state.foundContradictionIds.includes(c.id)
    );

  const getSuspectClues = (suspectId: string) =>
    truth.evidence.filter(
      (e) =>
        state.collectedEvidenceIds.includes(e.id) &&
        e.relevantSuspectIds.includes(suspectId)
    );

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <div>
          <h2 className="mf-display text-2xl text-[#f0e7d8]">Suspect Directory</h2>
          <p className="text-sm text-[#a69986]">
            Review profiles, relationships, and revealed secrets. Not every lie points to murder.
          </p>
        </div>
        <span className="mf-mono text-xs text-[#9c8f7d]">
          {state.interviewedSuspectIds.length} / {truth.suspects.length} interviewed
        </span>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Suspect cards list */}
        <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-2 gap-3">
          {truth.suspects.map((suspect) => {
            const active = selected?.id === suspect.id;
            const stance = state.suspectStances[suspect.id] ?? 'guarded';
            const caught = getSuspectContradictions(suspect.id).length;
            const interviewed = state.interviewedSuspectIds.includes(suspect.id);

            return (
              <button
                key={suspect.id}
                type="button"
                onClick={() => setSelectedId(suspect.id)}
                className={`mf-surface-card text-left p-4 rounded-sm border transition-colors cursor-pointer flex gap-3.5 ${
                  active
                    ? 'bg-[#241e17] border-[#c8964a]'
                    : 'bg-[#171411] border-[#332c24] hover:border-[#554736]'
                }`}
              >
                <PortraitSvg spec={suspect.portrait} name={suspect.name} size={62} />
                <div className="min-w-0 flex-1">
                  <div className="mf-display text-base text-[#f0e7d8] leading-snug truncate">
                    {suspect.name}
                  </div>
                  <div className="text-xs text-[#a69986] truncate">
                    {suspect.occupation}, {suspect.age}
                  </div>
                  <div className="text-xs text-[#c7baa5] mt-1 truncate">
                    {suspect.relationshipToVictim}
                  </div>
                  <div className="mf-mono text-[11px] mt-1.5 flex flex-wrap gap-x-2.5 gap-y-0.5 text-[#9c8f7d]">
                    <span>{interviewed ? STANCE_LABELS[stance] : 'Uninterviewed'}</span>
                    {caught > 0 && (
                      <span className="text-[#df7878]">
                        {caught} contradiction{caught > 1 ? 's' : ''}
                      </span>
                    )}
                  </div>
                </div>
              </button>
            );
          })}
        </div>

        {/* Selected dossier panel */}
        {selected && (
          <aside className="lg:col-span-5 mf-surface-card bg-[#171411] border border-[#3d342a] rounded-sm p-5 space-y-4">
            <div className="flex items-start gap-4 border-b border-[#2b241c] pb-4">
              <PortraitSvg spec={selected.portrait} name={selected.name} size={78} />
              <div className="min-w-0 flex-1">
                <div className="mf-mono text-[11px] uppercase tracking-[0.16em] text-[#c8964a]">
                  {selected.personalityLabel} · {STANCE_LABELS[state.suspectStances[selected.id] ?? 'guarded']}
                </div>
                <h3 className="mf-display text-2xl text-[#f0e7d8] leading-tight">
                  {selected.name}
                </h3>
                <div className="text-sm text-[#a69986]">
                  {selected.occupation} · Age {selected.age}
                </div>
              </div>
            </div>

            <div className="space-y-3 text-sm leading-relaxed">
              <div>
                <div className="mf-mono text-[11px] uppercase tracking-wider text-[#9c8f7d] mb-0.5">
                  Appearance &amp; Bearing
                </div>
                <p className="text-[#d3c7b4]">{selected.appearance}</p>
              </div>
              <div>
                <div className="mf-mono text-[11px] uppercase tracking-wider text-[#9c8f7d] mb-0.5">
                  Background
                </div>
                <p className="text-[#d3c7b4]">{selected.background}</p>
              </div>
              <div>
                <div className="mf-mono text-[11px] uppercase tracking-wider text-[#9c8f7d] mb-0.5">
                  Tie to {truth.victim.name}
                </div>
                <p className="text-[#d3c7b4]">{selected.relationshipDetail}</p>
              </div>
              <div>
                <div className="mf-mono text-[11px] uppercase tracking-wider text-[#9c8f7d] mb-0.5">
                  Stated Alibi ({selected.alibi.timeSlot})
                </div>
                <p className="text-[#d3c7b4]">
                  {state.askedTopicsBySuspect[selected.id]?.includes('alibi')
                    ? `Claims to have been in ${getRoomName(selected.alibi.claimedLocationId)} — ${selected.alibi.claimedActivity}`
                    : 'Not yet questioned about whereabouts.'}
                </p>
              </div>
            </div>

            {/* Revealed secrets & contradictions */}
            {selected.secrets.some((sec) => state.unlockedSecretIds.includes(sec.id)) && (
              <div className="pt-3 border-t border-[#2b241c]">
                <div className="mf-mono text-[11px] uppercase tracking-wider text-[#df7878] mb-2">
                  Uncovered Secrets
                </div>
                <ul className="space-y-2 text-sm">
                  {selected.secrets
                    .filter((sec) => state.unlockedSecretIds.includes(sec.id))
                    .map((sec) => (
                      <li key={sec.id} className="text-[#e2d6c3]">
                        <span className="font-semibold text-[#f0e7d8]">{sec.title}:</span>{' '}
                        {sec.summary}
                      </li>
                    ))}
                </ul>
              </div>
            )}

            {getSuspectClues(selected.id).length > 0 && (
              <div className="pt-3 border-t border-[#2b241c]">
                <div className="mf-mono text-[11px] uppercase tracking-wider text-[#c8964a] mb-1.5">
                  Linked Evidence ({getSuspectClues(selected.id).length})
                </div>
                <ul className="space-y-1 text-xs text-[#c7baa5]">
                  {getSuspectClues(selected.id).map((ev) => (
                    <li key={ev.id}>
                      {ev.name} <span className="text-[#8d8170]">({ev.category})</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {/* Relationships */}
            {truth.relationships.some(
              (r) => r.fromId === selected.id || r.toId === selected.id
            ) && (
              <div className="pt-3 border-t border-[#2b241c]">
                <div className="mf-mono text-[11px] uppercase tracking-wider text-[#9c8f7d] mb-1.5">
                  Known Connections
                </div>
                <ul className="space-y-1 text-xs text-[#c7baa5]">
                  {truth.relationships
                    .filter((r) => r.fromId === selected.id || r.toId === selected.id)
                    .slice(0, 4)
                    .map((r, idx) => {
                      const otherId = r.fromId === selected.id ? r.toId : r.fromId;
                      const other = truth.suspects.find((s) => s.id === otherId);
                      return (
                        <li key={idx}>
                          <span className="text-[#e9e1d3]">{other?.name ?? 'Unknown'}</span> — {r.label}
                        </li>
                      );
                    })}
                </ul>
              </div>
            )}

            <div className="flex flex-wrap gap-2 pt-3 border-t border-[#2b241c]">
              <button
                type="button"
                onClick={() => onInterrogate(selected.id)}
                className="flex-1 min-h-[44px] px-4 bg-[#c8964a] hover:bg-[#dca95c] text-[#14100b] font-semibold text-sm rounded-sm transition-colors cursor-pointer"
              >
                Interrogate
              </button>
              <button
                type="button"
                onClick={() => onPinToBoard(selected)}
                className="min-h-[44px] px-4 bg-[#201c17] hover:bg-[#2a241d] border border-[#3d342a] text-[#d9ccb7] text-sm rounded-sm transition-colors cursor-pointer"
              >
                Pin to Board
              </button>
            </div>
          </aside>
        )}
      </div>

      {/* Victim dossier reference footer */}
      <section className="p-5 bg-[#14110e] border border-[#2d261f] rounded-sm flex flex-col sm:flex-row gap-4 items-start">
        <PortraitSvg spec={truth.victim.portrait} name={truth.victim.name} size={60} />
        <div className="space-y-1 text-sm">
          <div className="mf-mono text-[11px] uppercase tracking-[0.16em] text-[#c8964a]">
            Victim File
          </div>
          <div className="mf-display text-lg text-[#f0e7d8]">
            {truth.victim.name}, {truth.victim.age} — {truth.victim.occupation}
          </div>
          <p className="text-[#b9ab96] leading-relaxed">{truth.victim.background}</p>
          <p className="text-xs text-[#9c8f7d]">
            Financial status: {truth.victim.financialStatus}
          </p>
        </div>
      </section>
    </div>
  );
}
