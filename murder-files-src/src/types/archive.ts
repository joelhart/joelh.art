import type { CaseTruth, Difficulty, Era, ScenarioType } from './case';
import type { InvestigationState, OutcomeTier } from './state';

export type AppScreen =
  | 'title'
  | 'new_case'
  | 'archive'
  | 'stats'
  | 'settings'
  | 'intro'
  | 'workspace'
  | 'conclusion';

export type WorkspaceTab =
  | 'locations'
  | 'suspects'
  | 'interrogate'
  | 'evidence'
  | 'timeline'
  | 'board'
  | 'journal'
  | 'accuse';

export interface SaveSlotRecord {
  id: string;
  seed: string;
  caseNumber: string;
  title: string;
  era: Era;
  difficulty: Difficulty;
  scenario: ScenarioType;
  victimName: string;
  evidenceFound: number;
  totalEvidence: number;
  contradictionsFound: number;
  status: 'active' | 'closed';
  outcomeTier?: OutcomeTier;
  updatedAt: number;
  truth: CaseTruth;
  state: InvestigationState;
}

export interface CompletedCaseRecord {
  id: string;
  seed: string;
  caseNumber: string;
  title: string;
  era: Era;
  difficulty: Difficulty;
  scenario: ScenarioType;
  victimName: string;
  culpritName: string;
  accusedName: string;
  tier: OutcomeTier;
  score: number;
  evidenceCollected: number;
  totalEvidence: number;
  contradictionsFound: number;
  elapsedSeconds: number;
  completedAt: number;
}

export interface DetectiveStats {
  casesStarted: number;
  casesSolved: number;
  correctAccusations: number;
  incorrectAccusations: number;
  inconclusiveCases: number;
  totalInvestigationSeconds: number;
  totalEvidenceCollected: number;
  totalContradictionsFound: number;
  currentStreak: number;
  bestStreak: number;
  difficultiesCompleted: Record<Difficulty, number>;
}

export interface GameSettings {
  audioMuted: boolean;
  ambienceVolume: number;
  sfxVolume: number;
  rainAmbience: boolean;
  largeText: boolean;
  highContrast: boolean;
  reducedMotion: boolean;
  enableAiDialogue: boolean;
  showHints: boolean;
}

export const DEFAULT_SETTINGS: GameSettings = {
  audioMuted: false,
  ambienceVolume: 0.25,
  sfxVolume: 0.45,
  rainAmbience: true,
  largeText: false,
  highContrast: false,
  reducedMotion: false,
  enableAiDialogue: false,
  showHints: true,
};

export const DEFAULT_STATS: DetectiveStats = {
  casesStarted: 0,
  casesSolved: 0,
  correctAccusations: 0,
  incorrectAccusations: 0,
  inconclusiveCases: 0,
  totalInvestigationSeconds: 0,
  totalEvidenceCollected: 0,
  totalContradictionsFound: 0,
  currentStreak: 0,
  bestStreak: 0,
  difficultiesCompleted: {
    easy: 0,
    normal: 0,
    hard: 0,
    expert: 0,
  },
};
