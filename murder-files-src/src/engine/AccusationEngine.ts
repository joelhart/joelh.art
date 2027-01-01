import type { CaseTruth } from '../types/case';
import type { AccusationInput, AccusationResult, OutcomeTier } from '../types/state';

export function evaluateAccusation(
  truth: CaseTruth,
  input: AccusationInput
): AccusationResult {
  const culpritCorrect = input.suspectId === truth.solution.culpritId;
  const motiveCorrect = input.motiveCategory === truth.solution.motiveCategory;
  const methodCorrect = input.methodId === truth.solution.methodId;
  const opportunityCorrect = input.opportunityId === 'summoned_victim';

  const keySet = new Set(truth.solution.keyEvidenceIds);
  const rhSet = new Set(truth.solution.redHerringIds);

  const strongEvidenceMatched = input.evidenceIds.filter((id) => keySet.has(id));
  const redHerringsPresented = input.evidenceIds.filter((id) => rhSet.has(id));
  const missedEvidenceIds = truth.solution.keyEvidenceIds.filter(
    (id) => !input.evidenceIds.includes(id)
  );

  let score = 0;
  if (culpritCorrect) score += 45;
  if (motiveCorrect) score += 15;
  if (methodCorrect) score += 15;
  if (opportunityCorrect) score += 10;
  score += Math.min(15, strongEvidenceMatched.length * 4);
  score -= Math.min(15, redHerringsPresented.length * 5);
  score = Math.max(0, Math.min(100, score));

  let tier: OutcomeTier;
  let headline: string;
  let summary: string;
  const culpritName =
    truth.suspects.find((s) => s.id === truth.solution.culpritId)?.name ?? 'the killer';
  const accusedName =
    truth.suspects.find((s) => s.id === input.suspectId)?.name ?? 'the accused';

  if (!input.suspectId) {
    tier = 'inconclusive';
    headline = 'Investigation Left Unresolved';
    summary = `No formal charge was filed. ${culpritName} remained free behind the cover story.`;
  } else if (!culpritCorrect) {
    tier = 'incorrect_accusation';
    headline = 'Wrongful Accusation';
    summary = `You charged ${accusedName}, but the real killer was ${culpritName}. The case file has been sealed with an error on record.`;
  } else if (motiveCorrect && methodCorrect && opportunityCorrect && strongEvidenceMatched.length >= 3) {
    tier = 'complete_solution';
    headline = 'Case Solved — Complete Proof';
    summary = `Air-tight work. You exposed ${culpritName} with verified motive, method, opportunity, and decisive evidence that dismantles every excuse.`;
  } else if (
    (Number(motiveCorrect) + Number(methodCorrect) + Number(opportunityCorrect) >= 2) ||
    strongEvidenceMatched.length >= 2
  ) {
    tier = 'incomplete_reasoning';
    headline = 'Right Killer — Incomplete Case';
    summary = `You correctly identified ${culpritName}, though gaps in your motive, method, or corroborating proof would leave prosecutors scrambling.`;
  } else {
    tier = 'weak_evidence';
    headline = 'Right Killer — Weak Evidence';
    summary = `Your instinct caught ${culpritName}, yet without stronger physical and documentary proof the charge barely holds together.`;
  }

  return {
    tier,
    headline,
    summary,
    score,
    culpritCorrect,
    motiveCorrect,
    methodCorrect,
    opportunityCorrect,
    strongEvidenceMatched,
    redHerringsPresented,
    missedEvidenceIds,
    accusation: input,
    resolvedAt: Date.now(),
  };
}
