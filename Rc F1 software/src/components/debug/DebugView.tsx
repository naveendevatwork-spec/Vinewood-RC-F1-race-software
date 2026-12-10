import React from 'react';
import { Terminal, Trash2, Cpu, Activity, Camera, Compass } from 'lucide-react';
import { useRace } from '../../context/RaceContext';
import './DebugView.css';

export const DebugView: React.FC = () => {
  const { 
    systemStatus, 
    cameraConfig, 
    trackConfig, 
    raceSession, 
    debugLogs, 
    clearDebugLogs,
    mlTelemetry,
  } = useRace();

  // Calculate virtual line angle in degrees
  const dx = (trackConfig.virtualLine.p2.x - trackConfig.virtualLine.p1.x);
  const dy = (trackConfig.virtualLine.p2.y - trackConfig.virtualLine.p1.y);
  const angleRad = Math.atan2(dy, dx);
  const angleDeg = ((angleRad * 180) / Math.PI).toFixed(1);

  return (
    <div className="view-container debug-view">
      <div className="view-header">
        <h2><Terminal size={24} /> TECHNICAL DEBUG MODE</h2>
        <p>Real-time telemetry diagnostics, vector geometry, camera parameters, and event logs.</p>
      </div>

      <div className="debug-grid">
        {/* Left Column: Diagnostics Breakdown */}
        <div className="debug-metrics-column">
          {/* Section 1: Camera & Hardware */}
          <div className="setup-card">
            <h3 className="card-title"><Camera size={16} /> Hardware Telemetry</h3>
            <div className="debug-props-table">
              <div className="prop-row">
                <span className="prop-name">Camera Status:</span>
                <span className="prop-val">{systemStatus.camera}</span>
              </div>
              <div className="prop-row">
                <span className="prop-name">Target Resolution:</span>
                <span className="prop-val">{cameraConfig.resolution}</span>
              </div>
              <div className="prop-row">
                <span className="prop-name">Target FPS:</span>
                <span className="prop-val">{cameraConfig.fps} FPS</span>
              </div>
              <div className="prop-row">
                <span className="prop-name">Device Name:</span>
                <span className="prop-val">{cameraConfig.deviceName || 'N/A'}</span>
              </div>
            </div>
          </div>

          {/* Section 2: Virtual Line Geometry */}
          <div className="setup-card margin-top-12">
            <h3 className="card-title"><Compass size={16} /> Virtual Line Geometry</h3>
            <div className="debug-props-table">
              <div className="prop-row">
                <span className="prop-name">P1 Coordinate (X, Y):</span>
                <span className="prop-val font-mono">
                  ({trackConfig.virtualLine.p1.x.toFixed(3)}, {trackConfig.virtualLine.p1.y.toFixed(3)})
                </span>
              </div>
              <div className="prop-row">
                <span className="prop-name">P2 Coordinate (X, Y):</span>
                <span className="prop-val font-mono">
                  ({trackConfig.virtualLine.p2.x.toFixed(3)}, {trackConfig.virtualLine.p2.y.toFixed(3)})
                </span>
              </div>
              <div className="prop-row">
                <span className="prop-name">Line Inclination Angle:</span>
                <span className="prop-val font-mono">{angleDeg}°</span>
              </div>
              <div className="prop-row">
                <span className="prop-name">Race Direction:</span>
                <span className="prop-val">{trackConfig.direction}</span>
              </div>
              <div className="prop-row">
                <span className="prop-name">Reference Point:</span>
                <span className="prop-val">{trackConfig.referencePoint}</span>
              </div>
              <div className="prop-row">
                <span className="prop-name">Detection Zone:</span>
                <span className="prop-val">
                  {trackConfig.detectionZoneEnabled ? `ENABLED (${trackConfig.detectionZoneThickness}px)` : 'DISABLED'}
                </span>
              </div>
            </div>
          </div>

          {/* Section 3: ML Pipeline Diagnostics */}
          <div className="setup-card margin-top-12">
            <h3 className="card-title"><Cpu size={16} /> ML Pipeline Status</h3>
            <div className="debug-props-table">
              <div className="prop-row">
                <span className="prop-name">YOLO11n 5-Class Detector:</span>
                <span className="prop-val text-red">{systemStatus.yoloModel}</span>
              </div>
              <div className="prop-row">
                <span className="prop-name">Compute Device:</span>
                <span className="prop-val">{mlTelemetry.computeDevice}</span>
              </div>
              <div className="prop-row">
                <span className="prop-name">AI Throughput / Queue:</span>
                <span className="prop-val font-mono">
                  {mlTelemetry.aiFps} FPS ({mlTelemetry.inferenceMs}ms) • Q:{mlTelemetry.queueDepth} ({mlTelemetry.queueDelayMs}ms)
                </span>
              </div>
              <div className="prop-row">
                <span className="prop-name">Object Tracker (ByteTrack):</span>
                <span className="prop-val text-muted">{systemStatus.tracker}</span>
              </div>
              <div className="prop-row">
                <span className="prop-name">Race Engine State:</span>
                <span className="prop-val font-bold green-text">{raceSession?.state || 'NO_ACTIVE_RACE'}</span>
              </div>
            </div>
          </div>
        </div>

        {/* Right Column: Dynamic Real-time Event Console Log */}
        <div className="setup-card console-card">
          <div className="card-header-row">
            <h3 className="card-title"><Activity size={16} /> Real-time System Event Log</h3>
            <button className="clear-log-btn" onClick={clearDebugLogs} title="Clear logs">
              <Trash2 size={14} /> Clear
            </button>
          </div>

          <div className="debug-console-body">
            {debugLogs.length > 0 ? (
              debugLogs.map((log, index) => (
                <div key={index} className="log-line">
                  {log}
                </div>
              ))
            ) : (
              <div className="console-empty">
                Console ready. System events and line crossings will log here in real-time.
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
