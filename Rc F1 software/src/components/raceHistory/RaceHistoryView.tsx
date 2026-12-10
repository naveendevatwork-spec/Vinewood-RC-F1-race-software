import React, { useState } from 'react';
import { History, Trophy, Calendar, Eye, Trash2, X } from 'lucide-react';
import { useRace } from '../../context/RaceContext';
import type { HistoricalRaceRecord } from '../../types';
import { formatLapTime } from '../../utils/timeUtils';
import './RaceHistoryView.css';

export const RaceHistoryView: React.FC = () => {
  const { raceHistory, deleteHistoryRecord } = useRace();
  const [selectedRecord, setSelectedRecord] = useState<HistoricalRaceRecord | null>(null);

  return (
    <div className="view-container race-history-view">
      <div className="view-header">
        <h2><History size={24} /> RACE HISTORY & IMMUTABLE ARCHIVES</h2>
        <p>Review past race results, winner podiums, and immutable telemetry session logs.</p>
      </div>

      <div className="history-content-card">
        {raceHistory.length > 0 ? (
          <div className="history-grid">
            {raceHistory.map(record => (
              <div key={record.id} className="history-item-card">
                <div className="history-item-top">
                  <div>
                    <h3 className="history-race-title">{record.raceName}</h3>
                    <div className="history-race-num">Race #{record.raceNumber}</div>
                  </div>
                  <span className="history-date">
                    <Calendar size={12} /> {record.date}
                  </span>
                </div>

                <div className="history-item-body">
                  <div className="winner-pill">
                    <Trophy size={14} className="trophy-icon" />
                    <span>Winner: <strong>{record.winnerName}</strong></span>
                  </div>

                  <div className="history-stats-row">
                    <span>Target: {record.lapsTarget} Laps</span>
                    <span>Drivers: {record.participantsCount}</span>
                    <span>Best: <strong className="green-text">{formatLapTime(record.bestLapSeconds)}</strong></span>
                  </div>
                </div>

                <div className="history-item-actions">
                  <button 
                    className="view-results-btn"
                    onClick={() => setSelectedRecord(record)}
                  >
                    <Eye size={14} /> View Saved Results
                  </button>
                  <button 
                    className="delete-history-btn"
                    onClick={() => deleteHistoryRecord(record.id)}
                    title="Delete record"
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="history-empty-state">
            <History size={48} className="muted-icon" />
            <h3>NO HISTORICAL RACES FOUND</h3>
            <p>Completed race sessions will automatically be archived here.</p>
          </div>
        )}
      </div>

      {/* Detail Results Modal */}
      {selectedRecord && (
        <div className="modal-backdrop">
          <div className="history-detail-modal">
            <div className="modal-header">
              <h3>{selectedRecord.raceName} (Race #{selectedRecord.raceNumber}) - Saved Results</h3>
              <button className="close-modal-btn" onClick={() => setSelectedRecord(null)}>
                <X size={18} />
              </button>
            </div>

            <div className="modal-body-scroll">
              <div className="detail-section">
                <h4>FINAL STANDINGS</h4>
                <table className="history-table">
                  <thead>
                    <tr>
                      <th>POS</th>
                      <th>DRIVER</th>
                      <th>COMPLETED LAPS</th>
                      <th>BEST LAP</th>
                    </tr>
                  </thead>
                  <tbody>
                    {selectedRecord.standings.map(s => (
                      <tr key={s.driverId}>
                        <td>{s.position}</td>
                        <td>
                          <span className="dot" style={{ backgroundColor: s.vehicleColor }} />
                          {s.driverName}
                        </td>
                        <td>{s.currentLap}</td>
                        <td className="green-text">{formatLapTime(s.bestLapTimeSeconds)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="detail-section margin-top-16">
                <h4>LAP CROSSING LOGS</h4>
                <table className="history-table">
                  <thead>
                    <tr>
                      <th>TIME</th>
                      <th>DRIVER</th>
                      <th>LAP</th>
                      <th>LAP TIME</th>
                    </tr>
                  </thead>
                  <tbody>
                    {selectedRecord.lapEvents.map(e => (
                      <tr key={e.id}>
                        <td>{e.timestamp}</td>
                        <td>{e.driverName} ({e.vehicleColor})</td>
                        <td>{e.lapNumber}</td>
                        <td>{formatLapTime(e.lapTimeSeconds)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
