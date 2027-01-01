import type { CaseTruth } from '../types/case';
import type { InvestigationState } from '../types/state';

interface TimelineViewProps {
  truth: CaseTruth;
  state: InvestigationState;
}

export function TimelineView({ truth, state }: TimelineViewProps) {
  const getRoomName = (roomId: string) =>
    truth.rooms.find((r) => r.id === roomId)?.name ?? roomId;

  const visibleEvents = truth.timeline
    .filter(
      (ev) =>
        ev.revealedByDefault ||
        (ev.revealByEvidenceId && state.collectedEvidenceIds.includes(ev.revealByEvidenceId)) ||
        (ev.revealByInterrogationSuspectId &&
          state.interviewedSuspectIds.includes(ev.revealByInterrogationSuspectId))
    )
    .sort((a, b) => a.sortOrder - b.sortOrder);

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <div>
          <h2 className="mf-display text-2xl text-[#f0e7d8]">Investigation Timeline</h2>
          <p className="text-sm text-[#a69986]">
            Reconstruct the evening sequence and compare suspect whereabouts against physical proof.
          </p>
        </div>
        <span className="mf-mono text-xs text-[#c8964a]">
          Murder window: {truth.solution.murderTimeSlot}
        </span>
      </div>

      {/* Chronological events */}
      <section className="space-y-3">
        <h3 className="mf-mono text-xs uppercase tracking-[0.18em] text-[#a69986]">
          Established Events ({visibleEvents.length} / {truth.timeline.length})
        </h3>
        <div className="divide-y divide-[#2a231c] border border-[#332c24] rounded-sm bg-[#171411]">
          {visibleEvents.map((ev) => (
            <div key={ev.id} className="p-4 flex flex-col sm:flex-row sm:items-start gap-2 sm:gap-5">
              <div className="mf-mono text-xs text-[#c8964a] sm:w-28 shrink-0">
                {ev.timeSlot}
              </div>
              <div className="flex-1 space-y-0.5">
                <div className="flex flex-wrap items-baseline gap-2">
                  <span className="font-medium text-[#f0e7d8] text-sm">{ev.title}</span>
                  <span className="mf-mono text-[11px] text-[#8d8170]">
                    {getRoomName(ev.locationId)}
                  </span>
                </div>
                <p className="text-xs text-[#b9ab96] leading-relaxed">{ev.detail}</p>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Suspect schedule matrix */}
      <section className="space-y-3">
        <h3 className="mf-mono text-xs uppercase tracking-[0.18em] text-[#a69986]">
          Claimed Whereabouts Matrix
        </h3>
        <div className="overflow-x-auto border border-[#332c24] rounded-sm bg-[#171411]">
          <table className="w-full text-left text-xs min-w-[640px]">
            <thead className="bg-[#1d1813] border-b border-[#332c24]">
              <tr>
                <th className="p-3 mf-mono uppercase tracking-wider text-[#a69986]">Suspect</th>
                {truth.timeSlots.map((slot) => (
                  <th
                    key={slot}
                    className={`p-3 mf-mono uppercase tracking-wider ${
                      slot === truth.solution.murderTimeSlot
                        ? 'text-[#df7878]'
                        : 'text-[#a69986]'
                    }`}
                  >
                    {slot}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-[#28211b]">
              {truth.suspects.map((s) => {
                const askedAlibi = state.askedTopicsBySuspect[s.id]?.includes('alibi');
                const caughtContra = truth.contradictions.some(
                  (c) => c.suspectId === s.id && state.foundContradictionIds.includes(c.id)
                );
                return (
                  <tr key={s.id}>
                    <td className="p-3 font-medium text-[#f0e7d8] whitespace-nowrap">
                      {s.name}
                      {caughtContra && (
                        <span className="block mf-mono text-[10px] text-[#df7878]">
                          Alibi contradicted
                        </span>
                      )}
                    </td>
                    {truth.timeSlots.map((slot) => {
                      const roomId = s.claimedSchedule[slot];
                      const isMurderSlot = slot === truth.solution.murderTimeSlot;
                      return (
                        <td
                          key={slot}
                          className={`p-3 ${
                            isMurderSlot && caughtContra
                              ? 'text-[#efb4b4] bg-[#241614]'
                              : 'text-[#c7baa5]'
                          }`}
                        >
                          {askedAlibi ? getRoomName(roomId) : '—'}
                        </td>
                      );
                    })}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <p className="text-xs text-[#8d8170]">
          Question suspects about their alibi during interrogation to populate their claimed locations in the schedule.
        </p>
      </section>
    </div>
  );
}
