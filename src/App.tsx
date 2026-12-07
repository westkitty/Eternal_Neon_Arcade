import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ArcadeCanvas } from './components/ArcadeCanvas';
import { BuildDrawer } from './components/BuildDrawer';
import { InspectorPanel } from './components/InspectorPanel';
import { ManagementPanels } from './components/ManagementPanels';
import { MinigameModal } from './components/MinigameModal';
import { TitleScreen } from './components/TitleScreen';
import { DevMenu } from './components/DevMenu';
import { ActivePanel, TopHud } from './components/TopHud';
import { TutorialOverlay } from './components/TutorialOverlay';
import { audioEngine } from './game/audio';
import { ArcadeSimulationEngine } from './game/engine';
import { loadAutosave, saveAutosave } from './game/storage';
import { AudioSettings, GameState, MinigameId } from './game/types';

interface ActiveMinigameSession {
  minigameId: MinigameId;
  facilityUid?: string;
  tournamentId?: string;
  tournamentName?: string;
  testMode?: boolean;
}

export default function App() {
  const engineRef = useRef<ArcadeSimulationEngine | null>(null);
  if (!engineRef.current) {
    engineRef.current = new ArcadeSimulationEngine();
  }
  const engine = engineRef.current;

  const [screen, setScreen] = useState<'title' | 'playing'>('title');
  const [, setTick] = useState(0);
  const [activePanel, setActivePanel] = useState<ActivePanel>(null);
  const [selectedFacilityUid, setSelectedFacilityUid] = useState<string | null>(null);
  const [buildDefId, setBuildDefId] = useState<string | null>(null);
  const [relocateUid, setRelocateUid] = useState<string | null>(null);
  const [rotation, setRotation] = useState<0 | 1>(0);
  const [devOpen, setDevOpen] = useState(false);
  const [minigameSession, setMinigameSession] = useState<ActiveMinigameSession | null>(null);
  const [audioSettings, setAudioSettings] = useState<AudioSettings>(() => audioEngine.getSettings());
  const [toast, setToast] = useState<string | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => {
      setToast(null);
      toastTimerRef.current = null;
    }, 3200);
  }, []);

  // Subscribe to simulation state updates
  useEffect(() => {
    const unsub = engine.subscribe(() => {
      setTick((t) => (t + 1) % 1000000);
    });
    return () => {
      unsub();
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
      audioEngine.stopAll();
    };
  }, [engine]);

  // Periodic background auto-save every 45 seconds while playing
  useEffect(() => {
    if (screen !== 'playing') return;
    const id = window.setInterval(() => {
      saveAutosave(engine.state);
    }, 45000);
    const saveNow = () => saveAutosave(engine.state);
    const onVisibility = () => { if (document.hidden) saveNow(); };
    window.addEventListener('pagehide', saveNow);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.clearInterval(id);
      window.removeEventListener('pagehide', saveNow);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [screen, engine]);

  const handleStartNew = (name: string) => {
    engine.resetNewArcade(name);
    setScreen('playing');
    setActivePanel(null);
    setSelectedFacilityUid(null);
    setBuildDefId(null);
    setRelocateUid(null);
    audioEngine.setMode('floor');
  };

  const handleContinue = () => {
    const saved = loadAutosave();
    if (saved) {
      engine.loadState(saved);
    }
    setScreen('playing');
    setActivePanel(null);
    setSelectedFacilityUid(null);
    audioEngine.setMode('floor');
  };

  const handleImportTitle = (imported: GameState) => {
    engine.loadState(imported);
    saveAutosave(engine.state);
    setScreen('playing');
    setActivePanel(null);
    setSelectedFacilityUid(null);
    audioEngine.setMode('floor');
  };

  const handleUpdateAudio = (partial: Partial<AudioSettings>) => {
    const updated = audioEngine.updateSettings(partial);
    setAudioSettings(updated);
  };

  const handleOpenPlay = useCallback(
    (
      minigameId: MinigameId,
      facilityUid?: string,
      tournamentId?: string,
      tournamentName?: string
    ) => {
      setActivePanel(null);
      setBuildDefId(null);
      setRelocateUid(null);
      setMinigameSession({ minigameId, facilityUid, tournamentId, tournamentName });
    },
    []
  );

  const openDevMenu = useCallback(() => {
    setActivePanel(null);
    setSelectedFacilityUid(null);
    setBuildDefId(null);
    setRelocateUid(null);
    setDevOpen(true);
  }, []);
  const closeDevMenu = useCallback(() => {
    setDevOpen(false);
    engine.setModalPaused(false);
  }, [engine]);
  const launchTest = useCallback((minigameId: MinigameId) => {
    setMinigameSession({ minigameId, testMode: true });
  }, []);
  useEffect(() => {
    if (devOpen) engine.setModalPaused(true);
  }, [devOpen, minigameSession, engine]);

  const handleExitMinigame = useCallback(() => {
    setMinigameSession(null);
  }, []);

  const state = engine.state;
  const selectedFacility = useMemo(
    () => state.facilities.find((f) => f.uid === selectedFacilityUid) || null,
    [state.facilities, selectedFacilityUid]
  );

  const claimableObjectives = useMemo(() => {
    return engine
      .getObjectives()
      .filter((o) => !o.completed && o.progress >= o.target).length;
  }, [engine, state.facilities.length, state.discoveredCombos.length, state.staff.length, state.reputation, state.tournamentHistory.length, state.claimedObjectives.length]);

  const developmentMenu = devOpen && !minigameSession ? (
    <DevMenu onClose={closeDevMenu} onLaunch={launchTest} />
  ) : null;
  const currentGame = minigameSession ? (
    <MinigameModal
      key={minigameSession.minigameId}
      minigameId={minigameSession.minigameId}
      facilityUid={minigameSession.facilityUid}
      tournamentId={minigameSession.tournamentId}
      tournamentName={minigameSession.tournamentName}
      testMode={minigameSession.testMode}
      returnAudioMode={screen === 'title' ? 'silent' : 'floor'}
      engine={engine}
      onExit={handleExitMinigame}
    />
  ) : null;

  if (screen === 'title') {
    return (
      <>
        <TitleScreen
          onNewGame={handleStartNew}
          onContinue={handleContinue}
          onImport={handleImportTitle}
          onOpenDev={openDevMenu}
        />
        {developmentMenu}
        {currentGame}
      </>
    );
  }

  const isModalPanelOpen =
    activePanel !== null && activePanel !== 'build';

  return (
    <div className="arcade-app relative w-full h-full overflow-hidden bg-[#0b0f19]">
      {/* 24x24 Isometric Arcade Canvas */}
      <ArcadeCanvas
        engine={engine}
        selectedFacilityUid={selectedFacilityUid}
        onSelectFacility={(uid) => {
          setSelectedFacilityUid(uid);
          if (uid && activePanel === 'build') {
            setActivePanel(null);
          }
        }}
        buildDefId={buildDefId}
        relocateFacilityUid={relocateUid}
        rotation={rotation}
        onRotate={() => setRotation((r) => (r === 0 ? 1 : 0))}
        onCancelBuild={() => {
          setBuildDefId(null);
          setRelocateUid(null);
        }}
        onPlaced={(res) => {
          if (!res.ok && res.error) {
            showToast(res.error);
          } else if (relocateUid) {
            setRelocateUid(null);
            showToast('Facility relocated.');
          }
        }}
        inputDisabled={Boolean(minigameSession) || isModalPanelOpen || devOpen}
      />

      {/* Top HUD Bar & Bottom Dock */}
      <TopHud
        state={state}
        activePanel={activePanel}
        onSelectPanel={(p) => {
          audioEngine.playSfx('click');
          setActivePanel(p);
          if (p !== 'build') {
            setBuildDefId(null);
            setRelocateUid(null);
          }
          if (p !== null) {
            setSelectedFacilityUid(null);
          }
        }}
        onSetSpeed={(spd) => {
          audioEngine.playSfx('click');
          engine.setSpeed(spd);
        }}
        muted={audioSettings.muted}
        onToggleMute={() => handleUpdateAudio({ muted: !audioSettings.muted })}
        claimableObjectives={claimableObjectives}
        onOpenDev={openDevMenu}
      />

      {/* Construction Drawer */}
      {activePanel === 'build' && (
        <BuildDrawer
          state={state}
          selectedBuildId={buildDefId}
          onSelectBuild={(defId) => {
            audioEngine.playSfx('click');
            setBuildDefId(defId);
            setRelocateUid(null);
            setRotation(0);
            if (window.matchMedia('(max-width: 767px), (pointer: coarse) and (max-width: 1024px)').matches) setActivePanel(null);
          }}
          onClose={() => {
            setActivePanel(null);
            setBuildDefId(null);
          }}
        />
      )}

      {/* Selected Attraction Inspector */}
      {selectedFacility && !buildDefId && !relocateUid && !isModalPanelOpen && (
        <InspectorPanel
          facility={selectedFacility}
          engine={engine}
          onClose={() => setSelectedFacilityUid(null)}
          onStartRelocate={(uid) => {
            setRelocateUid(uid);
            setBuildDefId(null);
            setRotation(selectedFacility.rotation);
            setSelectedFacilityUid(null);
          }}
          onPlayMinigame={(mg, uid) => handleOpenPlay(mg, uid)}
          onActionFeedback={showToast}
        />
      )}

      {/* Guided First-5-Minutes Tutorial Card */}
      {activePanel === null && !selectedFacility && !buildDefId && !relocateUid && !minigameSession && !devOpen && (
        <TutorialOverlay
          state={state}
          onOpenBuild={() => setActivePanel('build')}
          onOpenStaff={() => setActivePanel('staff')}
          onDismiss={() => engine.dismissTutorial()}
        />
      )}

      {/* Management Modal Panels */}
      {isModalPanelOpen && (
        <ManagementPanels
          panel={activePanel}
          engine={engine}
          audioSettings={audioSettings}
          onUpdateAudio={handleUpdateAudio}
          onClose={() => setActivePanel(null)}
          onPlayMinigame={handleOpenPlay}
          onToast={showToast}
          onReturnTitle={() => {
            saveAutosave(engine.state);
            audioEngine.stopAll();
            setActivePanel(null);
            setScreen('title');
          }}
        />
      )}

      {/* Playable Arcade Cabinet Microgame Modal */}
      {developmentMenu}
      {currentGame}

      {/* Transient Feedback Toast */}
      {toast && (
        <div
          role="status"
          className="arcade-toast pointer-events-none fixed top-16 left-1/2 -translate-x-1/2 z-50 px-4 py-2 rounded-lg bg-[#161f33]/96 border border-amber-400/40 text-xs font-medium text-amber-200 shadow-lg"
        >
          {toast}
        </div>
      )}
    </div>
  );
}
