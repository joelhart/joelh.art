import type { CaseTruth, ObjectActionKind, VenueRoom } from '../types/case';
import type { BoardCard, InvestigationState, JournalEntry, SuspectStance } from '../types/state';

function makeId(prefix: string): string {
  return `${prefix}_${Math.random().toString(36).slice(2, 9)}`;
}

export function createInitialState(truth: CaseTruth): InvestigationState {
  const startRoom = truth.rooms.find((r) => r.isCrimeScene) ?? truth.rooms[0];
  const unlockedRoomIds = truth.rooms.filter((r) => r.unlockedByDefault).map((r) => r.id);
  const initialEvidenceIds = truth.evidence
    .filter((e) => e.discoveredInitially)
    .map((e) => e.id);

  const stances: Record<string, SuspectStance> = {};
  const askedTopics: Record<string, []> = {};
  const presented: Record<string, []> = {};
  for (const s of truth.suspects) {
    stances[s.id] = s.personality === 'defensive' ? 'defensive' : 'guarded';
    askedTopics[s.id] = [];
    presented[s.id] = [];
  }

  // Seed starter board with crime scene + first few suspects so the corkboard opens alive
  const boardCards: BoardCard[] = [
    {
      id: `card_loc_${startRoom.id}`,
      kind: 'location',
      refId: startRoom.id,
      title: startRoom.name,
      subtitle: 'Crime Scene',
      x: 340,
      y: 80,
      group: 'crimson',
    },
    ...truth.suspects.slice(0, 3).map((s, idx) => ({
      id: `card_sus_${s.id}`,
      kind: 'suspect' as const,
      refId: s.id,
      title: s.name,
      subtitle: s.occupation,
      x: 60 + idx * 240,
      y: 260,
      group: 'slate' as const,
    })),
    ...initialEvidenceIds.map((evId, idx) => {
      const ev = truth.evidence.find((e) => e.id === evId);
      return {
        id: `card_ev_${evId}`,
        kind: 'evidence' as const,
        refId: evId,
        title: ev?.name ?? evId,
        subtitle: ev?.category,
        x: 340 + idx * 210,
        y: 440,
        group: 'amber' as const,
      };
    }),
  ];

  const journal: JournalEntry[] = [
    {
      id: makeId('j'),
      kind: 'fact',
      title: `Case Opened: ${truth.title}`,
      detail: truth.openingBrief,
      timestamp: Date.now(),
    },
    {
      id: makeId('j'),
      kind: 'question',
      title: 'Primary Questions to Answer',
      detail: `Who had the motive, the weapon/method, and the real opportunity to kill ${truth.victim.name} around ${truth.solution.murderTimeSlot}?`,
      timestamp: Date.now(),
    },
  ];

  return {
    caseId: truth.id,
    seed: truth.seed,
    startedAt: Date.now(),
    updatedAt: Date.now(),
    elapsedSeconds: 0,
    currentRoomId: startRoom.id,
    visitedRoomIds: [startRoom.id],
    unlockedRoomIds,
    examinedObjectIds: [],
    searchedObjectIds: [],
    photographedObjectIds: [],
    collectedEvidenceIds: initialEvidenceIds,
    analyzedEvidenceIds: [],
    discoveredCombinationIds: [],
    unlockedSecretIds: [],
    revealedFactKeys: [],
    foundContradictionIds: [],
    interviewedSuspectIds: [],
    askedTopicsBySuspect: askedTopics,
    presentedBySuspect: presented,
    suspectStances: stances,
    transcripts: [],
    journal,
    playerNotes: '',
    theories: [],
    boardCards,
    boardConnections: [],
    status: 'active',
    seenIntro: false,
  };
}

export interface ObjectInteractionResult {
  nextState: InvestigationState;
  message: string;
  foundEvidenceIds: string[];
  unlockedRoomNames: string[];
}

export function performRoomTravel(
  truth: CaseTruth,
  state: InvestigationState,
  roomId: string
): { nextState: InvestigationState; ok: boolean; message: string } {
  const room = truth.rooms.find((r) => r.id === roomId);
  if (!room) return { nextState: state, ok: false, message: 'Location not found.' };

  const unlocked =
    state.unlockedRoomIds.includes(roomId) ||
    !room.unlockByEvidenceId ||
    state.collectedEvidenceIds.includes(room.unlockByEvidenceId);

  if (!unlocked) {
    return {
      nextState: state,
      ok: false,
      message: room.unlockHint ?? `${room.name} is locked.`,
    };
  }

  const visited = state.visitedRoomIds.includes(roomId)
    ? state.visitedRoomIds
    : [...state.visitedRoomIds, roomId];
  const unlockedList = state.unlockedRoomIds.includes(roomId)
    ? state.unlockedRoomIds
    : [...state.unlockedRoomIds, roomId];

  return {
    nextState: {
      ...state,
      currentRoomId: roomId,
      visitedRoomIds: visited,
      unlockedRoomIds: unlockedList,
    },
    ok: true,
    message: `Entered ${room.name}.`,
  };
}

export function inspectRoomObject(
  truth: CaseTruth,
  state: InvestigationState,
  roomId: string,
  objectId: string,
  action: ObjectActionKind
): ObjectInteractionResult {
  const room = truth.rooms.find((r) => r.id === roomId);
  const obj = room?.objects.find((o) => o.id === objectId);
  if (!room || !obj) {
    return {
      nextState: state,
      message: 'Nothing found there.',
      foundEvidenceIds: [],
      unlockedRoomNames: [],
    };
  }

  const examined = new Set(state.examinedObjectIds);
  const searched = new Set(state.searchedObjectIds);
  const photographed = new Set(state.photographedObjectIds);
  const collected = new Set(state.collectedEvidenceIds);
  const unlockedRooms = new Set(state.unlockedRoomIds);
  const journal = [...state.journal];
  const boardCards = [...state.boardCards];

  examined.add(objectId);
  if (action === 'search' || action === 'inspect' || action === 'collect') {
    searched.add(objectId);
  }
  if (action === 'photograph') {
    photographed.add(objectId);
  }

  const newlyFound: string[] = [];
  const unlockedRoomNames: string[] = [];

  // Check attached evidence items
  for (const evId of obj.evidenceIds) {
    if (collected.has(evId)) continue;
    const ev = truth.evidence.find((e) => e.id === evId);
    if (!ev) continue;
    if (ev.requiresEvidenceId && !collected.has(ev.requiresEvidenceId)) continue;
    if (ev.requiresSuspectId && !state.interviewedSuspectIds.includes(ev.requiresSuspectId)) continue;

    if (ev.requiresSearch && action === 'examine') {
      continue;
    }

    collected.add(evId);
    newlyFound.push(evId);

    journal.unshift({
      id: makeId('j'),
      kind: 'discovery',
      title: `Evidence Collected: ${ev.name}`,
      detail: `${ev.shortDesc} (Found at ${room.name} — ${obj.name})`,
      refId: ev.id,
      timestamp: Date.now(),
    });

    // Check if this clue unlocks any restricted room!
    for (const r of truth.rooms) {
      if (r.unlockByEvidenceId === ev.id && !unlockedRooms.has(r.id)) {
        unlockedRooms.add(r.id);
        unlockedRoomNames.push(r.name);
        journal.unshift({
          id: makeId('j'),
          kind: 'unlock',
          title: `Location Unlocked: ${r.name}`,
          detail: `${ev.name} grants access to ${r.name}.`,
          refId: r.id,
          timestamp: Date.now(),
        });
      }
    }

    // Gently keep board aware only when player collects new key clues (optional manual pin still works)
    if (!boardCards.some((c) => c.refId === ev.id && c.kind === 'evidence') && ev.isKeyProof) {
      const idx = boardCards.length;
      boardCards.push({
        id: `card_ev_${ev.id}`,
        kind: 'evidence',
        refId: ev.id,
        title: ev.name,
        subtitle: ev.category,
        x: 90 + (idx % 3) * 230,
        y: 120 + Math.floor(idx / 3) * 155,
        group: ev.isRedHerring ? 'slate' : 'amber',
      });
    }
  }

  let message =
    action === 'examine'
      ? obj.shortDesc
      : action === 'photograph'
        ? `Photographed ${obj.name}. ${obj.detailedDesc}`
        : obj.detailedDesc;

  const hasHiddenWaiting = obj.evidenceIds.some((id) => !collected.has(id));
  if (newlyFound.length > 0) {
    const names = newlyFound
      .map((id) => truth.evidence.find((e) => e.id === id)?.name ?? id)
      .join(', ');
    message = `Discovered: ${names}.${unlockedRoomNames.length ? ` Unlocked ${unlockedRoomNames.join(', ')}.` : ''}`;
  } else if (action === 'examine' && hasHiddenWaiting) {
    message = `${obj.shortDesc} Something warrants a closer search or inspection.`;
  } else if (hasHiddenWaiting) {
    message = `${obj.detailedDesc} You may need testimony from a witness or another clue first.`;
  }

  return {
    nextState: {
      ...state,
      examinedObjectIds: Array.from(examined),
      searchedObjectIds: Array.from(searched),
      photographedObjectIds: Array.from(photographed),
      collectedEvidenceIds: Array.from(collected),
      unlockedRoomIds: Array.from(unlockedRooms),
      journal,
      boardCards,
    },
    message,
    foundEvidenceIds: newlyFound,
    unlockedRoomNames,
  };
}

export function getRoomDiscoveryStatus(
  truth: CaseTruth,
  state: InvestigationState,
  room: VenueRoom
): { found: number; total: number; pendingSearch: number } {
  const roomEv = truth.evidence.filter((e) => e.locationId === room.id);
  const found = roomEv.filter((e) => state.collectedEvidenceIds.includes(e.id)).length;
  const pendingSearch = roomEv.filter(
    (e) =>
      !state.collectedEvidenceIds.includes(e.id) &&
      (!e.requiresEvidenceId || state.collectedEvidenceIds.includes(e.requiresEvidenceId)) &&
      (!e.requiresSuspectId || state.interviewedSuspectIds.includes(e.requiresSuspectId))
  ).length;
  return { found, total: roomEv.length, pendingSearch };
}
