import type { CaseTruth, Suspect } from '../types/case';

export interface AiPolishRequest {
  eraLabel: string;
  suspectName: string;
  occupation: string;
  personality: string;
  deterministicReply: string;
  allowedFacts: string[];
  forbiddenTerms: string[];
}

/**
 * Optional server-proxy AI dialogue adapter.
 * Keeps CaseTruth completely immutable and falls back cleanly to deterministic dialogue
 * whenever no server endpoint is available (such as static GitHub Pages deployments).
 * Never stores or exposes API keys on the client.
 */
export async function maybePolishDialogueWithAi(
  truth: CaseTruth,
  suspect: Suspect,
  deterministicReply: string,
  enabled: boolean
): Promise<{ text: string; source: 'deterministic' | 'ai' }> {
  if (!enabled) return { text: deterministicReply, source: 'deterministic' };

  const culprit = truth.suspects.find((s) => s.id === truth.solution.culpritId);
  const forbiddenTerms: string[] = [];
  if (!suspect.isCulprit && culprit) {
    // Prevent AI from accidentally naming an innocent or culprit confession unprompted
    forbiddenTerms.push('i killed', 'i murdered', 'i am the killer');
  }

  const payload: AiPolishRequest = {
    eraLabel: truth.eraLabel,
    suspectName: suspect.name,
    occupation: suspect.occupation,
    personality: suspect.personalityLabel,
    deterministicReply,
    allowedFacts: suspect.knowledgeFacts,
    forbiddenTerms,
  };

  try {
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 3500);
    const res = await fetch('/api/murder-files/dialogue', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      signal: controller.signal,
    });
    window.clearTimeout(timer);
    if (!res.ok) return { text: deterministicReply, source: 'deterministic' };

    const data = (await res.json()) as { text?: string };
    const candidate = data?.text?.trim();
    if (!candidate || candidate.length < 12) {
      return { text: deterministicReply, source: 'deterministic' };
    }
    const lower = candidate.toLowerCase();
    if (forbiddenTerms.some((term) => lower.includes(term))) {
      return { text: deterministicReply, source: 'deterministic' };
    }
    return { text: candidate, source: 'ai' };
  } catch {
    return { text: deterministicReply, source: 'deterministic' };
  }
}
