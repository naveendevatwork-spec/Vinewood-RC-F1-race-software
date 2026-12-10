import React from 'react';
import { Play, Pause, Square, RotateCcw } from 'lucide-react';
import { useRace } from '../../context/RaceContext';
import './RaceControls.css';

export const RaceControls: React.FC = () => {
  const { 
    raceSession, 
    startRaceCountdown, 
    resumeRace, 
    pauseRace, 
    endRace, 
    restartRace 
  } = useRace();

  const isRacing = raceSession?.state === 'RACING' || raceSession?.state === 'LIGHTS_OUT';
  const isStartingSequence = raceSession?.state === 'STARTING' || raceSession?.state === 'LIGHTS_ON';
  const isPaused = raceSession?.state === 'PAUSED';
  const isReady = raceSession?.state === 'READY';
  const hasRace = !!raceSession && raceSession.state !== 'NO_ACTIVE_RACE';

  return (
    <div className="race-controls-container">
      <div className="controls-header">
        <span className="controls-title">RACE CONTROLS</span>
      </div>

      <div className="controls-body">
        {/* Three Solid Action Buttons Row */}
        <div className="primary-buttons-row">
          {/* Start / Resume Button (Solid Green) */}
          <button 
            className="ctrl-btn btn-resume"
            disabled={!hasRace || isRacing || isStartingSequence || raceSession?.state === 'FINISHED'}
            onClick={() => {
              if (isReady) startRaceCountdown();
              else if (isPaused) resumeRace();
            }}
          >
            <Play size={16} fill="currentColor" />
            <span>{isReady ? 'Start Race' : isStartingSequence ? 'Lights...' : 'Resume'}</span>
          </button>

          {/* Pause Button (Solid Amber/Gold) */}
          <button 
            className="ctrl-btn btn-pause"
            disabled={!hasRace || !isRacing}
            onClick={pauseRace}
          >
            <Pause size={16} fill="currentColor" />
            <span>Pause</span>
          </button>

          {/* End Race Button (Solid Red) */}
          <button 
            className="ctrl-btn btn-end"
            disabled={!hasRace || raceSession?.state === 'FINISHED'}
            onClick={endRace}
          >
            <Square size={14} fill="currentColor" />
            <span>End Race</span>
          </button>
        </div>

        {/* Full-width Outlined Restart Button */}
        <button 
          className="ctrl-btn btn-restart"
          disabled={!hasRace}
          onClick={restartRace}
        >
          <RotateCcw size={15} />
          <span>Restart Race</span>
        </button>
      </div>
    </div>
  );
};
