import React, { useRef, useEffect } from 'react';
import { CameraOff, Settings as SettingsIcon } from 'lucide-react';
import { useRace } from '../../context/RaceContext';
import { getRenderedVideoBounds, normalizedToCanvasCoords } from '../../utils/cameraViewport';
import './CameraPanel.css';

export const CameraPanel: React.FC = () => {
  const { 
    systemStatus, 
    cameraConfig, 
    setCameraConfig, 
    trackConfig, 
    setActiveTab,
    videoFeedUrl,
    streamSessionKey,
    mlTelemetry,
  } = useRace();

  const imgRef = useRef<HTMLImageElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  // Canvas overlay loop: draws crisp green finish line & detection zone over the synced MJPEG stream
  useEffect(() => {
    let animationId: number;

    const drawOverlays = () => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      const width = canvas.clientWidth;
      const height = canvas.clientHeight;
      if (canvas.width !== width || canvas.height !== height) {
        canvas.width = width;
        canvas.height = height;
      }

      ctx.clearRect(0, 0, width, height);

      const streamDims = mlTelemetry.actualWidth > 0 && mlTelemetry.actualHeight > 0
        ? { width: mlTelemetry.actualWidth, height: mlTelemetry.actualHeight }
        : null;
      const bounds = getRenderedVideoBounds(imgRef.current, width, height, null, streamDims);

      const { virtualLine, detectionZoneEnabled, detectionZoneThickness } = trackConfig;
      const pt1 = normalizedToCanvasCoords(virtualLine.p1.x, virtualLine.p1.y, bounds);
      const pt2 = normalizedToCanvasCoords(virtualLine.p2.x, virtualLine.p2.y, bounds);

      if (cameraConfig.showZone && detectionZoneEnabled) {
        ctx.save();
        ctx.strokeStyle = 'rgba(16, 185, 129, 0.2)';
        ctx.fillStyle = 'rgba(16, 185, 129, 0.08)';
        ctx.lineWidth = detectionZoneThickness || 40;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(pt1.x, pt1.y);
        ctx.lineTo(pt2.x, pt2.y);
        ctx.stroke();
        ctx.restore();
      }

      if (cameraConfig.showLine) {
        ctx.save();
        ctx.strokeStyle = '#10B981';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.moveTo(pt1.x, pt1.y);
        ctx.lineTo(pt2.x, pt2.y);
        ctx.stroke();

        ctx.fillStyle = '#10B981';
        ctx.beginPath(); ctx.arc(pt1.x, pt1.y, 5, 0, Math.PI * 2); ctx.fill();
        ctx.beginPath(); ctx.arc(pt2.x, pt2.y, 5, 0, Math.PI * 2); ctx.fill();
        ctx.restore();
      }

      animationId = requestAnimationFrame(drawOverlays);
    };

    animationId = requestAnimationFrame(drawOverlays);
    return () => cancelAnimationFrame(animationId);
  }, [systemStatus.camera, trackConfig, cameraConfig.showLine, cameraConfig.showZone, mlTelemetry.actualWidth, mlTelemetry.actualHeight]);

  const handleCheckboxToggle = (key: keyof typeof cameraConfig) => {
    setCameraConfig(prev => ({ ...prev, [key]: !prev[key] }));
  };

  const isConnected = systemStatus.camera === 'Connected';
  const resText = cameraConfig.actualResolution || cameraConfig.resolution;
  const camFpsText = mlTelemetry.camFps > 0 ? mlTelemetry.camFps : (cameraConfig.actualFps || cameraConfig.fps);

  return (
    <div className="camera-panel-container">
      {/* Card Header */}
      <div className="camera-panel-header">
        <div className="camera-header-left">
          <span className={`status-dot ${isConnected ? 'dot-green' : 'dot-gray'}`} />
          <span className="camera-title">Live Camera</span>
          {isConnected && (
            <span className="camera-telemetry-pill">
              CAM {resText} @ {camFpsText} FPS
              {mlTelemetry.aiFps > 0 ? ` • AI ${mlTelemetry.aiFps} FPS (${mlTelemetry.inferenceMs}ms)` : ''}
              {` • Q:${mlTelemetry.queueDepth} (${mlTelemetry.computeDevice})`}
            </span>
          )}
        </div>
      </div>

      {/* Main Screen Area */}
      <div className="camera-screen-area">
        {isConnected ? (
          <div className="camera-frame-viewport">
            <img
              ref={imgRef}
              src={`${videoFeedUrl}?s=${streamSessionKey}`}
              alt="Live RC F1 Camera Stream"
              className="camera-video-feed"
            />
            <canvas ref={canvasRef} className="camera-canvas-overlay" />
          </div>
        ) : (
          <div className="camera-empty-state">
            <div className="empty-icon-wrapper">
              <CameraOff size={42} className="empty-icon" />
            </div>
            <h3 className="empty-title">WAITING FOR CAMERA</h3>
            <p className="empty-description">
              Ensure <code>ml_server.py</code> is running and select your camera in Camera Setup.
            </p>
            <button
              className="camera-setup-btn"
              onClick={() => setActiveTab('cameraSetup')}
            >
              <SettingsIcon size={14} />
              <span>CAMERA SETUP</span>
            </button>
          </div>
        )}
      </div>

      {/* Bottom Control Strip */}
      <div className="camera-controls-bar">
        <div className="controls-group-left">
          <span className="show-label">Show:</span>

          <label className="custom-checkbox">
            <input
              type="checkbox"
              checked={cameraConfig.showBoxes}
              onChange={() => handleCheckboxToggle('showBoxes')}
            />
            <span className="checkbox-box" />
            <span className="checkbox-text">Boxes</span>
          </label>

          <label className="custom-checkbox">
            <input
              type="checkbox"
              checked={cameraConfig.showTrackId}
              onChange={() => handleCheckboxToggle('showTrackId')}
            />
            <span className="checkbox-box" />
            <span className="checkbox-text">Track ID</span>
          </label>

          <label className="custom-checkbox">
            <input
              type="checkbox"
              checked={cameraConfig.showNames}
              onChange={() => handleCheckboxToggle('showNames')}
            />
            <span className="checkbox-box" />
            <span className="checkbox-text">Names</span>
          </label>

          <label className="custom-checkbox">
            <input
              type="checkbox"
              checked={cameraConfig.showLine}
              onChange={() => handleCheckboxToggle('showLine')}
            />
            <span className="checkbox-box" />
            <span className="checkbox-text">Line</span>
          </label>

          <label className="custom-checkbox">
            <input
              type="checkbox"
              checked={cameraConfig.showZone}
              onChange={() => handleCheckboxToggle('showZone')}
            />
            <span className="checkbox-box" />
            <span className="checkbox-text">Zone</span>
          </label>
        </div>
      </div>
    </div>
  );
};
