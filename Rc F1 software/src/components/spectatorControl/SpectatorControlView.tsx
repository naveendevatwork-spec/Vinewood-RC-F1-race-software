import React, { useMemo, useState } from 'react';
import {
  Tv,
  Monitor,
  Maximize2,
  Minimize2,
  X,
  Play,
  Square,
  Film,
  Sparkles,
  RefreshCw,
  Sliders,
  Eye,
} from 'lucide-react';
import { useRace } from '../../context/RaceContext';
import type { BroadcastSnapshot, SpectatorTheme } from '../../types';
import { ExternalDisplayView } from '../externalDisplay/ExternalDisplayView';
import './SpectatorControlView.css';

export const SpectatorControlView: React.FC = () => {
  const {
    raceSession,
    standings,
    lapEvents,
    startLights,
    spectatorSettings,
    updateSpectatorSettings,
    activeReplay,
    replayClips,
    refreshReplays,
    triggerManualReplay,
    triggerReplayTest,
    stopActiveReplay,
    triggerStartLightsPreview,
    stopStartLightsPreview,
    isExternalDisplayOpen,
    spectatorConnectionStatus,
    spectatorIsFullscreen,
    spectatorScreenInfo,
    monitorCount,
    openExternalDisplay,
    closeExternalDisplay,
    toggleExternalFullscreen,
    recentLeaderChangeMs,
    recentFastestLapMs,
    recentLapCrossing,
    systemStatus,
  } = useRace();

  const [replayNotice, setReplayNotice] = useState<string>('');

  const previewSnapshot: BroadcastSnapshot = useMemo(
    () => ({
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
      emittedAtMs: 0,
    }),
    [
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
    ]
  );

  const handleManualReplay = async (clipId?: string) => {
    const res = await triggerManualReplay(clipId);
    setReplayNotice(res.message);
  };

  const handleReplayTest = async () => {
    const res = await triggerReplayTest();
    setReplayNotice(res.message);
  };

  const statusBadgeClass =
    spectatorConnectionStatus === 'CONNECTED'
      ? 'connected'
      : spectatorConnectionStatus === 'CONNECTING'
        ? 'connecting'
        : 'disconnected';

  return (
    <div className="spectator-control-view">
      {/* Header Strip */}
      <div className="sc-header-row">
        <div>
          <div className="sc-header-title">
            <Tv size={24} color="#E10600" />
            <span>SPECTATOR DISPLAY CONTROL</span>
          </div>
          <div className="sc-header-sub">
            Manage the independent VINEWOOD F1 — LIVE RACE BROADCAST window on Monitor 2 (VGA), F1 start lights, themes, and fixed-camera replays.
          </div>
        </div>

        <div className={`sc-conn-badge ${statusBadgeClass}`}>
          <span
            className={`status-dot ${
              spectatorConnectionStatus === 'CONNECTED'
                ? 'dot-green'
                : spectatorConnectionStatus === 'CONNECTING'
                  ? 'dot-amber'
                  : 'dot-gray'
            }`}
          />
          <span>
            DISPLAY: {spectatorConnectionStatus} • {monitorCount > 1 ? `${monitorCount} MONITORS` : '1 MONITOR'}
          </span>
        </div>
      </div>

      <div className="sc-grid-layout">
        {/* LEFT COLUMN: Window Controls + Live Preview + Replay Manager */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          {/* Dual Monitor / Broadcast Window Actions */}
          <div className="sc-card">
            <div className="sc-card-title">
              <span className="sc-card-title-left">
                <Monitor size={15} /> BROADCAST WINDOW & DUAL-MONITOR OUTPUT
              </span>
              <span style={{ fontSize: 11, color: '#94A3B8' }}>
                {isExternalDisplayOpen ? spectatorScreenInfo : 'Standby'}
              </span>
            </div>

            <div className="sc-btn-grid">
              <button className="sc-btn primary" onClick={() => void openExternalDisplay()}>
                <Tv size={15} />
                <span>{isExternalDisplayOpen ? 'Focus Live Display' : 'Open Live Display'}</span>
              </button>

              <button
                className="sc-btn danger"
                disabled={!isExternalDisplayOpen}
                onClick={closeExternalDisplay}
              >
                <X size={15} />
                <span>Close Live Display</span>
              </button>

              <button
                className="sc-btn green"
                disabled={!isExternalDisplayOpen || spectatorIsFullscreen}
                onClick={() => void toggleExternalFullscreen(true)}
              >
                <Maximize2 size={15} />
                <span>Fullscreen Mode</span>
              </button>

              <button
                className="sc-btn"
                disabled={!isExternalDisplayOpen}
                onClick={() => void toggleExternalFullscreen(false)}
              >
                <Minimize2 size={15} />
                <span>Exit Fullscreen</span>
              </button>
            </div>

            <label className="sc-toggle-row">
              <input
                type="checkbox"
                checked={spectatorSettings.autoPositionSecondMonitor}
                onChange={e => updateSpectatorSettings({ autoPositionSecondMonitor: e.target.checked })}
              />
              <span>Auto-Position on External Monitor 2 (VGA) when supported</span>
            </label>

            <div className="sc-meta-strip">
              <span>
                {typeof window !== 'undefined' && 'vinewoodElectron' in window
                  ? 'Desktop Dual-Monitor Mode: Use Windows "Extend these displays" (Win + P). Clicking Open Live Display sends ONLY the VINEWOOD F1 — LIVE RACE BROADCAST window directly onto Monitor 2 in borderless fullscreen — Monitor 1 stays strictly operator-only.'
                  : 'Browser Mode Tip: Drag the broadcast window onto Monitor 2 (VGA) or use the Desktop App (Vinewood F1 Race.exe) to auto-launch fullscreen on Monitor 2 without dragging.'}
              </span>
            </div>
          </div>

          {/* Live Display Preview */}
          <div className="sc-card">
            <div className="sc-card-title">
              <span className="sc-card-title-left">
                <Eye size={15} /> LIVE DISPLAY PREVIEW (16:9 OPERATOR PREVIEW)
              </span>
              <span style={{ fontSize: 11, color: '#94A3B8' }}>
                Shared Race Engine • Zero Camera Duplication
              </span>
            </div>

            <div className="sc-preview-frame">
              <ExternalDisplayView snapshot={previewSnapshot} isPreview />
            </div>
          </div>

          {/* Recorded Fixed-Camera Clips & Replay Controls */}
          <div className="sc-card">
            <div className="sc-card-title">
              <span className="sc-card-title-left">
                <Film size={15} /> SINGLE FIXED-CAMERA REPLAY SYSTEM
              </span>
              <button
                className="sc-btn"
                style={{ padding: '4px 10px', fontSize: 11 }}
                onClick={() => void refreshReplays()}
              >
                <RefreshCw size={12} />
                <span>Refresh ({replayClips.length})</span>
              </button>
            </div>

            <div className="sc-btn-grid">
              <button
                className="sc-btn green"
                onClick={() => void handleManualReplay()}
              >
                <Play size={14} />
                <span>Trigger Replay Now</span>
              </button>

              <button
                className="sc-btn amber"
                onClick={() => void handleReplayTest()}
              >
                <Film size={14} />
                <span>Replay Test</span>
              </button>

              <button
                className="sc-btn"
                disabled={!activeReplay}
                onClick={stopActiveReplay}
              >
                <Square size={13} />
                <span>Return to Leaderboard</span>
              </button>

              <button
                className={`sc-btn ${spectatorSettings.autoReplayEnabled ? 'primary' : ''}`}
                onClick={() =>
                  updateSpectatorSettings({ autoReplayEnabled: !spectatorSettings.autoReplayEnabled })
                }
              >
                <span>
                  {spectatorSettings.autoReplayEnabled
                    ? 'Disable Automatic Replay'
                    : 'Enable Automatic Replay'}
                </span>
              </button>
            </div>

            <div className="sc-form-row">
              <div className="sc-field">
                <label>Replay Duration (Seconds)</label>
                <input
                  type="number"
                  min={3}
                  max={12}
                  step={1}
                  value={spectatorSettings.replayDurationSec}
                  onChange={e =>
                    updateSpectatorSettings({
                      replayDurationSec: Math.max(3, Math.min(12, Number(e.target.value) || 6)),
                    })
                  }
                />
              </div>

              <div className="sc-field">
                <label>Replay Frequency (Min Interval Sec)</label>
                <input
                  type="number"
                  min={10}
                  max={180}
                  step={5}
                  value={spectatorSettings.replayFrequencySec}
                  onChange={e =>
                    updateSpectatorSettings({
                      replayFrequencySec: Math.max(10, Math.min(180, Number(e.target.value) || 25)),
                    })
                  }
                />
              </div>
            </div>

            {replayNotice && <div className="sc-feedback-banner">{replayNotice}</div>}

            <div className="sc-clips-list">
              {replayClips.length > 0 ? (
                replayClips.map(clip => (
                  <div key={clip.id} className="sc-clip-item">
                    <div style={{ minWidth: 0 }}>
                      <div style={{ fontSize: 12, fontWeight: 700 }}>
                        {clip.reason} ({clip.durationSec}s @ {clip.fps} FPS)
                      </div>
                      <div style={{ fontSize: 11, color: '#94A3B8' }}>
                        {clip.eventType} •{' '}
                        {clip.participants.length > 0
                          ? clip.participants.map(p => p.driverName).join(', ')
                          : 'Trackside'}
                      </div>
                    </div>
                    <button
                      className="sc-btn"
                      style={{ padding: '6px 10px', fontSize: 11 }}
                      onClick={() => void handleManualReplay(clip.id)}
                    >
                      <Play size={12} />
                      <span>Play</span>
                    </button>
                  </div>
                ))
              ) : (
                <div style={{ fontSize: 12, color: '#94A3B8', padding: '10px 4px' }}>
                  Camera status: <b>{systemStatus.camera}</b>. Multi-car crossings or close battles during a live race automatically record fixed-camera replay clips here.
                </div>
              )}
            </div>
          </div>
        </div>

        {/* RIGHT COLUMN: F1 Start Lights + Theme + Broadcast Elements Visibility */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          {/* F1 Start Lights Sequence Config & Non-Destructive Preview */}
          <div className="sc-card">
            <div className="sc-card-title">
              <span className="sc-card-title-left">
                <Sparkles size={15} color="#E10600" /> F1 START LIGHTS SEQUENCE
              </span>
              <span style={{ fontSize: 11, color: startLights.active ? '#FBBF24' : '#94A3B8' }}>
                {startLights.active ? `${startLights.phase} (${startLights.litCount}/5)` : 'IDLE'}
              </span>
            </div>

            <div className="sc-btn-grid">
              <button
                className="sc-btn amber"
                disabled={startLights.active && !startLights.isPreview}
                onClick={triggerStartLightsPreview}
              >
                <Play size={14} />
                <span>Start Lights Preview</span>
              </button>

              <button
                className="sc-btn"
                disabled={!startLights.isPreview}
                onClick={stopStartLightsPreview}
              >
                <Square size={13} />
                <span>Stop Preview</span>
              </button>
            </div>

            <div className="sc-form-row">
              <div className="sc-field">
                <label>Red Light Step (ms)</label>
                <input
                  type="number"
                  min={400}
                  max={2000}
                  step={100}
                  value={spectatorSettings.lightStepMs}
                  onChange={e =>
                    updateSpectatorSettings({
                      lightStepMs: Math.max(400, Math.min(2000, Number(e.target.value) || 900)),
                    })
                  }
                />
              </div>

              <div className="sc-field">
                <label>Random Hold Min (ms)</label>
                <input
                  type="number"
                  min={400}
                  max={3000}
                  step={100}
                  value={spectatorSettings.holdMinMs}
                  onChange={e =>
                    updateSpectatorSettings({
                      holdMinMs: Math.max(400, Math.min(3000, Number(e.target.value) || 900)),
                    })
                  }
                />
              </div>
            </div>

            <div className="sc-field">
              <label>Random Hold Max (ms)</label>
              <input
                type="number"
                min={500}
                max={4000}
                step={100}
                value={spectatorSettings.holdMaxMs}
                onChange={e =>
                  updateSpectatorSettings({
                    holdMaxMs: Math.max(500, Math.min(4000, Number(e.target.value) || 2200)),
                  })
                }
              />
            </div>

            <div className="sc-meta-strip">
              <span>Preview verifies animations on Monitor 2 without starting the race or official timer. Official timing starts strictly at Lights Out.</span>
            </div>
          </div>

          {/* Theme & Visibility Toggles */}
          <div className="sc-card">
            <div className="sc-card-title">
              <span className="sc-card-title-left">
                <Sliders size={15} /> DISPLAY THEME & LAYER VISIBILITY
              </span>
            </div>

            <div className="sc-field">
              <label>Display Theme</label>
              <select
                value={spectatorSettings.theme}
                onChange={e =>
                  updateSpectatorSettings({ theme: e.target.value as SpectatorTheme })
                }
              >
                <option value="f1-dark">F1 Broadcast Dark (Crimson & Navy)</option>
                <option value="vinewood-carbon">Vinewood Carbon Neon (Deep Teal & Carbon)</option>
                <option value="high-contrast">Daylight High Contrast (Pure Black VGA Crisp)</option>
              </select>
            </div>

            <div className="sc-toggles-grid">
              <label className="sc-toggle-row">
                <input
                  type="checkbox"
                  checked={spectatorSettings.showLeaderboard}
                  onChange={e => updateSpectatorSettings({ showLeaderboard: e.target.checked })}
                />
                <span>Show Leaderboard</span>
              </label>

              <label className="sc-toggle-row">
                <input
                  type="checkbox"
                  checked={spectatorSettings.showDriverNames}
                  onChange={e => updateSpectatorSettings({ showDriverNames: e.target.checked })}
                />
                <span>Show Driver Names</span>
              </label>

              <label className="sc-toggle-row">
                <input
                  type="checkbox"
                  checked={spectatorSettings.showLapTimings}
                  onChange={e => updateSpectatorSettings({ showLapTimings: e.target.checked })}
                />
                <span>Show Lap Timings</span>
              </label>

              <label className="sc-toggle-row">
                <input
                  type="checkbox"
                  checked={spectatorSettings.showRaceInfo}
                  onChange={e => updateSpectatorSettings({ showRaceInfo: e.target.checked })}
                />
                <span>Show Race Information</span>
              </label>

              <label className="sc-toggle-row">
                <input
                  type="checkbox"
                  checked={spectatorSettings.showRaceTimer}
                  onChange={e => updateSpectatorSettings({ showRaceTimer: e.target.checked })}
                />
                <span>Show Race Timer</span>
              </label>

              <label className="sc-toggle-row">
                <input
                  type="checkbox"
                  checked={spectatorSettings.showStartLights}
                  onChange={e => updateSpectatorSettings({ showStartLights: e.target.checked })}
                />
                <span>Show Start Lights</span>
              </label>

              <label className="sc-toggle-row" style={{ gridColumn: '1 / -1' }}>
                <input
                  type="checkbox"
                  checked={spectatorSettings.showReplayOverlay}
                  onChange={e => updateSpectatorSettings({ showReplayOverlay: e.target.checked })}
                />
                <span>Show Replay Videos / Broadcast Overlay</span>
              </label>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
