import React, { useEffect, useState, useCallback, useRef } from 'react';
import { Maximize2, Minimize2, X, Tv } from 'lucide-react';
import type { BroadcastSnapshot } from '../../types';
import { DEFAULT_SPECTATOR_SETTINGS } from '../../utils/storage';
import {
  BROADCAST_SNAPSHOT_STORAGE_KEY,
  createBroadcastChannel,
  loadBroadcastSnapshot,
  getElectronAPI,
  type SpectatorSyncMessage,
} from '../../utils/spectatorSync';
import { ExternalDisplayView } from './ExternalDisplayView';
import './ExternalDisplayView.css';

const FALLBACK_SNAPSHOT: BroadcastSnapshot = {
  raceSession: null,
  standings: [],
  lapEvents: [],
  startLights: {
    active: false,
    isPreview: false,
    phase: 'IDLE',
    litCount: 0,
    goVisible: false,
    updatedAtMs: 0,
  },
  spectatorSettings: DEFAULT_SPECTATOR_SETTINGS,
  activeReplay: null,
  replayClips: [],
  recentLeaderChangeMs: null,
  recentFastestLapMs: null,
  recentLapCrossing: null,
  emittedAtMs: 0,
};

export const SpectatorBroadcastPage: React.FC = () => {
  const [snapshot, setSnapshot] = useState<BroadcastSnapshot>(() => loadBroadcastSnapshot() || FALLBACK_SNAPSHOT);
  const [isFullscreen, setIsFullscreen] = useState<boolean>(false);
  const [toolbarIdle, setToolbarIdle] = useState<boolean>(false);
  const idleTimerRef = useRef<number | null>(null);

  useEffect(() => {
    document.title = 'VINEWOOD F1 — LIVE RACE BROADCAST';
  }, []);

  const toggleFullscreen = useCallback(async (force?: boolean) => {
    const wantFs = force !== undefined ? force : !document.fullscreenElement;
    const electron = getElectronAPI();
    if (electron) {
      const res = await electron.setSpectatorFullscreen(wantFs);
      setIsFullscreen(res.isFullscreen);
      return;
    }
    try {
      if (wantFs && !document.fullscreenElement) {
        await document.documentElement.requestFullscreen();
        setIsFullscreen(true);
      } else if (!wantFs && document.fullscreenElement) {
        await document.exitFullscreen();
        setIsFullscreen(false);
      }
    } catch {
      // Browser may require a direct user click inside the spectator window
    }
  }, []);

  useEffect(() => {
    const handleFsChange = () => {
      setIsFullscreen(!!document.fullscreenElement);
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'f' || e.key === 'F') {
        void toggleFullscreen();
      }
    };
    document.addEventListener('fullscreenchange', handleFsChange);
    window.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('fullscreenchange', handleFsChange);
      window.removeEventListener('keydown', handleKey);
    };
  }, [toggleFullscreen]);

  // Auto-hide corner toolbar after mouse inactivity for clean VGA broadcast look
  useEffect(() => {
    const bumpActivity = () => {
      setToolbarIdle(false);
      if (idleTimerRef.current) clearTimeout(idleTimerRef.current);
      idleTimerRef.current = window.setTimeout(() => setToolbarIdle(true), 2600);
    };
    bumpActivity();
    window.addEventListener('mousemove', bumpActivity);
    return () => {
      window.removeEventListener('mousemove', bumpActivity);
      if (idleTimerRef.current) clearTimeout(idleTimerRef.current);
    };
  }, []);

  // Live Real-Time Communication with Main Application (Electron IPC + BroadcastChannel + localStorage)
  useEffect(() => {
    const channel = createBroadcastChannel();
    const electron = getElectronAPI();
    const cleanups: Array<() => void> = [];

    const sendHeartbeat = () => {
      const payload = {
        isFullscreen: !!document.fullscreenElement,
        width: window.innerWidth,
        height: window.innerHeight,
        screenLabel: `${window.screen.width}x${window.screen.height}`,
        sentAtMs: Date.now(),
      };
      electron?.sendSpectatorAck(payload);
      channel?.postMessage({
        type: 'SPECTATOR_HEARTBEAT',
        ...payload,
      } satisfies SpectatorSyncMessage);
    };

    if (electron) {
      cleanups.push(
        electron.onSnapshot((snap) => {
          setSnapshot(snap);
        })
      );
    }

    if (channel) {
      channel.onmessage = (ev: MessageEvent<SpectatorSyncMessage>) => {
        const msg = ev.data;
        if (!msg) return;
        if (msg.type === 'SNAPSHOT') {
          setSnapshot(msg.payload);
        } else if (msg.type === 'COMMAND_FULLSCREEN') {
          void toggleFullscreen(msg.fullscreen);
        } else if (msg.type === 'COMMAND_CLOSE') {
          window.close();
        }
      };
      channel.postMessage({ type: 'SPECTATOR_HELLO', sentAtMs: Date.now() } satisfies SpectatorSyncMessage);
    }
    sendHeartbeat();

    const handleStorage = (ev: StorageEvent) => {
      if (ev.key === BROADCAST_SNAPSHOT_STORAGE_KEY && ev.newValue) {
        try {
          setSnapshot(JSON.parse(ev.newValue) as BroadcastSnapshot);
        } catch {
          // Ignore malformed snapshot
        }
      }
    };
    window.addEventListener('storage', handleStorage);

    const heartbeatInterval = window.setInterval(() => {
      sendHeartbeat();
    }, 1200);

    return () => {
      clearInterval(heartbeatInterval);
      cleanups.forEach(fn => fn());
      window.removeEventListener('storage', handleStorage);
      channel?.close();
    };
  }, [toggleFullscreen]);

  return (
    <div style={{ width: '100vw', height: '100vh', overflow: 'hidden', position: 'relative' }}>
      <ExternalDisplayView snapshot={snapshot} isStandalone />

      <div className={`vf1-window-toolbar ${toolbarIdle ? 'is-idle' : ''}`}>
        <span style={{ fontSize: 11, color: '#94A3B8', fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: 5 }}>
          <Tv size={13} />
          VINEWOOD F1 BROADCAST
        </span>
        <button className="vf1-toolbar-btn" onClick={() => void toggleFullscreen()}>
          {isFullscreen ? <Minimize2 size={14} /> : <Maximize2 size={14} />}
          <span>{isFullscreen ? 'Exit Fullscreen' : 'Fullscreen [F]'}</span>
        </button>
        <button className="vf1-toolbar-btn danger" onClick={() => window.close()}>
          <X size={14} />
          <span>Close</span>
        </button>
      </div>
    </div>
  );
};
