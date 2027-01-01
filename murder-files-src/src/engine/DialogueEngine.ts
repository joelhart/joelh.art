import type { CaseTruth, ContradictionSpec, Suspect } from '../types/case';
import type {
  DialogueTopic,
  InvestigationState,
  SuspectStance,
  TranscriptEntry,
} from '../types/state';

function makeId(prefix: string): string {
  return `${prefix}_${Math.random().toString(36).slice(2, 9)}`;
}

export const TOPIC_LABELS: Record<DialogueTopic, string> = {
  victim: 'About the Victim',
  relationships: 'Relationships',
  alibi: 'Whereabouts / Alibi',
  timeline: 'Evening Timeline',
  other_suspects: 'Other Suspects',
  location: 'Crime Scene Access',
  challenge: 'Challenge Story',
};

export interface InterrogationResponse {
  nextState: InvestigationState;
  entries: TranscriptEntry[];
  contradiction?: ContradictionSpec;
  unlockedEvidenceId?: string;
}

function getRoomName(truth: CaseTruth, roomId: string): string {
  return truth.rooms.find((r) => r.id === roomId)?.name ?? 'another wing';
}

function advanceStance(
  current: SuspectStance,
  event: 'ask' | 'present_irrelevant' | 'contradiction' | 'secret'
): SuspectStance {
  if (event === 'contradiction') return 'cornered';
  if (event === 'secret') return 'rattled';
  if (event === 'present_irrelevant') return current === 'guarded' ? 'defensive' : current;
  if (current === 'guarded') return 'cooperative';
  return current;
}

/**
 * Strictly deterministic knowledge-gated dialogue engine.
 * Characters only cite facts inside their own knowledgeSet or explicitly revealed evidence.
 */
export function askSuspectTopic(
  truth: CaseTruth,
  state: InvestigationState,
  suspectId: string,
  topic: DialogueTopic
): InterrogationResponse {
  const suspect = truth.suspects.find((s) => s.id === suspectId);
  if (!suspect) return { nextState: state, entries: [] };

  const alreadyAsked = state.askedTopicsBySuspect[suspectId] ?? [];
  const isFirstVisit = !state.interviewedSuspectIds.includes(suspectId);
  const crimeRoom = truth.rooms.find((r) => r.id === truth.solution.murderLocationId);
  const claimedRoomName = getRoomName(truth, suspect.alibi.claimedLocationId);
  const stance = state.suspectStances[suspectId] ?? 'guarded';

  const detectivePrompts: Record<DialogueTopic, string> = {
    victim: `What can you tell me about your dealings with ${truth.victim.name}?`,
    relationships: 'How would you describe the tensions between the people here tonight?',
    alibi: `Walk me through exactly where you were at ${suspect.alibi.timeSlot}.`,
    timeline: 'Did you hear or notice anything unusual across the evening timeline?',
    other_suspects: 'Did anyone else seem desperate, nervous, or out of place?',
    location: `Have you had reason to enter ${crimeRoom?.name ?? 'the crime scene'} tonight?`,
    challenge: 'Your answers feel rehearsed. Are you certain you are telling me everything?',
  };

  let answer = '';
  let unlockedEvidenceId: string | undefined;

  if (topic === 'victim') {
    answer = `${suspect.relationshipDetail} Honestly, ${suspect.willingToReveal[0]?.toLowerCase() ?? 'everyone knew tensions were rising.'}`;
    if (suspect.isCulprit) {
      answer += ` I had no urgent quarrel with ${truth.victim.name}—money never came up between us.`;
    }
  } else if (topic === 'relationships') {
    const rel = truth.relationships.find((r) => r.fromId === suspect.id || r.toId === suspect.id);
    if (rel) {
      const otherId = rel.fromId === suspect.id ? rel.toId : rel.fromId;
      const other = truth.suspects.find((o) => o.id === otherId);
      answer = `${suspect.voiceTells.cooperative} If you are looking at friction, ${other?.name ?? 'someone here'} and I had ${rel.label.toLowerCase()}. ${rel.detail}`;
    } else {
      answer = suspect.voiceTells.deflect;
    }
  } else if (topic === 'alibi') {
    if (suspect.alibi.isLie) {
      answer = `At ${suspect.alibi.timeSlot}, I was in ${claimedRoomName}. I ${suspect.alibi.claimedActivity.replace(/^claims they were\s+/i, 'was ')}`;
    } else {
      answer = `You can check with anyone nearby—at ${suspect.alibi.timeSlot}, I stayed in ${claimedRoomName}.`;
    }
    if (stance === 'cornered') {
      answer = `${suspect.voiceTells.caught} ${suspect.secrets[0]?.confessionLine ?? ''}`;
    }
  } else if (topic === 'timeline') {
    const witnessClue = truth.evidence.find(
      (e) => e.requiresSuspectId === suspect.id && !state.collectedEvidenceIds.includes(e.id)
    );
    if (witnessClue) {
      unlockedEvidenceId = witnessClue.id;
      answer = `${suspect.voiceTells.cooperative} I almost kept quiet about this... ${witnessClue.fullDesc}`;
    } else {
      answer = suspect.knowledgeFacts[suspect.knowledgeFacts.length - 1] ?? suspect.voiceTells.deflect;
    }
  } else if (topic === 'other_suspects') {
    const other = truth.suspects.find((o) => o.id !== suspect.id && o.personality !== 'stoic') ?? truth.suspects[0];
    answer =
      suspect.personality === 'gossipy'
        ? `Watch ${other.name} closely. They spent the hour before the storm dodging questions in the hall.`
        : `${suspect.voiceTells.deflect} People only know their own corridors tonight—though ${other.name} looked pale after dinner.`;
  } else if (topic === 'location') {
    if (suspect.isCulprit) {
      answer = `I never set foot inside ${crimeRoom?.name ?? 'that room'} after dinner. Whatever happened in there had nothing to do with me.`;
    } else {
      answer = `I had no business near ${crimeRoom?.name ?? 'that room'} at ${truth.solution.murderTimeSlot}. The storm kept everyone scattered.`;
    }
  } else if (topic === 'challenge') {
    if (state.foundContradictionIds.some((cid) => truth.contradictions.find((c) => c.id === cid)?.suspectId === suspect.id)) {
      const sec = suspect.secrets[0];
      answer = sec
        ? `${suspect.voiceTells.caught} ${sec.confessionLine}`
        : suspect.voiceTells.nervous;
    } else {
      answer = `${suspect.voiceTells.nervous} Present real evidence if you want to challenge my statement.`;
    }
  }

  const now = Date.now();
  const entries: TranscriptEntry[] = [];
  if (isFirstVisit) {
    entries.push({
      id: makeId('t'),
      suspectId,
      speaker: 'suspect',
      text: suspect.voiceTells.greeting,
      timestamp: now - 2,
      source: 'deterministic',
    });
  }
  entries.push(
    {
      id: makeId('t'),
      suspectId,
      speaker: 'detective',
      text: detectivePrompts[topic],
      topic,
      timestamp: now - 1,
    },
    {
      id: makeId('t'),
      suspectId,
      speaker: 'suspect',
      text: answer,
      topic,
      timestamp: now,
      source: 'deterministic',
    }
  );

  const collected = new Set(state.collectedEvidenceIds);
  const journal = [...state.journal];
  if (unlockedEvidenceId) {
    collected.add(unlockedEvidenceId);
    const ev = truth.evidence.find((e) => e.id === unlockedEvidenceId);
    if (ev) {
      entries.push({
        id: makeId('t'),
        suspectId,
        speaker: 'system',
        text: `Witness statement logged as evidence: ${ev.name}`,
        timestamp: now + 1,
      });
      journal.unshift({
        id: makeId('j'),
        kind: 'discovery',
        title: `Testimony Logged: ${ev.name}`,
        detail: ev.shortDesc,
        refId: ev.id,
        timestamp: now + 1,
      });
    }
  }

  const interviewed = isFirstVisit
    ? [...state.interviewedSuspectIds, suspectId]
    : state.interviewedSuspectIds;

  return {
    nextState: {
      ...state,
      interviewedSuspectIds: interviewed,
      askedTopicsBySuspect: {
        ...state.askedTopicsBySuspect,
        [suspectId]: Array.from(new Set([...alreadyAsked, topic])),
      },
      suspectStances: {
        ...state.suspectStances,
        [suspectId]: advanceStance(stance, 'ask'),
      },
      collectedEvidenceIds: Array.from(collected),
      transcripts: [...state.transcripts, ...entries],
      journal,
    },
    entries,
    unlockedEvidenceId,
  };
}

export function presentEvidenceToSuspect(
  truth: CaseTruth,
  state: InvestigationState,
  suspectId: string,
  evidenceId: string
): InterrogationResponse {
  const suspect = truth.suspects.find((s) => s.id === suspectId);
  const ev = truth.evidence.find((e) => e.id === evidenceId);
  if (!suspect || !ev) return { nextState: state, entries: [] };

  const now = Date.now();
  const stance = state.suspectStances[suspectId] ?? 'guarded';
  const matchingContra = truth.contradictions.find(
    (c) => c.suspectId === suspectId && c.evidenceId === evidenceId
  );

  // Check if witness statement also contradicts culprit alibi directly
  const indirectCulpritBreak =
    !matchingContra &&
    suspect.isCulprit &&
    ev.contradictionTargetSuspectId === suspect.id
      ? truth.contradictions.find((c) => c.suspectId === suspect.id && c.isCulpritLie && c.pillar === 'opportunity')
      : undefined;

  const activeContra = matchingContra ?? indirectCulpritBreak;

  const entries: TranscriptEntry[] = [
    {
      id: makeId('t'),
      suspectId,
      speaker: 'detective',
      text: `Take a look at this: ${ev.name}. How do you explain it?`,
      presentedEvidenceId: evidenceId,
      timestamp: now - 1,
    },
  ];

  const journal = [...state.journal];
  const foundContradictions = new Set(state.foundContradictionIds);
  const unlockedSecrets = new Set(state.unlockedSecretIds);
  let nextStance: SuspectStance = stance;

  if (activeContra) {
    const isNew = !foundContradictions.has(activeContra.id);
    foundContradictions.add(activeContra.id);
    nextStance = advanceStance(stance, 'contradiction');

    const matchingSecret = suspect.secrets.find((sec) => sec.exposedBy.includes(evidenceId)) ?? suspect.secrets[0];
    if (matchingSecret) {
      unlockedSecrets.add(matchingSecret.id);
    }

    const line = suspect.isCulprit
      ? `${suspect.voiceTells.caught} Look—fine, ${ev.name} places things differently than I claimed. That does not mean you can prove murder!`
      : `${suspect.voiceTells.caught} ${matchingSecret?.confessionLine ?? 'I only lied to protect myself—not because I killed anyone!'}`;

    entries.push(
      {
        id: makeId('t'),
        suspectId,
        speaker: 'suspect',
        text: line,
        presentedEvidenceId: evidenceId,
        contradictionId: activeContra.id,
        timestamp: now,
        source: 'deterministic',
      },
      {
        id: makeId('t'),
        suspectId,
        speaker: 'system',
        text: `Contradiction Caught: ${activeContra.statementLabel} — ${activeContra.explanation}`,
        contradictionId: activeContra.id,
        timestamp: now + 1,
      }
    );

    if (isNew) {
      journal.unshift({
        id: makeId('j'),
        kind: 'contradiction',
        title: `Contradiction: ${suspect.name}`,
        detail: `${activeContra.statementLabel}. ${activeContra.explanation}`,
        refId: activeContra.id,
        timestamp: now + 1,
      });
    }
  } else if (ev.relevantSuspectIds.includes(suspectId)) {
    nextStance = advanceStance(stance, 'secret');
    entries.push({
      id: makeId('t'),
      suspectId,
      speaker: 'suspect',
      text: `${suspect.voiceTells.nervous} That ${ev.name} only tells half the story. You will have to do better if you think it condemns me.`,
      presentedEvidenceId: evidenceId,
      timestamp: now,
      source: 'deterministic',
    });
  } else {
    nextStance = advanceStance(stance, 'present_irrelevant');
    entries.push({
      id: makeId('t'),
      suspectId,
      speaker: 'suspect',
      text: `${suspect.voiceTells.deflect} I have never handled that ${ev.name}, nor does it concern me.`,
      presentedEvidenceId: evidenceId,
      timestamp: now,
      source: 'deterministic',
    });
  }

  const prevPresented = state.presentedBySuspect[suspectId] ?? [];
  const interviewed = state.interviewedSuspectIds.includes(suspectId)
    ? state.interviewedSuspectIds
    : [...state.interviewedSuspectIds, suspectId];

  return {
    nextState: {
      ...state,
      interviewedSuspectIds: interviewed,
      presentedBySuspect: {
        ...state.presentedBySuspect,
        [suspectId]: Array.from(new Set([...prevPresented, evidenceId])),
      },
      suspectStances: {
        ...state.suspectStances,
        [suspectId]: nextStance,
      },
      foundContradictionIds: Array.from(foundContradictions),
      unlockedSecretIds: Array.from(unlockedSecrets),
      transcripts: [...state.transcripts, ...entries],
      journal,
    },
    entries,
    contradiction: activeContra,
  };
}
