import type { CaseTruth, ValidationReport } from '../types/case';

/** Deterministic validator ensuring every generated mystery is consistent and solvable. */
export function validateCase(truth: CaseTruth, attempts = 1): ValidationReport {
  const checks: Array<{ name: string; passed: boolean; detail: string }> = [];

  // 1. Exactly one culprit
  const culprits = truth.suspects.filter((s) => s.isCulprit);
  checks.push({
    name: 'Unique Culprit',
    passed: culprits.length === 1 && culprits[0].id === truth.solution.culpritId,
    detail: culprits.length === 1 ? `Single culprit: ${culprits[0].name}` : `Found ${culprits.length} culprits`,
  });

  const culprit = culprits[0];
  const murderRoom = truth.rooms.find((r) => r.id === truth.solution.murderLocationId);

  // 2. Motive / Method / Opportunity coherence
  checks.push({
    name: 'Solution Completeness',
    passed: Boolean(
      culprit &&
        murderRoom &&
        truth.solution.motiveSummary.length > 10 &&
        truth.solution.methodSummary.length > 10 &&
        truth.solution.concealmentSummary.length > 10 &&
        truth.solution.opportunitySummary.length > 10
    ),
    detail: murderRoom ? `Crime scene: ${murderRoom.name}` : 'Missing crime scene room',
  });

  // 3. Suspect count 5–9
  checks.push({
    name: 'Suspect Cast Size',
    passed: truth.suspects.length >= 5 && truth.suspects.length <= 9,
    detail: `${truth.suspects.length} suspects generated`,
  });

  // 4. Ground-truth timeline uniqueness (no suspect in 2 rooms in same slot)
  let scheduleConsistent = true;
  let scheduleDetail = 'All schedules unique and grounded';
  for (const s of truth.suspects) {
    for (const slot of truth.timeSlots) {
      const roomId = s.trueSchedule[slot];
      if (!roomId || !truth.rooms.some((r) => r.id === roomId)) {
        scheduleConsistent = false;
        scheduleDetail = `${s.name} has invalid room at ${slot}`;
        break;
      }
    }
    if (!scheduleConsistent) break;
  }
  if (culprit && culprit.trueSchedule[truth.solution.murderTimeSlot] !== truth.solution.murderLocationId) {
    scheduleConsistent = false;
    scheduleDetail = 'Culprit was not actually in the murder room at the time of death';
  }
  checks.push({
    name: 'Timeline Consistency',
    passed: scheduleConsistent,
    detail: scheduleDetail,
  });

  // 5. Evidence uniqueness & reachability BFS (no softlocks!)
  const evIds = new Set(truth.evidence.map((e) => e.id));
  const uniqueEv = evIds.size === truth.evidence.length;
  const unlockedRooms = new Set(truth.rooms.filter((r) => r.unlockedByDefault).map((r) => r.id));
  const reachableEv = new Set<string>();

  let changed = true;
  let guard = 0;
  while (changed && guard < 20) {
    changed = false;
    guard++;
    // Unlock any rooms whose unlocking evidence or interview is reachable
    for (const r of truth.rooms) {
      if (unlockedRooms.has(r.id)) continue;
      if (!r.unlockByEvidenceId || reachableEv.has(r.unlockByEvidenceId)) {
        unlockedRooms.add(r.id);
        changed = true;
      }
    }
    // Collect evidence from unlocked rooms whose prerequisites are satisfied
    for (const ev of truth.evidence) {
      if (reachableEv.has(ev.id)) continue;
      if (!unlockedRooms.has(ev.locationId)) continue;
      if (ev.requiresEvidenceId && !reachableEv.has(ev.requiresEvidenceId)) continue;
      reachableEv.add(ev.id);
      changed = true;
    }
  }

  const allKeyReachable = truth.solution.keyEvidenceIds.every((id) => reachableEv.has(id));
  checks.push({
    name: 'Evidence Accessibility',
    passed: uniqueEv && allKeyReachable && reachableEv.size >= 10,
    detail: `${reachableEv.size}/${truth.evidence.length} clues reachable; key proofs reachable: ${allKeyReachable}`,
  });

  // 6. All three culprit pillars backed by real evidence
  const hasMotiveProof = truth.solution.motiveEvidenceIds.some((id) => reachableEv.has(id));
  const hasMethodProof = truth.solution.methodEvidenceIds.some((id) => reachableEv.has(id));
  const hasOppProof = truth.solution.opportunityEvidenceIds.some((id) => reachableEv.has(id));
  checks.push({
    name: 'Three-Pillar Solvability',
    passed: hasMotiveProof && hasMethodProof && hasOppProof,
    detail: `Motive: ${hasMotiveProof}, Method: ${hasMethodProof}, Opportunity: ${hasOppProof}`,
  });

  // 7. Culprit alibi is contradicted by reachable evidence
  const culpritContradictions = truth.contradictions.filter((c) => c.isCulpritLie);
  const culpritLieProvable = culpritContradictions.some((c) => reachableEv.has(c.evidenceId));
  checks.push({
    name: 'Provable Contradiction',
    passed: culpritLieProvable,
    detail: `${culpritContradictions.length} culprit contradiction(s) verified`,
  });

  // 8. Distinguishability: no innocent suspect has all 3 non-red-herring proof pillars
  let innocentCollision = false;
  for (const s of truth.suspects) {
    if (s.isCulprit) continue;
    const pillars = new Set(
      truth.evidence
        .filter((e) => e.isKeyProof && !e.isRedHerring && e.relevantSuspectIds.includes(s.id))
        .map((e) => e.pillar)
    );
    if (pillars.has('motive') && pillars.has('method') && pillars.has('opportunity')) {
      innocentCollision = true;
      break;
    }
  }
  checks.push({
    name: 'Culprit Uniqueness',
    passed: !innocentCollision,
    detail: innocentCollision
      ? 'An innocent suspect shares all three key proof pillars'
      : 'No innocent suspect satisfies all three key proof pillars',
  });

  // 9. Knowledge boundary sanity
  const knowledgeOk = truth.suspects.every((s) => s.knowledgeFacts.length >= 2);
  checks.push({
    name: 'Character Knowledge',
    passed: knowledgeOk,
    detail: knowledgeOk ? 'Every suspect holds scoped knowledge facts' : 'Missing knowledge facts',
  });

  const valid = checks.every((c) => c.passed);
  return { valid, attempts, checks };
}
