export type NavigationTab =
  | 'raceControl'
  | 'spectatorDisplay'
  | 'cameraSetup'
  | 'trackSetup'
  | 'participants'
  | 'settings'
  | 'raceHistory'
  | 'debugMode';

export type RaceState =
  | 'NO_ACTIVE_RACE'
  | 'READY'
  | 'STARTING'
  | 'LIGHTS_ON'
  | 'LIGHTS_OUT'
  | 'RACING'
  | 'PAUSED'
  | 'FINISHED';

export type RaceDirection =
  | 'LEFT_TO_RIGHT'
  | 'RIGHT_TO_LEFT'
  | 'BOTTOM_TO_TOP'
  | 'TOP_TO_BOTTOM';

export type ReferencePoint =
  | 'Top Left'
  | 'Top Center'
  | 'Top Right'
  | 'Center Left'
  | 'Center'
  | 'Center Right'
  | 'Bottom Left'
  | 'Bottom Center'
  | 'Bottom Right';

export interface VehicleColorOption {
  id: string;
  name: string;
  hex: string;
  teamBrand?: string;
}

export interface Participant {
  id: string;
  driverName: string;
  vehicleColor: string;
  vehicleNumber: string;
  teamName?: string;
}

export interface Point2D {
  x: number;
  y: number;
}

export interface TrackLine {
  p1: Point2D;
  p2: Point2D;
}

export interface TrackConfiguration {
  virtualLine: TrackLine;
  direction: RaceDirection;
  referencePoint: ReferencePoint;
  detectionZoneEnabled: boolean;
  detectionZoneThickness: number;
  orientationPreset: 'VERTICAL' | 'HORIZONTAL' | 'CUSTOM';
}

export interface CameraConfiguration {
  deviceId: string;
  deviceName: string;
  resolution: string;
  fps: number;
  actualResolution?: string;
  actualFps?: number;
  maxSupportedResolution?: string;
  maxSupportedFps?: number;
  showBoxes: boolean;
  showTrackId: boolean;
  showNames: boolean;
  showLine: boolean;
  showZone: boolean;
}

export interface SystemStatus {
  camera: 'Connected' | 'Disconnected' | 'Initializing' | 'Error';
  yoloModel: 'Loaded' | 'Loading' | 'Not Configured' | 'Error';
  tracker: 'Active' | 'Inactive' | 'Error';
}

export interface RaceParticipantSnapshot {
  id: string;
  driverName: string;
  vehicleColor: string;
  vehicleNumber: string;
  teamName?: string;
}

export interface LapEvent {
  id: string;
  timestamp: string;
  epochMs: number;
  driverId: string;
  driverName: string;
  vehicleColor: string;
  lapNumber: number;
  lapTimeSeconds: number;
  isBestLapOverall: boolean;
}

export interface Standing {
  position: number;
  driverId: string;
  driverName: string;
  vehicleColor: string;
  vehicleNumber: string;
  teamName?: string;
  currentLap: number;
  lastLapTimeSeconds: number | null;
  bestLapTimeSeconds: number | null;
  totalTimeSeconds: number;
  gapText: string;
}

export interface RaceSession {
  id: string;
  raceName: string;
  raceNumber: string;
  lapsTarget: number;
  participants: RaceParticipantSnapshot[];
  state: RaceState;
  startTimeMs: number | null;
  elapsedTimeMs: number;
  bestLapOverallSeconds: number | null;
  winnerDriverName?: string;
  dateCreated: string;
}

export interface HistoricalRaceRecord {
  id: string;
  raceName: string;
  raceNumber: string;
  date: string;
  participantsCount: number;
  winnerName: string;
  lapsTarget: number;
  bestLapSeconds: number;
  standings: Standing[];
  lapEvents: LapEvent[];
}

export interface ApplicationSettings {
  minLapCooldownSeconds: number;
  autoSaveHistory: boolean;
  enableAudioBeeps: boolean;
  yoloModelPath: string;
}

export type SpectatorTheme = 'f1-dark' | 'vinewood-carbon' | 'high-contrast';

export type StartLightsPhase =
  | 'IDLE'
  | 'PREPARING'
  | 'LIGHTS_SEQUENTIAL'
  | 'HOLDING'
  | 'GO';

export interface StartLightsState {
  active: boolean;
  isPreview: boolean;
  phase: StartLightsPhase;
  litCount: number;
  goVisible: boolean;
  updatedAtMs: number;
}

export interface ReplayParticipantTag {
  color: string;
  driverName: string;
}

export interface ReplayClip {
  id: string;
  filename: string;
  createdAtMs: number;
  eventType: string;
  reason: string;
  participants: ReplayParticipantTag[];
  durationSec: number;
  fps: number;
  frameCount: number;
  width: number;
  height: number;
}

export interface ActiveReplayPlayback {
  clip: ReplayClip;
  startedAtMs: number;
  endsAtMs: number;
  durationSec: number;
  isTest: boolean;
  nonce: number;
}

export interface SpectatorDisplaySettings {
  theme: SpectatorTheme;
  showLeaderboard: boolean;
  showDriverNames: boolean;
  showLapTimings: boolean;
  showRaceInfo: boolean;
  showRaceTimer: boolean;
  showStartLights: boolean;
  showReplayOverlay: boolean;
  autoReplayEnabled: boolean;
  replayDurationSec: number;
  replayFrequencySec: number;
  lightStepMs: number;
  holdMinMs: number;
  holdMaxMs: number;
  autoPositionSecondMonitor: boolean;
}

export interface BroadcastSnapshot {
  raceSession: RaceSession | null;
  standings: Standing[];
  lapEvents: LapEvent[];
  startLights: StartLightsState;
  spectatorSettings: SpectatorDisplaySettings;
  activeReplay: ActiveReplayPlayback | null;
  replayClips: ReplayClip[];
  recentLeaderChangeMs: number | null;
  recentFastestLapMs: number | null;
  recentLapCrossing: LapEvent | null;
  emittedAtMs: number;
}
