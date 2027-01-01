import { useCallback, useEffect, useRef, useState } from 'react';
import { noirAudio } from './audio/NoirAudio';
import { AccusationView } from './components/AccusationView';
import { ArchiveView } from './components/ArchiveView';
import { CaseIntroScreen } from './components/CaseIntroScreen';
import { CaseWorkspace } from './components/CaseWorkspace';
import { ConclusionView } from './components/ConclusionView';
import { EvidenceBoardView } from './components/EvidenceBoardView';
import { EvidenceView } from './components/EvidenceView';
import { InterrogationView } from './components/InterrogationView';
import { JournalView } from './components/JournalView';
import { LocationsView } from './components/LocationsView';
import { NewCaseScreen } from './components/NewCaseScreen';
import { SettingsView } from './components/SettingsView';
import { StatsView } from './components/StatsView';
import { SuspectsView } from './components/SuspectsView';
import { TimelineView } from './components/TimelineView';
import { TitleOffice } from './components/TitleOffice';
import { evaluateAccusation } from './engine/AccusationEngine';
import { completeForensicAnalysis, tryCombineEvidence } from './engine/AnalysisEngine';
import { maybePolishDialogueWithAi } from './engine/DialogueAiAdapter';
import { askSuspectTopic, presentEvidenceToSuspect } from './engine/DialogueEngine';
import {
  createInitialState,
  inspectRoomObject,
  performRoomTravel,
} from './engine/InvestigationEngine';
import { generateCase } from './generator/CaseGenerator';
import { getDailySeed } from './rng/SeededRng';
import { StorageManager } from './storage/StorageManager';
import type {
  AppScreen,
  CompletedCaseRecord,
  DetectiveStats,
  GameSettings,
  SaveSlotRecord,
  WorkspaceTab,
} from './types/archive';
import type {
  CaseTruth,
  Difficulty,
  Era,
  EvidenceItem,
  ObjectActionKind,
  ScenarioType,
  Suspect,
} from './types/case';
import type {
  AccusationInput,
  BoardCard,
  BoardConnection,
  DialogueTopic,
  InvestigationState,
} from './types/state';

function makeId(prefix: string): string {
  return `${prefix}_${Math.random().toString(36).slice(2, 9)}`;
}

export function App() {
  const [screen, setScreen] = useState<AppScreen>('title');
  const [tab, setTab] = useState<WorkspaceTab>('locations');
  const [saves, setSaves] = useState<SaveSlotRecord[]>(() => StorageManager.loadSaves());
  const [archive, setArchive] = useState<CompletedCaseRecord[]>(() => StorageManager.loadArchive());
  const [stats, setStats] = useState<DetectiveStats>(() => StorageManager.loadStats());
  const [settings, setSettings] = useState<GameSettings>(() => StorageManager.loadSettings());

  const [truth, setTruth] = useState<CaseTruth | null>(null);
  const [state, setState] = useState<InvestigationState | null>(null);
  const [activeSuspectId, setActiveSuspectId] = useState<string>('');
  const [lastFeedback, setLastFeedback] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [aiBusy, setAiBusy] = useState(false);

  const toastTimerRef = useRef<number | null>(null);

  const notify = useCallback((message: string) => {
    setToast(message);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(null), 4200);
  }, []);

  const refreshRecords = useCallback(() => {
    setSaves(StorageManager.loadSaves());
    setArchive(StorageManager.loadArchive());
    setStats(StorageManager.loadStats());
  }, []);

  // Configure audio engine whenever settings change
  useEffect(() => {
    noirAudio.configure({
      muted: settings.audioMuted,
      sfxVolume: settings.sfxVolume,
      ambienceVolume: settings.ambienceVolume,
      rainEnabled: settings.rainAmbience,
    });
  }, [settings]);

  // Persist active case state safely on changes
  useEffect(() => {
    if (!truth || !state) return;
    StorageManager.upsertSave(truth, state);
    setSaves(StorageManager.loadSaves());
  }, [truth, state]);

  // Elapsed investigation timer while inside active workspace
  useEffect(() => {
    if (screen !== 'workspace' || !state || state.status !== 'active') return;
    const id = window.setInterval(() => {
      setState((prev) =>
        prev && prev.status === 'active'
          ? { ...prev, elapsedSeconds: prev.elapsedSeconds + 1 }
          : prev
      );
    }, 1000);
    return () => window.clearInterval(id);
  }, [screen, state?.status, state?.caseId]);

  const startGeneratedCase = useCallback(
    (opts: {
      era: Era;
      difficulty: Difficulty;
      scenario: ScenarioType | 'random';
      seed: string;
    }) => {
      noirAudio.startAmbience();
      noirAudio.playPaper();
      const generated = generateCase(opts);
      const initial = createInitialState(generated);
      StorageManager.incrementCasesStarted();
      StorageManager.upsertSave(generated, initial);
      refreshRecords();
      setTruth(generated);
      setState(initial);
      setActiveSuspectId(generated.suspects[0]?.id ?? '');
      setLastFeedback(null);
      setTab('locations');
      setScreen('intro');
    },
    [refreshRecords]
  );

  const handleDailyCase = useCallback(() => {
    startGeneratedCase({
      era: '1940s',
      difficulty: 'normal',
      scenario: 'random',
      seed: getDailySeed(),
    });
  }, [startGeneratedCase]);

  const handleResumeSave = useCallback((save: SaveSlotRecord) => {
    noirAudio.startAmbience();
    noirAudio.playPaper();
    setTruth(save.truth);
    setState(save.state);
    setActiveSuspectId(save.truth.suspects[0]?.id ?? '');
    setLastFeedback(null);
    setTab('locations');
    if (save.status === 'closed' && save.state.outcome) {
      setScreen('conclusion');
    } else if (!save.state.seenIntro) {
      setScreen('intro');
    } else {
      setScreen('workspace');
    }
  }, []);

  const handleDeleteSave = useCallback(
    (caseId: string) => {
      StorageManager.deleteSave(caseId);
      refreshRecords();
      if (truth?.id === caseId) {
        setTruth(null);
        setState(null);
      }
      notify('Case file removed.');
    },
    [truth?.id, refreshRecords, notify]
  );

  const handleTravel = useCallback(
    (roomId: string) => {
      if (!truth || !state) return;
      const res = performRoomTravel(truth, state, roomId);
      noirAudio.playClick();
      setState(res.nextState);
      setLastFeedback(res.ok ? null : res.message);
      if (!res.ok) notify(res.message);
    },
    [truth, state, notify]
  );

  const handleInteractObject = useCallback(
    (roomId: string, objectId: string, action: ObjectActionKind) => {
      if (!truth || !state) return;
      const res = inspectRoomObject(truth, state, roomId, objectId, action);
      setState(res.nextState);
      setLastFeedback(res.message);
      if (res.foundEvidenceIds.length > 0 || res.unlockedRoomNames.length > 0) {
        noirAudio.playDiscovery();
        notify(res.message);
      } else {
        noirAudio.playPaper();
      }
    },
    [truth, state, notify]
  );

  const handleAskTopic = useCallback(
    async (suspectId: string, topic: DialogueTopic) => {
      if (!truth || !state) return;
      noirAudio.playClick();
      const res = askSuspectTopic(truth, state, suspectId, topic);
      setState(res.nextState);
      if (res.unlockedEvidenceId) {
        noirAudio.playDiscovery();
        const ev = truth.evidence.find((e) => e.id === res.unlockedEvidenceId);
        if (ev) notify(`Testimony logged: ${ev.name}`);
      }

      // Optional AI phrasing pass when enabled (safely falls back when offline/static)
      const suspect = truth.suspects.find((s) => s.id === suspectId);
      const lastSuspectEntry = [...res.entries].reverse().find((e) => e.speaker === 'suspect');
      if (settings.enableAiDialogue && suspect && lastSuspectEntry) {
        setAiBusy(true);
        const polished = await maybePolishDialogueWithAi(
          truth,
          suspect,
          lastSuspectEntry.text,
          true
        );
        setAiBusy(false);
        if (polished.source === 'ai') {
          setState((prev) =>
            prev
              ? {
                  ...prev,
                  transcripts: prev.transcripts.map((t) =>
                    t.id === lastSuspectEntry.id
                      ? { ...t, text: polished.text, source: 'ai' }
                      : t
                  ),
                }
              : prev
          );
        }
      }
    },
    [truth, state, settings.enableAiDialogue, notify]
  );

  const handlePresentEvidence = useCallback(
    (suspectId: string, evidenceId: string) => {
      if (!truth || !state) return;
      const res = presentEvidenceToSuspect(truth, state, suspectId, evidenceId);
      setState(res.nextState);
      if (res.contradiction) {
        noirAudio.playContradiction();
        notify(`Contradiction caught: ${res.contradiction.statementLabel}`);
      } else {
        noirAudio.playPaper();
      }
    },
    [truth, state, notify]
  );

  const handleCompleteAnalysis = useCallback(
    (evidenceId: string) => {
      if (!truth || !state) return;
      const res = completeForensicAnalysis(truth, state, evidenceId);
      setState(res.nextState);
      noirAudio.playDiscovery();
      notify(`Lab finding logged: ${res.finding}`);
    },
    [truth, state, notify]
  );

  const handleCombineEvidence = useCallback(
    (evidenceA: string, evidenceB: string) => {
      if (!truth || !state) return;
      const res = tryCombineEvidence(truth, state, evidenceA, evidenceB);
      setState(res.nextState);
      if (res.matched) noirAudio.playDiscovery();
      else noirAudio.playClick();
      notify(res.message);
    },
    [truth, state, notify]
  );

  const handlePinSuspect = useCallback(
    (suspect: Suspect) => {
      if (!state) return;
      if (state.boardCards.some((c) => c.kind === 'suspect' && c.refId === suspect.id)) {
        notify(`${suspect.name} is already pinned to the board.`);
        return;
      }
      const idx = state.boardCards.length;
      setState({
        ...state,
        boardCards: [
          ...state.boardCards,
          {
            id: `card_sus_${suspect.id}`,
            kind: 'suspect',
            refId: suspect.id,
            title: suspect.name,
            subtitle: suspect.occupation,
            x: 60 + (idx % 4) * 220,
            y: 120 + Math.floor(idx / 4) * 115,
            group: 'slate',
          },
        ],
      });
      noirAudio.playClick();
      notify(`Pinned ${suspect.name} to corkboard.`);
    },
    [state, notify]
  );

  const handlePinEvidence = useCallback(
    (ev: EvidenceItem) => {
      if (!state) return;
      if (state.boardCards.some((c) => c.kind === 'evidence' && c.refId === ev.id)) {
        notify(`${ev.name} is already pinned to the board.`);
        return;
      }
      const idx = state.boardCards.length;
      setState({
        ...state,
        boardCards: [
          ...state.boardCards,
          {
            id: `card_ev_${ev.id}`,
            kind: 'evidence',
            refId: ev.id,
            title: ev.name,
            subtitle: ev.category,
            x: 60 + (idx % 4) * 220,
            y: 260 + Math.floor(idx / 4) * 115,
            group: 'amber',
          },
        ],
      });
      noirAudio.playClick();
      notify(`Pinned ${ev.name} to corkboard.`);
    },
    [state, notify]
  );

  const handleUpdateBoard = useCallback(
    (cards: BoardCard[], connections: BoardConnection[]) => {
      setState((prev) =>
        prev ? { ...prev, boardCards: cards, boardConnections: connections } : prev
      );
    },
    []
  );

  const handleAddTheory = useCallback(
    (title: string, suspectId: string | undefined, body: string, cardIds: string[]) => {
      setState((prev) =>
        prev
          ? {
              ...prev,
              theories: [
                {
                  id: makeId('th'),
                  title,
                  suspectId,
                  body,
                  cardIds,
                  createdAt: Date.now(),
                },
                ...prev.theories,
              ],
            }
          : prev
      );
      noirAudio.playPaper();
      notify('Working theory saved to Case Journal.');
    },
    [notify]
  );

  const handleSubmitAccusation = useCallback(
    (input: AccusationInput) => {
      if (!truth || !state) return;
      noirAudio.playStamp();
      const result = evaluateAccusation(truth, input);
      const closedState: InvestigationState = {
        ...state,
        status: 'closed',
        outcome: result,
        updatedAt: Date.now(),
      };
      setState(closedState);
      StorageManager.upsertSave(truth, closedState);
      StorageManager.recordCompletedCase(truth, closedState, result);
      refreshRecords();
      setScreen('conclusion');
    },
    [truth, state, refreshRecords]
  );

  const handleCloseUnresolved = useCallback(() => {
    handleSubmitAccusation({
      suspectId: '',
      motiveCategory: '',
      methodId: '',
      opportunityId: '',
      evidenceIds: [],
      notes: 'Case closed without formal charge.',
    });
  }, [handleSubmitAccusation]);

  const handleUpdateSettings = useCallback((next: GameSettings) => {
    setSettings(next);
    StorageManager.saveSettings(next);
  }, []);

  const handleClearAll = useCallback(() => {
    StorageManager.clearAll();
    setTruth(null);
    setState(null);
    refreshRecords();
    notify('All local case data cleared.');
  }, [refreshRecords, notify]);

  const rootClasses = [
    'min-h-screen',
    settings.largeText ? 'mf-text-lg' : '',
    settings.highContrast ? 'mf-high-contrast' : '',
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <div className={rootClasses}>
      {/* Subtle compositor-only film grain */}
      {!settings.reducedMotion && <div className="mf-grain" aria-hidden="true" />}

      {screen === 'title' && (
        <TitleOffice
          saves={saves}
          archiveCount={archive.length}
          casesSolved={stats.casesSolved}
          onNewCase={() => setScreen('new_case')}
          onDailyCase={handleDailyCase}
          onContinue={handleResumeSave}
          onOpenArchive={() => setScreen('archive')}
          onOpenStats={() => setScreen('stats')}
          onOpenSettings={() => setScreen('settings')}
        />
      )}

      {screen === 'new_case' && (
        <NewCaseScreen
          onBack={() => setScreen('title')}
          onStart={startGeneratedCase}
        />
      )}

      {screen === 'archive' && (
        <ArchiveView
          saves={saves}
          archive={archive}
          onBack={() => setScreen('title')}
          onResumeSave={handleResumeSave}
          onDeleteSave={handleDeleteSave}
          onReplayCase={(opts) => startGeneratedCase(opts)}
        />
      )}

      {screen === 'stats' && (
        <StatsView stats={stats} onBack={() => setScreen('title')} />
      )}

      {screen === 'settings' && (
        <SettingsView
          settings={settings}
          onUpdate={handleUpdateSettings}
          onClearAll={handleClearAll}
          onBack={() => setScreen('title')}
        />
      )}

      {screen === 'intro' && truth && state && (
        <CaseIntroScreen
          truth={truth}
          onBack={() => setScreen('title')}
          onBegin={() => {
            noirAudio.playPaper();
            setState((prev) => (prev ? { ...prev, seenIntro: true } : prev));
            setScreen('workspace');
          }}
        />
      )}

      {screen === 'workspace' && truth && state && (
        <CaseWorkspace
          truth={truth}
          state={state}
          activeTab={tab}
          onChangeTab={(nextTab) => {
            noirAudio.playClick();
            setTab(nextTab);
          }}
          onReturnOffice={() => setScreen('title')}
          toast={toast}
        >
          {tab === 'locations' && (
            <LocationsView
              truth={truth}
              state={state}
              showHints={settings.showHints}
              onTravel={handleTravel}
              onInteract={handleInteractObject}
              onOpenEvidence={() => setTab('evidence')}
              lastFeedback={lastFeedback}
            />
          )}

          {tab === 'suspects' && (
            <SuspectsView
              truth={truth}
              state={state}
              onInterrogate={(id) => {
                setActiveSuspectId(id);
                setTab('interrogate');
              }}
              onPinToBoard={handlePinSuspect}
            />
          )}

          {tab === 'interrogate' && (
            <InterrogationView
              truth={truth}
              state={state}
              activeSuspectId={activeSuspectId}
              aiBusy={aiBusy}
              onSelectSuspect={setActiveSuspectId}
              onAskTopic={handleAskTopic}
              onPresentEvidence={handlePresentEvidence}
            />
          )}

          {tab === 'evidence' && (
            <EvidenceView
              truth={truth}
              state={state}
              onCompleteAnalysis={handleCompleteAnalysis}
              onCombineEvidence={handleCombineEvidence}
              onPinToBoard={handlePinEvidence}
            />
          )}

          {tab === 'timeline' && <TimelineView truth={truth} state={state} />}

          {tab === 'board' && (
            <EvidenceBoardView
              truth={truth}
              state={state}
              onUpdateBoard={handleUpdateBoard}
              onAddTheory={handleAddTheory}
            />
          )}

          {tab === 'journal' && (
            <JournalView
              truth={truth}
              state={state}
              onUpdateNotes={(notes) =>
                setState((prev) => (prev ? { ...prev, playerNotes: notes } : prev))
              }
            />
          )}

          {tab === 'accuse' && (
            <AccusationView
              truth={truth}
              state={state}
              onSubmitAccusation={handleSubmitAccusation}
              onCloseUnresolved={handleCloseUnresolved}
            />
          )}
        </CaseWorkspace>
      )}

      {screen === 'conclusion' && truth && state && state.outcome && (
        <ConclusionView
          truth={truth}
          state={state}
          result={state.outcome}
          onReplaySeed={() =>
            startGeneratedCase({
              era: truth.era,
              difficulty: truth.difficulty,
              scenario: truth.scenario,
              seed: truth.seed,
            })
          }
          onNewCase={() => setScreen('new_case')}
          onOpenArchive={() => setScreen('archive')}
          onReturnOffice={() => setScreen('title')}
        />
      )}
    </div>
  );
}
