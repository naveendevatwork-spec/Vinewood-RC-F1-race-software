import React, { createContext, useContext, useState, useEffect, useRef, useCallback } from 'react';
import type {
  NavigationTab,
  Participant,
  TrackConfiguration,
  CameraConfiguration,
  SystemStatus,
  LapEvent,
  Standing,
  RaceSession,
  HistoricalRaceRecord,
  ApplicationSettings,
  SpectatorDisplaySettings,
  StartLightsState,
  ReplayClip,
  ActiveReplayPlayback,
  BroadcastSnapshot,
} from '../types';
import {
  loadStoredParticipants,
  saveStoredParticipants,
  loadStoredTrackConfig,
  saveStoredTrackConfig,
  loadStoredCameraConfig,
  saveStoredCameraConfig,
  loadStoredRaceHistory,
  saveStoredRaceHistory,
  loadStoredSettings,
  saveStoredSettings,
  loadStoredSpectatorSettings,
  saveStoredSpectatorSettings,
  resolveVehicleColorKey,
} from '../utils/storage';
import { formatTimestamp } from '../utils/timeUtils';
import { soundManager } from '../utils/soundUtils';
import {
  createBroadcastChannel,
  saveBroadcastSnapshot,
  getElectronAPI,
  type SpectatorSyncMessage,
} from '../utils/spectatorSync';

import type { TrackedVehicle } from '../services/mlInterfaces';
import {
  VIDEO_FEED_URL,
  checkMLServerHealth,
  fetchServerCameras,
  startServerCamera,
  stopServerCamera,
  syncServerConfig,
  pollServerState,
  resetMLServerRaceState,
  fetchServerReplays,
  triggerServerReplayCapture,
  type ServerCameraDevice,
} from '../services/mlService';

export interface MLTelemetryState {
  camFps: number;
  aiFps: number;
  inferenceMs: number;
  queueDepth: number;
  queueDelayMs: number;
  computeDevice: string;
  actualWidth: number;
  actualHeight: number;
}

interface ScreenDetailsScreen {
  left: number;
  top: number;
  width: number;
  height: number;
  availLeft: number;
  availTop: number;
  availWidth: number;
  availHeight: number;
  isPrimary: boolean;
  label?: string;
}

interface ScreenDetailsResult {
  screens: ScreenDetailsScreen[];
}

interface ExtendedWindow extends Window {
  getScreenDetails?: () => Promise<ScreenDetailsResult>;
}

const DEFAULT_START_LIGHTS: StartLightsState = {
  active: false,
  isPreview: false,
  phase: 'IDLE',
  litCount: 0,
  goVisible: false,
  updatedAtMs: 0,
};

function recalculateStandingsFromEvents(
  currentSession: RaceSession,
  currentEvents: LapEvent[]
): Standing[] {
  const snapshots = currentSession.participants;

  const metricsMap: Record<string, {
    currentLap: number;
    lastLapTimeSeconds: number | null;
    bestLapTimeSeconds: number | null;
    lastCrossingTimeMs: number;
    totalTimeSeconds: number;
  }> = {};

  snapshots.forEach(p => {
    const pEvents = currentEvents.filter(e => e.driverId === p.id);
    const currentLap = pEvents.length;
    const lastEvent = pEvents[0];
    const lastLapTimeSeconds = lastEvent ? lastEvent.lapTimeSeconds : null;

    let bestLapTimeSeconds: number | null = null;
    pEvents.forEach(e => {
      if (bestLapTimeSeconds === null || e.lapTimeSeconds < bestLapTimeSeconds) {
        bestLapTimeSeconds = e.lapTimeSeconds;
      }
    });

    const lastCrossingTimeMs = lastEvent ? lastEvent.epochMs : 0;
    const totalTimeSeconds = pEvents.reduce((acc, curr) => acc + curr.lapTimeSeconds, 0);

    metricsMap[p.id] = {
      currentLap,
      lastLapTimeSeconds,
      bestLapTimeSeconds,
      lastCrossingTimeMs,
      totalTimeSeconds,
    };
  });

  const sortedParticipants = [...snapshots].sort((a, b) => {
    const mA = metricsMap[a.id];
    const mB = metricsMap[b.id];

    if (mA.currentLap !== mB.currentLap) {
      return mB.currentLap - mA.currentLap;
    }

    if (mA.currentLap === 0) {
      return 0;
    }

    return mA.lastCrossingTimeMs - mB.lastCrossingTimeMs;
  });

  const leader = sortedParticipants[0];
  const leaderMetrics = leader ? metricsMap[leader.id] : null;

  return sortedParticipants.map((p, index) => {
    const m = metricsMap[p.id];
    let gapText = 'Leader';

    if (index > 0 && leaderMetrics) {
      if (m.currentLap < leaderMetrics.currentLap) {
        const lapDiff = leaderMetrics.currentLap - m.currentLap;
        gapText = `+${lapDiff} Lap${lapDiff > 1 ? 's' : ''}`;
      } else if (m.currentLap === leaderMetrics.currentLap && m.currentLap > 0) {
        const timeDiff = (m.lastCrossingTimeMs - leaderMetrics.lastCrossingTimeMs) / 1000;
        gapText = `+${timeDiff.toFixed(2)}s`;
      } else {
        gapText = '---';
      }
    }

    return {
      position: index + 1,
      driverId: p.id,
      driverName: p.driverName,
      vehicleColor: p.vehicleColor,
      vehicleNumber: p.vehicleNumber,
      teamName: p.teamName,
      currentLap: m.currentLap,
      lastLapTimeSeconds: m.lastLapTimeSeconds,
      bestLapTimeSeconds: m.bestLapTimeSeconds,
      totalTimeSeconds: m.totalTimeSeconds,
      gapText: index === 0 && m.currentLap > 0 ? 'Leader' : (m.currentLap === 0 ? '---' : gapText),
    };
  });
}

interface RaceContextType {
  activeTab: NavigationTab;
  setActiveTab: (tab: NavigationTab) => void;

  // Camera & Stream (Python Buffered Video Queue + MJPEG Stream)
  cameraStream: MediaStream | null;
  cameraConfig: CameraConfiguration;
  setCameraConfig: React.Dispatch<React.SetStateAction<CameraConfiguration>>;
  systemStatus: SystemStatus;
  serverCameras: ServerCameraDevice[];
  refreshServerCameras: () => Promise<void>;
  startCameraStream: (deviceId?: string, overrideResolution?: string, overrideFps?: number) => Promise<boolean>;
  stopCameraStream: () => void;
  videoFeedUrl: string;
  streamSessionKey: number;
  mlTelemetry: MLTelemetryState;

  // Track Config
  trackConfig: TrackConfiguration;
  setTrackConfig: React.Dispatch<React.SetStateAction<TrackConfiguration>>;
  saveTrackConfig: (newConfig: TrackConfiguration) => void;

  // Active Detections / Tracking
  activeDetections: TrackedVehicle[];
  setActiveDetections: React.Dispatch<React.SetStateAction<TrackedVehicle[]>>;

  // Participants
  participants: Participant[];
  addParticipant: (p: Omit<Participant, 'id'>) => void;
  updateParticipant: (p: Participant) => void;
  deleteParticipant: (id: string) => void;

  // Race Control & State
  raceSession: RaceSession | null;
  standings: Standing[];
  lapEvents: LapEvent[];
  createNewRace: (name: string, number: string, lapsTarget: number, participantIds: string[]) => void;
  startRaceCountdown: () => void;
  pauseRace: () => void;
  resumeRace: () => void;
  endRace: () => void;
  restartRace: () => void;

  // Manual / ML Lap Triggering
  triggerLapCrossing: (driverId: string, crossingTimestampMs?: number) => void;

  // Race History
  raceHistory: HistoricalRaceRecord[];
  deleteHistoryRecord: (id: string) => void;

  // App Settings
  settings: ApplicationSettings;
  updateSettings: (newSettings: Partial<ApplicationSettings>) => void;

  // Debug Logs
  debugLogs: string[];
  addDebugLog: (msg: string) => void;
  clearDebugLogs: () => void;

  // Spectator Broadcast, Start Lights & Replays
  isNewRaceModalOpen: boolean;
  setIsNewRaceModalOpen: (open: boolean) => void;
  isExternalDisplayOpen: boolean;
  spectatorConnectionStatus: 'CONNECTED' | 'CONNECTING' | 'DISCONNECTED';
  spectatorIsFullscreen: boolean;
  spectatorScreenInfo: string;
  monitorCount: number;
  openExternalDisplay: () => Promise<void>;
  closeExternalDisplay: () => void;
  toggleExternalFullscreen: (fullscreen?: boolean) => Promise<void>;
  spectatorSettings: SpectatorDisplaySettings;
  updateSpectatorSettings: (partial: Partial<SpectatorDisplaySettings>) => void;
  startLights: StartLightsState;
  triggerStartLightsPreview: () => void;
  stopStartLightsPreview: () => void;
  replayClips: ReplayClip[];
  activeReplay: ActiveReplayPlayback | null;
  refreshReplays: () => Promise<void>;
  triggerManualReplay: (clipId?: string) => Promise<{ ok: boolean; message: string }>;
  triggerReplayTest: () => Promise<{ ok: boolean; message: string }>;
  stopActiveReplay: () => void;
  recentLeaderChangeMs: number | null;
  recentFastestLapMs: number | null;
  recentLapCrossing: LapEvent | null;
}

const RaceContext = createContext<RaceContextType | undefined>(undefined);

export const RaceProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [activeTab, setActiveTab] = useState<NavigationTab>('raceControl');

  // Settings & Configurations
  const [settings, setSettings] = useState<ApplicationSettings>(loadStoredSettings);
  const [spectatorSettings, setSpectatorSettings] = useState<SpectatorDisplaySettings>(loadStoredSpectatorSettings);
  const [cameraConfig, setCameraConfig] = useState<CameraConfiguration>(loadStoredCameraConfig);
  const [trackConfig, setTrackConfig] = useState<TrackConfiguration>(loadStoredTrackConfig);
  const [participants, setParticipants] = useState<Participant[]>(loadStoredParticipants);
  const [raceHistory, setRaceHistory] = useState<HistoricalRaceRecord[]>(loadStoredRaceHistory);

  // Active Detections / Tracking
  const [activeDetections, setActiveDetections] = useState<TrackedVehicle[]>([]);

  // Camera & Python ML Stream State
  const [cameraStream] = useState<MediaStream | null>(null);
  const [serverCameras, setServerCameras] = useState<ServerCameraDevice[]>([]);
  const [streamSessionKey, setStreamSessionKey] = useState<number>(1);
  const manualStopRef = useRef<boolean>(false);
  const autoStartAttemptedRef = useRef<boolean>(false);
  const [systemStatus, setSystemStatus] = useState<SystemStatus>({
    camera: 'Initializing',
    yoloModel: 'Loading',
    tracker: 'Inactive',
  });

  // Active Race Session State (starts READY with loaded participants)
  const [raceSession, setRaceSession] = useState<RaceSession | null>(() => {
    const initialParticipants = participants.map(p => ({
      id: p.id,
      driverName: p.driverName,
      vehicleColor: p.vehicleColor,
      vehicleNumber: p.vehicleNumber,
      teamName: p.teamName,
    }));
    return {
      id: 'race_vinewood_gp_01',
      raceName: 'VINEWOOD F1 GRAND PRIX',
      raceNumber: '01',
      lapsTarget: 10,
      participants: initialParticipants,
      state: 'READY',
      startTimeMs: null,
      elapsedTimeMs: 0,
      bestLapOverallSeconds: null,
      dateCreated: new Date().toISOString(),
    };
  });

  const [standings, setStandings] = useState<Standing[]>(() => {
    const initialParticipants = participants.map(p => ({
      id: p.id,
      driverName: p.driverName,
      vehicleColor: p.vehicleColor,
      vehicleNumber: p.vehicleNumber,
      teamName: p.teamName,
    }));
    return recalculateStandingsFromEvents(
      {
        id: 'race_vinewood_gp_01',
        raceName: 'VINEWOOD F1 GRAND PRIX',
        raceNumber: '01',
        lapsTarget: 10,
        participants: initialParticipants,
        state: 'READY',
        startTimeMs: null,
        elapsedTimeMs: 0,
        bestLapOverallSeconds: null,
        dateCreated: new Date().toISOString(),
      },
      []
    );
  });
  const [lapEvents, setLapEvents] = useState<LapEvent[]>([]);

  // Broadcast highlight trackers
  const [recentLeaderChangeMs, setRecentLeaderChangeMs] = useState<number | null>(null);
  const [recentFastestLapMs, setRecentFastestLapMs] = useState<number | null>(null);
  const [recentLapCrossing, setRecentLapCrossing] = useState<LapEvent | null>(null);

  // Start Lights & Replays
  const [startLights, setStartLights] = useState<StartLightsState>(DEFAULT_START_LIGHTS);
  const startLightTimersRef = useRef<number[]>([]);
  const sequenceTokenRef = useRef<number>(0);

  const [replayClips, setReplayClips] = useState<ReplayClip[]>([]);
  const [activeReplay, setActiveReplay] = useState<ActiveReplayPlayback | null>(null);
  const playedReplayIdsRef = useRef<string[]>([]);
  const lastReplayEndedAtRef = useRef<number>(0);
  const replayCountRef = useRef<number>(-1);
  const latestReplayIdRef = useRef<string>('');
  const replayNonceRef = useRef<number>(1);

  // Spectator Broadcast Window State
  const [isNewRaceModalOpen, setIsNewRaceModalOpen] = useState<boolean>(false);
  const [isExternalDisplayOpen, setIsExternalDisplayOpen] = useState<boolean>(false);
  const [spectatorConnectionStatus, setSpectatorConnectionStatus] = useState<'CONNECTED' | 'CONNECTING' | 'DISCONNECTED'>('DISCONNECTED');
  const [spectatorIsFullscreen, setSpectatorIsFullscreen] = useState<boolean>(false);
  const [spectatorScreenInfo, setSpectatorScreenInfo] = useState<string>('Not launched');
  const [monitorCount, setMonitorCount] = useState<number>(() => {
    const scr = window.screen as Screen & { isExtended?: boolean };
    return scr.isExtended ? 2 : 1;
  });

  const spectatorWindowRef = useRef<Window | null>(null);
  const spectatorLastHeartbeatRef = useRef<number>(0);
  const broadcastChannelRef = useRef<BroadcastChannel | null>(null);

  // Debug Logs
  const [debugLogs, setDebugLogs] = useState<string[]>([]);
  const addDebugLog = useCallback((msg: string) => {
    setDebugLogs(prev => [`[${formatTimestamp()}] ${msg}`, ...prev.slice(0, 99)]);
  }, []);
  const clearDebugLogs = () => setDebugLogs([]);

  // Timing & refs
  const timerIntervalRef = useRef<number | null>(null);
  const participantLastCrossTime = useRef<Record<string, number>>({});
  const participantLapStartTimes = useRef<Record<string, number>>({});
  const lapEventsRef = useRef<LapEvent[]>(lapEvents);
  const raceSessionRef = useRef<RaceSession | null>(raceSession);
  const standingsRef = useRef<Standing[]>(standings);

  useEffect(() => {
    lapEventsRef.current = lapEvents;
  }, [lapEvents]);

  useEffect(() => {
    raceSessionRef.current = raceSession;
  }, [raceSession]);

  useEffect(() => {
    standingsRef.current = standings;
  }, [standings]);

  const [mlTelemetry, setMlTelemetry] = useState<MLTelemetryState>({
    camFps: 0,
    aiFps: 0,
    inferenceMs: 0,
    queueDepth: 0,
    queueDelayMs: 0,
    computeDevice: 'CUDA GPU',
    actualWidth: 0,
    actualHeight: 0,
  });

  const clearStartLightTimers = useCallback(() => {
    startLightTimersRef.current.forEach(id => clearTimeout(id));
    startLightTimersRef.current = [];
  }, []);

  useEffect(() => {
    return () => clearStartLightTimers();
  }, [clearStartLightTimers]);

  // Synchronize localStorage for trackConfig
  const saveTrackConfigHandler = (newConfig: TrackConfiguration) => {
    setTrackConfig(newConfig);
    saveStoredTrackConfig(newConfig);
    addDebugLog('Track configuration updated.');
  };

  const refreshServerCameras = useCallback(async () => {
    const cams = await fetchServerCameras();
    setServerCameras(cams);
  }, []);

  const stopCameraStream = useCallback(() => {
    manualStopRef.current = true;
    void stopServerCamera();
    setSystemStatus(prev => ({ ...prev, camera: 'Disconnected' }));
    addDebugLog('Camera stream stopped.');
  }, [addDebugLog]);

  const startCameraStream = useCallback(async (
    deviceId?: string,
    overrideResolution?: string,
    overrideFps?: number
  ): Promise<boolean> => {
    manualStopRef.current = false;
    setSystemStatus(prev => ({ ...prev, camera: 'Initializing' }));

    const targetRes = overrideResolution || cameraConfig.resolution || '1280x720';
    const targetFps = overrideFps || cameraConfig.fps || 60;

    let cams = serverCameras;
    if (cams.length === 0) {
      cams = await fetchServerCameras();
      setServerCameras(cams);
    }

    const parsedIdx = deviceId !== undefined && deviceId !== '' ? parseInt(deviceId, 10) : NaN;
    const matchedCam = Number.isFinite(parsedIdx)
      ? cams.find(c => c.index === parsedIdx)
      : cams.find(c => c.name === deviceId) || cams[0];
    const targetIdx = matchedCam ? matchedCam.index : (Number.isFinite(parsedIdx) ? parsedIdx : 0);
    const targetName = matchedCam ? matchedCam.name : (cameraConfig.deviceName || `Camera ${targetIdx}`);

    addDebugLog(`Starting buffered camera stream: ${targetName} (${targetRes} @ ${targetFps} FPS)...`);
    const res = await startServerCamera(targetIdx, targetName, targetRes, targetFps);

    if (!res.ok || !res.state) {
      setSystemStatus(prev => ({ ...prev, camera: 'Error' }));
      addDebugLog(`Camera error: ${res.error || 'Failed to open camera'}`);
      return false;
    }

    const st = res.state;
    setCameraConfig(prev => {
      const updated: CameraConfiguration = {
        ...prev,
        deviceId: String(st.deviceIndex),
        deviceName: st.deviceName || targetName,
        resolution: targetRes,
        fps: targetFps,
        actualResolution: st.actualResolution,
        actualFps: Math.round(st.actualFps || targetFps),
      };
      saveStoredCameraConfig(updated);
      return updated;
    });

    setMlTelemetry({
      camFps: st.camFps,
      aiFps: st.aiFps,
      inferenceMs: st.inferenceMs,
      queueDepth: st.queueDepth,
      queueDelayMs: st.queueDelayMs,
      computeDevice: st.computeDevice,
      actualWidth: st.actualWidth,
      actualHeight: st.actualHeight,
    });
    setStreamSessionKey(k => k + 1);
    setSystemStatus(prev => ({ ...prev, camera: 'Connected' }));
    addDebugLog(`Camera active: ${st.deviceName} (${st.actualResolution} @ ${st.actualFps} FPS, ${st.computeDevice})`);
    return true;
  }, [addDebugLog, cameraConfig.resolution, cameraConfig.fps, cameraConfig.deviceName, serverCameras]);

  // Save changes to Participants
  const addParticipant = (p: Omit<Participant, 'id'>) => {
    if (participants.length >= 5) {
      alert('Maximum 5 active participants allowed.');
      return;
    }
    const newParticipant: Participant = { ...p, id: `p_${Date.now()}_${Math.random().toString(36).substr(2, 4)}` };
    const updated = [...participants, newParticipant];
    setParticipants(updated);
    saveStoredParticipants(updated);

    setRaceSession(prev => {
      if (!prev || prev.state !== 'READY') return prev;
      const nextSession: RaceSession = {
        ...prev,
        participants: updated.map(item => ({
          id: item.id,
          driverName: item.driverName,
          vehicleColor: item.vehicleColor,
          vehicleNumber: item.vehicleNumber,
          teamName: item.teamName,
        })),
      };
      setStandings(recalculateStandingsFromEvents(nextSession, []));
      return nextSession;
    });

    addDebugLog(`Participant added: ${newParticipant.driverName} (${newParticipant.vehicleColor})`);
  };

  const updateParticipant = (updatedP: Participant) => {
    const list = participants.map(p => p.id === updatedP.id ? updatedP : p);
    setParticipants(list);
    saveStoredParticipants(list);
    setRaceSession(prev => {
      if (!prev || prev.state !== 'READY') return prev;
      const nextSession: RaceSession = {
        ...prev,
        participants: prev.participants.map(sp =>
          sp.id === updatedP.id
            ? {
                id: updatedP.id,
                driverName: updatedP.driverName,
                vehicleColor: updatedP.vehicleColor,
                vehicleNumber: updatedP.vehicleNumber,
                teamName: updatedP.teamName,
              }
            : sp
        ),
      };
      setStandings(recalculateStandingsFromEvents(nextSession, []));
      return nextSession;
    });
    addDebugLog(`Participant updated: ${updatedP.driverName}`);
  };

  const deleteParticipant = (id: string) => {
    const list = participants.filter(p => p.id !== id);
    setParticipants(list);
    saveStoredParticipants(list);
    setRaceSession(prev => {
      if (!prev || prev.state !== 'READY') return prev;
      const nextSession: RaceSession = {
        ...prev,
        participants: prev.participants.filter(sp => sp.id !== id),
      };
      setStandings(recalculateStandingsFromEvents(nextSession, []));
      return nextSession;
    });
    addDebugLog(`Participant deleted: ${id}`);
  };

  // Authoritative Race Timer Interval (ticks ONLY after LIGHTS_OUT sets startTimeMs!)
  useEffect(() => {
    if (raceSession?.state === 'RACING' || raceSession?.state === 'LIGHTS_OUT') {
      const startTime = raceSession.startTimeMs || Date.now();
      timerIntervalRef.current = window.setInterval(() => {
        setRaceSession(prev => {
          if (!prev || (prev.state !== 'RACING' && prev.state !== 'LIGHTS_OUT')) return prev;
          return { ...prev, elapsedTimeMs: Math.max(0, Date.now() - startTime) };
        });
      }, 45);
    } else {
      if (timerIntervalRef.current) {
        clearInterval(timerIntervalRef.current);
        timerIntervalRef.current = null;
      }
    }

    return () => {
      if (timerIntervalRef.current) clearInterval(timerIntervalRef.current);
    };
  }, [raceSession?.state, raceSession?.startTimeMs]);

  // RACE CONTROL FUNCTIONS
  const createNewRace = (
    name: string,
    number: string,
    lapsTarget: number,
    participantIds: string[]
  ) => {
    const selected = participants.filter(p => participantIds.includes(p.id));
    if (selected.length === 0) {
      alert('Please select at least 1 participant for the race.');
      return;
    }

    clearStartLightTimers();
    sequenceTokenRef.current += 1;
    setStartLights(DEFAULT_START_LIGHTS);
    setActiveReplay(null);
    setRecentLeaderChangeMs(null);
    setRecentFastestLapMs(null);
    setRecentLapCrossing(null);

    const snapshots = selected.map(p => ({
      id: p.id,
      driverName: p.driverName,
      vehicleColor: p.vehicleColor,
      vehicleNumber: p.vehicleNumber,
      teamName: p.teamName,
    }));

    const newSession: RaceSession = {
      id: `race_${Date.now()}`,
      raceName: name || 'VINEWOOD F1 GRAND PRIX',
      raceNumber: number.padStart(2, '0') || '01',
      lapsTarget: lapsTarget || 10,
      participants: snapshots,
      state: 'READY',
      startTimeMs: null,
      elapsedTimeMs: 0,
      bestLapOverallSeconds: null,
      dateCreated: new Date().toISOString(),
    };

    participantLastCrossTime.current = {};
    participantLapStartTimes.current = {};
    void resetMLServerRaceState();

    raceSessionRef.current = newSession;
    lapEventsRef.current = [];
    setRaceSession(newSession);
    setLapEvents([]);
    setStandings(recalculateStandingsFromEvents(newSession, []));

    addDebugLog(`New Race created: ${newSession.raceName} (Race #${newSession.raceNumber}) with ${snapshots.length} participants.`);
  };

  // F1-Style 5-Light Start Sequence Synchronized with Authoritative Race Timer
  const startRaceCountdown = () => {
    const current = raceSessionRef.current;
    if (!current || current.state !== 'READY') return;

    clearStartLightTimers();
    const token = ++sequenceTokenRef.current;
    setActiveReplay(null);

    // Clear pre-race crossings cleanly before start sequence begins
    participantLastCrossTime.current = {};
    participantLapStartTimes.current = {};
    void resetMLServerRaceState();

    // Stage 1: STARTING -> PREPARING FOR START (official race timer does NOT start yet!)
    setRaceSession(prev => prev ? {
      ...prev,
      state: 'STARTING',
      startTimeMs: null,
      elapsedTimeMs: 0,
    } : null);
    setStartLights({
      active: true,
      isPreview: false,
      phase: 'PREPARING',
      litCount: 0,
      goVisible: false,
      updatedAtMs: Date.now(),
    });
    addDebugLog('F1 Start Sequence initiated — PREPARING FOR START (timer armed on lights-out).');

    const stepMs = Math.max(400, Math.min(2000, spectatorSettings.lightStepMs || 900));
    const minHold = Math.max(400, spectatorSettings.holdMinMs || 900);
    const maxHold = Math.max(minHold, spectatorSettings.holdMaxMs || 2200);
    const randomizedHoldMs = Math.round(minHold + Math.random() * (maxHold - minHold));
    const prepareMs = 700;

    // Schedule red lights 1 -> 5 left-to-right
    for (let i = 1; i <= 5; i++) {
      const delay = prepareMs + (i - 1) * stepMs;
      const tId = window.setTimeout(() => {
        if (sequenceTokenRef.current !== token) return;
        if (settings.enableAudioBeeps) soundManager.playStartLightBeep(false);

        const isAllFive = i === 5;
        setStartLights({
          active: true,
          isPreview: false,
          phase: isAllFive ? 'HOLDING' : 'LIGHTS_SEQUENTIAL',
          litCount: i,
          goVisible: false,
          updatedAtMs: Date.now(),
        });

        if (isAllFive) {
          setRaceSession(prev => prev && prev.state === 'STARTING'
            ? { ...prev, state: 'LIGHTS_ON' }
            : prev
          );
          addDebugLog(`All 5 red lights illuminated — randomized hold (${randomizedHoldMs}ms)...`);
        }
      }, delay);
      startLightTimersRef.current.push(tId);
    }

    // Authoritative LIGHTS_OUT event -> Simultaneous extinction + Green GO + Race Timer Start!
    const allLitAtMs = prepareMs + 4 * stepMs;
    const lightsOutDelay = allLitAtMs + randomizedHoldMs;

    const lightsOutTimer = window.setTimeout(() => {
      if (sequenceTokenRef.current !== token) return;
      const officialStartMs = Date.now();

      if (settings.enableAudioBeeps) soundManager.playStartLightBeep(true);

      const sessionNow = raceSessionRef.current;
      if (sessionNow) {
        sessionNow.participants.forEach(p => {
          participantLapStartTimes.current[p.id] = officialStartMs;
        });
      }

      setStartLights({
        active: true,
        isPreview: false,
        phase: 'GO',
        litCount: 0,
        goVisible: true,
        updatedAtMs: officialStartMs,
      });

      setRaceSession(prev => {
        if (!prev || (prev.state !== 'STARTING' && prev.state !== 'LIGHTS_ON')) return prev;
        return {
          ...prev,
          state: 'LIGHTS_OUT',
          startTimeMs: officialStartMs,
          elapsedTimeMs: 0,
        };
      });

      addDebugLog('LIGHTS OUT AND AWAY WE GO! Authoritative race timer started.');

      // Transition from brief GO flash to LIVE RACING while preserving exact startTimeMs
      const goCompleteTimer = window.setTimeout(() => {
        if (sequenceTokenRef.current !== token) return;
        setStartLights(DEFAULT_START_LIGHTS);
        setRaceSession(prev => {
          if (!prev || prev.state !== 'LIGHTS_OUT') return prev;
          return { ...prev, state: 'RACING' };
        });
      }, 1250);
      startLightTimersRef.current.push(goCompleteTimer);
    }, lightsOutDelay);

    startLightTimersRef.current.push(lightsOutTimer);
  };

  // Non-destructive Start Lights Visual Preview (does NOT touch raceSession or timing)
  const triggerStartLightsPreview = useCallback(() => {
    const curState = raceSessionRef.current?.state;
    if (curState === 'STARTING' || curState === 'LIGHTS_ON' || curState === 'LIGHTS_OUT') {
      addDebugLog('Start Lights Preview skipped while live race start is in progress.');
      return;
    }

    clearStartLightTimers();
    const token = ++sequenceTokenRef.current;
    setActiveReplay(null);

    setStartLights({
      active: true,
      isPreview: true,
      phase: 'PREPARING',
      litCount: 0,
      goVisible: false,
      updatedAtMs: Date.now(),
    });

    const stepMs = Math.max(400, Math.min(2000, spectatorSettings.lightStepMs || 900));
    const holdMs = Math.round(((spectatorSettings.holdMinMs || 900) + (spectatorSettings.holdMaxMs || 1800)) / 2);
    const prepareMs = 600;

    for (let i = 1; i <= 5; i++) {
      const tId = window.setTimeout(() => {
        if (sequenceTokenRef.current !== token) return;
        setStartLights({
          active: true,
          isPreview: true,
          phase: i === 5 ? 'HOLDING' : 'LIGHTS_SEQUENTIAL',
          litCount: i,
          goVisible: false,
          updatedAtMs: Date.now(),
        });
      }, prepareMs + (i - 1) * stepMs);
      startLightTimersRef.current.push(tId);
    }

    const lightsOutTimer = window.setTimeout(() => {
      if (sequenceTokenRef.current !== token) return;
      setStartLights({
        active: true,
        isPreview: true,
        phase: 'GO',
        litCount: 0,
        goVisible: true,
        updatedAtMs: Date.now(),
      });

      const endTimer = window.setTimeout(() => {
        if (sequenceTokenRef.current !== token) return;
        setStartLights(DEFAULT_START_LIGHTS);
      }, 1300);
      startLightTimersRef.current.push(endTimer);
    }, prepareMs + 4 * stepMs + holdMs);

    startLightTimersRef.current.push(lightsOutTimer);
    addDebugLog('Start Lights Preview started (non-destructive).');
  }, [addDebugLog, clearStartLightTimers, spectatorSettings.holdMaxMs, spectatorSettings.holdMinMs, spectatorSettings.lightStepMs]);

  const stopStartLightsPreview = useCallback(() => {
    if (!startLights.isPreview) return;
    clearStartLightTimers();
    sequenceTokenRef.current += 1;
    setStartLights(DEFAULT_START_LIGHTS);
    addDebugLog('Start Lights Preview stopped.');
  }, [addDebugLog, clearStartLightTimers, startLights.isPreview]);

  const pauseRace = () => {
    if (raceSession?.state === 'RACING' || raceSession?.state === 'LIGHTS_OUT') {
      clearStartLightTimers();
      sequenceTokenRef.current += 1;
      setStartLights(DEFAULT_START_LIGHTS);
      setRaceSession(prev => prev ? { ...prev, state: 'PAUSED' } : null);
      addDebugLog('Race paused.');
    }
  };

  const resumeRace = () => {
    if (raceSession?.state === 'PAUSED') {
      const now = Date.now();
      const adjustedStartTime = now - raceSession.elapsedTimeMs;
      setRaceSession(prev => prev ? {
        ...prev,
        state: 'RACING',
        startTimeMs: adjustedStartTime,
      } : null);
      addDebugLog('Race resumed.');
    }
  };

  const endRace = () => {
    if (!raceSession) return;

    clearStartLightTimers();
    sequenceTokenRef.current += 1;
    setStartLights(DEFAULT_START_LIGHTS);
    setActiveReplay(null);

    const currentStandings = standingsRef.current;
    const winner = currentStandings.length > 0 ? currentStandings[0].driverName : 'N/A';

    setRaceSession(prev => prev ? {
      ...prev,
      state: 'FINISHED',
      winnerDriverName: winner,
    } : null);

    if (settings.autoSaveHistory) {
      const newRecord: HistoricalRaceRecord = {
        id: raceSession.id,
        raceName: raceSession.raceName,
        raceNumber: raceSession.raceNumber,
        date: new Date().toLocaleDateString('en-US', {
          month: 'short',
          day: 'numeric',
          year: 'numeric',
          hour: '2-digit',
          minute: '2-digit',
        }),
        participantsCount: raceSession.participants.length,
        winnerName: winner,
        lapsTarget: raceSession.lapsTarget,
        bestLapSeconds: raceSession.bestLapOverallSeconds || 0,
        standings: [...currentStandings],
        lapEvents: [...lapEventsRef.current],
      };

      const updatedHistory = [newRecord, ...raceHistory];
      setRaceHistory(updatedHistory);
      saveStoredRaceHistory(updatedHistory);
      addDebugLog(`Race finished & saved to history. Winner: ${winner}`);
    }
  };

  const restartRace = () => {
    if (!raceSession) return;
    clearStartLightTimers();
    sequenceTokenRef.current += 1;
    setStartLights(DEFAULT_START_LIGHTS);
    setActiveReplay(null);
    setRecentLeaderChangeMs(null);
    setRecentFastestLapMs(null);
    setRecentLapCrossing(null);

    participantLastCrossTime.current = {};
    participantLapStartTimes.current = {};
    void resetMLServerRaceState();

    lapEventsRef.current = [];
    setLapEvents([]);
    const resetSession: RaceSession = {
      ...raceSession,
      state: 'READY',
      startTimeMs: null,
      elapsedTimeMs: 0,
      bestLapOverallSeconds: null,
      winnerDriverName: undefined,
    };
    raceSessionRef.current = resetSession;
    setRaceSession(resetSession);
    setStandings(recalculateStandingsFromEvents(resetSession, []));
    addDebugLog('Race reset to READY state.');
  };

  // TRIGGER LAP CROSSING (Single source of truth for both operator & spectator broadcast)
  const triggerLapCrossing = useCallback((driverId: string, crossingTimestampMs?: number) => {
    const currentSession = raceSessionRef.current;
    if (!currentSession || (currentSession.state !== 'RACING' && currentSession.state !== 'LIGHTS_OUT')) {
      addDebugLog(`Lap crossing ignored: Race is not live (${currentSession?.state || 'NO_ACTIVE_RACE'})`);
      return;
    }

    const driverSnapshot = currentSession.participants.find(p => p.id === driverId);
    if (!driverSnapshot) {
      addDebugLog(`Lap crossing error: Driver ID ${driverId} not in active race.`);
      return;
    }

    const now = crossingTimestampMs ?? Date.now();
    const lastCross = participantLastCrossTime.current[driverId] || 0;
    const cooldownMs = settings.minLapCooldownSeconds * 1000;

    if (lastCross > 0 && (now - lastCross) < cooldownMs) {
      const remainingSec = ((cooldownMs - (now - lastCross)) / 1000).toFixed(1);
      addDebugLog(`Debounce active for ${driverSnapshot.driverName} (${remainingSec}s remaining). Crossing ignored.`);
      return;
    }

    const previousLapStart = participantLapStartTimes.current[driverId] || (currentSession.startTimeMs || now);
    const lapTimeSeconds = Math.max(0.1, parseFloat(((now - previousLapStart) / 1000).toFixed(2)));

    participantLastCrossTime.current[driverId] = now;
    participantLapStartTimes.current[driverId] = now;

    const prevEvents = lapEventsRef.current;
    const driverPreviousLaps = prevEvents.filter(e => e.driverId === driverId).length;
    const newLapNumber = driverPreviousLaps + 1;

    const isBestLapOverall =
      currentSession.bestLapOverallSeconds === null || lapTimeSeconds < currentSession.bestLapOverallSeconds;

    if (settings.enableAudioBeeps) {
      soundManager.playLapCrossingBeep(isBestLapOverall);
    }

    const newEvent: LapEvent = {
      id: `event_${Math.round(now)}_${Math.random().toString(36).substr(2, 4)}`,
      timestamp: formatTimestamp(),
      epochMs: now,
      driverId: driverSnapshot.id,
      driverName: driverSnapshot.driverName,
      vehicleColor: driverSnapshot.vehicleColor,
      lapNumber: newLapNumber,
      lapTimeSeconds,
      isBestLapOverall,
    };

    const updatedEvents = [newEvent, ...prevEvents];
    lapEventsRef.current = updatedEvents;
    setLapEvents(updatedEvents);
    setRecentLapCrossing(newEvent);
    if (isBestLapOverall) {
      setRecentFastestLapMs(Date.now());
    }

    const updatedBestOverall = isBestLapOverall ? lapTimeSeconds : currentSession.bestLapOverallSeconds;
    const updatedSession: RaceSession = {
      ...currentSession,
      bestLapOverallSeconds: updatedBestOverall,
    };
    raceSessionRef.current = updatedSession;

    if (newLapNumber >= currentSession.lapsTarget) {
      addDebugLog(`${driverSnapshot.driverName} HAS COMPLETED LAPS TARGET (${newLapNumber}/${currentSession.lapsTarget})!`);
    }

    const prevLeader = standingsRef.current.find(s => s.position === 1 && s.currentLap > 0);
    const nextStandings = recalculateStandingsFromEvents(updatedSession, updatedEvents);
    const nextLeader = nextStandings.find(s => s.position === 1 && s.currentLap > 0);
    if (nextLeader && prevLeader && nextLeader.driverId !== prevLeader.driverId) {
      setRecentLeaderChangeMs(Date.now());
    }

    setRaceSession(updatedSession);
    standingsRef.current = nextStandings;
    setStandings(nextStandings);

    addDebugLog(`LAP EVENT: ${driverSnapshot.driverName} (${resolveVehicleColorKey(driverSnapshot.vehicleColor)}) - Lap ${newLapNumber} in ${lapTimeSeconds}s ${isBestLapOverall ? 'FASTEST LAP!' : ''}`);
  }, [settings, addDebugLog]);

  // Race History deletion
  const deleteHistoryRecord = (id: string) => {
    const updated = raceHistory.filter(h => h.id !== id);
    setRaceHistory(updated);
    saveStoredRaceHistory(updated);
    addDebugLog(`Historical race record deleted: ${id}`);
  };

  // App Settings Update
  const updateSettings = (newSettings: Partial<ApplicationSettings>) => {
    const updated = { ...settings, ...newSettings };
    setSettings(updated);
    saveStoredSettings(updated);
    addDebugLog('Application settings updated.');
  };

  const updateSpectatorSettings = useCallback((partial: Partial<SpectatorDisplaySettings>) => {
    setSpectatorSettings(prev => {
      const updated = { ...prev, ...partial };
      saveStoredSpectatorSettings(updated);
      return updated;
    });
  }, []);

  // Replays Management (Strictly fixed-camera real clips)
  const refreshReplays = useCallback(async () => {
    const clips = await fetchServerReplays();
    setReplayClips(clips);
  }, []);

  useEffect(() => {
    let active = true;
    void fetchServerReplays().then(clips => {
      if (active) setReplayClips(clips);
    });
    return () => {
      active = false;
    };
  }, []);

  const startClipPlayback = useCallback((clip: ReplayClip, isTest = false) => {
    const curState = raceSessionRef.current?.state;
    if (curState === 'STARTING' || curState === 'LIGHTS_ON' || curState === 'LIGHTS_OUT') {
      return;
    }
    if (!isTest && curState === 'FINISHED') {
      return;
    }
    const durationSec = Math.max(3, Math.min(12, spectatorSettings.replayDurationSec || 6));
    const startedAtMs = Date.now();
    const playback: ActiveReplayPlayback = {
      clip,
      startedAtMs,
      endsAtMs: startedAtMs + durationSec * 1000,
      durationSec,
      isTest,
      nonce: replayNonceRef.current++,
    };
    if (!playedReplayIdsRef.current.includes(clip.id)) {
      playedReplayIdsRef.current = [clip.id, ...playedReplayIdsRef.current].slice(0, 20);
    }
    setActiveReplay(playback);
  }, [spectatorSettings.replayDurationSec]);

  const stopActiveReplay = useCallback(() => {
    setActiveReplay(null);
    lastReplayEndedAtRef.current = Date.now();
  }, []);

  const triggerManualReplay = useCallback(async (clipId?: string): Promise<{ ok: boolean; message: string }> => {
    const curState = raceSessionRef.current?.state;
    if (curState === 'STARTING' || curState === 'LIGHTS_ON' || curState === 'LIGHTS_OUT') {
      return { ok: false, message: 'Cannot trigger replay during start light sequence.' };
    }

    if (clipId) {
      const found = replayClips.find(c => c.id === clipId);
      if (!found) return { ok: false, message: 'Selected replay clip not found.' };
      startClipPlayback(found, false);
      addDebugLog(`Playing fixed-camera replay clip: ${found.id} (${found.reason})`);
      return { ok: true, message: `Playing replay: ${found.reason}` };
    }

    const res = await triggerServerReplayCapture(spectatorSettings.replayDurationSec || 6, 'MANUAL_REPLAY');
    if (res.ok && res.clip) {
      await refreshReplays();
      startClipPlayback(res.clip, false);
      addDebugLog(`Captured & playing fixed-camera replay: ${res.clip.id}`);
      return { ok: true, message: `Playing real replay clip (${res.clip.durationSec}s)` };
    }

    if (replayClips.length > 0) {
      const latest = replayClips[0];
      startClipPlayback(latest, false);
      addDebugLog(`Playing latest recorded fixed-camera clip: ${latest.id}`);
      return { ok: true, message: `Playing latest recorded clip (${latest.reason})` };
    }

    return {
      ok: false,
      message: res.error || 'No fixed-camera replay footage available yet. Start camera first.',
    };
  }, [addDebugLog, refreshReplays, replayClips, spectatorSettings.replayDurationSec, startClipPlayback]);

  const triggerReplayTest = useCallback(async (): Promise<{ ok: boolean; message: string }> => {
    const curState = raceSessionRef.current?.state;
    if (curState === 'STARTING' || curState === 'LIGHTS_ON' || curState === 'LIGHTS_OUT') {
      return { ok: false, message: 'Wait until F1 start lights complete before testing replay.' };
    }

    const res = await triggerServerReplayCapture(spectatorSettings.replayDurationSec || 5.5, 'REPLAY_TEST');
    if (res.ok && res.clip) {
      await refreshReplays();
      startClipPlayback(res.clip, true);
      addDebugLog(`Replay Test active using real fixed-camera buffer (${res.clip.frameCount} frames).`);
      return { ok: true, message: `Replay test running (${res.clip.frameCount} frames from fixed camera).` };
    }

    if (replayClips.length > 0) {
      const clip = replayClips[0];
      startClipPlayback(clip, true);
      addDebugLog(`Replay Test active using real saved clip (${clip.id}).`);
      return { ok: true, message: `Replay test running (${clip.reason}).` };
    }

    return {
      ok: false,
      message: res.error || 'No fixed-camera footage available. Connect live camera first.',
    };
  }, [addDebugLog, refreshReplays, replayClips, spectatorSettings.replayDurationSec, startClipPlayback]);

  // Automatic Replay Scheduler & Playback Completion Timer
  useEffect(() => {
    const interval = window.setInterval(() => {
      const now = Date.now();

      if (activeReplay) {
        if (now >= activeReplay.endsAtMs) {
          setActiveReplay(null);
          lastReplayEndedAtRef.current = now;
        }
        return;
      }

      if (
        !spectatorSettings.autoReplayEnabled ||
        !spectatorSettings.showReplayOverlay ||
        startLights.active ||
        raceSession?.state !== 'RACING' ||
        replayClips.length === 0
      ) {
        return;
      }

      const freqMs = Math.max(10, spectatorSettings.replayFrequencySec || 25) * 1000;
      if ((now - lastReplayEndedAtRef.current) < freqMs) {
        return;
      }

      // Only auto-play genuine multi-car / battle / fresh clips recorded during racing, avoiding immediate repeats
      const candidate =
        replayClips.find(c => !playedReplayIdsRef.current.includes(c.id)) ||
        (replayClips.length > 1 ? replayClips.find(c => c.id !== playedReplayIdsRef.current[0]) : undefined);

      if (candidate) {
        startClipPlayback(candidate, false);
        addDebugLog(`Auto Replay Broadcast: ${candidate.reason} (${candidate.participants.map(p => p.driverName).join(', ') || 'Pack Action'})`);
      }
    }, 500);

    return () => clearInterval(interval);
  }, [
    activeReplay,
    addDebugLog,
    raceSession?.state,
    replayClips,
    spectatorSettings.autoReplayEnabled,
    spectatorSettings.replayFrequencySec,
    spectatorSettings.showReplayOverlay,
    startClipPlayback,
    startLights.active,
  ]);

  // Independent Dual-Monitor Spectator Broadcast Window (Monitor 2 VGA)
  const publishSnapshot = useCallback((snapshot: BroadcastSnapshot) => {
    saveBroadcastSnapshot(snapshot);
    broadcastChannelRef.current?.postMessage({
      type: 'SNAPSHOT',
      payload: snapshot,
    } satisfies SpectatorSyncMessage);
    getElectronAPI()?.sendSnapshot(snapshot);
  }, []);

  const currentSnapshotRef = useRef<BroadcastSnapshot | null>(null);
  useEffect(() => {
    const snap: BroadcastSnapshot = {
      raceSession,
      standings,
      lapEvents,
      startLights,
      spectatorSettings,
      activeReplay,
      replayClips,
      recentLeaderChangeMs,
      recentFastestLapMs,
      recentLapCrossing,
      emittedAtMs: Date.now(),
    };
    currentSnapshotRef.current = snap;
    publishSnapshot(snap);
  }, [
    raceSession,
    standings,
    lapEvents,
    startLights,
    spectatorSettings,
    activeReplay,
    replayClips,
    recentLeaderChangeMs,
    recentFastestLapMs,
    recentLapCrossing,
    publishSnapshot,
  ]);

  // Setup persistent BroadcastChannel & Electron IPC listener for Spectator ACK & multi-monitor state
  useEffect(() => {
    const electron = getElectronAPI();
    const cleanups: Array<() => void> = [];

    if (electron) {
      void electron.getDisplays().then((displays) => {
        setMonitorCount(displays.length);
      });

      cleanups.push(
        electron.onDisplaysChanged((displays) => {
          setMonitorCount(displays.length);
        })
      );

      cleanups.push(
        electron.onSpectatorState((st) => {
          setMonitorCount(st.displays.length);
          setIsExternalDisplayOpen(st.open);
          setSpectatorIsFullscreen(st.isFullscreen);
          if (st.open) {
            spectatorLastHeartbeatRef.current = Date.now();
            setSpectatorConnectionStatus('CONNECTED');
            if (st.bounds) {
              setSpectatorScreenInfo(`${st.bounds.width}×${st.bounds.height} (Native Display)`);
            }
          } else {
            setSpectatorConnectionStatus('DISCONNECTED');
            setSpectatorScreenInfo('Closed');
          }
        })
      );

      cleanups.push(
        electron.onSpectatorAck((ack) => {
          spectatorLastHeartbeatRef.current = Date.now();
          setIsExternalDisplayOpen(true);
          setSpectatorConnectionStatus('CONNECTED');
          setSpectatorIsFullscreen(ack.isFullscreen);
          setSpectatorScreenInfo(
            `${ack.width}×${ack.height}${ack.screenLabel ? ` (${ack.screenLabel})` : ''}`
          );
        })
      );
    }

    const ch = createBroadcastChannel();
    broadcastChannelRef.current = ch;
    if (ch) {
      ch.onmessage = (ev: MessageEvent<SpectatorSyncMessage>) => {
        const msg = ev.data;
        if (!msg) return;
        if (msg.type === 'SPECTATOR_HELLO') {
          spectatorLastHeartbeatRef.current = Date.now();
          setIsExternalDisplayOpen(true);
          setSpectatorConnectionStatus('CONNECTED');
          if (currentSnapshotRef.current) {
            publishSnapshot(currentSnapshotRef.current);
          }
        } else if (msg.type === 'SPECTATOR_HEARTBEAT') {
          spectatorLastHeartbeatRef.current = Date.now();
          setIsExternalDisplayOpen(true);
          setSpectatorConnectionStatus('CONNECTED');
          setSpectatorIsFullscreen(msg.isFullscreen);
          setSpectatorScreenInfo(
            `${msg.width}×${msg.height}${msg.screenLabel ? ` (${msg.screenLabel})` : ''}`
          );
        }
      };
    }

    const monitorCheck = window.setInterval(() => {
      if (getElectronAPI()) return; // Electron native events manage open/fullscreen state authoritatively

      const win = spectatorWindowRef.current;
      const elapsedSinceBeat = Date.now() - spectatorLastHeartbeatRef.current;

      if (win && win.closed) {
        spectatorWindowRef.current = null;
        setIsExternalDisplayOpen(false);
        setSpectatorConnectionStatus('DISCONNECTED');
        setSpectatorIsFullscreen(false);
        setSpectatorScreenInfo('Closed');
      } else if (spectatorLastHeartbeatRef.current > 0 && elapsedSinceBeat > 4000) {
        if (!win) {
          setIsExternalDisplayOpen(false);
          setSpectatorConnectionStatus('DISCONNECTED');
          setSpectatorIsFullscreen(false);
        } else {
          setSpectatorConnectionStatus('CONNECTING');
        }
      }

      const scr = window.screen as Screen & { isExtended?: boolean };
      if (typeof scr.isExtended === 'boolean') {
        setMonitorCount(prev => (prev > 2 ? prev : (scr.isExtended ? 2 : 1)));
      }
    }, 1000);

    return () => {
      clearInterval(monitorCheck);
      cleanups.forEach(fn => fn());
      ch?.close();
      broadcastChannelRef.current = null;
    };
  }, [publishSnapshot]);

  const openExternalDisplay = useCallback(async () => {
    if (currentSnapshotRef.current) {
      saveBroadcastSnapshot(currentSnapshotRef.current);
    }

    // Native Windows Electron mode: opens independent BrowserWindow directly on External Monitor 2 (VGA)
    const electron = getElectronAPI();
    if (electron) {
      setIsExternalDisplayOpen(true);
      setSpectatorConnectionStatus('CONNECTING');
      const res = await electron.openSpectatorWindow({
        autoPositionSecondMonitor: spectatorSettings.autoPositionSecondMonitor,
        fullscreen: spectatorSettings.autoPositionSecondMonitor,
      });
      if (res.monitorCount) setMonitorCount(res.monitorCount);
      if (currentSnapshotRef.current) {
        window.setTimeout(() => {
          if (currentSnapshotRef.current) publishSnapshot(currentSnapshotRef.current);
        }, 350);
      }
      addDebugLog(
        `Opened Native Broadcast Display on ${res.display?.label || 'Monitor'} (${res.monitorCount || 1} monitor(s) detected).`
      );
      return;
    }

    const existing = spectatorWindowRef.current;
    if (existing && !existing.closed) {
      existing.focus();
      setIsExternalDisplayOpen(true);
      if (currentSnapshotRef.current) {
        publishSnapshot(currentSnapshotRef.current);
      }
      return;
    }

    setIsExternalDisplayOpen(true);
    setSpectatorConnectionStatus('CONNECTING');

    let left = Math.max(0, window.screen.availWidth > 1400 ? 120 : 40);
    let top = 40;
    let width = 1280;
    let height = 720;

    // Auto-position on Monitor 2 (VGA) if Window Management API is supported in Browser mode
    if (spectatorSettings.autoPositionSecondMonitor) {
      const extWin = window as ExtendedWindow;
      if (typeof extWin.getScreenDetails === 'function') {
        try {
          const details = await extWin.getScreenDetails();
          if (details?.screens?.length > 1) {
            setMonitorCount(details.screens.length);
            const secondary = details.screens.find(s => !s.isPrimary) || details.screens[1];
            if (secondary) {
              left = secondary.availLeft ?? secondary.left;
              top = secondary.availTop ?? secondary.top;
              width = secondary.availWidth || secondary.width || 1280;
              height = secondary.availHeight || secondary.height || 720;
              addDebugLog(`External Monitor 2 detected (${secondary.label || 'VGA'} ${width}x${height}). Placing Spectator Display.`);
            }
          }
        } catch {
          // Permission denied or unsupported — open normally so operator can drag to Monitor 2
        }
      }
    }

    const url = `${window.location.origin}/?view=spectator`;
    const features = `left=${left},top=${top},width=${width},height=${height},menubar=no,toolbar=no,location=no,status=no,resizable=yes`;
    const popup = window.open(url, 'VINEWOOD_F1_SPECTATOR_BROADCAST', features);

    if (!popup) {
      setIsExternalDisplayOpen(false);
      setSpectatorConnectionStatus('DISCONNECTED');
      addDebugLog('Browser blocked popup window. Allow popups for localhost to launch Spectator Broadcast Display.');
      alert('Popup blocked by browser. Please allow popups for this site so the Spectator Display can open in an independent window.');
      return;
    }

    spectatorWindowRef.current = popup;
    addDebugLog('Launched independent window: VINEWOOD F1 — LIVE RACE BROADCAST');
  }, [addDebugLog, publishSnapshot, spectatorSettings.autoPositionSecondMonitor]);

  const closeExternalDisplay = useCallback(() => {
    const electron = getElectronAPI();
    if (electron) {
      void electron.closeSpectatorWindow();
    }
    setIsExternalDisplayOpen(false);
    setSpectatorConnectionStatus('DISCONNECTED');
    setSpectatorIsFullscreen(false);
    setSpectatorScreenInfo('Closed');
    broadcastChannelRef.current?.postMessage({ type: 'COMMAND_CLOSE' } satisfies SpectatorSyncMessage);
    if (spectatorWindowRef.current && !spectatorWindowRef.current.closed) {
      spectatorWindowRef.current.close();
    }
    spectatorWindowRef.current = null;
    addDebugLog('Spectator Broadcast Display closed.');
  }, [addDebugLog]);

  const toggleExternalFullscreen = useCallback(async (fullscreen?: boolean) => {
    const targetFullscreen = fullscreen !== undefined ? fullscreen : !spectatorIsFullscreen;
    const electron = getElectronAPI();
    if (electron) {
      const res = await electron.setSpectatorFullscreen(targetFullscreen);
      setSpectatorIsFullscreen(res.isFullscreen);
      return;
    }

    const win = spectatorWindowRef.current;
    if (win && !win.closed) {
      try {
        if (targetFullscreen && !win.document.fullscreenElement) {
          await win.document.documentElement.requestFullscreen();
          setSpectatorIsFullscreen(true);
        } else if (!targetFullscreen && win.document.fullscreenElement) {
          await win.document.exitFullscreen();
          setSpectatorIsFullscreen(false);
        }
      } catch {
        // Fallback command in case browser requires gesture directly inside spectator window
      }
    }

    broadcastChannelRef.current?.postMessage({
      type: 'COMMAND_FULLSCREEN',
      fullscreen: targetFullscreen,
    } satisfies SpectatorSyncMessage);
  }, [spectatorIsFullscreen]);

  // Sync track, driver names, cooldown, display toggles, and race state to Python ML server
  useEffect(() => {
    const activeRoster = raceSession?.participants?.length ? raceSession.participants : participants;
    void syncServerConfig({
      trackConfig,
      minCooldownSec: settings.minLapCooldownSeconds,
      raceState: raceSession?.state || 'READY',
      participants: activeRoster,
      displayConfig: {
        showBoxes: cameraConfig.showBoxes,
        showTrackId: cameraConfig.showTrackId,
        showNames: cameraConfig.showNames,
      },
    });
  }, [
    trackConfig,
    settings.minLapCooldownSeconds,
    raceSession?.state,
    raceSession?.participants,
    participants,
    cameraConfig.showBoxes,
    cameraConfig.showTrackId,
    cameraConfig.showNames,
  ]);

  // Periodic Health Check & Auto-Connect Python Camera Stream
  useEffect(() => {
    let mounted = true;
    const checkHealthAndBoot = async () => {
      const health = await checkMLServerHealth();
      if (!mounted) return;
      const isHealthy = !!health;
      setSystemStatus(prev => ({
        ...prev,
        yoloModel: isHealthy ? 'Loaded' : 'Not Configured',
        tracker: isHealthy ? 'Active' : 'Inactive',
        camera: isHealthy ? (health.cameraStatus as SystemStatus['camera']) : 'Disconnected',
      }));

      if (isHealthy) {
        const cams = await fetchServerCameras();
        if (!mounted) return;
        setServerCameras(cams);
        if (!autoStartAttemptedRef.current && !manualStopRef.current && health.cameraStatus !== 'Connected' && cams.length > 0) {
          autoStartAttemptedRef.current = true;
          void startCameraStream(cameraConfig.deviceId || String(cams[0].index));
        }
      }
    };

    void checkHealthAndBoot();
    const interval = setInterval(() => {
      void checkHealthAndBoot();
    }, 4000);
    return () => {
      mounted = false;
      clearInterval(interval);
    };
  }, [cameraConfig.deviceId, startCameraStream]);

  // Poll sequential video-queue state & lap crossings from Python ML server (10 Hz)
  useEffect(() => {
    let active = true;
    const poll = async () => {
      const st = await pollServerState();
      if (!active || !st) return;

      setSystemStatus(prev => ({
        ...prev,
        camera: st.cameraStatus,
        yoloModel: 'Loaded',
        tracker: 'Active',
      }));

      setMlTelemetry({
        camFps: st.camFps,
        aiFps: st.aiFps,
        inferenceMs: st.inferenceMs,
        queueDepth: st.queueDepth,
        queueDelayMs: st.queueDelayMs,
        computeDevice: st.computeDevice,
        actualWidth: st.actualWidth,
        actualHeight: st.actualHeight,
      });

      if (st.actualResolution) {
        setCameraConfig(prev => {
          const roundedFps = Math.round(st.actualFps || prev.fps);
          if (prev.actualResolution === st.actualResolution && prev.actualFps === roundedFps) {
            return prev;
          }
          return {
            ...prev,
            actualResolution: st.actualResolution,
            actualFps: roundedFps,
          };
        });
      }

      if (st.vehicles) {
        setActiveDetections(st.vehicles);
      }

      // Sync newly saved automatic fixed-camera replay clips
      const serverCount = st.replayCount ?? 0;
      const latestId = st.latestReplay?.id || '';
      if (serverCount !== replayCountRef.current || latestId !== latestReplayIdRef.current) {
        replayCountRef.current = serverCount;
        latestReplayIdRef.current = latestId;
        void refreshReplays();
      }

      const currentSession = raceSessionRef.current;
      if (
        st.lapCrossings &&
        st.lapCrossings.length > 0 &&
        (currentSession?.state === 'RACING' || currentSession?.state === 'LIGHTS_OUT')
      ) {
        st.lapCrossings.forEach(crossing => {
          const detectedKey = resolveVehicleColorKey(crossing.colorClassification || crossing.className);
          const matchingParticipant = currentSession.participants.find(
            p => resolveVehicleColorKey(p.vehicleColor) === detectedKey
          );

          if (matchingParticipant) {
            addDebugLog(`ML LAP CROSSING: Track #${crossing.trackId} (${detectedKey}) -> ${matchingParticipant.driverName}`);
            triggerLapCrossing(matchingParticipant.id, crossing.timestampMs);
          } else {
            addDebugLog(`Crossing ignored: No active driver assigned to ${detectedKey} car.`);
          }
        });
      }
    };

    const interval = setInterval(() => {
      void poll();
    }, 100);
    return () => {
      active = false;
      clearInterval(interval);
    };
  }, [addDebugLog, refreshReplays, triggerLapCrossing]);

  return (
    <RaceContext.Provider value={{
      activeTab,
      setActiveTab,
      cameraStream,
      cameraConfig,
      setCameraConfig,
      systemStatus,
      serverCameras,
      refreshServerCameras,
      startCameraStream,
      stopCameraStream,
      videoFeedUrl: VIDEO_FEED_URL,
      streamSessionKey,
      mlTelemetry,
      trackConfig,
      setTrackConfig,
      saveTrackConfig: saveTrackConfigHandler,
      activeDetections,
      setActiveDetections,
      participants,
      addParticipant,
      updateParticipant,
      deleteParticipant,
      raceSession,
      standings,
      lapEvents,
      createNewRace,
      startRaceCountdown,
      pauseRace,
      resumeRace,
      endRace,
      restartRace,
      triggerLapCrossing,
      raceHistory,
      deleteHistoryRecord,
      settings,
      updateSettings,
      debugLogs,
      addDebugLog,
      clearDebugLogs,
      isNewRaceModalOpen,
      setIsNewRaceModalOpen,
      isExternalDisplayOpen,
      spectatorConnectionStatus,
      spectatorIsFullscreen,
      spectatorScreenInfo,
      monitorCount,
      openExternalDisplay,
      closeExternalDisplay,
      toggleExternalFullscreen,
      spectatorSettings,
      updateSpectatorSettings,
      startLights,
      triggerStartLightsPreview,
      stopStartLightsPreview,
      replayClips,
      activeReplay,
      refreshReplays,
      triggerManualReplay,
      triggerReplayTest,
      stopActiveReplay,
      recentLeaderChangeMs,
      recentFastestLapMs,
      recentLapCrossing,
    }}>
      {children}
    </RaceContext.Provider>
  );
};

export const useRace = () => {
  const context = useContext(RaceContext);
  if (!context) {
    throw new Error('useRace must be used within a RaceProvider');
  }
  return context;
};
