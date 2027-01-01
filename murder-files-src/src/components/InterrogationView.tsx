import { useEffect, useRef, useState } from 'react';
import type { CaseTruth } from '../types/case';
import type { DialogueTopic, InvestigationState } from '../types/state';
import { TOPIC_LABELS } from '../engine/DialogueEngine';
import { PortraitSvg } from './PortraitSvg';

interface InterrogationViewProps {
  truth: CaseTruth;
  state: InvestigationState;
  activeSuspectId: string;
  aiBusy: boolean;
  onSelectSuspect: (suspectId: string) => void;
  onAskTopic: (suspectId: string, topic: DialogueTopic) => void;
  onPresentEvidence: (suspectId: string, evidenceId: string) => void;
}

const TOPICS: DialogueTopic[] = [
  'victim',
  'relationships',
  'alibi',
  'timeline',
  'other_suspects',
  'location',
  'challenge',
];

const STANCE_LABELS: Record<string, string> = {
  guarded: 'Guarded',
  cooperative: 'Cooperative',
  defensive: 'Defensive',
  rattled: 'Rattled',
  cornered: 'Cornered',
};

export function InterrogationView({
  truth,
  state,
  activeSuspectId,
  aiBusy,
  onSelectSuspect,
  onAskTopic,
  onPresentEvidence,
}: InterrogationViewProps) {
  const [showPresentDrawer, setShowPresentDrawer] = useState(false);
  const endRef = useRef<HTMLDivElement>(null);

  const suspect =
    truth.suspects.find((s) => s.id === activeSuspectId) ?? truth.suspects[0];
  const entries = state.transcripts.filter((t) => t.suspectId === suspect.id);
  const askedTopics = state.askedTopicsBySuspect[suspect.id] ?? [];
  const presentedIds = state.presentedBySuspect[suspect.id] ?? [];
  const stance = state.suspectStances[suspect.id] ?? 'guarded';

  const collectedEvidence = truth.evidence.filter((e) =>
    state.collectedEvidenceIds.includes(e.id)
  );

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [entries.length, suspect.id]);

  return (
    <div className="space-y-4">
      {/* Suspect horizontal switcher */}
      <div className="flex gap-2 overflow-x-auto pb-1">
        {truth.suspects.map((s) => {
          const active = s.id === suspect.id;
          const caught = truth.contradictions.some(
            (c) => c.suspectId === s.id && state.foundContradictionIds.includes(c.id)
          );
          return (
            <button
              key={s.id}
              type="button"
              onClick={() => {
                onSelectSuspect(s.id);
                setShowPresentDrawer(false);
              }}
              className={`min-h-[48px] px-3 py-1.5 rounded-sm border shrink-0 flex items-center gap-2.5 transition-colors cursor-pointer ${
                active
                  ? 'bg-[#251f18] border-[#c8964a] text-[#f0e7d8]'
                  : 'bg-[#171411] border-[#332c24] hover:border-[#554736] text-[#c7baa5]'
              }`}
            >
              <PortraitSvg spec={s.portrait} name={s.name} size={32} />
              <span className="text-left">
                <span className="block text-sm font-medium whitespace-nowrap">
                  {s.name.split(' ')[0]}
                </span>
                <span className="block mf-mono text-[10px] text-[#9c8f7d] whitespace-nowrap">
                  {caught ? 'Contradiction caught' : STANCE_LABELS[state.suspectStances[s.id] ?? 'guarded']}
                </span>
              </span>
            </button>
          );
        })}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        {/* Main interview room transcript */}
        <section className="lg:col-span-8 bg-[#14110e] border border-[#332c24] rounded-sm flex flex-col min-h-[420px] max-h-[62vh]">
          <div className="p-4 border-b border-[#2a231c] flex items-center justify-between gap-3 bg-[#191511]">
            <div className="flex items-center gap-3 min-w-0">
              <PortraitSvg spec={suspect.portrait} name={suspect.name} size={46} />
              <div className="min-w-0">
                <h2 className="mf-display text-xl text-[#f0e7d8] truncate">
                  {suspect.name}
                </h2>
                <div className="text-xs text-[#a69986] truncate">
                  {suspect.occupation} · {suspect.personalityLabel}
                </div>
              </div>
            </div>
            <span
              className={`mf-mono text-xs shrink-0 ${
                stance === 'cornered'
                  ? 'text-[#df7878]'
                  : stance === 'rattled'
                    ? 'text-[#dfa964]'
                    : 'text-[#a69986]'
              }`}
            >
              {STANCE_LABELS[stance]}
            </span>
          </div>

          <div className="flex-1 overflow-y-auto p-4 space-y-3">
            {entries.length === 0 ? (
              <div className="py-10 text-center text-sm text-[#9c8f7d]">
                <p className="mb-1 text-[#cbbda7] mf-display text-lg">
                  Interview Room Ready
                </p>
                <p>Select a questioning topic or present collected evidence to test {suspect.name}&apos;s account.</p>
              </div>
            ) : (
              entries.map((entry) => {
                if (entry.speaker === 'system') {
                  return (
                    <div
                      key={entry.id}
                      className="p-3 bg-[#241614] border border-[#6e3535] rounded-sm text-xs mf-mono text-[#efb4b4] leading-relaxed"
                    >
                      {entry.text}
                    </div>
                  );
                }
                const isDetective = entry.speaker === 'detective';
                return (
                  <div
                    key={entry.id}
                    className={`max-w-[90%] p-3.5 rounded-sm text-sm leading-relaxed ${
                      isDetective
                        ? 'ml-auto bg-[#231d16] border border-[#4d3f2f] text-[#e9e1d3]'
                        : 'mr-auto bg-[#1b1713] border border-[#322b23] text-[#f0e7d8]'
                    }`}
                  >
                    <div className="mf-mono text-[10px] uppercase tracking-[0.14em] text-[#a69986] mb-1">
                      {isDetective ? 'Detective' : suspect.name}
                      {entry.presentedEvidenceId ? ' · Evidence Presented' : ''}
                    </div>
                    <p>{entry.text}</p>
                  </div>
                );
              })
            )}
            {aiBusy && (
              <div className="text-xs mf-mono text-[#a69986]">
                Logging statement...
              </div>
            )}
            <div ref={endRef} />
          </div>
        </section>

        {/* Questioning & Present Evidence controls */}
        <aside className="lg:col-span-4 space-y-4">
          <div className="p-4 bg-[#171411] border border-[#332c24] rounded-sm">
            <h3 className="mf-mono text-xs uppercase tracking-[0.18em] text-[#c8964a] mb-3">
              Question Topics
            </h3>
            <div className="grid grid-cols-1 gap-2">
              {TOPICS.map((topic) => {
                const asked = askedTopics.includes(topic);
                return (
                  <button
                    key={topic}
                    type="button"
                    disabled={aiBusy}
                    onClick={() => onAskTopic(suspect.id, topic)}
                    className={`min-h-[44px] px-3.5 text-left text-sm rounded-sm border transition-colors cursor-pointer flex items-center justify-between gap-2 disabled:opacity-60 ${
                      asked
                        ? 'bg-[#1b1713] border-[#332c24] text-[#b4a691] hover:border-[#554736]'
                        : 'bg-[#221c16] border-[#4b3e2e] text-[#f0e7d8] hover:border-[#c8964a]'
                    }`}
                  >
                    <span>{TOPIC_LABELS[topic]}</span>
                    {asked && <span className="mf-mono text-[10px] text-[#7d7263]">Asked</span>}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="p-4 bg-[#171411] border border-[#332c24] rounded-sm">
            <button
              type="button"
              onClick={() => setShowPresentDrawer((v) => !v)}
              className="w-full min-h-[46px] px-4 bg-[#c8964a] hover:bg-[#dca95c] text-[#14100b] font-semibold text-sm rounded-sm transition-colors cursor-pointer"
            >
              {showPresentDrawer
                ? 'Hide Evidence Tray'
                : `Present Evidence (${collectedEvidence.length})`}
            </button>

            {showPresentDrawer && (
              <div className="mt-3 max-h-72 overflow-y-auto space-y-2 pr-1">
                {collectedEvidence.length === 0 ? (
                  <p className="text-xs text-[#9c8f7d] py-2">
                    Collect evidence from locations first to challenge suspect statements.
                  </p>
                ) : (
                  collectedEvidence.map((ev) => {
                    const alreadyPresented = presentedIds.includes(ev.id);
                    return (
                      <button
                        key={ev.id}
                        type="button"
                        onClick={() => {
                          onPresentEvidence(suspect.id, ev.id);
                          setShowPresentDrawer(false);
                        }}
                        className={`w-full text-left p-3 rounded-sm border transition-colors cursor-pointer ${
                          alreadyPresented
                            ? 'bg-[#181410] border-[#2e2720] text-[#9f9280]'
                            : 'bg-[#211b15] border-[#493d2e] hover:border-[#c8964a] text-[#e9e1d3]'
                        }`}
                      >
                        <div className="text-sm font-medium leading-snug">{ev.name}</div>
                        <div className="mf-mono text-[10px] text-[#9c8f7d] mt-0.5">
                          {ev.category}
                          {alreadyPresented ? ' · Previously shown' : ''}
                        </div>
                      </button>
                    );
                  })
                )}
              </div>
            )}
          </div>
        </aside>
      </div>
    </div>
  );
}
