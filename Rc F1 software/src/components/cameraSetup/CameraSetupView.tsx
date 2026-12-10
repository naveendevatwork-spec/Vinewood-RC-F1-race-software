import React, { useState, useEffect } from 'react';
import { Camera as CameraIcon, Play, Square, RefreshCw, CheckCircle, AlertTriangle } from 'lucide-react';
import { useRace } from '../../context/RaceContext';
import './CameraSetupView.css';

export const CameraSetupView: React.FC = () => {
  const { 
    systemStatus, 
    cameraConfig, 
    setCameraConfig, 
    serverCameras,
    refreshServerCameras,
    startCameraStream, 
    stopCameraStream,
    videoFeedUrl,
    streamSessionKey,
    mlTelemetry,
  } = useRace();

  const [selectedDevice, setSelectedDevice] = useState<string>(cameraConfig.deviceId || '0');

  useEffect(() => {
    void refreshServerCameras();
  }, [refreshServerCameras]);

  useEffect(() => {
    if (serverCameras.length > 0 && !serverCameras.some(c => String(c.index) === selectedDevice)) {
      setSelectedDevice(String(serverCameras[0].index));
    }
  }, [serverCameras, selectedDevice]);

  const handleStart = async () => {
    await startCameraStream(selectedDevice, cameraConfig.resolution, cameraConfig.fps);
  };

  const isConnected = systemStatus.camera === 'Connected';

  return (
    <div className="view-container camera-setup-view">
      <div className="view-header">
        <h2><CameraIcon size={24} /> CAMERA SETUP</h2>
        <p>Configure live Python-buffered camera inputs, target resolutions, and FPS diagnostics.</p>
      </div>

      <div className="camera-setup-grid">
        {/* Left Column: Device & Settings Controls */}
        <div className="setup-card">
          <h3 className="card-title">Camera Input Configuration</h3>

          <div className="form-group">
            <label className="form-label">Select Video Device</label>
            <div className="select-with-refresh">
              <select 
                className="form-select"
                value={selectedDevice} 
                onChange={(e) => setSelectedDevice(e.target.value)}
              >
                {serverCameras.length === 0 && (
                  <option value="0">No cameras detected (ensure ml_server.py is running)</option>
                )}
                {serverCameras.map(d => (
                  <option key={d.index} value={String(d.index)}>
                    [{d.index}] {d.name}
                  </option>
                ))}
              </select>
              <button className="icon-btn-secondary" onClick={() => void refreshServerCameras()} title="Refresh device list">
                <RefreshCw size={16} />
              </button>
            </div>
          </div>

          <div className="form-row">
            <div className="form-group flex-1">
              <label className="form-label">Target Resolution</label>
              <select 
                className="form-select"
                value={cameraConfig.resolution}
                onChange={(e) => setCameraConfig(prev => ({ ...prev, resolution: e.target.value }))}
              >
                <option value="1920x1080">1080p Full HD (1920x1080)</option>
                <option value="1280x720">720p HD (1280x720)</option>
                <option value="800x600">SVGA (800x600)</option>
                <option value="640x480">VGA (640x480)</option>
              </select>
            </div>

            <div className="form-group flex-1">
              <label className="form-label">Target Frame Rate (FPS)</label>
              <select 
                className="form-select"
                value={cameraConfig.fps}
                onChange={(e) => setCameraConfig(prev => ({ ...prev, fps: Number(e.target.value) }))}
              >
                <option value={60}>60 FPS (High Performance)</option>
                <option value={30}>30 FPS (Standard)</option>
                <option value={15}>15 FPS (Power Save)</option>
              </select>
            </div>
          </div>

          <div className="action-buttons-row">
            <button className="btn-primary-green" onClick={handleStart}>
              <Play size={16} />
              <span>Start Camera</span>
            </button>
            <button className="btn-secondary-red" onClick={stopCameraStream}>
              <Square size={14} />
              <span>Stop Camera</span>
            </button>
          </div>

          {/* Status Diagnostic Card */}
          <div className="status-diagnostic-box">
            <div className="diagnostic-header">
              <span>STATUS DIAGNOSTICS:</span>
              <span className={`status-badge-lg status-${systemStatus.camera.toLowerCase()}`}>
                {systemStatus.camera === 'Connected' ? <CheckCircle size={14} /> : <AlertTriangle size={14} />}
                {systemStatus.camera.toUpperCase()}
              </span>
            </div>
            <p className="diagnostic-info">
              {isConnected && (
                <>
                  Active: {cameraConfig.actualResolution || cameraConfig.resolution} @ {mlTelemetry.camFps || cameraConfig.actualFps || cameraConfig.fps} FPS |
                  AI Worker: {mlTelemetry.aiFps} FPS ({mlTelemetry.inferenceMs} ms) |
                  Queue: {mlTelemetry.queueDepth} frames ({mlTelemetry.queueDelayMs} ms) |
                  Compute: {mlTelemetry.computeDevice}.
                </>
              )}
              {systemStatus.camera === 'Disconnected' && 'Camera stream is stopped. Select a device and click Start Camera.'}
              {systemStatus.camera === 'Initializing' && 'Opening DirectShow MJPG camera stream in ml_server.py...'}
              {systemStatus.camera === 'Error' && 'Unable to open camera. Close other apps using the camera and ensure ml_server.py is running.'}
            </p>
          </div>
        </div>

        {/* Right Column: Live Camera Hardware Preview */}
        <div className="setup-card preview-card">
          <h3 className="card-title">Live Hardware Preview</h3>
          <div className="preview-video-container">
            {isConnected ? (
              <div className="camera-frame-viewport">
                <img
                  src={`${videoFeedUrl}?s=${streamSessionKey}`}
                  alt="Live Hardware Preview"
                  className="setup-video-feed"
                />
              </div>
            ) : (
              <div className="setup-empty-preview">
                <CameraIcon size={48} className="muted-icon" />
                <span>Camera Stream Inactive</span>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
