import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ChampionshipStanding,
  ControlInputState,
  Difficulty,
  GameMode,
  GameSettings,
  MinimapPoint,
  PlayerSaveData,
  RaceHudSnapshot,
  RaceResultData,
  ScreenMode,
  UpgradeLevels,
} from './game/types';
import {
  AI_DRIVERS,
  CAREER_EVENTS,
  CAREER_LEAGUES,
  getCarById,
  getDefaultUpgrades,
  getLeagueEvents,
  getTrackById,
  getXpForLevel,
  isLeagueUnlocked,
  loadSaveData,
  mergeSaveWithDefaults,
  savePlayerData,
  TRACKS,
  UPGRADE_COSTS,
} from './game/data';
import { loadSaveFromIndexedDb } from './game/storage';
import { GameEngine, RaceFinishPayload, RaceLaunchConfig } from './game/engine';
import { TitleMenu } from './components/TitleMenu';
import { GarageView } from './components/GarageView';
import { RaceHud } from './components/RaceHud';
import { PauseModal } from './components/PauseModal';
import { ResultsModal } from './components/ResultsModal';

const CHAMP_POINTS = [10, 8, 6, 4, 2, 1];

export default function App() {
  const canvasMountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<GameEngine | null>(null);

  const [save, setSave] = useState<PlayerSaveData>(() => loadSaveData());
  const saveRef = useRef<PlayerSaveData>(save);
  saveRef.current = save;

  const [screen, setScreen] = useState<ScreenMode>('menu');
  const [settingsOpen, setSettingsOpen] = useState(false);

  // Menu selections
  const [selectedMode, setSelectedMode] = useState<GameMode>('quick');
  const [selectedTrackId, setSelectedTrackId] = useState<string>('alpine-pass');
  const [selectedDifficulty, setSelectedDifficulty] = useState<Difficulty>('easy');
  const [selectedEventId, setSelectedEventId] = useState<string>('rk-1');

  // Garage view state
  const [viewingCarId, setViewingCarId] = useState<string>(save.selectedCarId);

  // Active race state
  const lastLaunchRef = useRef<RaceLaunchConfig | null>(null);
  const [minimapPoints, setMinimapPoints] = useState<MinimapPoint[]>([]);
  const [minimapBounds, setMinimapBounds] = useState({
    minX: -350,
    maxX: 100,
    minZ: -350,
    maxZ: 350,
  });
  const [hud, setHud] = useState<RaceHudSnapshot | null>(null);
  const [result, setResult] = useState<RaceResultData | null>(null);

  // Championship tracker
  const champIndexRef = useRef<number>(0);
  const champPointsRef = useRef<Record<string, ChampionshipStanding>>({});

  const persistSave = useCallback((updater: (prev: PlayerSaveData) => PlayerSaveData) => {
    setSave((prev) => {
      const next = updater(prev);
      saveRef.current = next;
      savePlayerData(next);
      return next;
    });
  }, []);

  const handleRaceFinish = useCallback(
    (payload: RaceFinishPayload) => {
      const cfg = lastLaunchRef.current;
      if (!cfg) return;
      const track = getTrackById(cfg.trackId);
      const currentSave = saveRef.current;

      // Compute rewards
      let creditsEarned = 0;
      let xpEarned = 0;
      const missionsCompleted: { id: string; description: string; completed: boolean }[] = [];

      if (cfg.mode === 'drift') {
        creditsEarned = Math.round(600 + payload.driftScore * 0.45);
        xpEarned = Math.round(140 + payload.driftScore * 0.08);
      } else if (cfg.mode === 'time-trial') {
        const target = track.targetTimeSec * cfg.laps;
        const beat = payload.raceTime <= target;
        creditsEarned = beat ? 2600 : 1100;
        xpEarned = beat ? 380 : 180;
      } else {
        const posRewards = [3200, 2100, 1400, 900, 600, 400];
        creditsEarned = posRewards[Math.min(5, payload.position - 1)] ?? 400;
        const diffMult =
          cfg.difficulty === 'hard' ? 1.45 : cfg.difficulty === 'medium' ? 1.2 : 1.0;
        creditsEarned = Math.round(creditsEarned * diffMult);
        xpEarned = Math.round((420 - (payload.position - 1) * 55) * diffMult);
      }

      // Bonus for drifting
      creditsEarned += Math.round(Math.min(1200, payload.driftScore * 0.12));

      // Career event missions, league trophy bonus & event reward
      const careerEvt = cfg.careerEventId
        ? CAREER_EVENTS.find((e) => e.id === cfg.careerEventId)
        : null;
      const careerCleared =
        !!careerEvt &&
        (careerEvt.mode === 'drift' ||
          careerEvt.mode === 'time-trial' ||
          payload.position <= 3);
      let newlyClaimedLeagueId: string | null = null;
      if (careerEvt) {
        for (const m of careerEvt.missions) {
          let ok = false;
          if (m.type === 'position') ok = payload.position <= m.target;
          if (m.type === 'drift') ok = payload.driftScore >= m.target;
          if (m.type === 'time') ok = payload.raceTime <= m.target;
          if (m.type === 'nitro') ok = payload.nitroUsedTime >= m.target;
          missionsCompleted.push({ id: m.id, description: m.description, completed: ok });
          if (ok && !currentSave.completedMissionIds.includes(m.id)) {
            creditsEarned += 400;
            xpEarned += 100;
          }
        }
        if (careerCleared && !currentSave.completedEventIds.includes(careerEvt.id)) {
          creditsEarned += careerEvt.rewardCredits;
          xpEarned += careerEvt.rewardXp;
        }
        if (careerCleared) {
          const league = CAREER_LEAGUES.find((l) => l.id === careerEvt.leagueId);
          if (league && !currentSave.claimedLeagueIds.includes(league.id)) {
            const nextCompleted = new Set(currentSave.completedEventIds);
            nextCompleted.add(careerEvt.id);
            const allDone = getLeagueEvents(league.id).every((e) =>
              nextCompleted.has(e.id)
            );
            if (allDone) {
              newlyClaimedLeagueId = league.id;
              creditsEarned += league.rewardCredits;
              xpEarned += league.rewardXp;
            }
          }
        }
      }

      // Championship points calculation
      let champStandings: ChampionshipStanding[] | undefined;
      let champComplete = false;
      if (cfg.mode === 'championship') {
        const ptsMap = { ...champPointsRef.current };
        payload.standings.forEach((st) => {
          const pts = CHAMP_POINTS[Math.min(5, st.position - 1)] ?? 1;
          if (!ptsMap[st.id]) {
            ptsMap[st.id] = {
              id: st.id,
              name: st.name,
              carName: st.name,
              color: st.color,
              isPlayer: st.isPlayer,
              points: 0,
            };
          }
          ptsMap[st.id].points += pts;
        });
        champPointsRef.current = ptsMap;
        champStandings = Object.values(ptsMap).sort((a, b) => b.points - a.points);
        champComplete = champIndexRef.current >= TRACKS.length - 1;
        if (champComplete && champStandings[0]?.isPlayer) {
          creditsEarned += 8000;
          xpEarned += 1200;
        }
      }

      // Level up calculation
      let newXp = currentSave.xp + xpEarned;
      let newLevel = currentSave.level;
      let leveledUp = false;
      while (newXp >= getXpForLevel(newLevel)) {
        newXp -= getXpForLevel(newLevel);
        newLevel++;
        leveledUp = true;
      }

      const isNewBestLap =
        payload.bestLap !== null &&
        (!currentSave.bestLapTimes[cfg.trackId] ||
          payload.bestLap < currentSave.bestLapTimes[cfg.trackId]);

      persistSave((prev) => {
        const completedEvents = new Set(prev.completedEventIds);
        if (careerEvt && careerCleared) completedEvents.add(careerEvt.id);
        const completedMissions = new Set(prev.completedMissionIds);
        missionsCompleted.forEach((m) => {
          if (m.completed) completedMissions.add(m.id);
        });
        const claimedLeagues = new Set(prev.claimedLeagueIds);
        if (newlyClaimedLeagueId) claimedLeagues.add(newlyClaimedLeagueId);
        const bestLaps = { ...prev.bestLapTimes };
        if (isNewBestLap && payload.bestLap !== null) {
          bestLaps[cfg.trackId] = payload.bestLap;
        }
        const bestDrifts = { ...prev.bestDriftScores };
        if (payload.driftScore > (bestDrifts[cfg.trackId] ?? 0)) {
          bestDrifts[cfg.trackId] = payload.driftScore;
        }

        return {
          ...prev,
          credits: prev.credits + creditsEarned,
          xp: newXp,
          level: newLevel,
          completedEventIds: Array.from(completedEvents),
          completedMissionIds: Array.from(completedMissions),
          claimedLeagueIds: Array.from(claimedLeagues),
          bestLapTimes: bestLaps,
          bestDriftScores: bestDrifts,
          totalRaces: prev.totalRaces + 1,
          totalWins: prev.totalWins + (payload.position === 1 ? 1 : 0),
        };
      });

      setResult({
        mode: cfg.mode,
        trackId: cfg.trackId,
        trackName: track.name,
        careerEventId: cfg.careerEventId,
        position: payload.position,
        totalRacers: payload.totalRacers,
        raceTime: payload.raceTime,
        bestLap: payload.bestLap,
        driftScore: payload.driftScore,
        nitroUsedTime: payload.nitroUsedTime,
        creditsEarned,
        xpEarned,
        leveledUp,
        newLevel,
        missionsCompleted,
        standings: payload.standings,
        championshipStandings: champStandings,
        championshipComplete: champComplete,
        isNewBestLap,
      });
      setScreen('results');
    },
    [persistSave]
  );

  // Mount Three.js GameEngine once inside isolated container
  useEffect(() => {
    const mount = canvasMountRef.current;
    if (!mount) return;
    const engine = new GameEngine(
      mount,
      {
        onHudUpdate: (snap) => setHud(snap),
        onTrackMinimap: (pts, bounds) => {
          setMinimapPoints(pts);
          setMinimapBounds(bounds);
        },
        onRaceFinish: (payload) => handleRaceFinish(payload),
        onPauseRequest: () => {
          setScreen((prev) => {
            if (prev === 'racing') {
              engine.setPaused(true);
              return 'paused';
            }
            if (prev === 'paused') {
              engine.setPaused(false);
              return 'racing';
            }
            return prev;
          });
        },
      },
      saveRef.current.settings
    );
    engineRef.current = engine;
    return () => {
      engine.dispose();
      engineRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Hydrate persistent save from IndexedDB on startup
  useEffect(() => {
    let active = true;
    void loadSaveFromIndexedDb().then((stored) => {
      if (!active || !stored) return;
      const merged = mergeSaveWithDefaults(stored);
      saveRef.current = merged;
      setSave(merged);
      engineRef.current?.setSettings(merged.settings);
    });
    return () => {
      active = false;
    };
  }, []);

  const launchRace = useCallback((config: RaceLaunchConfig) => {
    lastLaunchRef.current = config;
    setResult(null);
    setScreen('racing');
    engineRef.current?.unlockAudio();
    engineRef.current?.startRace(config);
  }, []);

  const handleStartFromMenu = useCallback(() => {
    const s = saveRef.current;
    const car = getCarById(s.selectedCarId);
    const carColor = s.carColors[car.id] ?? car.defaultColor;
    const rimColor = s.carRimColors[car.id];
    const caliperColor = s.carCaliperColors[car.id];
    const upgrades = s.upgrades[car.id] ?? getDefaultUpgrades();

    if (selectedMode === 'career') {
      const evt = CAREER_EVENTS.find((e) => e.id === selectedEventId) ?? CAREER_EVENTS[0];
      const league = CAREER_LEAGUES.find((l) => l.id === evt.leagueId);
      if (league && !isLeagueUnlocked(league, s)) return;
      launchRace({
        mode: evt.mode,
        trackId: evt.trackId,
        carId: car.id,
        carColor,
        rimColor,
        caliperColor,
        upgrades,
        difficulty: evt.difficulty,
        laps: evt.laps,
        opponentCount: evt.opponentCount,
        careerEventId: evt.id,
        timeOfDayOverride: evt.timeOfDay,
        weatherOverride: evt.weather,
      });
    } else if (selectedMode === 'championship') {
      champIndexRef.current = 0;
      const initPts: Record<string, ChampionshipStanding> = {
        player: {
          id: 'player',
          name: 'YOU',
          carName: car.name,
          color: carColor,
          isPlayer: true,
          points: 0,
        },
      };
      AI_DRIVERS.forEach((d, idx) => {
        initPts[`ai-${idx}`] = {
          id: `ai-${idx}`,
          name: d.name,
          carName: d.name,
          color: d.color,
          isPlayer: false,
          points: 0,
        };
      });
      champPointsRef.current = initPts;

      launchRace({
        mode: 'championship',
        trackId: TRACKS[0].id,
        carId: car.id,
        carColor,
        rimColor,
        caliperColor,
        upgrades,
        difficulty: 'medium',
        laps: 2,
        opponentCount: 5,
        careerEventId: null,
      });
    } else {
      const track = getTrackById(selectedTrackId);
      const hasAi =
        selectedMode === 'quick' ||
        selectedMode === 'sprint' ||
        selectedMode === 'elimination';
      launchRace({
        mode: selectedMode,
        trackId: track.id,
        carId: car.id,
        carColor,
        rimColor,
        caliperColor,
        upgrades,
        difficulty: selectedDifficulty,
        laps: selectedMode === 'sprint' ? 1 : track.defaultLaps,
        opponentCount: hasAi ? 5 : 0,
        careerEventId: null,
      });
    }
  }, [selectedMode, selectedEventId, selectedTrackId, selectedDifficulty, launchRace]);

  const handleNextChampionshipRace = useCallback(() => {
    const nextIdx = champIndexRef.current + 1;
    if (nextIdx >= TRACKS.length) return;
    champIndexRef.current = nextIdx;
    const s = saveRef.current;
    const car = getCarById(s.selectedCarId);
    launchRace({
      mode: 'championship',
      trackId: TRACKS[nextIdx].id,
      carId: car.id,
      carColor: s.carColors[car.id] ?? car.defaultColor,
      rimColor: s.carRimColors[car.id],
      caliperColor: s.carCaliperColors[car.id],
      upgrades: s.upgrades[car.id] ?? getDefaultUpgrades(),
      difficulty: nextIdx === 2 ? 'hard' : 'medium',
      laps: 2,
      opponentCount: 5,
      careerEventId: null,
    });
  }, [launchRace]);

  const handleOpenGarage = useCallback(() => {
    engineRef.current?.playClick();
    const s = saveRef.current;
    const car = getCarById(s.selectedCarId);
    setViewingCarId(car.id);
    setScreen('garage');
    engineRef.current?.showGarage(
      car.id,
      s.carColors[car.id] ?? car.defaultColor,
      s.carRimColors[car.id],
      s.carCaliperColors[car.id]
    );
  }, []);

  const handleBackToMenu = useCallback(() => {
    engineRef.current?.playClick();
    engineRef.current?.setPaused(false);
    setSettingsOpen(false);
    setScreen('menu');
    const s = saveRef.current;
    const car = getCarById(s.selectedCarId);
    engineRef.current?.showMenu(
      car.id,
      s.carColors[car.id] ?? car.defaultColor,
      selectedTrackId,
      s.carRimColors[car.id],
      s.carCaliperColors[car.id]
    );
  }, [selectedTrackId]);

  const handleSelectViewingCar = useCallback((carId: string) => {
    engineRef.current?.playClick();
    setViewingCarId(carId);
    const car = getCarById(carId);
    const s = saveRef.current;
    engineRef.current?.setGarageCar(
      carId,
      s.carColors[carId] ?? car.defaultColor,
      s.carRimColors[carId],
      s.carCaliperColors[carId]
    );
  }, []);

  const handleBuyCar = useCallback(
    (carId: string) => {
      const car = getCarById(carId);
      persistSave((prev) => {
        if (prev.ownedCarIds.includes(carId) || prev.credits < car.price || prev.level < car.unlockLevel) {
          return prev;
        }
        return {
          ...prev,
          credits: prev.credits - car.price,
          ownedCarIds: [...prev.ownedCarIds, carId],
          selectedCarId: carId,
          carColors: { ...prev.carColors, [carId]: prev.carColors[carId] ?? car.defaultColor },
          carRimColors: { ...prev.carRimColors, [carId]: prev.carRimColors[carId] ?? '#cbd5e1' },
          carCaliperColors: { ...prev.carCaliperColors, [carId]: prev.carCaliperColors[carId] ?? '#dc2626' },
          upgrades: { ...prev.upgrades, [carId]: prev.upgrades[carId] ?? getDefaultUpgrades() },
        };
      });
      engineRef.current?.playClick();
    },
    [persistSave]
  );

  const handleEquipCar = useCallback(
    (carId: string) => {
      persistSave((prev) => ({ ...prev, selectedCarId: carId }));
      engineRef.current?.playClick();
    },
    [persistSave]
  );

  const handleSetColor = useCallback(
    (carId: string, hex: string) => {
      persistSave((prev) => ({
        ...prev,
        carColors: { ...prev.carColors, [carId]: hex },
      }));
      const s = saveRef.current;
      engineRef.current?.setGarageCar(carId, hex, s.carRimColors[carId], s.carCaliperColors[carId]);
      engineRef.current?.playClick();
    },
    [persistSave]
  );

  const handleSetRimColor = useCallback(
    (carId: string, hex: string) => {
      persistSave((prev) => ({
        ...prev,
        carRimColors: { ...prev.carRimColors, [carId]: hex },
      }));
      const s = saveRef.current;
      const car = getCarById(carId);
      engineRef.current?.setGarageCar(
        carId,
        s.carColors[carId] ?? car.defaultColor,
        hex,
        s.carCaliperColors[carId]
      );
      engineRef.current?.playClick();
    },
    [persistSave]
  );

  const handleSetCaliperColor = useCallback(
    (carId: string, hex: string) => {
      persistSave((prev) => ({
        ...prev,
        carCaliperColors: { ...prev.carCaliperColors, [carId]: hex },
      }));
      const s = saveRef.current;
      const car = getCarById(carId);
      engineRef.current?.setGarageCar(
        carId,
        s.carColors[carId] ?? car.defaultColor,
        s.carRimColors[carId],
        hex
      );
      engineRef.current?.playClick();
    },
    [persistSave]
  );

  const handleUpgradeStat = useCallback(
    (carId: string, key: keyof UpgradeLevels) => {
      persistSave((prev) => {
        if (!prev.ownedCarIds.includes(carId)) return prev;
        const curr = prev.upgrades[carId] ?? getDefaultUpgrades();
        const lvl = curr[key];
        if (lvl >= 5) return prev;
        const cost = UPGRADE_COSTS[lvl];
        if (prev.credits < cost) return prev;
        return {
          ...prev,
          credits: prev.credits - cost,
          upgrades: {
            ...prev.upgrades,
            [carId]: { ...curr, [key]: lvl + 1 },
          },
        };
      });
      engineRef.current?.playClick();
    },
    [persistSave]
  );

  const handleUpdateSettings = useCallback(
    (patch: Partial<GameSettings>) => {
      persistSave((prev) => {
        const nextSettings = { ...prev.settings, ...patch };
        engineRef.current?.setSettings(nextSettings);
        return { ...prev, settings: nextSettings };
      });
    },
    [persistSave]
  );

  const handleToggleMute = useCallback(() => {
    handleUpdateSettings({ muted: !saveRef.current.settings.muted });
  }, [handleUpdateSettings]);

  const handleCycleCamera = useCallback(() => {
    const next = engineRef.current?.cycleCameraMode();
    if (next) {
      persistSave((prev) => ({
        ...prev,
        settings: { ...prev.settings, cameraMode: next },
      }));
    }
  }, [persistSave]);

  const handleTouchControl = useCallback(
    (key: keyof ControlInputState, pressed: boolean) => {
      engineRef.current?.setTouchControl(key, pressed);
    },
    []
  );

  const handleSelectTrackMenu = useCallback((trackId: string) => {
    engineRef.current?.playClick();
    setSelectedTrackId(trackId);
    const s = saveRef.current;
    const car = getCarById(s.selectedCarId);
    engineRef.current?.showMenu(
      car.id,
      s.carColors[car.id] ?? car.defaultColor,
      trackId,
      s.carRimColors[car.id],
      s.carCaliperColors[car.id]
    );
  }, []);

  return (
    <div className="relative w-screen h-screen overflow-hidden bg-[#0b0e14]">
      {/* Isolated Full-Viewport WebGL Canvas Container */}
      <div ref={canvasMountRef} className="fixed inset-0 w-full h-full" />

      {screen === 'menu' && (
        <TitleMenu
          save={save}
          selectedMode={selectedMode}
          selectedTrackId={selectedTrackId}
          selectedDifficulty={selectedDifficulty}
          selectedEventId={selectedEventId}
          onSelectMode={(m) => {
            engineRef.current?.playClick();
            setSelectedMode(m);
          }}
          onSelectTrack={handleSelectTrackMenu}
          onSelectDifficulty={(d) => {
            engineRef.current?.playClick();
            setSelectedDifficulty(d);
          }}
          onSelectEvent={(id) => {
            engineRef.current?.playClick();
            setSelectedEventId(id);
            const evt = CAREER_EVENTS.find((e) => e.id === id);
            if (evt) {
              const s = saveRef.current;
              const car = getCarById(s.selectedCarId);
              engineRef.current?.showMenu(
                car.id,
                s.carColors[car.id] ?? car.defaultColor,
                evt.trackId,
                s.carRimColors[car.id],
                s.carCaliperColors[car.id]
              );
            }
          }}
          onStartRace={handleStartFromMenu}
          onOpenGarage={handleOpenGarage}
          onOpenSettings={() => {
            engineRef.current?.playClick();
            setSettingsOpen(true);
          }}
          onToggleMute={handleToggleMute}
        />
      )}

      {screen === 'garage' && (
        <GarageView
          save={save}
          viewingCarId={viewingCarId}
          onSelectViewingCar={handleSelectViewingCar}
          onBuyCar={handleBuyCar}
          onEquipCar={handleEquipCar}
          onSetColor={handleSetColor}
          onSetRimColor={handleSetRimColor}
          onSetCaliperColor={handleSetCaliperColor}
          onUpgradeStat={handleUpgradeStat}
          onBack={handleBackToMenu}
          onRaceNow={handleStartFromMenu}
        />
      )}

      {(screen === 'racing' || screen === 'paused') && hud && (
        <RaceHud
          hud={hud}
          minimapPoints={minimapPoints}
          minimapBounds={minimapBounds}
          muted={save.settings.muted}
          controlScheme={save.settings.controlScheme}
          onCycleCamera={handleCycleCamera}
          onPause={() => {
            engineRef.current?.setPaused(true);
            setScreen('paused');
          }}
          onToggleMute={handleToggleMute}
          onResetTrack={() => engineRef.current?.resetPlayerToTrack()}
          onTouchControl={handleTouchControl}
        />
      )}

      {(screen === 'paused' || settingsOpen) && (
        <PauseModal
          mode={screen === 'paused' ? 'pause' : 'settings'}
          settings={save.settings}
          onUpdateSettings={handleUpdateSettings}
          onResume={() => {
            if (screen === 'paused') {
              engineRef.current?.setPaused(false);
              setScreen('racing');
            }
            setSettingsOpen(false);
          }}
          onRestart={() => {
            if (lastLaunchRef.current) {
              launchRace(lastLaunchRef.current);
            }
          }}
          onQuitToMenu={handleBackToMenu}
        />
      )}

      {screen === 'results' && result && (
        <ResultsModal
          result={result}
          hasNextChampionshipRace={
            result.mode === 'championship' && !result.championshipComplete
          }
          onNextRace={handleNextChampionshipRace}
          onRetry={() => {
            if (lastLaunchRef.current) {
              launchRace(lastLaunchRef.current);
            }
          }}
          onOpenGarage={handleOpenGarage}
          onMenu={handleBackToMenu}
        />
      )}
    </div>
  );
}
