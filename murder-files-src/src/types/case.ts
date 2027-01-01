export type Era = '1920s' | '1940s' | '1970s' | 'modern';

export type Difficulty = 'easy' | 'normal' | 'hard' | 'expert';

export type ScenarioType =
  | 'locked_room'
  | 'mansion'
  | 'small_town'
  | 'hotel'
  | 'cabin'
  | 'corporate'
  | 'train'
  | 'estate'
  | 'blackmail'
  | 'inheritance'
  | 'secret_affair'
  | 'conspiracy';

export type EvidenceCategory =
  | 'physical'
  | 'forensic'
  | 'documentary'
  | 'photographic'
  | 'financial'
  | 'digital'
  | 'circumstantial'
  | 'witness';

export type Reliability =
  | 'verified'
  | 'circumstantial'
  | 'unreliable_witness'
  | 'misleading';

export type PersonalityArchetype =
  | 'stoic'
  | 'calculated'
  | 'defensive'
  | 'gossipy'
  | 'anxious'
  | 'flamboyant';

export type ProofPillar = 'motive' | 'opportunity' | 'method' | 'concealment' | 'red_herring';

export type AnalysisMethod =
  | 'fingerprint'
  | 'handwriting'
  | 'document'
  | 'financial'
  | 'photograph'
  | 'timestamp'
  | 'messages';

export interface PortraitSpec {
  skinTone: string;
  hairColor: string;
  coatColor: string;
  accentColor: string;
  hairStyle: 'short' | 'parted' | 'bob' | 'swept' | 'curly' | 'receding';
  hat: 'none' | 'fedora' | 'cloche' | 'beret' | 'cap';
  glasses: boolean;
  jaw: 'angular' | 'oval' | 'broad' | 'narrow';
  facialHair: 'none' | 'mustache' | 'beard';
  lightingSide: 'left' | 'right';
}

export interface Victim {
  id: string;
  name: string;
  age: number;
  occupation: string;
  personality: string;
  background: string;
  financialStatus: string;
  secrets: string[];
  enemies: string[];
  recentActivities: string[];
  portrait: PortraitSpec;
}

export interface RelationshipEdge {
  fromId: string;
  toId: string;
  label: string;
  sentiment: 'warm' | 'tense' | 'hostile' | 'secret' | 'dependent';
  hidden: boolean;
  detail: string;
}

export interface SuspectSecret {
  id: string;
  title: string;
  summary: string;
  isMurderRelated: boolean;
  /** Evidence item ids that expose this secret when collected or presented */
  exposedBy: string[];
  confessionLine: string;
}

export interface ClaimedAlibi {
  suspectId: string;
  timeSlot: string;
  claimedLocationId: string;
  claimedActivity: string;
  isLie: boolean;
  trueLocationId: string;
  trueActivity: string;
  lieReason: string;
  contradictedBy: string[];
}

export interface Suspect {
  id: string;
  name: string;
  age: number;
  occupation: string;
  appearance: string;
  personality: PersonalityArchetype;
  personalityLabel: string;
  background: string;
  relationshipToVictim: string;
  relationshipDetail: string;
  potentialMotive: string;
  motiveCategory: string;
  isCulprit: boolean;
  isConspirator: boolean;
  /** Facts this suspect genuinely knows at the start of the case */
  knowledgeFacts: string[];
  willingToReveal: string[];
  activelyConceals: string[];
  secrets: SuspectSecret[];
  alibi: ClaimedAlibi;
  /** Actual location at each timeSlot label */
  trueSchedule: Record<string, string>;
  /** Claimed location at each timeSlot label */
  claimedSchedule: Record<string, string>;
  portrait: PortraitSpec;
  voiceTells: {
    greeting: string;
    deflect: string;
    nervous: string;
    cooperative: string;
    caught: string;
  };
}

export type ObjectActionKind =
  | 'examine'
  | 'inspect'
  | 'search'
  | 'read'
  | 'photograph'
  | 'collect';

export interface RoomObject {
  id: string;
  name: string;
  shortDesc: string;
  detailedDesc: string;
  importance: 'flavor' | 'helpful' | 'critical';
  actions: ObjectActionKind[];
  /** Hidden evidence revealed by searching/inspecting or meeting a prerequisite */
  evidenceIds: string[];
  requiresEvidenceId?: string;
  requiresSecretId?: string;
  unlockHint?: string;
  isBody?: boolean;
  isHiddenSpot?: boolean;
}

export interface VenueRoom {
  id: string;
  name: string;
  category: string;
  atmosphere: string;
  imageUrl: string;
  isCrimeScene: boolean;
  connectedTo: string[];
  unlockedByDefault: boolean;
  unlockByEvidenceId?: string;
  unlockBySuspectTopic?: { suspectId: string; topic: string };
  unlockHint?: string;
  objects: RoomObject[];
}

export interface EvidenceAnalysisDetail {
  method: AnalysisMethod;
  prompt: string;
  rawSummary: string;
  finding: string;
  revealedFact: string;
  implicatedSuspectIds: string[];
  /** Optional interactive match code/choices for forensic lab feel */
  matchOptions?: Array<{ id: string; label: string; detail: string; isMatch: boolean }>;
  hotspots?: Array<{ id: string; x: number; y: number; label: string; note: string }>;
}

export interface EvidenceItem {
  id: string;
  name: string;
  category: EvidenceCategory;
  shortDesc: string;
  fullDesc: string;
  documentText?: string;
  locationId: string;
  objectId: string;
  discoveredInitially: boolean;
  requiresSearch: boolean;
  requiresEvidenceId?: string;
  requiresSuspectId?: string;
  relevantSuspectIds: string[];
  reliability: Reliability;
  pillar: ProofPillar;
  implication: string;
  relatedEvidenceIds: string[];
  isRedHerring: boolean;
  redHerringExplanation?: string;
  analysis?: EvidenceAnalysisDetail;
  timestampLabel?: string;
  contradictionTargetSuspectId?: string;
  /** Critical proof items distinguishing culprit from innocents */
  isKeyProof: boolean;
}

export interface ClueEdge {
  fromId: string;
  toId: string;
  relation: 'supports' | 'contradicts' | 'complicates' | 'explains' | 'links';
  note: string;
}

export interface ClueCombination {
  id: string;
  evidenceA: string;
  evidenceB: string;
  title: string;
  conclusion: string;
  revealsFact: string;
  implicatesSuspectId?: string;
  unlocksRoomId?: string;
}

export interface TimelineEvent {
  id: string;
  timeSlot: string;
  sortOrder: number;
  title: string;
  detail: string;
  locationId: string;
  suspectIds: string[];
  kind: 'activity' | 'murder' | 'concealment' | 'discovery' | 'witness' | 'conflict';
  /** True events are hidden until the matching evidence or interview reveals them */
  revealedByDefault: boolean;
  revealByEvidenceId?: string;
  revealByInterrogationSuspectId?: string;
  isDisputedClaim?: boolean;
  speakerSuspectId?: string;
}

export interface ContradictionSpec {
  id: string;
  suspectId: string;
  statementLabel: string;
  statementQuote: string;
  evidenceId: string;
  explanation: string;
  isCulpritLie: boolean;
  pillar: ProofPillar;
  revealedFact: string;
  followUpQuestion?: string;
}

export interface MurderSolution {
  culpritId: string;
  conspiratorId?: string;
  motiveCategory: string;
  motiveSummary: string;
  methodId: string;
  methodSummary: string;
  weapon: string;
  causeOfDeath: string;
  murderLocationId: string;
  murderTimeSlot: string;
  concealmentSummary: string;
  opportunitySummary: string;
  sequenceOfEvents: Array<{ timeSlot: string; event: string }>;
  keyEvidenceIds: string[];
  motiveEvidenceIds: string[];
  methodEvidenceIds: string[];
  opportunityEvidenceIds: string[];
  redHerringIds: string[];
}

export interface ValidationReport {
  valid: boolean;
  attempts: number;
  checks: Array<{ name: string; passed: boolean; detail: string }>;
}

/** Immutable ground-truth generated case — never mutated by UI or dialogue. */
export interface CaseTruth {
  id: string;
  caseNumber: string;
  seed: string;
  title: string;
  subtitle: string;
  era: Era;
  eraLabel: string;
  difficulty: Difficulty;
  scenario: ScenarioType;
  scenarioLabel: string;
  venueName: string;
  settingDescription: string;
  dateLabel: string;
  weatherLabel: string;
  heroImageUrl: string;
  timeSlots: string[];
  openingBrief: string;
  victim: Victim;
  rooms: VenueRoom[];
  suspects: Suspect[];
  relationships: RelationshipEdge[];
  evidence: EvidenceItem[];
  clueEdges: ClueEdge[];
  combinations: ClueCombination[];
  timeline: TimelineEvent[];
  contradictions: ContradictionSpec[];
  solution: MurderSolution;
  motiveOptions: Array<{ id: string; label: string }>;
  methodOptions: Array<{ id: string; label: string }>;
  opportunityOptions: Array<{ id: string; label: string }>;
  validation: ValidationReport;
}
