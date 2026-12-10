import type { BroadcastSnapshot } from '../types';

export const BROADCAST_CHANNEL_NAME = 'vinewood_f1_spectator_broadcast_v1';
export const BROADCAST_SNAPSHOT_STORAGE_KEY = 'vinewood_f1_broadcast_snapshot_v1';

export interface ElectronDisplayInfo {
  id: number;
  index: number;
  label: string;
  isPrimary: boolean;
  bounds: { x: number; y: number; width: number; height: number };
  workArea: { x: number; y: number; width: number; height: number };
}

export interface ElectronSpectatorState {
  open: boolean;
  isFullscreen: boolean;
  bounds: { x: number; y: number; width: number; height: number } | null;
  displays: ElectronDisplayInfo[];
}

export interface VinewoodElectronAPI {
  isElectron: boolean;
  getDisplays: () => Promise<ElectronDisplayInfo[]>;
  openSpectatorWindow: (opts: {
    autoPositionSecondMonitor?: boolean;
    fullscreen?: boolean;
  }) => Promise<{ ok: boolean; display?: ElectronDisplayInfo; monitorCount?: number }>;
  closeSpectatorWindow: () => Promise<{ ok: boolean }>;
  setSpectatorFullscreen: (fullscreen: boolean) => Promise<{ ok: boolean; isFullscreen: boolean }>;
  moveSpectatorToDisplay: (displayId: number) => Promise<{ ok: boolean }>;
  sendSnapshot: (snapshot: BroadcastSnapshot) => void;
  sendSpectatorAck: (payload: {
    isFullscreen: boolean;
    width: number;
    height: number;
    screenLabel?: string;
    sentAtMs: number;
  }) => void;
  onSnapshot: (cb: (snapshot: BroadcastSnapshot) => void) => () => void;
  onSpectatorAck: (
    cb: (ack: {
      isFullscreen: boolean;
      width: number;
      height: number;
      screenLabel?: string;
      sentAtMs: number;
    }) => void
  ) => () => void;
  onSpectatorState: (cb: (st: ElectronSpectatorState) => void) => () => void;
  onDisplaysChanged: (cb: (displays: ElectronDisplayInfo[]) => void) => () => void;
}

export function getElectronAPI(): VinewoodElectronAPI | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as { vinewoodElectron?: VinewoodElectronAPI };
  return w.vinewoodElectron?.isElectron ? w.vinewoodElectron : null;
}

export type SpectatorSyncMessage =
  | { type: 'SNAPSHOT'; payload: BroadcastSnapshot }
  | { type: 'SPECTATOR_HELLO'; sentAtMs: number }
  | {
      type: 'SPECTATOR_HEARTBEAT';
      isFullscreen: boolean;
      width: number;
      height: number;
      screenLabel?: string;
      sentAtMs: number;
    }
  | { type: 'COMMAND_FULLSCREEN'; fullscreen: boolean }
  | { type: 'COMMAND_CLOSE' };

export function saveBroadcastSnapshot(snapshot: BroadcastSnapshot): void {
  try {
    localStorage.setItem(BROADCAST_SNAPSHOT_STORAGE_KEY, JSON.stringify(snapshot));
  } catch {
    // Ignore storage quota errors
  }
}

export function loadBroadcastSnapshot(): BroadcastSnapshot | null {
  try {
    const raw = localStorage.getItem(BROADCAST_SNAPSHOT_STORAGE_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as BroadcastSnapshot;
  } catch {
    return null;
  }
}

export function createBroadcastChannel(): BroadcastChannel | null {
  if (typeof BroadcastChannel === 'undefined') return null;
  try {
    return new BroadcastChannel(BROADCAST_CHANNEL_NAME);
  } catch {
    return null;
  }
}
