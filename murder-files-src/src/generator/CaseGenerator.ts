import { SeededRng } from '../rng/SeededRng';
import type {
  CaseTruth,
  ClueCombination,
  ClueEdge,
  ContradictionSpec,
  Difficulty,
  Era,
  EvidenceItem,
  MurderSolution,
  PersonalityArchetype,
  PortraitSpec,
  RelationshipEdge,
  ScenarioType,
  Suspect,
  TimelineEvent,
  VenueRoom,
  Victim,
} from '../types/case';
import { validateCase } from './CaseValidator';
import {
  APPEARANCE_NOTES,
  ERA_PACKS,
  FIRST_NAMES,
  INNOCENT_SECRETS,
  LAST_NAMES,
  METHOD_TEMPLATES,
  MOTIVE_TEMPLATES,
  PERSONALITIES,
  SUSPECT_OCCUPATIONS,
  VENUE_TEMPLATES,
  VICTIM_OCCUPATIONS,
  type VenueTemplate,
} from './content/catalog';

export interface GenerateCaseOptions {
  seed: string;
  era?: Era;
  difficulty?: Difficulty;
  scenario?: ScenarioType | 'random';
}

const TIME_SLOTS = ['20:30', '21:00', '21:30', '22:00', '22:30', '23:00', '23:30'];
const SKIN_TONES = ['#d4b89c', '#c39c79', '#a67b56', '#e0cab2', '#8e6243', '#caa889'];
const HAIR_COLORS = ['#1d1814', '#3d2c20', '#69533f', '#8e847a', '#24201d', '#5c3424'];
const COAT_COLORS = ['#22252a', '#2d241d', '#1c242b', '#382a27', '#262922', '#2e2228'];
const ACCENT_COLORS = ['#c8964a', '#a64242', '#5f8c6e', '#7b8a99', '#bfa57c', '#8b5e3c'];

const SCENARIO_TO_VENUE_KEY: Record<ScenarioType, ScenarioType> = {
  locked_room: 'mansion',
  mansion: 'mansion',
  small_town: 'estate',
  hotel: 'hotel',
  cabin: 'estate',
  corporate: 'corporate',
  train: 'train',
  estate: 'estate',
  blackmail: 'corporate',
  inheritance: 'mansion',
  secret_affair: 'hotel',
  conspiracy: 'train',
};

const SCENARIO_LABELS: Record<ScenarioType, string> = {
  locked_room: 'Locked-Room Murder',
  mansion: 'Mansion Murder',
  small_town: 'Small-Town Mystery',
  hotel: 'Hotel Murder',
  cabin: 'Isolated Cabin Murder',
  corporate: 'Corporate Murder',
  train: 'Train Mystery',
  estate: 'Country Estate Murder',
  blackmail: 'Blackmail Murder',
  inheritance: 'Inheritance Murder',
  secret_affair: 'Secret Affair Murder',
  conspiracy: 'Multi-Suspect Conspiracy',
};

const DIFFICULTY_SUSPECT_COUNT: Record<Difficulty, [number, number]> = {
  easy: [5, 5],
  normal: [6, 7],
  hard: [7, 8],
  expert: [8, 9],
};

function buildPortrait(rng: SeededRng): PortraitSpec {
  return {
    skinTone: rng.pick(SKIN_TONES),
    hairColor: rng.pick(HAIR_COLORS),
    coatColor: rng.pick(COAT_COLORS),
    accentColor: rng.pick(ACCENT_COLORS),
    hairStyle: rng.pick(['short', 'parted', 'bob', 'swept', 'curly', 'receding']),
    hat: rng.pick(['none', 'none', 'fedora', 'cloche', 'beret', 'cap']),
    glasses: rng.chance(0.32),
    jaw: rng.pick(['angular', 'oval', 'broad', 'narrow']),
    facialHair: rng.pick(['none', 'none', 'none', 'mustache', 'beard']),
    lightingSide: rng.pick(['left', 'right']),
  };
}

function fillTemplate(str: string, vars: Record<string, string>): string {
  return str.replace(/\{(\w+)\}/g, (_m, k) => vars[k] ?? k);
}

/** Generates a fully validated, reproducible CaseTruth from a seed. */
export function generateCase(options: GenerateCaseOptions): CaseTruth {
  const baseSeed = options.seed.trim().toUpperCase() || 'ALDER-RAIN-1042';
  const difficulty: Difficulty = options.difficulty ?? 'normal';

  for (let attempt = 1; attempt <= 24; attempt++) {
    const rng = new SeededRng(attempt === 1 ? baseSeed : `${baseSeed}#${attempt}`);
    const candidate = buildCandidate(rng, baseSeed, difficulty, options.era, options.scenario);
    const report = validateCase(candidate, attempt);
    candidate.validation = report;
    if (report.valid) {
      return candidate;
    }
  }

  // Fallback with guaranteed simple parameters (never reached under normal pools)
  const rng = new SeededRng(`${baseSeed}#fallback`);
  const fallback = buildCandidate(rng, baseSeed, 'easy', '1940s', 'mansion');
  fallback.validation = validateCase(fallback, 25);
  return fallback;
}

function buildCandidate(
  rng: SeededRng,
  seed: string,
  difficulty: Difficulty,
  requestedEra?: Era,
  requestedScenario?: ScenarioType | 'random'
): CaseTruth {
  const era: Era = requestedEra ?? rng.pick(['1920s', '1940s', '1970s', 'modern'] as const);
  const eraPack = ERA_PACKS[era];

  const scenario: ScenarioType =
    !requestedScenario || requestedScenario === 'random'
      ? rng.pick(Object.keys(SCENARIO_LABELS) as ScenarioType[])
      : requestedScenario;

  const baseVenueKey = SCENARIO_TO_VENUE_KEY[scenario];
  const venueTpl: VenueTemplate =
    VENUE_TEMPLATES.find((v) => v.scenario === baseVenueKey) ?? VENUE_TEMPLATES[0];

  const venueName = rng.pick(venueTpl.venueNames);
  const amount = rng.pick(eraPack.amounts);
  const year = rng.int(eraPack.yearRange[0], eraPack.yearRange[1]);
  const month = rng.pick([
    'January', 'February', 'March', 'April', 'September', 'October', 'November', 'December',
  ]);
  const day = rng.int(3, 27);
  const dateLabel = `${month} ${day}, ${year}`;
  const weatherLabel = rng.pick(eraPack.weatherPool);
  const caseNumber = `MF-${year}-${rng.int(104, 989)}`;

  // Unique names pool
  const usedNames = new Set<string>();
  const makeFullName = (): { full: string; first: string; last: string } => {
    for (let i = 0; i < 60; i++) {
      const first = rng.pick(FIRST_NAMES);
      const last = rng.pick(LAST_NAMES);
      const full = `${first} ${last}`;
      if (!usedNames.has(full)) {
        usedNames.add(full);
        return { full, first, last };
      }
    }
    const fallback = `Morgan Vance ${usedNames.size}`;
    usedNames.add(fallback);
    return { full: fallback, first: 'Morgan', last: 'Vance' };
  };

  // Victim
  const victimName = makeFullName();
  const victim: Victim = {
    id: 'victim',
    name: victimName.full,
    age: rng.int(38, 71),
    occupation: rng.pick(VICTIM_OCCUPATIONS),
    personality: rng.pick([
      'Demanding, sharp-tongued, and fiercely protective of private records.',
      'Charming in public, ruthless behind closed doors, fond of quiet leverage.',
      'Methodical, secretive, and deeply distrustful of heirs and partners.',
      'Brilliant yet reckless with secrets that others paid dearly to bury.',
    ]),
    background: `${victimName.full} spent two decades accumulating influence around ${venueName}, forging debts and resentments along the way.`,
    financialStatus: `Liquid holdings estimated near ${amount}, alongside contested private obligations.`,
    secrets: [
      `Kept an off-book correspondence folder inside ${venueName}.`,
      `Scheduled an unannounced confrontation for late evening regarding ${amount}.`,
    ],
    enemies: [
      'Those named in recent estate and ledger revisions.',
      'At least two individuals silenced by old agreements.',
    ],
    recentActivities: [
      `Ordered private meetings inside ${venueTpl.rooms[0].name} after dinner.`,
      `Sent an urgent ${eraPack.commsNoun} earlier this afternoon.`,
    ],
    portrait: buildPortrait(rng),
  };

  const title = fillTemplate(rng.pick(venueTpl.titlePatterns), {
    last: victimName.last,
    venue: venueName,
  });

  // Rooms — clone templates into VenueRoom[]
  const rooms: VenueRoom[] = venueTpl.rooms.map((rt, idx) => {
    const roomId = `room_${rt.key}`;
    const unlockedByDefault = idx < 4; // Last 1–2 rooms unlock via clues!
    return {
      id: roomId,
      name: rt.name,
      category: rt.category,
      atmosphere: rt.atmosphere,
      imageUrl: rt.imageUrl,
      isCrimeScene: idx === 0,
      connectedTo: [],
      unlockedByDefault,
      unlockHint: unlockedByDefault
        ? undefined
        : `Locked — find an access slip, key, or document referencing ${rt.name}.`,
      objects: rt.objects.map((o, oi) => ({
        id: `obj_${rt.key}_${oi}`,
        name: o.name,
        shortDesc: o.shortDesc,
        detailedDesc: o.detailedDesc,
        importance: oi === 0 ? 'critical' : o.isHiddenSpot ? 'helpful' : 'helpful',
        actions: o.isHiddenSpot
          ? ['examine', 'inspect', 'search', 'photograph']
          : ['examine', 'inspect', 'search'],
        evidenceIds: [],
        isHiddenSpot: o.isHiddenSpot,
      })),
    };
  });

  // Add body object to crime scene room
  const crimeRoom = rooms[0];
  crimeRoom.objects.unshift({
    id: 'obj_body',
    name: `${victim.name} (Victim)`,
    shortDesc: 'Discovered slumped motionless near the center of the room.',
    detailedDesc: `Preliminary scene check places the time of death around 22:00. ${eraPack.weatherPool[0]} kept ambient noise high throughout the building.`,
    importance: 'critical',
    actions: ['examine', 'inspect', 'photograph'],
    evidenceIds: [],
    isBody: true,
  });

  // Connect rooms in an interconnected graph
  for (let i = 0; i < rooms.length; i++) {
    const next = rooms[(i + 1) % rooms.length];
    const hub = rooms[1];
    rooms[i].connectedTo = Array.from(
      new Set([next.id, ...(i !== 1 ? [hub.id] : rooms.slice(2).map((r) => r.id))])
    );
  }

  // Pick method & motive
  const method = rng.pick(METHOD_TEMPLATES);
  const motive = rng.pick(
    scenario === 'blackmail'
      ? MOTIVE_TEMPLATES.filter((m) => m.id === 'blackmail')
      : scenario === 'inheritance'
        ? MOTIVE_TEMPLATES.filter((m) => m.id === 'inheritance')
        : scenario === 'secret_affair'
          ? MOTIVE_TEMPLATES.filter((m) => m.id === 'secret_affair')
          : MOTIVE_TEMPLATES
  );

  // Suspects (5–9 scaled by difficulty)
  const [minS, maxS] = DIFFICULTY_SUSPECT_COUNT[difficulty];
  const suspectCount = rng.int(minS, maxS);
  const culpritIdx = rng.int(0, suspectCount - 1);
  const conspiratorIdx =
    scenario === 'conspiracy' && suspectCount >= 5
      ? (culpritIdx + 1) % suspectCount
      : -1;

  const murderTimeSlot = '22:00';
  const concealmentSlot = '22:30';
  const discoverySlot = '23:30';

  const personalities = rng.shuffle<PersonalityArchetype>([
    'stoic', 'calculated', 'defensive', 'gossipy', 'anxious', 'flamboyant',
    'stoic', 'defensive', 'anxious',
  ]);
  const occupations = rng.shuffle([...SUSPECT_OCCUPATIONS]);
  const appearances = rng.shuffle([...APPEARANCE_NOTES]);
  const secretTemplates = rng.shuffle([...INNOCENT_SECRETS]);
  const nonCrimeRooms = rooms.filter((r) => !r.isCrimeScene);

  // Pick 2 innocent liars (always distinct from culprit)
  const innocentIndices = Array.from({ length: suspectCount }, (_, i) => i).filter(
    (i) => i !== culpritIdx
  );
  const liarCount = difficulty === 'easy' ? 1 : difficulty === 'expert' ? 3 : 2;
  const innocentLiarSet = new Set(rng.pickMany(innocentIndices, liarCount));

  // Assign a reliable witness who actually saw the culprit moving near the crime scene
  const witnessIdx = rng.pick(innocentIndices.filter((i) => !innocentLiarSet.has(i)).length
    ? innocentIndices.filter((i) => !innocentLiarSet.has(i))
    : innocentIndices);

  const suspects: Suspect[] = [];
  for (let i = 0; i < suspectCount; i++) {
    const sName = makeFullName();
    const isCulprit = i === culpritIdx;
    const isConspirator = i === conspiratorIdx;
    const isInnocentLiar = innocentLiarSet.has(i);
    const pId = personalities[i % personalities.length];
    const pPack = PERSONALITIES[pId];

    const altClaimRoom = rng.pick(nonCrimeRooms);
    const trueRoomAtMurder = isCulprit ? crimeRoom : rng.pick(nonCrimeRooms);

    // Build ground-truth schedule across all slots
    const trueSchedule: Record<string, string> = {};
    const claimedSchedule: Record<string, string> = {};
    for (const slot of TIME_SLOTS) {
      if (slot === murderTimeSlot) {
        trueSchedule[slot] = trueRoomAtMurder.id;
        claimedSchedule[slot] = isCulprit || isInnocentLiar ? altClaimRoom.id : trueRoomAtMurder.id;
      } else if (slot === concealmentSlot) {
        const concealRoom = isCulprit ? rng.pick([rooms[2] ?? crimeRoom, rooms[3] ?? crimeRoom]) : rng.pick(nonCrimeRooms);
        trueSchedule[slot] = concealRoom.id;
        claimedSchedule[slot] = isCulprit ? altClaimRoom.id : concealRoom.id;
      } else if (slot === discoverySlot) {
        trueSchedule[slot] = rooms[1].id;
        claimedSchedule[slot] = rooms[1].id;
      } else {
        const r = rng.pick(rooms);
        trueSchedule[slot] = r.id;
        claimedSchedule[slot] = r.id;
      }
    }

    const secretTpl = secretTemplates[i % secretTemplates.length];
    const relLabel = rng.pick([
      'Business Associate', 'Heir & Relative', 'Trusted Confidant',
      'Estranged Partner', 'Private Adviser', 'Long-standing Rival', 'House Staff',
    ]);

    const sMotive = isCulprit
      ? `${victim.name} ${motive.shortHook}.`
      : isInnocentLiar
        ? `Harbored friction with ${victim.name} over a separate private matter (${secretTpl.title.toLowerCase()}).`
        : rng.pick([
            `Disagreed sharply with ${victim.name}'s recent decisions.`,
            `Feared professional fallout if ${victim.name} restructured agreements.`,
            `Had an unresolved argument with ${victim.name} earlier this week.`,
          ]);

    const sSecrets = isCulprit
      ? [
          {
            id: `sec_${i}_main`,
            title: motive.label,
            summary: `${sName.full} ${motive.shortHook} and knew ${victim.name} planned to act before dawn.`,
            isMurderRelated: true,
            exposedBy: [] as string[],
            confessionLine: `You have the paper trail right in front of you. ${victim.name} left me no exit—so I stepped into ${crimeRoom.name} before anyone else could.`,
          },
        ]
      : isInnocentLiar
        ? [
            {
              id: `sec_${i}_inn`,
              title: secretTpl.title,
              summary: `${sName.full} ${secretTpl.summary}`,
              isMurderRelated: false,
              exposedBy: [] as string[],
              confessionLine: `All right—it has nothing to do with killing ${victim.name}. The truth is I ${secretTpl.summary}`,
            },
          ]
        : isConspirator
          ? [
              {
                id: `sec_${i}_consp`,
                title: 'Concealed Access Agreement',
                summary: `${sName.full} knowingly left a corridor latch open to aid someone—without admitting who.`,
                isMurderRelated: true,
                exposedBy: [] as string[],
                confessionLine: 'I only agreed to keep the latch unbolted! I swear I did not strike the fatal blow.',
              },
            ]
          : [];

    const suspect: Suspect = {
      id: `sus_${i}`,
      name: sName.full,
      age: rng.int(27, 66),
      occupation: occupations[i % occupations.length],
      appearance: appearances[i % appearances.length],
      personality: pId,
      personalityLabel: pPack.label,
      background: `Known around ${venueName} as a ${occupations[i % occupations.length].toLowerCase()}, ${sName.full} has crossed paths with ${victim.name} for years.`,
      relationshipToVictim: relLabel,
      relationshipDetail: `Their dealings with ${victim.name} grew strained whenever money or reputation entered the room.`,
      potentialMotive: sMotive,
      motiveCategory: isCulprit ? motive.id : rng.pick(MOTIVE_TEMPLATES).id,
      isCulprit,
      isConspirator,
      knowledgeFacts: [
        `At ${murderTimeSlot}, ${sName.full} claims to have been inside ${altClaimRoom.name}.`,
        `${victim.name} held tense private conversations earlier in the evening.`,
        `The storm kept everyone inside ${venueName} after 21:00.`,
      ],
      willingToReveal: [
        `Admits having seen ${victim.name} tense before dinner.`,
        `Describes the general layout of ${rooms[1].name}.`,
      ],
      activelyConceals: isCulprit
        ? [
            `Actually entered ${crimeRoom.name} during the ${murderTimeSlot} window.`,
            motive.label,
          ]
        : isInnocentLiar
          ? [secretTpl.title]
          : ['Minor friction with another guest.'],
      secrets: sSecrets,
      alibi: {
        suspectId: `sus_${i}`,
        timeSlot: murderTimeSlot,
        claimedLocationId: claimedSchedule[murderTimeSlot],
        claimedActivity: isCulprit
          ? `claims they were reading alone inside ${altClaimRoom.name} and never heard a sound.`
          : isInnocentLiar
            ? `claims they were resting quietly in ${altClaimRoom.name} all evening.`
            : `was present in ${rooms.find((r) => r.id === trueSchedule[murderTimeSlot])?.name ?? 'the lounge'}.`,
        isLie: isCulprit || isInnocentLiar,
        trueLocationId: trueSchedule[murderTimeSlot],
        trueActivity: isCulprit
          ? `Entered ${crimeRoom.name}, confronted ${victim.name}, and used ${method.weapon.toLowerCase()}.`
          : isInnocentLiar
            ? `${secretTpl.lieReason}`
            : `Remained inside ${rooms.find((r) => r.id === trueSchedule[murderTimeSlot])?.name ?? 'the lounge'}.`,
        lieReason: isCulprit
          ? `Cover up being inside ${crimeRoom.name} during the murder.`
          : isInnocentLiar
            ? secretTpl.lieReason
            : '',
        contradictedBy: [],
      },
      trueSchedule,
      claimedSchedule,
      portrait: buildPortrait(rng),
      voiceTells: {
        greeting: rng.pick(pPack.greetings),
        deflect: rng.pick(pPack.deflects),
        nervous: rng.pick(pPack.nervous),
        cooperative: rng.pick(pPack.cooperative),
        caught: rng.pick(pPack.caught),
      },
    };

    suspects.push(suspect);
  }

  const culprit = suspects[culpritIdx];
  const witness = suspects[witnessIdx];
  const lockedRoom = rooms.find((r) => !r.unlockedByDefault) ?? rooms[rooms.length - 1];

  // Add specific scoped knowledge to witness
  witness.knowledgeFacts.push(
    `Actually spotted ${culprit.name} slipping away from ${crimeRoom.name} just after ${murderTimeSlot}—carrying something wrapped in cloth.`
  );
  if (conspiratorIdx >= 0) {
    culprit.knowledgeFacts.push(`${suspects[conspiratorIdx].name} was quietly pressured to leave the back corridor unbolted.`);
  }

  // Pairwise relationships between suspects
  const relationships: RelationshipEdge[] = [];
  for (let i = 0; i < suspects.length; i++) {
    const other = suspects[(i + 1) % suspects.length];
    const sentiment = rng.pick(['warm', 'tense', 'hostile', 'secret', 'dependent'] as const);
    relationships.push({
      fromId: suspects[i].id,
      toId: other.id,
      label:
        sentiment === 'secret'
          ? 'Concealed Arrangement'
          : sentiment === 'hostile'
            ? 'Bitter Rivalry'
            : sentiment === 'dependent'
              ? 'Financial Tie'
              : sentiment === 'tense'
                ? 'Uneasy Acquaintance'
                : 'Trusted Ally',
      sentiment,
      hidden: sentiment === 'secret',
      detail:
        sentiment === 'secret'
          ? `Both have exchanged hushed warnings inside ${venueName} tonight.`
          : sentiment === 'hostile'
            ? `Openly argued over money and standing in front of ${victim.name}.`
            : `Frequently crossed paths during the evening.`,
    });
  }

  // Helper to attach evidence to a room object
  const evidence: EvidenceItem[] = [];
  const attachEvidence = (ev: EvidenceItem): void => {
    evidence.push(ev);
    const room = rooms.find((r) => r.id === ev.locationId) ?? crimeRoom;
    const obj = room.objects.find((o) => o.id === ev.objectId) ?? room.objects[0];
    if (obj && !obj.evidenceIds.includes(ev.id)) {
      obj.evidenceIds.push(ev.id);
    }
  };

  const getRoomObj = (room: VenueRoom, idx: number) =>
    room.objects[idx % room.objects.length] ?? room.objects[0];

  const tplVars = { victim: victim.name, culprit: culprit.name, amount, venue: venueName };

  // === CRITICAL CULPRIT PROOF CHAIN ===
  // 1. Crime scene autopsy / body examination (initial anchor clue)
  attachEvidence({
    id: 'ev_autopsy',
    name: 'Preliminary Body Findings',
    category: 'forensic',
    shortDesc: `Initial inspection of ${victim.name} placing death near ${murderTimeSlot}.`,
    fullDesc: `${method.causeOfDeath}. The posture of the body suggests staged concealment: ${method.concealment}`,
    locationId: crimeRoom.id,
    objectId: crimeRoom.objects[0].id,
    discoveredInitially: true,
    requiresSearch: false,
    relevantSuspectIds: [],
    reliability: 'verified',
    pillar: 'method',
    implication: `Rules out natural causes and points to a calculated act around ${murderTimeSlot}.`,
    relatedEvidenceIds: ['ev_weapon', 'ev_forensic_trace'],
    isRedHerring: false,
    isKeyProof: false,
    timestampLabel: discoverySlot,
  });

  // 2. METHOD PROOF #1 — Physical weapon found by searching a hidden spot in crime room
  const weaponObj = getRoomObj(crimeRoom, 2);
  attachEvidence({
    id: 'ev_weapon',
    name: method.physicalClue,
    category: 'physical',
    shortDesc: method.physicalDesc,
    fullDesc: `${method.physicalDesc} Matches the lethal trauma on ${victim.name}. Careful lab inspection may lift trace evidence.`,
    locationId: crimeRoom.id,
    objectId: weaponObj.id,
    discoveredInitially: false,
    requiresSearch: true,
    relevantSuspectIds: [culprit.id],
    reliability: 'verified',
    pillar: 'method',
    implication: `Directly establishes the murder weapon (${method.weapon}).`,
    relatedEvidenceIds: ['ev_forensic_trace', 'ev_autopsy'],
    isRedHerring: false,
    isKeyProof: true,
    timestampLabel: murderTimeSlot,
    analysis: {
      method: method.analysisMethod,
      prompt: `Analyze the ${method.physicalClue} to match trace marks against suspect records.`,
      rawSummary: `Surface wiped hurriedly; microscopic seam marks remain visible under angled light.`,
      finding: method.forensicFinding,
      revealedFact: `Forensic match ties the ${method.physicalClue} directly to ${culprit.name}.`,
      implicatedSuspectIds: [culprit.id],
      matchOptions: suspects.slice(0, 4).map((s) => ({
        id: s.id,
        label: s.name,
        detail: s.isCulprit
          ? 'Exact loop/angle match on two distinct contact points.'
          : 'No reliable match — ridge pitch and wear angle differ.',
        isMatch: s.isCulprit,
      })),
    },
  });

  // 3. METHOD PROOF #2 — Forensic trace in a secondary room (concealment zone)
  const concealRoom = rooms[2] ?? crimeRoom;
  attachEvidence({
    id: 'ev_forensic_trace',
    name: method.forensicClue,
    category: 'forensic',
    shortDesc: `Trace evidence discarded during the concealment rush inside ${concealRoom.name}.`,
    fullDesc: `${method.forensicFinding} Whoever placed it here wanted the trail cold before morning.`,
    locationId: concealRoom.id,
    objectId: getRoomObj(concealRoom, 0).id,
    discoveredInitially: false,
    requiresSearch: true,
    relevantSuspectIds: [culprit.id],
    reliability: 'verified',
    pillar: 'method',
    implication: `Connects ${culprit.name} directly to the murder instrument and concealment step.`,
    relatedEvidenceIds: ['ev_weapon'],
    isRedHerring: false,
    isKeyProof: true,
    timestampLabel: concealmentSlot,
  });

  // 4. KEY TO UNLOCK RESTRICTED ROOM (always reachable in room 1!)
  const accessRoom = rooms[1];
  attachEvidence({
    id: 'ev_access_key',
    name: `${lockedRoom.name} Brass Key & Pass`,
    category: 'physical',
    shortDesc: `A spare brass pass tucked inside ${accessRoom.name} granting entry to ${lockedRoom.name}.`,
    fullDesc: `Stamped with the tag "${lockedRoom.name}". Someone dropped or cached it in haste after dinner.`,
    locationId: accessRoom.id,
    objectId: getRoomObj(accessRoom, 2).id,
    discoveredInitially: false,
    requiresSearch: true,
    relevantSuspectIds: [culprit.id],
    reliability: 'verified',
    pillar: 'concealment',
    implication: `Unlocks ${lockedRoom.name} for direct inspection.`,
    relatedEvidenceIds: ['ev_motive_doc'],
    isRedHerring: false,
    isKeyProof: false,
    timestampLabel: '21:30',
  });
  lockedRoom.unlockByEvidenceId = 'ev_access_key';
  lockedRoom.unlockHint = `Requires the ${lockedRoom.name} Brass Key & Pass (search ${accessRoom.name}).`;

  // 5. MOTIVE PROOF #1 — Document locked inside the restricted room!
  const motiveDocText = fillTemplate(motive.docBodyPattern, tplVars);
  attachEvidence({
    id: 'ev_motive_doc',
    name: motive.docTitle,
    category: 'documentary',
    shortDesc: `A private document hidden in ${lockedRoom.name} exposing a volatile motive.`,
    fullDesc: `Paper stock matches ${venueName}'s private stationery. Handwriting comparison can confirm authorship.`,
    documentText: motiveDocText,
    locationId: lockedRoom.id,
    objectId: getRoomObj(lockedRoom, 0).id,
    discoveredInitially: false,
    requiresSearch: true,
    relevantSuspectIds: [culprit.id],
    reliability: 'verified',
    pillar: 'motive',
    implication: `Provides concrete proof of ${motive.label.toLowerCase()} involving ${culprit.name}.`,
    relatedEvidenceIds: ['ev_motive_fin'],
    isRedHerring: false,
    isKeyProof: true,
    timestampLabel: '20:30',
    analysis: {
      method: 'handwriting',
      prompt: 'Compare stroke slant, ink weight, and signature flourish.',
      rawSummary: 'Written hurriedly under pressure; distinctive downstroke hook on capital letters.',
      finding: `Document links ${culprit.name} directly to ${motive.label.toLowerCase()}.`,
      revealedFact: `${culprit.name} faced severe fallout over: ${motive.label}.`,
      implicatedSuspectIds: [culprit.id],
      matchOptions: suspects.slice(0, 4).map((s) => ({
        id: s.id,
        label: s.name,
        detail: s.isCulprit
          ? 'Consistent slant (14° right) and pressure lift match sample.'
          : 'Upright stroke geometry; does not match.',
        isMatch: s.isCulprit,
      })),
    },
  });
  if (culprit.secrets[0]) {
    culprit.secrets[0].exposedBy.push('ev_motive_doc');
  }

  // 6. MOTIVE PROOF #2 — Financial record corroborating motive
  const finRoom = rooms[3] ?? accessRoom;
  attachEvidence({
    id: 'ev_motive_fin',
    name: motive.finTitle,
    category: 'financial',
    shortDesc: `Financial trace recording ${amount} tied directly to the motive.`,
    fullDesc: fillTemplate(motive.finBodyPattern, tplVars),
    documentText: fillTemplate(motive.finBodyPattern, tplVars),
    locationId: finRoom.id,
    objectId: getRoomObj(finRoom, 1).id,
    discoveredInitially: false,
    requiresSearch: true,
    relevantSuspectIds: [culprit.id],
    reliability: 'verified',
    pillar: 'motive',
    implication: `Corroborates the ${amount} financial pressure behind ${culprit.name}'s motive.`,
    relatedEvidenceIds: ['ev_motive_doc'],
    isRedHerring: false,
    isKeyProof: true,
    timestampLabel: '21:00',
    analysis: {
      method: 'financial',
      prompt: 'Audit the ledger entries for irregular timing and authorization.',
      rawSummary: 'Three ledger rows contain overwritten figures totaling the exact disputed sum.',
      finding: `Audit confirms ${culprit.name}'s direct financial exposure (${amount}).`,
      revealedFact: `Confirmed ledger exposure ties ${culprit.name} to ${motive.label.toLowerCase()}.`,
      implicatedSuspectIds: [culprit.id],
    },
  });

  // 7. OPPORTUNITY PROOF #1 — Photographic proof breaking culprit alibi!
  const photoRoom = accessRoom;
  attachEvidence({
    id: 'ev_alibi_photo',
    name: `Corridor ${eraPack.photoMedium[0].toUpperCase()}${eraPack.photoMedium.slice(1)}`,
    category: 'photographic',
    shortDesc: `A candid ${eraPack.photoMedium} accidentally capturing movement near ${crimeRoom.name}.`,
    fullDesc: `Shot at ${murderTimeSlot} near the doorway to ${crimeRoom.name}. Magnify the background reflection to identify who crossed the threshold.`,
    locationId: photoRoom.id,
    objectId: getRoomObj(photoRoom, 1).id,
    discoveredInitially: false,
    requiresSearch: true,
    relevantSuspectIds: [culprit.id],
    reliability: 'verified',
    pillar: 'opportunity',
    implication: `Breaks ${culprit.name}'s claim of staying inside ${rooms.find((r) => r.id === culprit.alibi.claimedLocationId)?.name ?? 'another room'}.`,
    relatedEvidenceIds: ['ev_comms_log', 'ev_witness_culprit'],
    isRedHerring: false,
    isKeyProof: true,
    contradictionTargetSuspectId: culprit.id,
    timestampLabel: murderTimeSlot,
    analysis: {
      method: 'photograph',
      prompt: 'Inspect the magnified hotspots in the background doorway and mirror.',
      rawSummary: 'Foreground shows the main hallway; a dim doorway silhouette stands beyond the lamp glare.',
      finding: `Time-stamped frame clearly places ${culprit.name} outside ${crimeRoom.name} at ${murderTimeSlot}.`,
      revealedFact: `Photograph disproves ${culprit.name}'s ${murderTimeSlot} alibi.`,
      implicatedSuspectIds: [culprit.id],
      hotspots: [
        { id: 'hs1', x: 26, y: 38, label: 'Wall Clock Face', note: `Hands distinctly read ${murderTimeSlot}.` },
        { id: 'hs2', x: 68, y: 52, label: 'Doorway Silhouette', note: `Coat collar and build match ${culprit.name} departing ${crimeRoom.name}.` },
        { id: 'hs3', x: 48, y: 78, label: 'Floor Dampness', note: 'Fresh rain track leads directly from the door toward the service hall.' },
      ],
    },
  });

  // 8. OPPORTUNITY PROOF #2 — Era-appropriate digital / comms record
  attachEvidence({
    id: 'ev_comms_log',
    name: eraPack.commsEvidenceName,
    category: era === 'modern' ? 'digital' : 'documentary',
    shortDesc: eraPack.commsShortDesc,
    fullDesc: `Logs an unacknowledged exchange at 21:52 summoning ${victim.name} inside ${crimeRoom.name}, sent from a line linked to ${culprit.name}.`,
    documentText: `[21:52] ORIGIN: ${culprit.name}'s desk/line → ${crimeRoom.name}\n"Meet me alone at ${murderTimeSlot}. Bring the folder. Tell nobody."`,
    locationId: crimeRoom.id,
    objectId: getRoomObj(crimeRoom, 1).id,
    discoveredInitially: false,
    requiresSearch: true,
    relevantSuspectIds: [culprit.id],
    reliability: 'verified',
    pillar: 'opportunity',
    implication: `Demonstrates ${culprit.name} deliberately lured ${victim.name} alone before ${murderTimeSlot}.`,
    relatedEvidenceIds: ['ev_alibi_photo'],
    isRedHerring: false,
    isKeyProof: true,
    timestampLabel: '21:52',
    analysis: {
      method: era === 'modern' ? 'messages' : 'timestamp',
      prompt: 'Cross-check routing code and timestamp against building schedules.',
      rawSummary: 'Sender tag initially obscured; routing header remains intact.',
      finding: `Confirmed transmission sent by ${culprit.name} eight minutes prior to death.`,
      revealedFact: `${culprit.name} arranged the private ${murderTimeSlot} meeting with ${victim.name}.`,
      implicatedSuspectIds: [culprit.id],
    },
  });

  // 9. WITNESS STATEMENT pointing at culprit movement
  attachEvidence({
    id: 'ev_witness_culprit',
    name: `${witness.name}'s Hallway Account`,
    category: 'witness',
    shortDesc: `Signed statement noting hurried footsteps outside ${crimeRoom.name}.`,
    fullDesc: `“Around ${murderTimeSlot}, the corridor lamp flickered and I definitely saw ${culprit.name} slip out of ${crimeRoom.name} clutching a folded cloth.”`,
    locationId: accessRoom.id,
    objectId: getRoomObj(accessRoom, 0).id,
    discoveredInitially: false,
    requiresSearch: false,
    requiresSuspectId: witness.id,
    relevantSuspectIds: [culprit.id, witness.id],
    reliability: 'unreliable_witness',
    pillar: 'opportunity',
    implication: `Corroborates ${culprit.name}'s presence near ${crimeRoom.name}, though should be paired with physical/photo proof.`,
    relatedEvidenceIds: ['ev_alibi_photo'],
    isRedHerring: false,
    isKeyProof: false,
    contradictionTargetSuspectId: culprit.id,
    timestampLabel: murderTimeSlot,
  });
  culprit.alibi.contradictedBy.push('ev_alibi_photo', 'ev_witness_culprit');

  // === CONCEALMENT CLUE ===
  attachEvidence({
    id: 'ev_concealment_note',
    name: 'Tampered Clock & Latch Report',
    category: 'circumstantial',
    shortDesc: `Notes proving the lock and lighting were altered to disguise the timing of the crime.`,
    fullDesc: `Fresh brass scratches inside ${crimeRoom.name}'s latch and a briefly interrupted lighting circuit match the ${concealmentSlot} window—indicating deliberate staging.`,
    locationId: crimeRoom.id,
    objectId: getRoomObj(crimeRoom, 3).id,
    discoveredInitially: false,
    requiresSearch: true,
    relevantSuspectIds: [culprit.id],
    reliability: 'verified',
    pillar: 'concealment',
    implication: 'Establishes the death was intentionally staged to look like an accident or intruder.',
    relatedEvidenceIds: ['ev_autopsy'],
    isRedHerring: false,
    isKeyProof: false,
    timestampLabel: concealmentSlot,
  });

  // === RED HERRINGS & INNOCENT LIAR CONTRADICTIONS ===
  const contradictions: ContradictionSpec[] = [
    {
      id: 'contra_culprit_alibi',
      suspectId: culprit.id,
      statementLabel: `${murderTimeSlot} Alibi Claim`,
      statementQuote: `I never went near ${crimeRoom.name}. I spent ${murderTimeSlot} completely alone inside ${rooms.find((r) => r.id === culprit.alibi.claimedLocationId)?.name}.`,
      evidenceId: 'ev_alibi_photo',
      explanation: `The timestamped ${eraPack.photoMedium} explicitly captures ${culprit.name} leaving ${crimeRoom.name} at ${murderTimeSlot}.`,
      isCulpritLie: true,
      pillar: 'opportunity',
      revealedFact: `${culprit.name} lied directly about their whereabouts during the murder window.`,
      followUpQuestion: 'Why lie about entering the crime scene unless you had business with the victim?',
    },
    {
      id: 'contra_culprit_motive',
      suspectId: culprit.id,
      statementLabel: 'No Motive / Financial Tie Claim',
      statementQuote: `Things between ${victim.name} and me were perfectly settled. Money never came up.`,
      evidenceId: 'ev_motive_doc',
      explanation: `The ${motive.docTitle} proves ${culprit.name} faced immediate ruin from ${victim.name}’s planned action.`,
      isCulpritLie: true,
      pillar: 'motive',
      revealedFact: `${culprit.name} lied about having no pressing conflict with ${victim.name}.`,
    },
  ];

  const redHerringIds: string[] = [];
  let rhIdx = 0;
  for (const s of suspects) {
    if (s.isCulprit || !innocentLiarSet.has(suspects.indexOf(s))) continue;
    const sec = s.secrets[0];
    const tpl = secretTemplates[suspects.indexOf(s) % secretTemplates.length];
    const rhRoom = rooms[(rhIdx + 1) % rooms.length];
    const evId = `ev_rh_${rhIdx}`;
    redHerringIds.push(evId);
    if (sec) sec.exposedBy.push(evId);
    s.alibi.contradictedBy.push(evId);

    attachEvidence({
      id: evId,
      name: tpl.evName,
      category: rhIdx % 2 === 0 ? 'documentary' : 'circumstantial',
      shortDesc: `${tpl.evDesc} Seems suspicious at first glance—and ties directly to ${s.name}.`,
      fullDesc: `${tpl.evDesc} Hand-marked initials implicate ${s.name}, explaining why they grew nervous when questioned about ${murderTimeSlot}.`,
      documentText: `Confidential note linked to ${s.name}: "${tpl.summary}"`,
      locationId: rhRoom.id,
      objectId: getRoomObj(rhRoom, rhIdx + 1).id,
      discoveredInitially: false,
      requiresSearch: true,
      relevantSuspectIds: [s.id],
      reliability: 'misleading',
      pillar: 'red_herring',
      implication: `Looks incriminating toward ${s.name}, yet connects only to a separate personal secret.`,
      relatedEvidenceIds: [],
      isRedHerring: true,
      redHerringExplanation: `${s.name} lied only to hide ${tpl.title.toLowerCase()}—completely unrelated to the murder.`,
      contradictionTargetSuspectId: s.id,
      isKeyProof: false,
      timestampLabel: '21:15',
    });

    contradictions.push({
      id: `contra_rh_${rhIdx}`,
      suspectId: s.id,
      statementLabel: `${s.name}'s Innocent Cover-Up`,
      statementQuote: `I was quietly resting in ${rooms.find((r) => r.id === s.alibi.claimedLocationId)?.name}—nothing unusual happened.`,
      evidenceId: evId,
      explanation: `The ${tpl.evName} catches ${s.name} hiding a real secret (${tpl.title})—though it does not tie them to the murder weapon or victim.`,
      isCulpritLie: false,
      pillar: 'red_herring',
      revealedFact: `${s.name} was lying about ${tpl.title.toLowerCase()}, not necessarily the murder.`,
    });

    rhIdx++;
  }

  // Add one atmospheric rumor witness statement (extra texture)
  const gossipySuspect = suspects.find((s) => s.id !== culprit.id && s.id !== witness.id) ?? suspects[0];
  attachEvidence({
    id: 'ev_rumor_note',
    name: 'Coatroom Claim Check',
    category: 'circumstantial',
    shortDesc: 'A damp rain-check slip stamped just before the storm intensified.',
    fullDesc: `Suggests ${gossipySuspect.name} stepped near the outer door around 21:00 to fetch a dry scarf—innocuous, though suspicious before verifying timestamps.`,
    locationId: crimeRoom.id,
    objectId: getRoomObj(crimeRoom, 1).id,
    discoveredInitially: false,
    requiresSearch: true,
    relevantSuspectIds: [gossipySuspect.id],
    reliability: 'misleading',
    pillar: 'red_herring',
    implication: 'Red herring timeline overlap before the actual murder window.',
    relatedEvidenceIds: ['ev_alibi_photo'],
    isRedHerring: true,
    redHerringExplanation: 'Stamping occurred an hour prior to the murder.',
    isKeyProof: false,
    timestampLabel: '21:00',
  });
  redHerringIds.push('ev_rumor_note');

  // Clue graph edges
  const clueEdges: ClueEdge[] = [
    { fromId: 'ev_autopsy', toId: 'ev_weapon', relation: 'supports', note: 'Wound shape matches the physical instrument.' },
    { fromId: 'ev_weapon', toId: 'ev_forensic_trace', relation: 'links', note: 'Microscopic trace ties the weapon to the suspect.' },
    { fromId: 'ev_motive_doc', toId: 'ev_motive_fin', relation: 'supports', note: 'Financial audit confirms the threatened motive.' },
    { fromId: 'ev_alibi_photo', toId: 'ev_comms_log', relation: 'supports', note: 'Message lured the victim; photograph confirms arrival.' },
    { fromId: 'ev_alibi_photo', toId: 'ev_witness_culprit', relation: 'supports', note: 'Two independent sources break the culprit alibi.' },
    { fromId: 'ev_access_key', toId: 'ev_motive_doc', relation: 'explains', note: 'Provides access to the hidden motive dossier.' },
    { fromId: 'ev_concealment_note', toId: 'ev_autopsy', relation: 'explains', note: 'Explains the staged crime scene posture.' },
  ];

  // Clue combinations (Phase 9 deduction!)
  const combinations: ClueCombination[] = [
    {
      id: 'combo_alibi_break',
      evidenceA: 'ev_alibi_photo',
      evidenceB: 'ev_comms_log',
      title: 'The Lured Meeting Deduction',
      conclusion: `${culprit.name} sent the 21:52 summons and was photographed leaving ${crimeRoom.name} at ${murderTimeSlot}. Their alibi is completely dismantled.`,
      revealsFact: `Combined opportunity proof confirms ${culprit.name} orchestrated and attended the fatal ${murderTimeSlot} meeting.`,
      implicatesSuspectId: culprit.id,
    },
    {
      id: 'combo_motive_lock',
      evidenceA: 'ev_motive_doc',
      evidenceB: 'ev_motive_fin',
      title: 'Verified Financial Pressure',
      conclusion: `Cross-checking the ${motive.docTitle} against the ${motive.finTitle} verifies ${culprit.name} faced acute stakes totaling ${amount}.`,
      revealsFact: `Verified motive locked: ${culprit.name} — ${motive.label}.`,
      implicatesSuspectId: culprit.id,
    },
    {
      id: 'combo_weapon_link',
      evidenceA: 'ev_weapon',
      evidenceB: 'ev_forensic_trace',
      title: 'Lethal Instrument Attribution',
      conclusion: `Trace marks on the ${method.physicalClue} align precisely with the sample recovered in ${concealRoom.name}, establishing method and concealment.`,
      revealsFact: `Forensic chain confirmed: ${method.weapon} handled by ${culprit.name}.`,
      implicatesSuspectId: culprit.id,
    },
  ];

  // Investigation Timeline events
  const timeline: TimelineEvent[] = [
    {
      id: 'tl_1',
      timeSlot: '20:30',
      sortOrder: 0,
      title: 'Tensions Before Dinner',
      detail: `${victim.name} held sharp private words regarding ${amount} and planned changes.`,
      locationId: accessRoom.id,
      suspectIds: [culprit.id],
      kind: 'activity',
      revealedByDefault: true,
    },
    {
      id: 'tl_2',
      timeSlot: '21:30',
      sortOrder: 1,
      title: 'Locked Room Key Moved',
      detail: `Spare key to ${lockedRoom.name} was hidden in ${accessRoom.name}.`,
      locationId: accessRoom.id,
      suspectIds: [culprit.id],
      kind: 'activity',
      revealedByDefault: false,
      revealByEvidenceId: 'ev_access_key',
    },
    {
      id: 'tl_3',
      timeSlot: '21:52',
      sortOrder: 2,
      title: 'Private Summons Sent',
      detail: `${eraPack.commsNoun} requested ${victim.name} meet alone inside ${crimeRoom.name} at ${murderTimeSlot}.`,
      locationId: crimeRoom.id,
      suspectIds: [culprit.id],
      kind: 'activity',
      revealedByDefault: false,
      revealByEvidenceId: 'ev_comms_log',
    },
    {
      id: 'tl_4',
      timeSlot: murderTimeSlot,
      sortOrder: 3,
      title: 'Estimated Time of Death',
      detail: `${method.causeOfDeath} inside ${crimeRoom.name}.`,
      locationId: crimeRoom.id,
      suspectIds: [culprit.id],
      kind: 'murder',
      revealedByDefault: true,
    },
    {
      id: 'tl_claim_culprit',
      timeSlot: murderTimeSlot,
      sortOrder: 4,
      title: `${culprit.name}'s Claimed Alibi`,
      detail: `Claims they remained alone inside ${rooms.find((r) => r.id === culprit.alibi.claimedLocationId)?.name}.`,
      locationId: culprit.alibi.claimedLocationId,
      suspectIds: [culprit.id],
      kind: 'conflict',
      revealedByDefault: false,
      revealByInterrogationSuspectId: culprit.id,
      isDisputedClaim: true,
      speakerSuspectId: culprit.id,
    },
    {
      id: 'tl_witness',
      timeSlot: murderTimeSlot,
      sortOrder: 5,
      title: 'Hallway Sighting',
      detail: `${witness.name} saw ${culprit.name} hurry from ${crimeRoom.name} carrying cloth.`,
      locationId: crimeRoom.id,
      suspectIds: [culprit.id, witness.id],
      kind: 'witness',
      revealedByDefault: false,
      revealByEvidenceId: 'ev_witness_culprit',
    },
    {
      id: 'tl_5',
      timeSlot: concealmentSlot,
      sortOrder: 6,
      title: 'Concealment & Staging',
      detail: `${method.concealment}`,
      locationId: concealRoom.id,
      suspectIds: [culprit.id],
      kind: 'concealment',
      revealedByDefault: false,
      revealByEvidenceId: 'ev_concealment_note',
    },
    {
      id: 'tl_6',
      timeSlot: discoverySlot,
      sortOrder: 7,
      title: 'Body Discovered',
      detail: `${victim.name} found inside ${crimeRoom.name}; local authorities called immediately.`,
      locationId: crimeRoom.id,
      suspectIds: suspects.map((s) => s.id),
      kind: 'discovery',
      revealedByDefault: true,
    },
  ];

  // Solution record (NEVER modified by UI)
  const solution: MurderSolution = {
    culpritId: culprit.id,
    conspiratorId: conspiratorIdx >= 0 ? suspects[conspiratorIdx].id : undefined,
    motiveCategory: motive.id,
    motiveSummary: `${culprit.name} ${motive.shortHook} (stakes near ${amount}).`,
    methodId: method.id,
    methodSummary: `${method.label}: ${method.causeOfDeath}.`,
    weapon: method.weapon,
    causeOfDeath: method.causeOfDeath,
    murderLocationId: crimeRoom.id,
    murderTimeSlot,
    concealmentSummary: method.concealment,
    opportunitySummary: `Sent a 21:52 summons to lure ${victim.name} alone into ${crimeRoom.name} at ${murderTimeSlot}, then fabricated an alibi for ${rooms.find((r) => r.id === culprit.alibi.claimedLocationId)?.name}.`,
    sequenceOfEvents: [
      { timeSlot: '20:30', event: `${victim.name} signaled imminent action regarding ${motive.label.toLowerCase()}.` },
      { timeSlot: '21:30', event: `${culprit.name} hid the key to ${lockedRoom.name} after reviewing sensitive records.` },
      { timeSlot: '21:52', event: `${culprit.name} sent a private ${eraPack.commsNoun} arranging a quiet ${murderTimeSlot} meeting.` },
      { timeSlot: murderTimeSlot, event: `${culprit.name} confronted ${victim.name} inside ${crimeRoom.name} and struck using ${method.weapon.toLowerCase()}.` },
      { timeSlot: concealmentSlot, event: `${method.concealment}` },
      { timeSlot: discoverySlot, event: `The body was discovered and the investigation opened.` },
    ],
    keyEvidenceIds: ['ev_weapon', 'ev_forensic_trace', 'ev_motive_doc', 'ev_motive_fin', 'ev_alibi_photo', 'ev_comms_log'],
    motiveEvidenceIds: ['ev_motive_doc', 'ev_motive_fin'],
    methodEvidenceIds: ['ev_weapon', 'ev_forensic_trace'],
    opportunityEvidenceIds: ['ev_alibi_photo', 'ev_comms_log'],
    redHerringIds,
  };

  const motiveOptions = MOTIVE_TEMPLATES.map((m) => ({ id: m.id, label: m.label }));
  const methodOptions = METHOD_TEMPLATES.map((m) => ({ id: m.id, label: m.label }));
  const opportunityOptions = [
    { id: 'summoned_victim', label: `Lured victim privately to ${crimeRoom.name} at ${murderTimeSlot}` },
    { id: 'snuck_in_unlocked', label: `Slipped through an unlocked exterior door after ${discoverySlot}` },
    { id: 'confronted_before_dinner', label: 'Struck hours earlier before dinner and moved body at dawn' },
    { id: 'remote_accident', label: 'Never entered the room — purely an unassisted accident' },
  ];

  return {
    id: `case_${seed.replace(/[^A-Z0-9]/g, '_')}`,
    caseNumber,
    seed,
    title,
    subtitle: `${SCENARIO_LABELS[scenario]} · ${venueName} · ${dateLabel}`,
    era,
    eraLabel: eraPack.label,
    difficulty,
    scenario,
    scenarioLabel: SCENARIO_LABELS[scenario],
    venueName,
    settingDescription: venueTpl.settingDescription,
    dateLabel,
    weatherLabel,
    heroImageUrl: venueTpl.heroImageUrl,
    timeSlots: [...TIME_SLOTS],
    openingBrief: `At ${discoverySlot} on ${dateLabel}, ${victim.name} (${victim.occupation}) was found dead inside the ${crimeRoom.name} of ${venueName}. ${weatherLabel} cut off the grounds early in the evening—meaning the killer is almost certainly among the ${suspects.length} people who remained inside. Examine the scene, question every witness carefully, separate innocent secrets from murder, and build a case that stands up to scrutiny.`,
    victim,
    rooms,
    suspects,
    relationships,
    evidence,
    clueEdges,
    combinations,
    timeline,
    contradictions,
    solution,
    motiveOptions,
    methodOptions,
    opportunityOptions,
    validation: { valid: false, attempts: 1, checks: [] },
  };
}
