import {
  DEFAULT_SETTINGS,
  DEFAULT_STATS,
  type CompletedCaseRecord,
  type DetectiveStats,
  type GameSettings,
  type SaveSlotRecord,
} from '../types/archive';
import type { CaseTruth } from '../types/case';
import type { AccusationResult, InvestigationState } from '../types/state';

const KEYS = {
  saves: 'mf_saves_v1',
  archive: 'mf_archive_v1',
  stats: 'mf_stats_v1',
  settings: 'mf_settings_v1',
};

function readJson<T>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function writeJson<T>(key: string, value: T): boolean {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

export const StorageManager = {
  loadSaves(): SaveSlotRecord[] {
    const list = readJson<SaveSlotRecord[]>(KEYS.saves, []);
    return Array.isArray(list) ? list.sort((a, b) => b.updatedAt - a.updatedAt) : [];
  },

  upsertSave(truth: CaseTruth, state: InvestigationState): SaveSlotRecord {
    const saves = this.loadSaves();
    const record: SaveSlotRecord = {
      id: truth.id,
      seed: truth.seed,
      caseNumber: truth.caseNumber,
      title: truth.title,
      era: truth.era,
      difficulty: truth.difficulty,
      scenario: truth.scenario,
      victimName: truth.victim.name,
      evidenceFound: state.collectedEvidenceIds.length,
      totalEvidence: truth.evidence.length,
      contradictionsFound: state.foundContradictionIds.length,
      status: state.status,
      outcomeTier: state.outcome?.tier,
      updatedAt: Date.now(),
      truth,
      state: { ...state, updatedAt: Date.now() },
    };

    const idx = saves.findIndex((s) => s.id === truth.id);
    if (idx >= 0) saves[idx] = record;
    else saves.unshift(record);

    // Keep up to 12 saved cases cleanly within localStorage budgets
    writeJson(KEYS.saves, saves.slice(0, 12));
    return record;
  },

  deleteSave(caseId: string): void {
    const next = this.loadSaves().filter((s) => s.id !== caseId);
    writeJson(KEYS.saves, next);
  },

  loadArchive(): CompletedCaseRecord[] {
    const list = readJson<CompletedCaseRecord[]>(KEYS.archive, []);
    return Array.isArray(list) ? list.sort((a, b) => b.completedAt - a.completedAt) : [];
  },

  recordCompletedCase(truth: CaseTruth, state: InvestigationState, result: AccusationResult): void {
    const archive = this.loadArchive();
    const culprit = truth.suspects.find((s) => s.id === truth.solution.culpritId);
    const accused = truth.suspects.find((s) => s.id === result.accusation.suspectId);
    const entry: CompletedCaseRecord = {
      id: `${truth.id}_${result.resolvedAt}`,
      seed: truth.seed,
      caseNumber: truth.caseNumber,
      title: truth.title,
      era: truth.era,
      difficulty: truth.difficulty,
      scenario: truth.scenario,
      victimName: truth.victim.name,
      culpritName: culprit?.name ?? 'Unknown',
      accusedName: accused?.name ?? 'None',
      tier: result.tier,
      score: result.score,
      evidenceCollected: state.collectedEvidenceIds.length,
      totalEvidence: truth.evidence.length,
      contradictionsFound: state.foundContradictionIds.length,
      elapsedSeconds: state.elapsedSeconds,
      completedAt: result.resolvedAt,
    };
    archive.unshift(entry);
    writeJson(KEYS.archive, archive.slice(0, 40));

    // Update career stats
    const stats = this.loadStats();
    const solved = result.tier === 'complete_solution' || result.tier === 'incomplete_reasoning' || result.tier === 'weak_evidence';
    if (solved) {
      stats.casesSolved += 1;
      stats.correctAccusations += 1;
      stats.currentStreak += 1;
      stats.bestStreak = Math.max(stats.bestStreak, stats.currentStreak);
      stats.difficultiesCompleted[truth.difficulty] =
        (stats.difficultiesCompleted[truth.difficulty] ?? 0) + 1;
    } else if (result.tier === 'incorrect_accusation') {
      stats.incorrectAccusations += 1;
      stats.currentStreak = 0;
    } else {
      stats.inconclusiveCases += 1;
      stats.currentStreak = 0;
    }
    stats.totalInvestigationSeconds += state.elapsedSeconds;
    stats.totalEvidenceCollected += state.collectedEvidenceIds.length;
    stats.totalContradictionsFound += state.foundContradictionIds.length;
    writeJson(KEYS.stats, stats);
  },

  loadStats(): DetectiveStats {
    const raw = readJson<Partial<DetectiveStats>>(KEYS.stats, {});
    return {
      ...DEFAULT_STATS,
      ...raw,
      difficultiesCompleted: {
        ...DEFAULT_STATS.difficultiesCompleted,
        ...(raw.difficultiesCompleted ?? {}),
      },
    };
  },

  incrementCasesStarted(): void {
    const stats = this.loadStats();
    stats.casesStarted += 1;
    writeJson(KEYS.stats, stats);
  },

  loadSettings(): GameSettings {
    return { ...DEFAULT_SETTINGS, ...readJson<Partial<GameSettings>>(KEYS.settings, {}) };
  },

  saveSettings(settings: GameSettings): void {
    writeJson(KEYS.settings, settings);
  },

  clearAll(): void {
    try {
      window.localStorage.removeItem(KEYS.saves);
      window.localStorage.removeItem(KEYS.archive);
      window.localStorage.removeItem(KEYS.stats);
    } catch {
      // ignore storage errors
    }
  },
};
