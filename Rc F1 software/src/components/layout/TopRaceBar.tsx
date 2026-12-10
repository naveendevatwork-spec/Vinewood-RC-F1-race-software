import React from 'react';
import { Flag, Plus, Minus, Square, X } from 'lucide-react';
import { useRace } from '../../context/RaceContext';
import { formatRaceTime } from '../../utils/timeUtils';
import './TopRaceBar.css';

export const TopRaceBar: React.FC = () => {
  const { 
    raceSession, 
    endRace, 
    setIsNewRaceModalOpen 
  } = useRace();

  const isRacing = raceSession?.state === 'RACING' || raceSession?.state === 'LIGHTS_OUT';
  const isStarting = raceSession?.state === 'STARTING' || raceSession?.state === 'LIGHTS_ON';
  const isPaused = raceSession?.state === 'PAUSED';
  const hasActiveRace = !!raceSession && raceSession.state !== 'NO_ACTIVE_RACE';

  return (
    <header className="top-race-bar">
      {/* Card 1: Race Name */}
      <div className="top-card card-race-name">
        <span className="top-card-label">RACE NAME</span>
        <div className="race-name-value-wrapper">
          <span className="top-card-value">{raceSession?.raceName || 'SPRING CUP 2025'}</span>
          <div className="red-accent-underline" />
        </div>
      </div>

      {/* Card 2: Race Number */}
      <div className="top-card card-race-num">
        <span className="top-card-label">RACE</span>
        <span className="top-card-value">{raceSession?.raceNumber || '01'}</span>
      </div>

      {/* Card 3: Race Timer & Status */}
      <div className="top-card-timer">
        <div className="timer-status-header">
          {(raceSession?.state === 'RACING' || raceSession?.state === 'LIGHTS_OUT') && (
            <span className="status-pill status-pill-green">
              <span className="status-dot dot-green" /> {raceSession.state === 'LIGHTS_OUT' ? 'GO!' : 'RACING'}
            </span>
          )}
          {raceSession?.state === 'PAUSED' && (
            <span className="status-pill status-pill-amber">
              <span className="status-dot dot-amber" /> PAUSED
            </span>
          )}
          {(raceSession?.state === 'STARTING' || raceSession?.state === 'LIGHTS_ON') && (
            <span className="status-pill status-pill-red">
              <span className="status-dot dot-red" /> {raceSession.state === 'LIGHTS_ON' ? '5 LIGHTS ON' : 'STARTING'}
            </span>
          )}
          {raceSession?.state === 'READY' && (
            <span className="status-pill status-pill-amber">READY</span>
          )}
          {raceSession?.state === 'FINISHED' && (
            <span className="status-pill status-pill-red">FINISHED</span>
          )}
          {(!raceSession || raceSession.state === 'NO_ACTIVE_RACE') && (
            <span className="status-pill status-pill-gray">
              <span className="status-dot dot-gray" /> NO ACTIVE RACE
            </span>
          )}
        </div>

        <div className="timer-digits tabular-nums">
          {formatRaceTime(raceSession?.elapsedTimeMs || 0)}
        </div>
        <span className="timer-caption">RACE TIME</span>
      </div>

      {/* Card 4: Laps Target */}
      <div className="top-card card-target-laps">
        <span className="top-card-label">LAPS TARGET</span>
        <span className="top-card-value">{raceSession?.lapsTarget || 10}</span>
      </div>

      {/* Card 6: Action Button (End Race vs New Race) */}
      <div className="top-card-action">
        {hasActiveRace && (isRacing || isPaused || isStarting) ? (
          <button className="end-race-top-btn" onClick={endRace}>
            <Flag size={15} />
            <span>End Race</span>
          </button>
        ) : (
          <button className="new-race-top-btn" onClick={() => setIsNewRaceModalOpen(true)}>
            <Plus size={16} />
            <span>New Race</span>
          </button>
        )}
      </div>

      {/* Desktop Window Controls */}
      <div className="window-chrome-controls">
        <button className="window-control-btn" title="Minimize">
          <Minus size={12} />
        </button>
        <button className="window-control-btn" title="Maximize">
          <Square size={10} />
        </button>
        <button className="window-control-btn close-btn" title="Close">
          <X size={12} />
        </button>
      </div>
    </header>
  );
};
