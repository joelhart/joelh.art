export type SuspectStance = 'guarded' | 'cooperative' | 'defensive' | 'rattled' | 'cornered';

export type DialogueTopic =
  | 'victim'
  | 'relationships'
  | 'alibi'
  | 'timeline'
  | 'other_suspects'
  | 'location'
  | 'challenge';

export interface TranscriptEntry {
  id: string;
  suspectId: string;
  speaker: 'detective' | 'suspect' | 'system';
  text: string;
  topic?: DialogueTopic;
  presentedEvidenceId?: string;
  contradictionId?: string;
  timestamp: number;
  source?: 'deterministic' | 'ai';
}

export type ConnectionType =
  | 'supports'
  | 'contradicts'
  | 'connects'
  | 'motive'
  | 'opportunity'
  | 'identity';

export type BoardCardKind = 'suspect' | 'evidence' | 'location' | 'note';

export interface BoardCard {
  id: string;
  kind: BoardCardKind;
  refId?: string;
  title: string;
  subtitle?: string;
  note?: string;
  x: number;
  y: number;
  group?: 'amber' | 'crimson' | 'sage' | 'slate';
}

export interface BoardConnection {
  id: string;
  fromCardId: string;
  toCardId: string;
  type: ConnectionType;
  label?: string;
}

export interface TheoryEntry {
  id: string;
  title: string;
  suspectId?: string;
  body: string;
  cardIds: string[];
  createdAt: number;
}

export interface JournalEntry {
  id: string;
  kind: 'fact' | 'question' | 'discovery' | 'contradiction' | 'suspect' | 'unlock';
  title: string;
  detail: string;
  refId?: string;
  timestamp: number;
}

export interface AccusationInput {
  suspectId: string;
  motiveCategory: string;
  methodId: string;
  opportunityId: string;
  evidenceIds: string[];
  notes: string;
}

export type OutcomeTier =
  | 'complete_solution'
  | 'incomplete_reasoning'
  | 'weak_evidence'
  | 'incorrect_accusation'
  | 'inconclusive';

export interface AccusationResult {
  tier: OutcomeTier;
  headline: string;
  summary: string;
  score: number;
  culpritCorrect: boolean;
  motiveCorrect: boolean;
  methodCorrect: boolean;
  opportunityCorrect: boolean;
  strongEvidenceMatched: string[];
  redHerringsPresented: string[];
  missedEvidenceIds: string[];
  accusation: AccusationInput;
  resolvedAt: number;
}

/** Mutable player progress for one active case — persisted cleanly in localStorage. */
export interface InvestigationState {
  caseId: string;
  seed: string;
  startedAt: number;
  updatedAt: number;
  elapsedSeconds: number;
  currentRoomId: string;
  visitedRoomIds: string[];
  unlockedRoomIds: string[];
  examinedObjectIds: string[];
  searchedObjectIds: string[];
  photographedObjectIds: string[];
  collectedEvidenceIds: string[];
  analyzedEvidenceIds: string[];
  discoveredCombinationIds: string[];
  unlockedSecretIds: string[];
  revealedFactKeys: string[];
  foundContradictionIds: string[];
  interviewedSuspectIds: string[];
  askedTopicsBySuspect: Record<string, DialogueTopic[]>;
  presentedBySuspect: Record<string, string[]>;
  suspectStances: Record<string, SuspectStance>;
  transcripts: TranscriptEntry[];
  journal: JournalEntry[];
  playerNotes: string;
  theories: TheoryEntry[];
  boardCards: BoardCard[];
  boardConnections: BoardConnection[];
  status: 'active' | 'closed';
  outcome?: AccusationResult;
  seenIntro: boolean;
}
