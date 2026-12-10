import React from 'react';
import { Users, Flag, Timer } from 'lucide-react';
import { useRace } from '../../context/RaceContext';
import { formatLapTime } from '../../utils/timeUtils';
import './QuickInfo.css';

export const QuickInfo: React.FC = () => {
  const { raceSession } = useRace();

  const totalParticipants = raceSession ? raceSession.participants.length : 5;
  const targetLaps = raceSession ? raceSession.lapsTarget : 10;
  const bestLapOverall = raceSession?.bestLapOverallSeconds || 7.91;

  return (
    <div className="quick-info-container">
      <div className="quick-info-header">
        <span className="quick-info-title">QUICK INFO</span>
      </div>

      <div className="quick-info-body">
        {/* Metric 1: Participants */}
        <div className="info-stat-card">
          <div className="info-stat-top">
            <Users size={16} className="stat-icon icon-cyan" />
            <span className="stat-label">Participants</span>
          </div>
          <div className="stat-value tabular-nums">
            {totalParticipants} / {totalParticipants}
          </div>
        </div>

        {/* Metric 2: Laps Target */}
        <div className="info-stat-card">
          <div className="info-stat-top">
            <Flag size={16} className="stat-icon icon-white" />
            <span className="stat-label">Laps Target</span>
          </div>
          <div className="stat-value tabular-nums">
            {targetLaps}
          </div>
        </div>

        {/* Metric 3: Best Lap (Overall) */}
        <div className="info-stat-card">
          <div className="info-stat-top">
            <Timer size={16} className="stat-icon icon-cyan" />
            <span className="stat-label">Best Lap (Overall)</span>
          </div>
          <div className="stat-value tabular-nums">
            {formatLapTime(bestLapOverall)}
          </div>
        </div>
      </div>
    </div>
  );
};
