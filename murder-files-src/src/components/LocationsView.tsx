import type { CaseTruth, ObjectActionKind } from '../types/case';
import type { InvestigationState } from '../types/state';
import { getRoomDiscoveryStatus } from '../engine/InvestigationEngine';

interface LocationsViewProps {
  truth: CaseTruth;
  state: InvestigationState;
  showHints: boolean;
  onTravel: (roomId: string) => void;
  onInteract: (roomId: string, objectId: string, action: ObjectActionKind) => void;
  onOpenEvidence: () => void;
  lastFeedback: string | null;
}

const ACTION_LABELS: Record<ObjectActionKind, string> = {
  examine: 'Examine',
  inspect: 'Inspect',
  search: 'Search',
  read: 'Read',
  photograph: 'Photograph',
  collect: 'Collect',
};

export function LocationsView({
  truth,
  state,
  showHints,
  onTravel,
  onInteract,
  onOpenEvidence,
  lastFeedback,
}: LocationsViewProps) {
  const currentRoom =
    truth.rooms.find((r) => r.id === state.currentRoomId) ?? truth.rooms[0];
  const currentStatus = getRoomDiscoveryStatus(truth, state, currentRoom);

  return (
    <div className="space-y-6">
      {/* Room travel strip */}
      <div className="flex gap-2 overflow-x-auto pb-1 -mx-1 px-1">
        {truth.rooms.map((room) => {
          const isCurrent = room.id === currentRoom.id;
          const isUnlocked =
            state.unlockedRoomIds.includes(room.id) ||
            !room.unlockByEvidenceId ||
            state.collectedEvidenceIds.includes(room.unlockByEvidenceId);
          const status = getRoomDiscoveryStatus(truth, state, room);

          return (
            <button
              key={room.id}
              type="button"
              onClick={() => onTravel(room.id)}
              className={`min-h-[52px] px-4 py-2 text-left shrink-0 rounded-sm border transition-colors cursor-pointer ${
                isCurrent
                  ? 'bg-[#251f18] border-[#c8964a] text-[#f0e7d8]'
                  : isUnlocked
                    ? 'bg-[#171411] border-[#332c24] hover:border-[#554736] text-[#c7baa5]'
                    : 'bg-[#13100d] border-[#2d261e] text-[#847868]'
              }`}
            >
              <div className="text-sm font-medium whitespace-nowrap">
                {!isUnlocked ? 'Locked · ' : ''}
                {room.name}
              </div>
              <div className="mf-mono text-[11px] text-[#9a8d7a] whitespace-nowrap">
                {isUnlocked
                  ? `${status.found}/${status.total} clues${room.isCrimeScene ? ' · Scene' : ''}`
                  : 'Key required'}
              </div>
            </button>
          );
        })}
      </div>

      {/* Active room photographic header */}
      <section className="relative h-44 sm:h-56 rounded-sm overflow-hidden border border-[#332c24]">
        <img
          src={currentRoom.imageUrl}
          alt={currentRoom.name}
          className="w-full h-full object-cover object-center opacity-70"
        />
        <div
          className="absolute inset-0"
          style={{
            background:
              'linear-gradient(180deg, rgba(14,12,10,0.22) 0%, rgba(14,12,10,0.92) 100%)',
          }}
        />
        <div className="absolute inset-x-0 bottom-0 p-4 sm:p-6 flex flex-col sm:flex-row sm:items-end justify-between gap-2">
          <div>
            <div className="mf-mono text-[11px] uppercase tracking-[0.18em] text-[#c8964a]">
              {currentRoom.category}
              {currentRoom.isCrimeScene ? ' · Primary Crime Scene' : ''}
            </div>
            <h2 className="mf-display text-2xl sm:text-3xl text-[#f3eadb]">
              {currentRoom.name}
            </h2>
            <p className="text-sm text-[#c7baa5] max-w-2xl mt-1 leading-snug">
              {currentRoom.atmosphere}
            </p>
          </div>
          <div className="mf-mono text-xs text-[#d7cab6] whitespace-nowrap shrink-0">
            {currentStatus.found} / {currentStatus.total} clues recovered
          </div>
        </div>
      </section>

      {/* Latest field report note */}
      {lastFeedback && (
        <div className="p-4 bg-[#1d1812] border border-[#5f4d35] rounded-sm flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <p className="text-sm text-[#e9e1d3] leading-relaxed">{lastFeedback}</p>
          <button
            type="button"
            onClick={onOpenEvidence}
            className="min-h-[40px] px-3 text-xs mf-mono uppercase tracking-wider text-[#c8964a] hover:text-[#dca95c] border border-[#4a3d2d] rounded-sm shrink-0 cursor-pointer"
          >
            View Evidence
          </button>
        </div>
      )}

      {/* Interactive objects list */}
      <section>
        <div className="flex items-baseline justify-between gap-2 mb-3">
          <h3 className="mf-mono text-xs uppercase tracking-[0.18em] text-[#a69986]">
            Points of Interest ({currentRoom.objects.length})
          </h3>
          {showHints && currentStatus.pendingSearch > 0 && (
            <span className="mf-mono text-xs text-[#c8964a]">
              {currentStatus.pendingSearch} unrecovered clue{currentStatus.pendingSearch > 1 ? 's' : ''} here
            </span>
          )}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {currentRoom.objects.map((obj) => {
            const examined = state.examinedObjectIds.includes(obj.id);
            const searched = state.searchedObjectIds.includes(obj.id);
            const photographed = state.photographedObjectIds.includes(obj.id);
            const foundHere = obj.evidenceIds.filter((id) =>
              state.collectedEvidenceIds.includes(id)
            ).length;
            const remainingHere = obj.evidenceIds.length - foundHere;

            return (
              <div
                key={obj.id}
                className="mf-surface-card p-5 bg-[#171411] border border-[#332c24] rounded-sm flex flex-col justify-between gap-4"
              >
                <div>
                  <div className="flex items-baseline justify-between gap-2 mb-1">
                    <h4 className="mf-display text-lg text-[#f0e7d8]">{obj.name}</h4>
                    <span className="mf-mono text-[11px] text-[#9c8f7d] whitespace-nowrap">
                      {obj.isBody
                        ? 'Victim'
                        : remainingHere > 0 && showHints
                          ? 'Unchecked clue'
                          : searched
                            ? 'Searched'
                            : examined
                              ? 'Examined'
                              : 'Unexamined'}
                    </span>
                  </div>
                  <p className="text-sm text-[#c1b49f] leading-relaxed">
                    {searched ? obj.detailedDesc : obj.shortDesc}
                  </p>
                  {foundHere > 0 && (
                    <div className="mt-2.5 text-xs text-[#9cb8a3] mf-mono">
                      Recovered: {obj.evidenceIds
                        .filter((id) => state.collectedEvidenceIds.includes(id))
                        .map((id) => truth.evidence.find((e) => e.id === id)?.name ?? id)
                        .join(', ')}
                    </div>
                  )}
                  {photographed && (
                    <div className="mt-1 text-xs text-[#a69986] mf-mono">
                      Photographed for case file
                    </div>
                  )}
                </div>

                <div className="flex flex-wrap gap-2 pt-3 border-t border-[#29221b]">
                  {obj.actions.map((action) => (
                    <button
                      key={action}
                      type="button"
                      onClick={() => onInteract(currentRoom.id, obj.id, action)}
                      className={`min-h-[42px] px-3.5 text-xs font-medium rounded-sm border transition-colors cursor-pointer ${
                        action === 'search' || action === 'inspect' || action === 'collect'
                          ? 'bg-[#261f17] hover:bg-[#33291e] border-[#665136] text-[#f0e7d8]'
                          : 'bg-[#1b1713] hover:bg-[#241e18] border-[#383027] text-[#cbbda7]'
                      }`}
                    >
                      {ACTION_LABELS[action]}
                    </button>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
