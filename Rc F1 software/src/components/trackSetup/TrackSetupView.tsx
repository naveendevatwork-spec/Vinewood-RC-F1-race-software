import React, { useRef, useState, useEffect, useCallback } from 'react';
import { Compass, ArrowRight, ArrowLeft, ArrowUp, ArrowDown } from 'lucide-react';
import { useRace } from '../../context/RaceContext';
import type { RaceDirection, ReferencePoint, Point2D } from '../../types';
import { getRenderedVideoBounds, normalizedToCanvasCoords, canvasToNormalizedCoords } from '../../utils/cameraViewport';
import './TrackSetupView.css';

export const TrackSetupView: React.FC = () => {
  const { 
    systemStatus,
    trackConfig, 
    saveTrackConfig,
    videoFeedUrl,
    streamSessionKey,
    mlTelemetry,
  } = useRace();

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const imgRef = useRef<HTMLImageElement | null>(null);

  const [draggingPoint, setDraggingPoint] = useState<'p1' | 'p2' | 'line' | null>(null);
  const [dragOffset, setDragOffset] = useState<Point2D>({ x: 0, y: 0 });

  // Update virtual line position helper
  const updateLinePoints = (p1: Point2D, p2: Point2D, preset?: 'VERTICAL' | 'HORIZONTAL' | 'CUSTOM') => {
    saveTrackConfig({
      ...trackConfig,
      virtualLine: { p1, p2 },
      orientationPreset: preset || 'CUSTOM',
    });
  };

  // Orientation Presets
  const applyVerticalPreset = () => {
    updateLinePoints({ x: 0.20, y: 0.10 }, { x: 0.20, y: 0.90 }, 'VERTICAL');
  };

  const applyHorizontalPreset = () => {
    updateLinePoints({ x: 0.10, y: 0.50 }, { x: 0.90, y: 0.50 }, 'HORIZONTAL');
  };

  // Direction Handler
  const handleDirectionChange = (dir: RaceDirection) => {
    saveTrackConfig({ ...trackConfig, direction: dir });
  };

  // Reference Point Handler
  const handleRefPointChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    saveTrackConfig({ ...trackConfig, referencePoint: e.target.value as ReferencePoint });
  };

  const streamDims = mlTelemetry.actualWidth > 0 && mlTelemetry.actualHeight > 0
    ? { width: mlTelemetry.actualWidth, height: mlTelemetry.actualHeight }
    : null;

  // Mouse / Touch Dragging Logic for interactive Canvas (strictly relative to visible camera image)
  const getCanvasCoords = (e: React.MouseEvent<HTMLCanvasElement>): Point2D => {
    const canvas = canvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    return canvasToNormalizedCoords(e.clientX, e.clientY, canvas, imgRef.current, null, streamDims);
  };

  const handleMouseDown = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const pos = getCanvasCoords(e);
    const { p1, p2 } = trackConfig.virtualLine;

    // Check hit radius (~0.05 normalized distance)
    const distP1 = Math.hypot(pos.x - p1.x, pos.y - p1.y);
    const distP2 = Math.hypot(pos.x - p2.x, pos.y - p2.y);

    if (distP1 < 0.05) {
      setDraggingPoint('p1');
    } else if (distP2 < 0.05) {
      setDraggingPoint('p2');
    } else {
      // Check if clicking near line segment to drag entire line
      const midX = (p1.x + p2.x) / 2;
      const midY = (p1.y + p2.y) / 2;
      const distMid = Math.hypot(pos.x - midX, pos.y - midY);
      if (distMid < 0.08) {
        setDraggingPoint('line');
        setDragOffset({ x: pos.x - midX, y: pos.y - midY });
      }
    }
  };

  const handleMouseMove = useCallback((e: React.MouseEvent<HTMLCanvasElement>) => {
    if (!draggingPoint) return;
    const pos = getCanvasCoords(e);
    const { p1, p2 } = trackConfig.virtualLine;

    if (draggingPoint === 'p1') {
      updateLinePoints(pos, p2);
    } else if (draggingPoint === 'p2') {
      updateLinePoints(p1, pos);
    } else if (draggingPoint === 'line') {
      const deltaX = pos.x - dragOffset.x - (p1.x + p2.x) / 2;
      const deltaY = pos.y - dragOffset.y - (p1.y + p2.y) / 2;
      const newP1 = { x: Math.max(0, Math.min(1, p1.x + deltaX)), y: Math.max(0, Math.min(1, p1.y + deltaY)) };
      const newP2 = { x: Math.max(0, Math.min(1, p2.x + deltaX)), y: Math.max(0, Math.min(1, p2.y + deltaY)) };
      updateLinePoints(newP1, newP2);
    }
  }, [draggingPoint, dragOffset, trackConfig.virtualLine]);

  const handleMouseUp = () => setDraggingPoint(null);

  // Main Canvas render loop for finish line handles & direction label
  useEffect(() => {
    let animationId: number;

    const renderCanvas = () => {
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

      const dims = mlTelemetry.actualWidth > 0 && mlTelemetry.actualHeight > 0
        ? { width: mlTelemetry.actualWidth, height: mlTelemetry.actualHeight }
        : null;
      const bounds = getRenderedVideoBounds(imgRef.current, width, height, null, dims);

      const { virtualLine, detectionZoneEnabled, detectionZoneThickness, direction } = trackConfig;
      const pt1 = normalizedToCanvasCoords(virtualLine.p1.x, virtualLine.p1.y, bounds);
      const pt2 = normalizedToCanvasCoords(virtualLine.p2.x, virtualLine.p2.y, bounds);
      const x1 = pt1.x;
      const y1 = pt1.y;
      const x2 = pt2.x;
      const y2 = pt2.y;

      // 1. Draw Detection Zone
      if (detectionZoneEnabled) {
        ctx.save();
        ctx.strokeStyle = 'rgba(16, 185, 129, 0.3)';
        ctx.fillStyle = 'rgba(16, 185, 129, 0.12)';
        ctx.lineWidth = detectionZoneThickness;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(x1, y1);
        ctx.lineTo(x2, y2);
        ctx.stroke();
        ctx.restore();
      }

      // 2. Draw Virtual Line
      ctx.save();
      ctx.strokeStyle = '#10B981';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.stroke();

      // 3. Draw Endpoint Handles (Draggable Dots)
      ctx.fillStyle = '#FFFFFF';
      ctx.strokeStyle = '#10B981';
      ctx.lineWidth = 3;

      // Endpoint 1
      ctx.beginPath();
      ctx.arc(x1, y1, 8, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Endpoint 2
      ctx.beginPath();
      ctx.arc(x2, y2, 8, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Labels P1 and P2
      ctx.fillStyle = '#FFFFFF';
      ctx.font = 'bold 12px Inter, sans-serif';
      ctx.fillText('P1', x1 - 20, y1 - 10);
      ctx.fillText('P2', x2 + 10, y2 - 10);

      // Direction label on line center
      const midX = (x1 + x2) / 2;
      const midY = (y1 + y2) / 2;
      ctx.fillStyle = '#10B981';
      ctx.font = 'bold 14px Inter, sans-serif';
      ctx.fillText(`DIR: ${direction.replace(/_/g, ' ')}`, midX + 15, midY - 10);

      ctx.restore();

      animationId = requestAnimationFrame(renderCanvas);
    };

    animationId = requestAnimationFrame(renderCanvas);
    return () => cancelAnimationFrame(animationId);
  }, [trackConfig, mlTelemetry.actualWidth, mlTelemetry.actualHeight]);

  return (
    <div className="view-container track-setup-view">
      <div className="view-header">
        <h2><Compass size={24} /> TRACK & VIRTUAL LINE SETUP</h2>
        <p>Position and incline the virtual start/finish line by dragging endpoints P1 and P2 on the camera preview.</p>
      </div>

      <div className="track-setup-grid">
        {/* Left Interactive Canvas Editor */}
        <div className="setup-card canvas-card" ref={containerRef}>
          <div className="card-header-bar">
            <span className="live-indicator"><span className="status-dot dot-green" /> Live Interactive Track Canvas</span>
            <span className="hint-text">Drag P1 or P2 endpoints to tilt/reposition line</span>
          </div>

          <div className="editor-area">
            {systemStatus.camera === 'Connected' ? (
              <div className="camera-frame-viewport">
                <img
                  ref={imgRef}
                  src={`${videoFeedUrl}?s=${streamSessionKey}`}
                  alt="Track Setup Camera Stream"
                  className="editor-video-feed"
                />
                <canvas 
                  ref={canvasRef} 
                  className="editor-canvas"
                  onMouseDown={handleMouseDown}
                  onMouseMove={handleMouseMove}
                  onMouseUp={handleMouseUp}
                  onMouseLeave={handleMouseUp}
                />
              </div>
            ) : (
              <div className="editor-grid-placeholder" />
            )}
          </div>
        </div>

        {/* Right Configuration Sidebar */}
        <div className="setup-card controls-sidebar-card">
          <h3 className="card-title">Track Parameters</h3>

          {/* Quick Presets */}
          <div className="form-group">
            <label className="form-label">Orientation Quick Presets</label>
            <div className="preset-buttons">
              <button 
                className={`preset-btn ${trackConfig.orientationPreset === 'VERTICAL' ? 'active' : ''}`}
                onClick={applyVerticalPreset}
              >
                VERTICAL
              </button>
              <button 
                className={`preset-btn ${trackConfig.orientationPreset === 'HORIZONTAL' ? 'active' : ''}`}
                onClick={applyHorizontalPreset}
              >
                HORIZONTAL
              </button>
            </div>
          </div>

          {/* Race Direction */}
          <div className="form-group">
            <label className="form-label">Race Crossing Direction</label>
            <div className="direction-grid">
              <button 
                className={`dir-btn ${trackConfig.direction === 'LEFT_TO_RIGHT' ? 'active' : ''}`}
                onClick={() => handleDirectionChange('LEFT_TO_RIGHT')}
              >
                <ArrowRight size={14} /> LEFT → RIGHT
              </button>
              <button 
                className={`dir-btn ${trackConfig.direction === 'RIGHT_TO_LEFT' ? 'active' : ''}`}
                onClick={() => handleDirectionChange('RIGHT_TO_LEFT')}
              >
                <ArrowLeft size={14} /> RIGHT → LEFT
              </button>
              <button 
                className={`dir-btn ${trackConfig.direction === 'BOTTOM_TO_TOP' ? 'active' : ''}`}
                onClick={() => handleDirectionChange('BOTTOM_TO_TOP')}
              >
                <ArrowUp size={14} /> BOTTOM → TOP
              </button>
              <button 
                className={`dir-btn ${trackConfig.direction === 'TOP_TO_BOTTOM' ? 'active' : ''}`}
                onClick={() => handleDirectionChange('TOP_TO_BOTTOM')}
              >
                <ArrowDown size={14} /> TOP → BOTTOM
              </button>
            </div>
          </div>

          {/* Reference Point */}
          <div className="form-group">
            <label className="form-label">Vehicle Reference Point</label>
            <select 
              className="form-select"
              value={trackConfig.referencePoint} 
              onChange={handleRefPointChange}
            >
              <option value="Top Left">Top Left</option>
              <option value="Top Center">Top Center</option>
              <option value="Top Right">Top Right</option>
              <option value="Center Left">Center Left</option>
              <option value="Center">Center</option>
              <option value="Center Right">Center Right</option>
              <option value="Bottom Left">Bottom Left</option>
              <option value="Bottom Center">Bottom Center (Default)</option>
              <option value="Bottom Right">Bottom Right</option>
            </select>
          </div>

          {/* Detection Zone Parameters */}
          <div className="form-group">
            <div className="checkbox-row">
              <label className="custom-checkbox">
                <input 
                  type="checkbox"
                  checked={trackConfig.detectionZoneEnabled}
                  onChange={(e) => saveTrackConfig({ ...trackConfig, detectionZoneEnabled: e.target.checked })}
                />
                <span className="checkbox-text font-bold">Enable Detection Zone</span>
              </label>
            </div>
          </div>

          <div className="form-group">
            <label className="form-label">Zone Thickness: {trackConfig.detectionZoneThickness}px</label>
            <input 
              type="range"
              min={10}
              max={100}
              value={trackConfig.detectionZoneThickness}
              onChange={(e) => saveTrackConfig({ ...trackConfig, detectionZoneThickness: Number(e.target.value) })}
              className="slider-input"
            />
          </div>
        </div>
      </div>
    </div>
  );
};
