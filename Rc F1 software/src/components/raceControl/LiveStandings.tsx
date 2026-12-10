import React from 'react';
import { Trophy, AlertCircle } from 'lucide-react';
import { useRace } from '../../context/RaceContext';
import { resolveVehicleColorKey } from '../../utils/storage';
import './LiveStandings.css';

const CARD_THEME_MAP: Record<string, { bg: string; isLight: boolean; border: string }> = {
  RED: {
    bg: 'linear-gradient(90deg, #E20000 0%, #820000 100%)',
    isLight: false,
    border: 'rgba(255, 130, 130, 0.32)',
  },
  BLUE: {
    bg: 'linear-gradient(90deg, #2589FF 0%, #0C48AE 100%)',
    isLight: false,
    border: 'rgba(130, 190, 255, 0.35)',
  },
  CYAN: {
    bg: 'linear-gradient(90deg, #00F2FF 0%, #00A5C8 100%)',
    isLight: true,
    border: 'rgba(165, 248, 255, 0.45)',
  },
  BLACK: {
    bg: 'linear-gradient(90deg, #282D38 0%, #0E1118 100%)',
    isLight: false,
    border: 'rgba(255, 255, 255, 0.16)',
  },
  WHITE: {
    bg: 'linear-gradient(90deg, #FFFFFF 0%, #CBD5E1 100%)',
    isLight: true,
    border: 'rgba(255, 255, 255, 0.75)',
  },
};

export const LiveStandings: React.FC = () => {
  const { standings, participants, raceSession, setIsNewRaceModalOpen } = useRace();

  const isRaceActive = !!raceSession && raceSession.state !== 'NO_ACTIVE_RACE';
  const activeParticipantsList = isRaceActive && raceSession?.participants?.length > 0
    ? raceSession.participants
    : participants;

  const displayRows = activeParticipantsList
    .map((p, idx) => {
      const nameUpper = p.driverName.toUpperCase();
      const colorKey = resolveVehicleColorKey(p.vehicleColor);
      const cardTheme = CARD_THEME_MAP[colorKey] || CARD_THEME_MAP.BLACK;

      const standingInfo = standings.find(
        s => s.driverId === p.id || s.driverName.toUpperCase() === nameUpper
      );
      const position = standingInfo ? standingInfo.position : idx + 1;
      const currentLap = standingInfo ? standingInfo.currentLap : 0;

      return {
        id: p.id,
        position,
        driverName: nameUpper,
        colorKey,
        bgFill: cardTheme.bg,
        borderColor: cardTheme.border,
        textColor: cardTheme.isLight ? '#070B12' : '#FFFFFF',
        subTextColor: cardTheme.isLight ? 'rgba(7, 11, 18, 0.8)' : 'rgba(255, 255, 255, 0.85)',
        currentLap,
        lapsTarget: raceSession?.lapsTarget || 10,
      };
    })
    .sort((a, b) => a.position - b.position);

  return (
    <div className="standings-panel-container">
      {/* Top Status Strip with Glowing Red Dot & Angled Crimson Line */}
      <div className="standings-header-bar">
        <div className="live-standings-badge">
          <span className="live-red-dot" />
          <span className="panel-title-label">LIVE STANDINGS</span>
        </div>
        <div className="header-accent-line" />
      </div>

      {/* Motorsport Hero Header Banner */}
      <div className="f1-standings-banner">
        {/* Subtle Checkered Wave & Red Speed Swoosh SVG Background */}
        <svg
          className="banner-bg-graphics"
          viewBox="0 0 360 110"
          preserveAspectRatio="none"
          aria-hidden="true"
        >
          <defs>
            <linearGradient id="vf1RedSwoosh" x1="0%" y1="100%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#F00000" stopOpacity="0" />
              <stop offset="55%" stopColor="#F00000" stopOpacity="0.85" />
              <stop offset="100%" stopColor="#FF3B30" stopOpacity="1" />
            </linearGradient>
            <linearGradient id="vf1CheckFade" x1="0%" y1="50%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0" />
              <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0.11" />
            </linearGradient>
          </defs>
          <g fill="url(#vf1CheckFade)" transform="skewX(-18)">
            <rect x="248" y="8" width="16" height="12" />
            <rect x="280" y="8" width="16" height="12" />
            <rect x="312" y="8" width="16" height="12" />
            <rect x="264" y="20" width="16" height="12" />
            <rect x="296" y="20" width="16" height="12" />
            <rect x="328" y="20" width="16" height="12" />
            <rect x="248" y="32" width="16" height="12" />
            <rect x="280" y="32" width="16" height="12" />
            <rect x="312" y="32" width="16" height="12" />
          </g>
          <path
            d="M235 108 Q305 105 358 66"
            fill="none"
            stroke="url(#vf1RedSwoosh)"
            strokeWidth="3"
          />
          <path
            d="M275 109 Q325 107 360 85"
            fill="none"
            stroke="#F00000"
            strokeOpacity="0.55"
            strokeWidth="1.5"
          />
        </svg>

        <div className="f1-banner-main-row">
          {/* 6-Square Racing Checkered Emblem */}
          <svg className="f1-checkered-emblem" viewBox="0 0 54 32" aria-hidden="true">
            <g transform="skewX(-16)">
              <rect x="8" y="3" width="12" height="11" rx="1" fill="#F00000" />
              <rect x="22" y="3" width="12" height="11" rx="1" fill="#181D27" />
              <rect x="36" y="3" width="12" height="11" rx="1" fill="#FFFFFF" />
              <rect x="8" y="16" width="12" height="11" rx="1" fill="#F00000" />
              <rect x="22" y="16" width="12" height="11" rx="1" fill="#FFFFFF" />
              <rect x="36" y="16" width="12" height="11" rx="1" fill="#181D27" />
            </g>
          </svg>

          <span className="banner-slash" aria-hidden="true" />

          <h2 className="banner-title">
            <span className="title-white">DRIVER</span>{' '}
            <span className="title-red">STANDINGS</span>
          </h2>
        </div>

        <div className="f1-banner-sub-row">
          <span className="sub-hairline left" />
          <span className="banner-subtitle">
            {isRaceActive ? 'LIVE LAP COUNT & CAR COLOR' : 'READY FOR RACE START'}
          </span>
          <span className="sub-hairline right" />
        </div>
      </div>

      {/* Driver Leaderboard Cards */}
      <div className="standings-list">
        {displayRows.length > 0 ? (
          displayRows.map((row) => (
            <div
              key={row.id || `${row.position}-${row.driverName}`}
              className="standings-team-row"
              style={{
                background: row.bgFill,
                borderColor: row.borderColor,
                color: row.textColor,
              }}
            >
              {/* Left Section: Bright Red Angled Position Block */}
              <div className="rank-badge-red">
                <span>{row.position}</span>
              </div>

              {/* Middle Section: Driver Name & Car Color */}
              <div className="driver-name-wrapper">
                <div className="driver-name-text" style={{ color: row.textColor }}>
                  {row.driverName}
                </div>
                <div className="driver-color-subtitle" style={{ color: row.subTextColor }}>
                  {row.colorKey} CAR
                </div>
              </div>

              {/* Right Section: Rounded Red Lap Counter Badge */}
              <div className="points-pill-red tabular-nums">
                L{row.currentLap}/{row.lapsTarget}
              </div>
            </div>
          ))
        ) : (
          <div className="standings-idle-overlay">
            <Trophy size={32} className="empty-trophy" />
            <h4>NO PARTICIPANTS CONFIGURED</h4>
            <p>Add participants to view live F1 leaderboard standings.</p>
            <button
              className="setup-race-btn"
              onClick={() => setIsNewRaceModalOpen(true)}
            >
              <AlertCircle size={14} />
              <span>SETUP NEW RACE</span>
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
