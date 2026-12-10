import React from 'react';
import { Clock } from 'lucide-react';
import { useRace } from '../../context/RaceContext';
import { formatLapTime } from '../../utils/timeUtils';
import { resolveVehicleColorKey } from '../../utils/storage';
import './LastLapEvents.css';

export const LastLapEvents: React.FC = () => {
  const { lapEvents } = useRace();

  const displayEvents = lapEvents.map(e => ({
    id: e.id,
    timestamp: e.timestamp,
    driverName: e.driverName,
    colorName: resolveVehicleColorKey(e.vehicleColor),
    vehicleColor: e.vehicleColor,
    lapNumber: e.lapNumber,
    lapTimeSeconds: e.lapTimeSeconds,
  }));

  return (
    <div className="events-panel-container">
      {/* Panel Header */}
      <div className="events-header">
        <span className="events-title">LAST LAP EVENTS</span>
      </div>

      {/* Table Header Row */}
      <div className="events-table-header">
        <div className="col-time">Time</div>
        <div className="col-driver">Driver (Color)</div>
        <div className="col-lap">Lap</div>
        <div className="col-lap-time">Lap Time</div>
      </div>

      {/* Table Body */}
      <div className="events-table-body">
        {displayEvents.map((event) => (
          <div key={event.id} className="event-row">
            <div className="col-time tabular-nums">{event.timestamp}</div>
            <div className="col-driver">
              <span 
                className="driver-color-dot" 
                style={{ backgroundColor: event.vehicleColor }}
              />
              <span className="driver-name-text">
                {event.driverName} <span className="color-name-tag">({event.colorName})</span>
              </span>
            </div>
            <div className="col-lap tabular-nums">{event.lapNumber}</div>
            <div className="col-lap-time tabular-nums">
              {formatLapTime(event.lapTimeSeconds)}
            </div>
          </div>
        ))}

        {displayEvents.length === 0 && (
          <div className="events-empty-state">
            <Clock size={24} className="empty-clock-icon" />
            <span className="no-events-text">NO LAP EVENTS YET</span>
            <span className="no-events-subtext">Lap timings will auto-populate as cars cross the start/finish line (10s cooldown per car).</span>
          </div>
        )}
      </div>
    </div>
  );
};
