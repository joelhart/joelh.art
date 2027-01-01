import type { CaseTruth, ClueCombination } from '../types/case';
import type { InvestigationState } from '../types/state';

function makeId(prefix: string): string {
  return `${prefix}_${Math.random().toString(36).slice(2, 9)}`;
}

export function completeForensicAnalysis(
  truth: CaseTruth,
  state: InvestigationState,
  evidenceId: string
): { nextState: InvestigationState; finding: string; revealedFact: string } {
  const ev = truth.evidence.find((e) => e.id === evidenceId);
  if (!ev || !ev.analysis) {
    return {
      nextState: state,
      finding: 'No additional forensic yield from this item.',
      revealedFact: '',
    };
  }

  const already = state.analyzedEvidenceIds.includes(evidenceId);
  const analyzedEvidenceIds = already
    ? state.analyzedEvidenceIds
    : [...state.analyzedEvidenceIds, evidenceId];

  const revealedFactKeys = state.revealedFactKeys.includes(`analysis_${evidenceId}`)
    ? state.revealedFactKeys
    : [...state.revealedFactKeys, `analysis_${evidenceId}`];

  const journal = already
    ? state.journal
    : [
        {
          id: makeId('j'),
          kind: 'fact' as const,
          title: `Lab Analysis Complete: ${ev.name}`,
          detail: ev.analysis.revealedFact,
          refId: ev.id,
          timestamp: Date.now(),
        },
        ...state.journal,
      ];

  return {
    nextState: {
      ...state,
      analyzedEvidenceIds,
      revealedFactKeys,
      journal,
    },
    finding: ev.analysis.finding,
    revealedFact: ev.analysis.revealedFact,
  };
}

export function tryCombineEvidence(
  truth: CaseTruth,
  state: InvestigationState,
  evidenceA: string,
  evidenceB: string
): {
  nextState: InvestigationState;
  matched: boolean;
  combination?: ClueCombination;
  message: string;
} {
  if (evidenceA === evidenceB) {
    return {
      nextState: state,
      matched: false,
      message: 'Select two distinct pieces of evidence to compare.',
    };
  }

  const combo = truth.combinations.find(
    (c) =>
      (c.evidenceA === evidenceA && c.evidenceB === evidenceB) ||
      (c.evidenceA === evidenceB && c.evidenceB === evidenceA)
  );

  if (!combo) {
    return {
      nextState: state,
      matched: false,
      message: 'These two items do not reveal a direct deductive link. Try pairing items from the same motive, alibi, or weapon thread.',
    };
  }

  if (state.discoveredCombinationIds.includes(combo.id)) {
    return {
      nextState: state,
      matched: true,
      combination: combo,
      message: `Already deduced: ${combo.title}.`,
    };
  }

  const unlockedRooms =
    combo.unlocksRoomId && !state.unlockedRoomIds.includes(combo.unlocksRoomId)
      ? [...state.unlockedRoomIds, combo.unlocksRoomId]
      : state.unlockedRoomIds;

  return {
    nextState: {
      ...state,
      discoveredCombinationIds: [...state.discoveredCombinationIds, combo.id],
      unlockedRoomIds: unlockedRooms,
      revealedFactKeys: [...state.revealedFactKeys, `combo_${combo.id}`],
      journal: [
        {
          id: makeId('j'),
          kind: 'discovery',
          title: `Deduction: ${combo.title}`,
          detail: combo.conclusion,
          refId: combo.id,
          timestamp: Date.now(),
        },
        ...state.journal,
      ],
    },
    matched: true,
    combination: combo,
    message: `Breakthrough! ${combo.title} — ${combo.conclusion}`,
  };
}
