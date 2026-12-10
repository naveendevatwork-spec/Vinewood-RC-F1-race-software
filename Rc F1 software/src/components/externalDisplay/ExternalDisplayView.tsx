import React, { useEffect, useState } from 'react';
import { Trophy, Zap, Film, Flag, Award, Tv } from 'lucide-react';
import type { BroadcastSnapshot } from '../../types';
import vinewoodF1Logo from '../../assets/vinewood_f1_logo.png';
import { formatRaceTime, formatLapTime } from '../../utils/timeUtils';
import { resolveVehicleColorHex, resolveVehicleColorKey } from '../../utils/storage';
import { getReplayStreamUrl } from '../../services/mlService';
import './ExternalDisplayView.css';

interface ExternalDisplayViewProps {
  snapshot: BroadcastSnapshot;
  isStandalone?: boolean;
  isPreview?: boolean;
}

export const ExternalDisplayView: React.FC<ExternalDisplayViewProps> = ({
  snapshot,
  isStandalone = false,
  isPreview = false,
}) => {
  const {
    raceSession,
    standings,
    lapEvents,
    startLights,
    spectatorSettings,
    activeReplay,
    recentLeaderChangeMs,
    recentFastestLapMs,
    recentLapCrossing,
  } = snapshot;

  const [nowMs, setNowMs] = useState<number>(() => snapshot.emittedAtMs || Date.now());

  useEffect(() => {
    const t = window.setInterval(() => {
      setNowMs(Date.now());
    }, 250);
    return () => clearInterval(t);
  }, []);

  const raceState = raceSession?.state || 'READY';
  const showStartLightsScreen =
    spectatorSettings.showStartLights &&
    (startLights.active ||
      raceState === 'STARTING' ||
      raceState === 'LIGHTS_ON' ||
      raceState === 'LIGHTS_OUT');

  const showReplayScreen =
    !showStartLightsScreen &&
    raceState !== 'FINISHED' &&
    spectatorSettings.showReplayOverlay &&
    !!activeReplay;

  const isFinished = raceState === 'FINISHED';
  const leader = standings.length > 0 ? standings[0] : null;
  const hasLeaderWithLaps = !!leader && leader.currentLap > 0;

  // Overall fastest lap holder from authoritative lapEvents
  let fastestEvent = null as (typeof lapEvents)[number] | null;
  lapEvents.forEach(ev => {
    if (!fastestEvent || ev.lapTimeSeconds < fastestEvent.lapTimeSeconds) {
      fastestEvent = ev;
    }
  });

  const isLeaderChangeFresh =
    recentLeaderChangeMs !== null && (nowMs - recentLeaderChangeMs) < 4500;
  const isFastestFresh =
    recentFastestLapMs !== null && (nowMs - recentFastestLapMs) < 4500;
  const isLapToastFresh =
    recentLapCrossing !== null && (nowMs - recentLapCrossing.epochMs) < 3500;

  const statusTagInfo = (() => {
    switch (raceState) {
      case 'RACING':
        return { label: 'LIVE RACE', cls: 'live' };
      case 'LIGHTS_OUT':
        return { label: 'LIGHTS OUT', cls: 'live' };
      case 'STARTING':
      case 'LIGHTS_ON':
        return { label: 'GRID PROCEDURE', cls: 'lights' };
      case 'PAUSED':
        return { label: 'RACE PAUSED', cls: 'paused' };
      case 'FINISHED':
        return { label: 'RACE FINISHED', cls: 'finished' };
      default:
        return { label: 'READY ON GRID', cls: 'ready' };
    }
  })();

  const displayThemeClass =
    spectatorSettings.theme === 'vinewood-carbon'
      ? 'theme-vinewood-carbon'
      : spectatorSettings.theme === 'high-contrast'
        ? 'theme-high-contrast'
        : 'theme-f1-dark';

  return (
    <div
      className={`vf1-broadcast-root ${displayThemeClass} ${isStandalone ? 'is-standalone' : ''} ${isPreview ? 'is-preview' : ''}`}
    >
      {/* Top Broadcast Header */}
      <header className="vf1-header">
        <div className="vf1-brand-group">
          <div className="vf1-brand-badge" style={{ background: 'linear-gradient(135deg, #280408 0%, #12060A 100%)', border: '1px solid rgba(240,0,0,0.65)', padding: isPreview ? '3px 8px' : '5px 12px' }}>
            <img
              src={vinewoodF1Logo}
              alt="VINEWOOD F1 RACE"
              style={{ height: isPreview ? 18 : 34, width: 'auto', objectFit: 'contain', display: 'block' }}
            />
          </div>

          {spectatorSettings.showRaceInfo && (
            <div className="vf1-race-meta">
              <div className="vf1-race-title">
                {raceSession?.raceName || 'VINEWOOD F1 GRAND PRIX'}
              </div>
              <div className="vf1-race-sub">
                LIVE RACE BROADCAST • RACE #{raceSession?.raceNumber || '01'}
              </div>
            </div>
          )}
        </div>

        <div className="vf1-center-clock">
          <div className={`vf1-status-tag ${statusTagInfo.cls}`}>
            <span>{statusTagInfo.label}</span>
          </div>
          {spectatorSettings.showRaceTimer && (
            <div className="vf1-timer-value tabular-nums">
              {formatRaceTime(raceSession?.elapsedTimeMs || 0)}
            </div>
          )}
        </div>

        <div className="vf1-header-right">
          {spectatorSettings.showRaceInfo && (
            <div className="vf1-laps-chip">
              <span>TARGET LAPS</span>
              <span className="tabular-nums">{raceSession?.lapsTarget || 10}</span>
            </div>
          )}
        </div>
      </header>

      {/* Highlights / Notifications Strip */}
      {spectatorSettings.showRaceInfo && !showStartLightsScreen && !showReplayScreen && !isFinished && (
        <div className="vf1-alerts-strip">
          {hasLeaderWithLaps && leader && (
            <div className={`vf1-alert-card leader ${isLeaderChangeFresh ? 'leader-changed' : ''}`}>
              <Trophy size={isPreview ? 13 : 18} color="#FBBF24" />
              <span>
                {isLeaderChangeFresh ? 'NEW RACE LEADER: ' : 'LEADER: '}
                {spectatorSettings.showDriverNames ? leader.driverName.toUpperCase() : resolveVehicleColorKey(leader.vehicleColor)}
              </span>
              <span style={{ color: '#94A3B8', marginLeft: 'auto' }}>
                {leader.currentLap}/{raceSession?.lapsTarget || 10} LAPS
              </span>
            </div>
          )}

          {fastestEvent && spectatorSettings.showLapTimings && (
            <div className="vf1-alert-card fastest">
              <Zap size={isPreview ? 13 : 17} color="#C084FC" />
              <span>
                {isFastestFresh ? 'NEW FASTEST LAP: ' : 'FASTEST LAP: '}
                {spectatorSettings.showDriverNames ? fastestEvent.driverName.toUpperCase() : ''} ({formatLapTime(fastestEvent.lapTimeSeconds)})
              </span>
            </div>
          )}

          {isLapToastFresh && recentLapCrossing && spectatorSettings.showLapTimings && (
            <div className="vf1-alert-card lap-toast">
              <Flag size={isPreview ? 13 : 16} color="#34D399" />
              <span>
                LAP {recentLapCrossing.lapNumber}: {spectatorSettings.showDriverNames ? recentLapCrossing.driverName.toUpperCase() : resolveVehicleColorKey(recentLapCrossing.vehicleColor)} • {formatLapTime(recentLapCrossing.lapTimeSeconds)}
              </span>
            </div>
          )}
        </div>
      )}

      {/* Main Content Area */}
      <main className="vf1-stage">
        {/* RACE FINISHED WINNER & FINAL CLASSIFICATION BANNER */}
        {isFinished && (
          <div className="vf1-finished-banner">
            <div className="vf1-winner-card">
              <Trophy size={isPreview ? 24 : 44} color="#FBBF24" />
              <div>
                <div className="vf1-winner-title">CHECKERED FLAG • RACE WINNER</div>
                <div className="vf1-winner-name">
                  {(leader?.driverName || raceSession?.winnerDriverName || 'RACE COMPLETE').toUpperCase()}
                </div>
                {leader && (
                  <div className="vf1-team-sub" style={{ color: '#E2E8F0' }}>
                    {resolveVehicleColorKey(leader.vehicleColor)} CAR • {leader.currentLap} LAPS COMPLETED
                  </div>
                )}
              </div>
            </div>

            <div className="vf1-fastest-card">
              <div className="vf1-winner-title" style={{ color: '#D8B4FE', display: 'flex', alignItems: 'center', gap: 6 }}>
                <Award size={isPreview ? 14 : 18} />
                <span>FASTEST LAP AWARD</span>
              </div>
              <div className="vf1-winner-name" style={{ fontSize: isPreview ? '16px' : '28px', color: '#F3E8FF' }}>
                {fastestEvent ? formatLapTime(fastestEvent.lapTimeSeconds) : formatLapTime(raceSession?.bestLapOverallSeconds ?? null)}
              </div>
              <div className="vf1-team-sub">
                {fastestEvent ? `${fastestEvent.driverName.toUpperCase()} (LAP ${fastestEvent.lapNumber})` : 'OFFICIAL TIMING'}
              </div>
            </div>
          </div>
        )}

        {/* LIVE / FINAL LEADERBOARD */}
        {spectatorSettings.showLeaderboard ? (
          <div className="vf1-board-shell">
            <div className="vf1-board-head">
              <div>POS</div>
              <div>{spectatorSettings.showDriverNames ? 'DRIVER / TEAM' : 'CAR ENTRY'}</div>
              <div style={{ textAlign: 'center' }}>LAPS</div>
              <div style={{ textAlign: 'right' }}>{spectatorSettings.showLapTimings ? 'LAST LAP' : ''}</div>
              <div style={{ textAlign: 'right' }}>{spectatorSettings.showLapTimings ? 'BEST LAP' : ''}</div>
              <div style={{ textAlign: 'right' }}>GAP</div>
              <div style={{ textAlign: 'right' }}>STATUS</div>
            </div>

            <div className="vf1-board-body">
              {standings.length > 0 ? (
                standings.map(row => {
                  const colorHex = resolveVehicleColorHex(row.vehicleColor);
                  const colorKey = resolveVehicleColorKey(row.vehicleColor);
                  const isRowLeader = row.position === 1 && row.currentLap > 0;
                  const isRowFastest =
                    fastestEvent !== null &&
                    row.bestLapTimeSeconds !== null &&
                    Math.abs(row.bestLapTimeSeconds - fastestEvent.lapTimeSeconds) < 0.005;
                  const isRecentlyCrossed =
                    isLapToastFresh && recentLapCrossing?.driverId === row.driverId;

                  const rowStatus = isFinished
                    ? 'FINISHED'
                    : row.currentLap >= (raceSession?.lapsTarget || 10)
                      ? 'CHECKERED'
                      : raceState === 'RACING' || raceState === 'LIGHTS_OUT'
                        ? 'ON TRACK'
                        : raceState === 'PAUSED'
                          ? 'PAUSED'
                          : 'GRID';

                  return (
                    <div
                      key={row.driverId}
                      className={`vf1-row ${isRowLeader ? 'is-leader' : ''} ${isRecentlyCrossed ? 'is-lap-flash' : ''}`}
                    >
                      <div>
                        <span className={`vf1-pos-pill p${row.position}`}>{row.position}</span>
                      </div>

                      <div className="vf1-driver-cell">
                        <span className="vf1-color-bar" style={{ backgroundColor: colorHex }} />
                        <div style={{ minWidth: 0 }}>
                          <div className="vf1-driver-name">
                            {spectatorSettings.showDriverNames
                              ? row.driverName.toUpperCase()
                              : `${colorKey} CAR`}
                          </div>
                          <div className="vf1-team-sub">
                            <span>{colorKey} CAR</span>
                            {row.vehicleNumber ? <span>• #{row.vehicleNumber}</span> : null}
                            {row.teamName ? <span>• {row.teamName.toUpperCase()}</span> : null}
                          </div>
                        </div>
                      </div>

                      <div className="vf1-laps-cell tabular-nums">
                        {row.currentLap}
                        <span> / {raceSession?.lapsTarget || 10}</span>
                      </div>

                      <div className="vf1-time-cell tabular-nums">
                        {spectatorSettings.showLapTimings ? formatLapTime(row.lastLapTimeSeconds) : '—'}
                      </div>

                      <div className={`vf1-time-cell tabular-nums ${isRowFastest ? 'fastest-overall' : ''}`}>
                        {spectatorSettings.showLapTimings ? formatLapTime(row.bestLapTimeSeconds) : '—'}
                      </div>

                      <div className="vf1-gap-cell tabular-nums">{row.gapText}</div>

                      <div
                        className="vf1-row-status"
                        style={{
                          color:
                            rowStatus === 'CHECKERED' || rowStatus === 'FINISHED'
                              ? '#FBBF24'
                              : rowStatus === 'ON TRACK'
                                ? '#34D399'
                                : '#94A3B8',
                        }}
                      >
                        {rowStatus}
                      </div>
                    </div>
                  );
                })
              ) : (
                <div style={{ textAlign: 'center', padding: '48px 16px', color: '#94A3B8' }}>
                  <Tv size={36} style={{ marginBottom: 12, opacity: 0.6 }} />
                  <h3>NO PARTICIPANTS IN ACTIVE SESSION</h3>
                </div>
              )}
            </div>
          </div>
        ) : (
          <div
            style={{
              flex: 1,
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
              color: '#94A3B8',
              gap: 10,
            }}
          >
            <Tv size={42} />
            <div style={{ fontSize: 18, fontWeight: 800, letterSpacing: '0.12em' }}>
              VINEWOOD F1 BROADCAST STANDBY
            </div>
          </div>
        )}

        {/* F1 5-LIGHT RACE START OVERLAY */}
        {showStartLightsScreen && (
          <div className="vf1-startlights-stage">
            {startLights.isPreview && (
              <div className="vf1-preview-pill">START LIGHTS PREVIEW • NO RACE TIMING AFFECTED</div>
            )}

            <div className={`vf1-start-kicker ${startLights.goVisible || raceState === 'LIGHTS_OUT' ? 'go' : ''}`}>
              {startLights.goVisible || raceState === 'LIGHTS_OUT'
                ? 'LIGHTS OUT — RACE START'
                : startLights.phase === 'HOLDING' || raceState === 'LIGHTS_ON'
                  ? 'ALL FIVE LIGHTS — STAND BY'
                  : startLights.litCount > 0
                    ? 'FORMATION COMPLETE — IGNITION'
                    : 'PREPARING FOR START'}
            </div>

            <div className="vf1-gantry-box">
              {[1, 2, 3, 4, 5].map(podIndex => {
                const isGo = startLights.goVisible || raceState === 'LIGHTS_OUT';
                const isRedLit = !isGo && startLights.litCount >= podIndex;
                return (
                  <div key={podIndex} className="vf1-light-pod">
                    <div className="vf1-bulb dim" />
                    <div
                      className={`vf1-bulb ${isGo ? 'lit-green' : isRedLit ? 'lit-red' : ''}`}
                    />
                  </div>
                );
              })}
            </div>

            {(startLights.goVisible || raceState === 'LIGHTS_OUT') ? (
              <div className="vf1-go-banner">GO! GO! GO!</div>
            ) : (
              <div className="vf1-start-sub">
                VINEWOOD F1 • {raceSession?.raceName || 'GRAND PRIX'} • LIGHTS {startLights.litCount}/5
              </div>
            )}
          </div>
        )}

        {/* SINGLE FIXED-CAMERA AUTOMATIC REPLAY BROADCAST OVERLAY */}
        {showReplayScreen && activeReplay && (
          <div className="vf1-replay-stage">
            <div className="vf1-replay-topbar">
              <div className="vf1-replay-pill">
                <Film size={isPreview ? 14 : 22} />
                <span>VINEWOOD F1 REPLAY</span>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 12, fontSize: isPreview ? 10 : 13, fontWeight: 800 }}>
                {activeReplay.isTest && (
                  <span style={{ padding: '4px 10px', borderRadius: 6, background: '#1D4ED8' }}>
                    REPLAY TEST
                  </span>
                )}
                <span style={{ opacity: 0.9 }}>{activeReplay.clip.reason.toUpperCase()}</span>
                <span style={{ color: '#94A3B8' }}>• FIXED TRACKSIDE CAMERA</span>
              </div>
            </div>

            <div className="vf1-replay-viewport">
              <img
                src={getReplayStreamUrl(activeReplay.clip.id, activeReplay.durationSec, activeReplay.nonce)}
                alt="Fixed Camera Race Replay"
                className="vf1-replay-img"
              />

              {/* Optional Mini Live Standings Overlay during Replay */}
              {spectatorSettings.showLeaderboard && standings.length > 0 && !isPreview && (
                <div className="vf1-replay-mini-board">
                  <div className="vf1-replay-mini-title">LIVE TIMING CONTINUES</div>
                  {standings.slice(0, 5).map(row => (
                    <div key={row.driverId} className="vf1-replay-mini-row">
                      <span style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                        <span style={{ color: '#F59E0B', width: 16 }}>P{row.position}</span>
                        <span
                          style={{
                            width: 8,
                            height: 8,
                            borderRadius: 2,
                            background: resolveVehicleColorHex(row.vehicleColor),
                            display: 'inline-block',
                          }}
                        />
                        <span>{spectatorSettings.showDriverNames ? row.driverName.toUpperCase() : resolveVehicleColorKey(row.vehicleColor)}</span>
                      </span>
                      <span style={{ color: '#94A3B8', fontFamily: 'var(--font-mono)', fontSize: 12 }}>
                        L{row.currentLap}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="vf1-replay-footer">
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, fontSize: isPreview ? 10 : 13, fontWeight: 700 }}>
                <span style={{ color: '#E10600' }}>INVOLVED:</span>
                <span>
                  {activeReplay.clip.participants.length > 0
                    ? activeReplay.clip.participants
                        .map(p => `${p.driverName.toUpperCase()} (${p.color})`)
                        .join('  •  ')
                    : 'TRACK ACTION'}
                </span>
              </div>
              <div style={{ fontSize: isPreview ? 10 : 12, color: '#94A3B8', fontFamily: 'var(--font-mono)' }}>
                CLIP {activeReplay.clip.durationSec}s @ {activeReplay.clip.fps} FPS
              </div>
            </div>
          </div>
        )}
      </main>
    </div>
  );
};
