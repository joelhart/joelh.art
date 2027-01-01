import type { CaseTruth } from '../types/case';
import type { InvestigationState } from '../types/state';

interface JournalViewProps {
  truth: CaseTruth;
  state: InvestigationState;
  onUpdateNotes: (notes: string) => void;
}

export function JournalView({ truth, state, onUpdateNotes }: JournalViewProps) {
  const contradictions = state.journal.filter((j) => j.kind === 'contradiction');
  const discoveries = state.journal.filter((j) => j.kind === 'discovery' || j.kind === 'unlock');
  const facts = state.journal.filter((j) => j.kind === 'fact' || j.kind === 'question');

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <div>
          <h2 className="mf-display text-2xl text-[#f0e7d8]">Case Journal &amp; Notes</h2>
          <p className="text-sm text-[#a69986]">
            Review established facts, caught contradictions, working theories, and your personal field notepad.
          </p>
        </div>
        <span className="mf-mono text-xs text-[#9c8f7d]">
          {state.journal.length} logged entries
        </span>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Left: Structured case log */}
        <div className="lg:col-span-7 space-y-5">
          <section className="p-5 bg-[#171411] border border-[#332c24] rounded-sm space-y-3">
            <h3 className="mf-mono text-xs uppercase tracking-[0.18em] text-[#df7878]">
              Contradictions Caught ({contradictions.length})
            </h3>
            {contradictions.length === 0 ? (
              <p className="text-sm text-[#9c8f7d]">
                None recorded yet. Present evidence in Interrogation to expose lies.
              </p>
            ) : (
              <ul className="space-y-3 text-sm">
                {contradictions.map((entry) => (
                  <li key={entry.id} className="pb-3 border-b border-[#28211b] last:border-0 last:pb-0">
                    <div className="font-semibold text-[#f0e7d8]">{entry.title}</div>
                    <p className="text-xs text-[#cbbda7] mt-0.5 leading-relaxed">{entry.detail}</p>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className="p-5 bg-[#171411] border border-[#332c24] rounded-sm space-y-3">
            <h3 className="mf-mono text-xs uppercase tracking-[0.18em] text-[#c8964a]">
              Discoveries &amp; Unlocks ({discoveries.length})
            </h3>
            {discoveries.length === 0 ? (
              <p className="text-sm text-[#9c8f7d]">
                Examine and search rooms to fill this section.
              </p>
            ) : (
              <ul className="space-y-2.5 text-sm max-h-72 overflow-y-auto pr-1">
                {discoveries.map((entry) => (
                  <li key={entry.id} className="pb-2.5 border-b border-[#28211b] last:border-0 last:pb-0">
                    <div className="font-medium text-[#f0e7d8]">{entry.title}</div>
                    <p className="text-xs text-[#b9ab96] mt-0.5">{entry.detail}</p>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className="p-5 bg-[#171411] border border-[#332c24] rounded-sm space-y-3">
            <h3 className="mf-mono text-xs uppercase tracking-[0.18em] text-[#a69986]">
              Working Theories ({state.theories.length})
            </h3>
            {state.theories.length === 0 ? (
              <p className="text-sm text-[#9c8f7d]">
                Save theories directly from the Evidence Corkboard as your picture sharpens.
              </p>
            ) : (
              <ul className="space-y-3 text-sm">
                {state.theories.map((th) => {
                  const sus = truth.suspects.find((s) => s.id === th.suspectId);
                  return (
                    <li key={th.id} className="pb-3 border-b border-[#28211b] last:border-0 last:pb-0">
                      <div className="font-semibold text-[#f0e7d8]">
                        {th.title}
                        {sus && (
                          <span className="mf-mono text-[11px] font-normal text-[#c8964a] ml-2">
                            {sus.name}
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-[#c7baa5] mt-1">{th.body}</p>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        </div>

        {/* Right: Notepad & brief */}
        <aside className="lg:col-span-5 space-y-5">
          <div className="mf-paper p-5 rounded-sm border border-[#c2b090]">
            <label htmlFor="detective-notepad" className="block mf-mono text-[11px] uppercase tracking-[0.18em] text-[#6d593e] mb-2">
              Detective Field Notepad
            </label>
            <textarea
              id="detective-notepad"
              value={state.playerNotes}
              onChange={(e) => onUpdateNotes(e.target.value)}
              rows={11}
              placeholder="Write your deductions, suspects to re-interview, or suspicious timings..."
              className="w-full bg-transparent text-sm leading-relaxed text-[#221d17] placeholder:text-[#7c6a50] resize-y border-0 focus:outline-none"
            />
            <div className="mf-mono text-[10px] text-[#78654b] mt-2">
              Saved automatically to this browser
            </div>
          </div>

          <section className="p-5 bg-[#171411] border border-[#332c24] rounded-sm space-y-2.5">
            <h3 className="mf-mono text-xs uppercase tracking-[0.18em] text-[#9c8f7d]">
              Case Facts &amp; Open Leads
            </h3>
            <ul className="space-y-2 text-xs text-[#c7baa5]">
              {facts.map((f) => (
                <li key={f.id}>
                  <span className="font-semibold text-[#e9e1d3]">{f.title}:</span> {f.detail}
                </li>
              ))}
            </ul>
          </section>
        </aside>
      </div>
    </div>
  );
}
