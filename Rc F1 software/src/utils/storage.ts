import type { 
  Participant, 
  TrackConfiguration, 
  CameraConfiguration, 
  HistoricalRaceRecord, 
  ApplicationSettings,
  SpectatorDisplaySettings,
} from '../types';

const STORAGE_KEYS = {
  PARTICIPANTS: 'rc_tracker_participants_v2',
  TRACK_CONFIG: 'rc_tracker_track_config_v1',
  CAMERA_CONFIG: 'rc_tracker_camera_config_v2',
  RACE_HISTORY: 'rc_tracker_race_history_v1',
  SETTINGS: 'rc_tracker_app_settings_v2',
  SPECTATOR_SETTINGS: 'rc_tracker_spectator_settings_v1',
};

export const DEFAULT_PARTICIPANTS: Participant[] = [
  { id: 'p_1', driverName: 'Naveen', vehicleColor: '#E10600', vehicleNumber: '01', teamName: 'Ferrari' },
  { id: 'p_2', driverName: 'Rahul', vehicleColor: '#3B82F6', vehicleNumber: '02', teamName: 'Red Bull' },
  { id: 'p_3', driverName: 'Akhil', vehicleColor: '#00E5FF', vehicleNumber: '03', teamName: 'Mercedes' },
  { id: 'p_4', driverName: 'Arun', vehicleColor: '#1C1C1C', vehicleNumber: '04', teamName: 'Stealth' },
  { id: 'p_5', driverName: 'Adithya', vehicleColor: '#F8FAFC', vehicleNumber: '05', teamName: 'Haas' },
];

export const DEFAULT_TRACK_CONFIG: TrackConfiguration = {
  virtualLine: {
    p1: { x: 0.18, y: 0.10 },
    p2: { x: 0.22, y: 0.90 }
  },
  direction: 'LEFT_TO_RIGHT',
  referencePoint: 'Bottom Center',
  detectionZoneEnabled: true,
  detectionZoneThickness: 40,
  orientationPreset: 'VERTICAL',
};

export const DEFAULT_CAMERA_CONFIG: CameraConfiguration = {
  deviceId: '',
  deviceName: '',
  resolution: '1280x720',
  fps: 60,
  showBoxes: true,
  showTrackId: true,
  showNames: true,
  showLine: true,
  showZone: true,
};

export const DEFAULT_APP_SETTINGS: ApplicationSettings = {
  minLapCooldownSeconds: 10.0,
  autoSaveHistory: true,
  enableAudioBeeps: true,
  yoloModelPath: 'models/best.pt',
};

export const DEFAULT_SPECTATOR_SETTINGS: SpectatorDisplaySettings = {
  theme: 'f1-dark',
  showLeaderboard: true,
  showDriverNames: true,
  showLapTimings: true,
  showRaceInfo: true,
  showRaceTimer: true,
  showStartLights: true,
  showReplayOverlay: true,
  autoReplayEnabled: true,
  replayDurationSec: 6,
  replayFrequencySec: 25,
  lightStepMs: 900,
  holdMinMs: 900,
  holdMaxMs: 2200,
  autoPositionSecondMonitor: true,
};

export function loadStoredParticipants(): Participant[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.PARTICIPANTS);
    if (!raw) return DEFAULT_PARTICIPANTS;
    const parsed = JSON.parse(raw);
    return parsed.length > 0 ? parsed : DEFAULT_PARTICIPANTS;
  } catch {
    return DEFAULT_PARTICIPANTS;
  }
}

export function saveStoredParticipants(participants: Participant[]): void {
  try {
    localStorage.setItem(STORAGE_KEYS.PARTICIPANTS, JSON.stringify(participants));
  } catch (err) {
    console.error('Failed to save participants', err);
  }
}

export function loadStoredTrackConfig(): TrackConfiguration {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.TRACK_CONFIG);
    if (!raw) return DEFAULT_TRACK_CONFIG;
    return { ...DEFAULT_TRACK_CONFIG, ...JSON.parse(raw) };
  } catch {
    return DEFAULT_TRACK_CONFIG;
  }
}

export function saveStoredTrackConfig(config: TrackConfiguration): void {
  try {
    localStorage.setItem(STORAGE_KEYS.TRACK_CONFIG, JSON.stringify(config));
  } catch (err) {
    console.error('Failed to save track config', err);
  }
}

export function loadStoredCameraConfig(): CameraConfiguration {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.CAMERA_CONFIG);
    if (!raw) return DEFAULT_CAMERA_CONFIG;
    return { ...DEFAULT_CAMERA_CONFIG, ...JSON.parse(raw) };
  } catch {
    return DEFAULT_CAMERA_CONFIG;
  }
}

export function saveStoredCameraConfig(config: CameraConfiguration): void {
  try {
    localStorage.setItem(STORAGE_KEYS.CAMERA_CONFIG, JSON.stringify(config));
  } catch (err) {
    console.error('Failed to save camera config', err);
  }
}

export function loadStoredRaceHistory(): HistoricalRaceRecord[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.RACE_HISTORY);
    if (!raw) return [];
    return JSON.parse(raw);
  } catch {
    return [];
  }
}

export function saveStoredRaceHistory(history: HistoricalRaceRecord[]): void {
  try {
    localStorage.setItem(STORAGE_KEYS.RACE_HISTORY, JSON.stringify(history));
  } catch (err) {
    console.error('Failed to save race history', err);
  }
}

export function loadStoredSettings(): ApplicationSettings {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.SETTINGS);
    if (!raw) return DEFAULT_APP_SETTINGS;
    return { ...DEFAULT_APP_SETTINGS, ...JSON.parse(raw) };
  } catch {
    return DEFAULT_APP_SETTINGS;
  }
}

export function saveStoredSettings(settings: ApplicationSettings): void {
  try {
    localStorage.setItem(STORAGE_KEYS.SETTINGS, JSON.stringify(settings));
  } catch (err) {
    console.error('Failed to save settings', err);
  }
}

export function loadStoredSpectatorSettings(): SpectatorDisplaySettings {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.SPECTATOR_SETTINGS);
    if (!raw) return DEFAULT_SPECTATOR_SETTINGS;
    return { ...DEFAULT_SPECTATOR_SETTINGS, ...JSON.parse(raw) };
  } catch {
    return DEFAULT_SPECTATOR_SETTINGS;
  }
}

export function saveStoredSpectatorSettings(settings: SpectatorDisplaySettings): void {
  try {
    localStorage.setItem(STORAGE_KEYS.SPECTATOR_SETTINGS, JSON.stringify(settings));
  } catch (err) {
    console.error('Failed to save spectator settings', err);
  }
}

export const PRESET_VEHICLE_COLORS = [
  { id: 'RED', name: 'Red Car (f1_red)', hex: '#E10600', teamBrand: 'Ferrari' },
  { id: 'BLUE', name: 'Blue Car (f1_blue)', hex: '#3B82F6', teamBrand: 'Alpine / RedBull' },
  { id: 'CYAN', name: 'Cyan Car (f1_cyan)', hex: '#00E5FF', teamBrand: 'Mercedes / Cyan' },
  { id: 'BLACK', name: 'Black Car (f1_black)', hex: '#1C1C1C', teamBrand: 'Stealth Black' },
  { id: 'WHITE', name: 'White Car (f1_white)', hex: '#F8FAFC', teamBrand: 'Haas / Cadillac' },
];

const HEX_TO_COLOR_KEY: Record<string, string> = {
  '#E10600': 'RED',
  '#3B82F6': 'BLUE',
  '#00E5FF': 'CYAN',
  '#1C1C1C': 'BLACK',
  '#F8FAFC': 'WHITE',
  '#10B981': 'GREEN',
  '#F59E0B': 'YELLOW',
  '#00D2BE': 'TEAL',
  '#FF8000': 'ORANGE',
  '#9B51E0': 'PURPLE',
};

const COLOR_KEY_TO_HEX: Record<string, string> = {
  RED: '#E10600',
  BLUE: '#3B82F6',
  CYAN: '#00E5FF',
  BLACK: '#1C1C1C',
  WHITE: '#F8FAFC',
};

export function resolveVehicleColorKey(colorOrHex?: string): string {
  if (!colorOrHex) return 'UNKNOWN';
  const upper = colorOrHex.trim().toUpperCase();
  if (HEX_TO_COLOR_KEY[upper]) return HEX_TO_COLOR_KEY[upper];
  if (upper.startsWith('F1_')) return upper.slice(3);
  if (upper.startsWith('F1-')) return upper.slice(3);
  if (COLOR_KEY_TO_HEX[upper]) return upper;
  return upper;
}

export function resolveVehicleColorHex(colorOrKey?: string): string {
  if (!colorOrKey) return '#E10600';
  const trimmed = colorOrKey.trim();
  if (trimmed.startsWith('#')) return trimmed;
  const key = resolveVehicleColorKey(trimmed);
  return COLOR_KEY_TO_HEX[key] || '#E10600';
}
