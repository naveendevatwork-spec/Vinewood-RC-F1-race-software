import type { TrackedVehicle } from './mlInterfaces';
import type {
  TrackConfiguration,
  ApplicationSettings,
  Participant,
  RaceParticipantSnapshot,
  RaceState,
  ReplayClip,
} from '../types';

export interface ServerCameraDevice {
  index: number;
  name: string;
}

export interface ServerStateSnapshot {
  cameraStatus: 'Connected' | 'Disconnected' | 'Initializing' | 'Error';
  deviceIndex: number;
  deviceName: string;
  actualResolution: string;
  actualWidth: number;
  actualHeight: number;
  actualFps: number;
  camFps: number;
  aiFps: number;
  inferenceMs: number;
  queueDepth: number;
  queueDelayMs: number;
  computeDevice: string;
  imgsz: number;
  raceState?: RaceState;
  replayCount?: number;
  latestReplay?: ReplayClip | null;
  vehicles: TrackedVehicle[];
  lapCrossings: Array<{
    trackId: number;
    className?: string;
    colorClassification: string;
    timestampMs: number;
  }>;
}

export interface MLHealthResponse {
  status: string;
  yolo: boolean;
  model: string;
  cuda: boolean;
  computeDevice: string;
  classes: string[];
  cameraStatus: string;
  replaysDir?: string;
}

export const ML_SERVER_URL = 'http://127.0.0.1:5000';
export const VIDEO_FEED_URL = `${ML_SERVER_URL}/video_feed`;

export async function checkMLServerHealth(): Promise<MLHealthResponse | null> {
  try {
    const res = await fetch(`${ML_SERVER_URL}/health`, { method: 'GET' });
    if (res.ok) {
      const data: MLHealthResponse = await res.json();
      return data.status === 'ok' ? data : null;
    }
    return null;
  } catch {
    return null;
  }
}

export async function fetchServerCameras(): Promise<ServerCameraDevice[]> {
  try {
    const res = await fetch(`${ML_SERVER_URL}/cameras`, { method: 'GET' });
    if (!res.ok) return [];
    const data = await res.json();
    return Array.isArray(data.cameras) ? data.cameras : [];
  } catch {
    return [];
  }
}

export async function startServerCamera(
  deviceIndex: number,
  deviceName: string,
  resolution: string,
  fps: number
): Promise<{ ok: boolean; state?: ServerStateSnapshot; error?: string }> {
  try {
    const res = await fetch(`${ML_SERVER_URL}/camera/start`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ deviceIndex, deviceName, resolution, fps }),
    });
    const data = await res.json();
    if (!res.ok) {
      return { ok: false, error: data.error || 'Failed to start camera' };
    }
    return { ok: true, state: data as ServerStateSnapshot };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'ML server unreachable' };
  }
}

export async function stopServerCamera(): Promise<void> {
  try {
    await fetch(`${ML_SERVER_URL}/camera/stop`, { method: 'POST' });
  } catch {
    // Ignore if server offline
  }
}

export async function syncServerConfig(payload: {
  trackConfig?: TrackConfiguration;
  minCooldownSec?: number;
  raceState?: RaceState;
  participants?: Array<Participant | RaceParticipantSnapshot>;
  displayConfig?: { showBoxes: boolean; showTrackId: boolean; showNames: boolean };
}): Promise<void> {
  try {
    await fetch(`${ML_SERVER_URL}/sync_config`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
  } catch {
    // Ignore if server offline
  }
}

export async function pollServerState(): Promise<ServerStateSnapshot | null> {
  try {
    const res = await fetch(`${ML_SERVER_URL}/poll_state`, { method: 'GET' });
    if (!res.ok) return null;
    return (await res.json()) as ServerStateSnapshot;
  } catch {
    return null;
  }
}

export async function resetMLServerRaceState(): Promise<void> {
  try {
    await fetch(`${ML_SERVER_URL}/reset_race`, { method: 'POST' });
  } catch {
    // Ignore if ML server is offline
  }
}

export async function fetchServerReplays(): Promise<ReplayClip[]> {
  try {
    const res = await fetch(`${ML_SERVER_URL}/replays`, { method: 'GET' });
    if (!res.ok) return [];
    const data = await res.json();
    return Array.isArray(data.clips) ? (data.clips as ReplayClip[]) : [];
  } catch {
    return [];
  }
}

export async function triggerServerReplayCapture(
  durationSec = 5.5,
  eventType = 'MANUAL_REPLAY'
): Promise<{ ok: boolean; clip?: ReplayClip; error?: string }> {
  try {
    const res = await fetch(`${ML_SERVER_URL}/replays/trigger`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ durationSec, eventType }),
    });
    const data = await res.json();
    if (!res.ok || !data.ok) {
      return { ok: false, error: data.error || 'Failed to capture replay' };
    }
    return { ok: true, clip: data.clip as ReplayClip | undefined };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'ML server unreachable' };
  }
}

export function getReplayStreamUrl(clipId: string, durationSec = 6, nonce = 0): string {
  return `${ML_SERVER_URL}/replays/stream/${encodeURIComponent(clipId)}?duration=${durationSec}&n=${nonce}`;
}

export type UnusedSettingsRef = ApplicationSettings;
